from __future__ import annotations

import json
import logging
import platform
import shutil
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated, Any, Literal
from uuid import uuid4

import geopandas as gpd
import pandas as pd
from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    Form,
    HTTPException,
    UploadFile,
    status,
)
from fastapi.responses import FileResponse
from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator
from shapely.geometry import box
from sqlalchemy.orm import Session

from .. import __version__
from ..analysis import run_analysis
from ..config import settings
from ..database import SessionLocal, get_session
from ..enrichment import default_registry
from ..models import AnalysisRecord, DatasetRecord
from ..reporting import (
    generate_executive_summary,
    save_static_map,
    write_executive_summary,
)
from ..services.cleaning import clean_dataset
from ..services.detection import detect_fields, detected_mapping
from ..services.ingestion import read_table

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/analyses", tags=["analyses"])
provider_router = APIRouter(tags=["enrichment"])

POINT_SUFFIXES = {".csv", ".xlsx", ".xls"}
GEOJSON_SUFFIXES = {".geojson", ".json"}
CHUNK_SIZE = 1024 * 1024
RANDOM_SEED = 20260727


class AnalysisParameters(BaseModel):
    model_config = ConfigDict(extra="forbid")

    radius_km: float = Field(default=3, ge=0.1, le=100)
    cluster_distance_km: float = Field(default=1.5, ge=0.05, le=100)
    min_cluster_points: int = Field(default=3, ge=2, le=100)
    grid_size_km: float = Field(default=1, ge=0.1, le=50)
    risk_thresholds: tuple[float, float] = (35, 65)
    weight_field: str | None = None
    enrichment_provider: Literal[
        "none", "synthetic_demo", "local_spatial", "census_acs"
    ] = "none"
    optional_services: list[
        Literal["bea_regional", "hud_usps", "osm_poi", "openrouteservice"]
    ] = Field(default_factory=list, max_length=4)
    demand_field: str | None = None
    enrichment_fields: list[str] = Field(default_factory=list, max_length=50)
    candidate_ids: list[str] = Field(default_factory=list, max_length=100)
    whitespace_weights: dict[str, float] | None = None
    confirm_large_dataset: bool = False

    @model_validator(mode="after")
    def validate_thresholds_and_weights(self) -> "AnalysisParameters":
        self.candidate_ids = list(
            dict.fromkeys(
                value.strip() for value in self.candidate_ids if value.strip()
            )
        )
        self.enrichment_fields = list(
            dict.fromkeys(
                value.strip() for value in self.enrichment_fields if value.strip()
            )
        )
        self.optional_services = list(dict.fromkeys(self.optional_services))
        medium, high = self.risk_thresholds
        if not 0 <= medium < high <= 100:
            raise ValueError(
                "Risk thresholds must increase from Medium to High within 0–100."
            )
        if self.whitespace_weights is not None:
            expected = {
                "distance_gap",
                "demand_signal",
                "competitor_pressure",
            }
            unknown = set(self.whitespace_weights) - expected
            if unknown:
                raise ValueError(
                    "Unknown white-space weight(s): " + ", ".join(sorted(unknown))
                )
            if any(value < 0 for value in self.whitespace_weights.values()):
                raise ValueError("White-space weights cannot be negative.")
            if not any(self.whitespace_weights.values()):
                raise ValueError(
                    "At least one white-space weight must be greater than zero."
                )
        return self


class AnalysisStatusResponse(BaseModel):
    id: str
    analysis_id: str
    dataset_id: str
    status: Literal["pending", "running", "completed", "failed"]
    stage: str
    progress: float
    parameters: dict[str, Any]
    warnings: list[str]
    error: str | None
    created_at: datetime
    completed_at: datetime | None
    results_url: str
    download_url: str


def _record_or_404(session: Session, analysis_id: str) -> AnalysisRecord:
    record = session.get(AnalysisRecord, analysis_id)
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Analysis not found. It may have been removed or the ID is incorrect.",
        )
    return record


def _status(record: AnalysisRecord) -> AnalysisStatusResponse:
    return AnalysisStatusResponse(
        id=record.id,
        analysis_id=record.id,
        dataset_id=record.dataset_id,
        status=record.status,
        stage=record.stage,
        progress=record.progress,
        parameters=dict(record.parameters_json or {}),
        warnings=list(record.warnings_json or []),
        error=record.error,
        created_at=record.created_at,
        completed_at=record.completed_at,
        results_url=f"{settings.api_prefix}/analyses/{record.id}/results",
        download_url=f"{settings.api_prefix}/analyses/{record.id}/download",
    )


@provider_router.get("/providers")
def list_providers() -> dict[str, list[dict]]:
    return {"providers": default_registry().list()}


async def _save_supporting_file(
    upload: UploadFile,
    directory: Path,
    role: str,
    allowed_suffixes: set[str],
) -> Path:
    suffix = Path(upload.filename or "").suffix.lower()
    if suffix not in allowed_suffixes:
        allowed = ", ".join(sorted(allowed_suffixes))
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"{role.replace('_', ' ').title()} must use one of: {allowed}.",
        )
    content_type = (upload.content_type or "").lower()
    if content_type in {"text/html", "application/javascript", "text/javascript"}:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"{role.replace('_', ' ').title()} has an unexpected content type.",
        )
    destination = directory / f"{role}{suffix}"
    size = 0
    try:
        with destination.open("wb") as stream:
            while chunk := await upload.read(CHUNK_SIZE):
                size += len(chunk)
                if size > settings.max_upload_bytes:
                    raise HTTPException(
                        status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                        detail=(
                            f"{role.replace('_', ' ').title()} exceeds the "
                            f"{settings.max_upload_mb} MB limit."
                        ),
                    )
                stream.write(chunk)
    except Exception:
        destination.unlink(missing_ok=True)
        raise
    finally:
        await upload.close()
    if size == 0:
        destination.unlink(missing_ok=True)
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"{role.replace('_', ' ').title()} is empty.",
        )
    return destination


@router.post(
    "",
    response_model=AnalysisStatusResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
async def create_analysis(
    background_tasks: BackgroundTasks,
    dataset_id: Annotated[str, Form()],
    parameters_json: Annotated[str, Form()] = "{}",
    competitor_file: Annotated[UploadFile | None, File()] = None,
    boundary_file: Annotated[UploadFile | None, File()] = None,
    enrichment_file: Annotated[UploadFile | None, File()] = None,
    session: Session = Depends(get_session),
) -> AnalysisStatusResponse:
    dataset = session.get(DatasetRecord, dataset_id)
    if not dataset:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    if not dataset.cleaned_path or not Path(dataset.cleaned_path).is_file():
        raise HTTPException(
            status_code=409,
            detail="Clean this dataset before starting an analysis.",
        )
    try:
        parameters = AnalysisParameters.model_validate_json(parameters_json or "{}")
    except ValidationError as exc:
        messages = "; ".join(error["msg"] for error in exc.errors())
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Analysis configuration is invalid: {messages}",
        ) from exc
    valid_rows = int(
        (dataset.quality_report_json or {}).get("valid_rows", dataset.row_count)
    )
    if valid_rows > 10_000 and not parameters.confirm_large_dataset:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"This analysis contains {valid_rows:,} valid locations. Confirm the "
                "large-dataset warning before running computationally expensive analyses."
            ),
        )
    if enrichment_file and parameters.enrichment_provider != "local_spatial":
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=(
                "An enrichment GeoJSON file is only used by the Local spatial "
                "provider. Remove the file or select that provider."
            ),
        )
    if parameters.enrichment_provider == "local_spatial" and not enrichment_file:
        raise HTTPException(
            status_code=422,
            detail="The Local spatial provider requires an enrichment GeoJSON file.",
        )

    analysis_id = str(uuid4())
    output_directory = settings.analysis_dir / analysis_id
    input_directory = output_directory / "inputs"
    input_directory.mkdir(parents=True, exist_ok=True)
    inputs: dict[str, str] = {}
    try:
        if competitor_file:
            inputs["competitor_file"] = str(
                await _save_supporting_file(
                    competitor_file, input_directory, "competitors", POINT_SUFFIXES
                )
            )
        if boundary_file:
            inputs["boundary_file"] = str(
                await _save_supporting_file(
                    boundary_file, input_directory, "boundary", GEOJSON_SUFFIXES
                )
            )
        if enrichment_file:
            inputs["enrichment_file"] = str(
                await _save_supporting_file(
                    enrichment_file, input_directory, "enrichment", GEOJSON_SUFFIXES
                )
            )
    except Exception:
        shutil.rmtree(output_directory, ignore_errors=True)
        raise

    record = AnalysisRecord(
        id=analysis_id,
        dataset_id=dataset.id,
        status="pending",
        stage="Queued",
        progress=0,
        parameters_json=parameters.model_dump(mode="json"),
        artifacts_json={"inputs": inputs},
        warnings_json=[],
    )
    session.add(record)
    session.commit()
    session.refresh(record)
    background_tasks.add_task(_execute_analysis, analysis_id)
    return _status(record)


@router.get("/{analysis_id}", response_model=AnalysisStatusResponse)
def get_analysis(
    analysis_id: str, session: Session = Depends(get_session)
) -> AnalysisStatusResponse:
    return _status(_record_or_404(session, analysis_id))


@router.get("/{analysis_id}/results")
def get_analysis_results(
    analysis_id: str, session: Session = Depends(get_session)
) -> dict:
    record = _record_or_404(session, analysis_id)
    if record.status == "failed":
        raise HTTPException(status_code=422, detail=record.error or "Analysis failed.")
    if record.status != "completed":
        raise HTTPException(
            status_code=409,
            detail=f"Analysis is {record.status}; results are not ready.",
        )
    path = Path((record.artifacts_json or {}).get("results", ""))
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Analysis results are unavailable.")
    return json.loads(path.read_text(encoding="utf-8"))


@router.get("/{analysis_id}/layers/{layer_name}")
def get_analysis_layer(
    analysis_id: str,
    layer_name: str,
    session: Session = Depends(get_session),
) -> FileResponse:
    record = _record_or_404(session, analysis_id)
    path_value = ((record.artifacts_json or {}).get("layers") or {}).get(layer_name)
    path = Path(path_value) if path_value else None
    if path is None or not path.is_file():
        raise HTTPException(
            status_code=404,
            detail=f"Layer '{layer_name}' is not available for this analysis.",
        )
    return FileResponse(
        path,
        media_type="application/geo+json",
        filename=path.name,
    )


@router.get("/{analysis_id}/download")
def download_analysis(
    analysis_id: str, session: Session = Depends(get_session)
) -> FileResponse:
    record = _record_or_404(session, analysis_id)
    path_value = (record.artifacts_json or {}).get("download")
    path = Path(path_value) if path_value else None
    if record.status != "completed" or path is None or not path.is_file():
        raise HTTPException(status_code=404, detail="The results package is not ready.")
    return FileResponse(
        path,
        media_type="application/zip",
        filename=f"ow_geospatial_results_{record.id[:8]}.zip",
    )


def _stage(
    session: Session,
    record: AnalysisRecord,
    name: str,
    progress: float,
) -> None:
    record.status = "running"
    record.stage = name
    record.progress = progress
    session.commit()


def _points_from_cleaned(path: Path) -> gpd.GeoDataFrame:
    frame = pd.read_csv(path)
    latitude = pd.to_numeric(frame.get("latitude"), errors="coerce")
    longitude = pd.to_numeric(frame.get("longitude"), errors="coerce")
    valid = latitude.between(-90, 90) & longitude.between(-180, 180)
    frame = frame.loc[valid].copy()
    if frame.empty:
        raise ValueError("The cleaned dataset contains no valid point locations.")
    frame["latitude"] = latitude.loc[valid].to_numpy()
    frame["longitude"] = longitude.loc[valid].to_numpy()
    return gpd.GeoDataFrame(
        frame,
        geometry=gpd.points_from_xy(
            frame["longitude"], frame["latitude"], crs=4326
        ),
        crs=4326,
    )


def _read_competitors(path: Path) -> gpd.GeoDataFrame:
    frame, _ = read_table(path)
    mapping = detected_mapping(detect_fields(frame))
    cleaned = clean_dataset(frame, mapping).valid
    if cleaned.empty:
        raise ValueError("The competitor file contains no valid point locations.")
    return _points_from_frame(cleaned)


def _points_from_frame(frame: pd.DataFrame) -> gpd.GeoDataFrame:
    return gpd.GeoDataFrame(
        frame.copy(),
        geometry=gpd.points_from_xy(
            pd.to_numeric(frame["longitude"]),
            pd.to_numeric(frame["latitude"]),
            crs=4326,
        ),
        crs=4326,
    )


def _read_geojson_layer(
    path: Path,
    label: str,
    allowed_geometry_types: set[str],
) -> gpd.GeoDataFrame:
    try:
        frame = gpd.read_file(path)
    except Exception as exc:
        raise ValueError(f"{label} could not be read as GeoJSON.") from exc
    if frame.empty:
        raise ValueError(f"{label} contains no features.")
    frame = frame.set_crs(4326) if frame.crs is None else frame.to_crs(4326)
    frame = frame.loc[
        frame.geometry.notna() & ~frame.geometry.is_empty
    ].copy()
    if frame.empty:
        raise ValueError(f"{label} contains no usable geometry.")
    frame.geometry = frame.geometry.make_valid()
    geometry_types = set(frame.geometry.geom_type)
    unsupported = geometry_types - allowed_geometry_types
    if unsupported:
        allowed = ", ".join(sorted(allowed_geometry_types))
        found = ", ".join(sorted(unsupported))
        raise ValueError(
            f"{label} must contain only {allowed} geometry; found {found}."
        )
    return frame


def _demand_field(frame: gpd.GeoDataFrame, requested: str | None) -> str:
    if requested:
        if requested not in frame:
            raise ValueError(
                f"Demand field '{requested}' was not found in the enrichment layer."
            )
        if (
            not pd.api.types.is_numeric_dtype(frame[requested])
            or pd.api.types.is_bool_dtype(frame[requested])
        ):
            raise ValueError(f"Demand field '{requested}' must be numeric.")
        return requested
    numeric = [
        column
        for column in frame.columns
        if column != frame.geometry.name
        and pd.api.types.is_numeric_dtype(frame[column])
        and not pd.api.types.is_bool_dtype(frame[column])
    ]
    if not numeric:
        raise ValueError(
            "The enrichment layer needs at least one numeric demand field."
        )
    return str(numeric[0])


def _local_enrichment_fields(
    frame: gpd.GeoDataFrame,
    requested: list[str],
    demand_field: str,
) -> list[str]:
    fields = list(dict.fromkeys([demand_field, *requested]))
    missing = [field for field in fields if field not in frame]
    if missing:
        raise ValueError(
            "Enrichment field(s) were not found: " + ", ".join(missing) + "."
        )
    if frame.geometry.name in fields:
        raise ValueError("The geometry column cannot be retained as an enrichment field.")
    return fields


def _plain_scalar(value: Any) -> Any:
    if value is None or pd.isna(value):
        return None
    return value.item() if hasattr(value, "item") else value


def _retain_local_enrichment(
    results: dict,
    source: gpd.GeoDataFrame,
    fields: list[str],
) -> list[str]:
    payload = results["whitespace"]["layers"]["whitespace"]
    cells = gpd.GeoDataFrame.from_features(payload["features"], crs=4326)
    enriched = default_registry().get("local_spatial").enrich(
        cells,
        layer=source,
        fields=fields,
    )
    output_names = dict(enriched.attrs.get("enrichment_fields") or {})
    results["whitespace"]["layers"]["whitespace"] = _geojson(enriched)

    if "cell_id" in enriched:
        by_cell = enriched.set_index("cell_id")
        for row in results["whitespace"]["tables"]["top_opportunities"]:
            cell_id = row.get("cell_id")
            if cell_id not in by_cell.index:
                continue
            for output_name in output_names.values():
                row[output_name] = _plain_scalar(by_cell.at[cell_id, output_name])
    retained = list(output_names.values())
    results["whitespace"]["parameters"]["retained_enrichment_fields"] = retained
    return retained


def _collect_enrichment_metadata(
    frame: gpd.GeoDataFrame,
    warnings: list[str],
    provenance: dict[str, Any],
) -> None:
    frame_warnings = frame.attrs.get("enrichment_warnings")
    if isinstance(frame_warnings, list):
        warnings.extend(str(value) for value in frame_warnings if value)
    elif frame.attrs.get("enrichment_warning"):
        warnings.append(str(frame.attrs["enrichment_warning"]))
    frame_provenance = frame.attrs.get("enrichment_provenance")
    if isinstance(frame_provenance, dict):
        accessed_at = datetime.now(timezone.utc).isoformat()
        for provider, details in frame_provenance.items():
            payload = dict(details) if isinstance(details, dict) else {"detail": details}
            payload.setdefault("accessed_at", accessed_at)
            provenance[provider] = payload
    if frame.attrs.get("enrichment_disclaimer"):
        warnings.append(str(frame.attrs["enrichment_disclaimer"]))


def _route_whitespace_opportunities(
    results: dict,
    points: gpd.GeoDataFrame,
    provider,
) -> gpd.GeoDataFrame:
    payload = results["whitespace"]["layers"]["whitespace"]
    cells = gpd.GeoDataFrame.from_features(payload["features"], crs=4326)
    if cells.empty:
        return cells
    ranked = cells.sort_values(
        ["opportunity_score", "nearest_location_km", "cell_id"],
        ascending=[False, False, True],
    ).head(20)
    enriched = provider.enrich(
        ranked,
        reference_points=points,
        reference_id_field="location_id" if "location_id" in points else None,
    )
    fields = [*provider.available_fields, provider.warning_field]
    by_cell = enriched.set_index("cell_id")
    for field in fields:
        values = by_cell[field].to_dict()
        cells[field] = cells["cell_id"].map(values)
    results["whitespace"]["layers"]["whitespace"] = _geojson(cells)
    for row in results["whitespace"]["tables"]["top_opportunities"]:
        cell_id = row.get("cell_id")
        if cell_id not in by_cell.index:
            continue
        for field in fields:
            row[field] = _plain_scalar(by_cell.at[cell_id, field])
    results["whitespace"]["parameters"]["routing_context"] = {
        "provider": provider.name,
        "profile": "driving-car",
        "candidate_cells": len(enriched),
    }
    caveat = (
        "Drive-time context uses the current OpenRouteService/OpenStreetMap road "
        "network and may be unavailable or change as the network is updated."
    )
    results["whitespace"]["caveats"].append(caveat)
    results["caveats"].append(caveat)
    results["methodology"].append(
        "OpenRouteService matrix routing compared the top 20 white-space cell "
        "centroids with existing locations and retained the fastest driving route."
    )
    return enriched


def _synthetic_demand(
    points: gpd.GeoDataFrame,
    area: gpd.GeoDataFrame | None,
) -> gpd.GeoDataFrame:
    if area is not None:
        extent = area.to_crs(4326).geometry.union_all()
        west, south, east, north = extent.bounds
    else:
        west, south, east, north = points.to_crs(4326).total_bounds
        longitude_pad = max((east - west) * 0.15, 0.02)
        latitude_pad = max((north - south) * 0.15, 0.02)
        west, east = west - longitude_pad, east + longitude_pad
        south, north = south - latitude_pad, north + latitude_pad
        extent = box(west, south, east, north)
    x_step = max((east - west) / 6, 0.001)
    y_step = max((north - south) / 6, 0.001)
    polygons = []
    for x_index in range(6):
        for y_index in range(6):
            cell = box(
                west + x_index * x_step,
                south + y_index * y_step,
                west + (x_index + 1) * x_step,
                south + (y_index + 1) * y_step,
            ).intersection(extent)
            if not cell.is_empty and cell.area > 0:
                polygons.append(cell)
    cells = gpd.GeoDataFrame(
        {"synthetic_zone_id": [f"synthetic_{index + 1:03d}" for index in range(len(polygons))]},
        geometry=polygons,
        crs=4326,
    )
    return default_registry().get("synthetic_demo").enrich(
        cells, key_field="synthetic_zone_id"
    )


def _geojson(frame: gpd.GeoDataFrame) -> dict:
    web = frame.to_crs(4326) if frame.crs else frame.set_crs(4326)
    return json.loads(web.to_json(drop_id=True, to_wgs84=True))


def _write_json(path: Path, payload: Any) -> Path:
    path.write_text(
        json.dumps(payload, indent=2, ensure_ascii=False, allow_nan=False),
        encoding="utf-8",
    )
    return path


def _flatten_layers(
    results: dict,
    competitors: gpd.GeoDataFrame | None,
    area: gpd.GeoDataFrame | None,
) -> dict[str, dict]:
    layers: dict[str, dict] = {}
    for section in ("coverage", "clustering", "overlap", "whitespace"):
        layers.update(results[section].get("layers", {}))
    if competitors is not None and not competitors.empty:
        layers["competitors"] = _geojson(competitors)
    if area is not None and not area.empty:
        layers["area_of_interest"] = _geojson(area)
    return layers


def _compact_analysis_sections(results: dict, table_limit: int = 100) -> dict:
    compact: dict[str, dict] = {}
    for section_name in (
        "coverage",
        "clustering",
        "overlap",
        "cannibalization",
        "whitespace",
    ):
        section = results[section_name]
        compact[section_name] = {
            key: value
            for key, value in section.items()
            if key not in {"layers", "tables"}
        }
        compact[section_name]["tables"] = {
            name: rows[:table_limit]
            for name, rows in section.get("tables", {}).items()
        }
    return compact


def _file_name(layer_name: str) -> str:
    return {
        "locations": "locations.geojson",
        "catchments": "catchments.geojson",
        "dissolved_coverage": "dissolved_coverage.geojson",
        "analysis_extent": "analysis_extent.geojson",
        "uncovered_area": "uncovered_area.geojson",
        "cluster_assignments": "clusters.geojson",
        "cluster_extents": "cluster_extents.geojson",
        "overlap": "overlap.geojson",
        "whitespace": "white_space.geojson",
        "competitors": "competitors.geojson",
        "area_of_interest": "area_of_interest.geojson",
    }.get(layer_name, f"{layer_name}.geojson")


def _software_versions() -> dict[str, str]:
    import sklearn
    import shapely

    return {
        "ow_geospatial": __version__,
        "python": platform.python_version(),
        "geopandas": gpd.__version__,
        "pandas": pd.__version__,
        "shapely": shapely.__version__,
        "scikit_learn": sklearn.__version__,
    }


def _execute_analysis(analysis_id: str) -> None:
    with SessionLocal() as session:
        record = session.get(AnalysisRecord, analysis_id)
        if not record:
            return
        dataset = session.get(DatasetRecord, record.dataset_id)
        if not dataset:
            record.status = "failed"
            record.error = "The source dataset is no longer available."
            session.commit()
            return
        parameters = AnalysisParameters.model_validate(record.parameters_json or {})
        output = settings.analysis_dir / record.id
        inputs = dict((record.artifacts_json or {}).get("inputs") or {})
        warnings = list((dataset.quality_report_json or {}).get("warnings", []))
        try:
            _stage(session, record, "Loading cleaned locations", 10)
            points = _points_from_cleaned(Path(dataset.cleaned_path or ""))
            competitors = (
                _read_competitors(Path(inputs["competitor_file"]))
                if inputs.get("competitor_file")
                else None
            )
            area = (
                _read_geojson_layer(
                    Path(inputs["boundary_file"]),
                    "Area of interest",
                    {"Polygon", "MultiPolygon"},
                )
                if inputs.get("boundary_file")
                else None
            )

            _stage(session, record, "Preparing enrichment", 25)
            registry = default_registry()
            demand_layer = None
            demand_field = None
            retained_enrichment_fields: list[str] = []
            service_provenance: dict[str, Any] = {}
            if (
                parameters.enrichment_provider == "local_spatial"
                and inputs.get("enrichment_file")
            ):
                demand_layer = _read_geojson_layer(
                    Path(inputs["enrichment_file"]),
                    "Enrichment layer",
                    {"Point", "Polygon", "MultiPolygon"},
                )
                demand_field = _demand_field(
                    demand_layer, parameters.demand_field
                )
                retained_enrichment_fields = _local_enrichment_fields(
                    demand_layer,
                    parameters.enrichment_fields,
                    demand_field,
                )
            elif parameters.enrichment_provider == "synthetic_demo":
                demand_layer = _synthetic_demand(points, area)
                demand_field = "synthetic_demand_index"
                warnings.append(
                    "Synthetic demonstration demand was used and is unsuitable for real business decisions."
                )
                _collect_enrichment_metadata(
                    demand_layer, warnings, service_provenance
                )
            elif parameters.enrichment_provider == "census_acs":
                census = registry.get("census_acs")
                demand_layer = census.tract_layer(points, area)
                _collect_enrichment_metadata(
                    demand_layer, warnings, service_provenance
                )
                if demand_layer.empty:
                    demand_layer = None
                else:
                    demand_field = "acs_population_density_km2"
                    retained_enrichment_fields = [
                        field
                        for field in census.available_fields
                        if field in demand_layer
                    ]
            elif parameters.enrichment_provider == "local_spatial":
                raise ValueError(
                    "The Local spatial provider requires an enrichment GeoJSON file."
                )

            if "bea_regional" in parameters.optional_services:
                context_layer = demand_layer
                if context_layer is None:
                    census_context = registry.get("census_acs")
                    context_layer = census_context.tract_layer(points, area)
                    _collect_enrichment_metadata(
                        context_layer, warnings, service_provenance
                    )
                if context_layer is None or context_layer.empty:
                    warnings.append(
                        "BEA Regional enrichment was skipped because U.S. county "
                        "geography could not be resolved."
                    )
                else:
                    bea = registry.get("bea_regional")
                    context_layer = bea.enrich(context_layer)
                    _collect_enrichment_metadata(
                        context_layer, warnings, service_provenance
                    )
                    bea_fields = [
                        field for field in bea.available_fields if field in context_layer
                    ]
                    if demand_layer is not None:
                        demand_layer = context_layer
                        retained_enrichment_fields = list(
                            dict.fromkeys(
                                [*retained_enrichment_fields, *bea_fields]
                            )
                        )
                    else:
                        points = registry.get("local_spatial").enrich(
                            points,
                            layer=context_layer,
                            fields=bea_fields,
                        )

            if demand_layer is not None and retained_enrichment_fields:
                points = registry.get("local_spatial").enrich(
                    points,
                    layer=demand_layer,
                    fields=retained_enrichment_fields,
                )

            if "hud_usps" in parameters.optional_services:
                enriched = registry.get("hud_usps").enrich(
                    points, postal_code_field="postal_code"
                )
                _collect_enrichment_metadata(
                    enriched, warnings, service_provenance
                )
                points = enriched

            if "osm_poi" in parameters.optional_services:
                enriched = registry.get("osm_poi").enrich(
                    points, radius_km=parameters.radius_km
                )
                _collect_enrichment_metadata(
                    enriched, warnings, service_provenance
                )
                points = enriched

            weight_field = parameters.weight_field
            if weight_field and weight_field not in points:
                raise ValueError(
                    f"Weight field '{weight_field}' was not found in the cleaned data."
                )

            _stage(session, record, "Running geospatial analyses", 40)
            results = run_analysis(
                points,
                radius_km=parameters.radius_km,
                cluster_distance_km=parameters.cluster_distance_km,
                min_cluster_points=parameters.min_cluster_points,
                grid_size_km=parameters.grid_size_km,
                aoi=area,
                competitors=competitors,
                demand_layer=demand_layer,
                demand_field=demand_field,
                weight_field=weight_field,
                risk_thresholds=parameters.risk_thresholds,
                id_column="location_id" if "location_id" in points else None,
                name_column="location_name" if "location_name" in points else None,
                candidate_ids=parameters.candidate_ids,
                whitespace_weights=parameters.whitespace_weights,
            )
            if demand_layer is not None and retained_enrichment_fields:
                retained_enrichment_fields = _retain_local_enrichment(
                    results,
                    demand_layer,
                    retained_enrichment_fields,
                )
            if "openrouteservice" in parameters.optional_services:
                routed = _route_whitespace_opportunities(
                    results,
                    points,
                    registry.get("openrouteservice"),
                )
                _collect_enrichment_metadata(
                    routed, warnings, service_provenance
                )
            calculation_crs = str(
                results["coverage"]["metadata"].get("calculation_crs", "")
            )
            extent_warning = results["coverage"]["metadata"].get("extent_warning")
            if extent_warning:
                warnings.append(str(extent_warning))

            _stage(session, record, "Writing analytical artifacts", 72)
            output.mkdir(parents=True, exist_ok=True)
            artifacts: list[Path] = []
            layer_paths: dict[str, str] = {}
            layer_payloads = _flatten_layers(results, competitors, area)
            for name, payload in layer_payloads.items():
                path = _write_json(output / _file_name(name), payload)
                layer_paths[name] = str(path)
                artifacts.append(path)

            metrics = {
                name: results[name]["metrics"]
                for name in (
                    "coverage",
                    "clustering",
                    "overlap",
                    "cannibalization",
                    "whitespace",
                )
            }
            metrics_path = _write_json(output / "metrics.json", metrics)
            config_payload = {
                **parameters.model_dump(mode="json"),
                "demand_field_used": demand_field,
                "retained_enrichment_fields": retained_enrichment_fields,
                "service_provenance": service_provenance,
                "competitor_file_supplied": competitors is not None,
                "area_of_interest_supplied": area is not None,
                "actual_whitespace_weights": results["whitespace"]["parameters"][
                    "actual_weights"
                ],
            }
            config_path = _write_json(
                output / "analysis_configuration.json", config_payload
            )
            methodology_path = output / "methodology.txt"
            methodology_path.write_text(
                "\n\n".join(str(item) for item in results["methodology"]) + "\n",
                encoding="utf-8",
            )
            artifacts.extend([metrics_path, config_path, methodology_path])

            table_specs = {
                "cluster_summary.csv": results["clustering"]["tables"]["clusters"],
                "overlap_pairs.csv": results["overlap"]["tables"][
                    "overlap_pairs"
                ],
                "cannibalization_risks.csv": results["cannibalization"]["tables"][
                    "cannibalization_risks"
                ],
                "white_space_opportunities.csv": results["whitespace"]["tables"][
                    "top_opportunities"
                ],
            }
            if parameters.candidate_ids:
                table_specs["candidate_site_risks.csv"] = results[
                    "cannibalization"
                ]["tables"]["candidate_site_risks"]
            for filename, rows in table_specs.items():
                path = output / filename
                pd.DataFrame(rows).to_csv(path, index=False)
                artifacts.append(path)

            cleaned_copy = output / "cleaned_locations.csv"
            shutil.copy2(Path(dataset.cleaned_path or ""), cleaned_copy)
            artifacts.append(cleaned_copy)
            if dataset.rejected_path and Path(dataset.rejected_path).is_file():
                rejected_copy = output / "rejected_records.csv"
                shutil.copy2(Path(dataset.rejected_path), rejected_copy)
                artifacts.append(rejected_copy)

            _stage(session, record, "Generating executive summary", 84)
            map_path = output / "static_map.png"
            save_static_map(
                layer_payloads,
                map_path,
                title="OW GeoSpatial — Analytical Overview",
            )
            artifacts.append(map_path)
            report_paths = write_executive_summary(
                results,
                output,
                dataset.quality_report_json or {},
                title="OW GeoSpatial — Executive Summary",
                map_image="static_map.png",
            )
            artifacts.extend(Path(path) for path in report_paths.values())
            summary = generate_executive_summary(
                results,
                dataset.quality_report_json or {},
                title="OW GeoSpatial — Executive Summary",
                map_image="static_map.png",
            )
            public_summary = {
                key: value
                for key, value in summary.items()
                if key not in {"markdown", "html"}
            }

            completed_at = datetime.now(timezone.utc)
            zip_path = output / f"ow_geospatial_results_{record.id[:8]}.zip"
            manifest = {
                "analysis_id": record.id,
                "dataset_id": dataset.id,
                "dataset_fingerprint": dataset.fingerprint,
                "parameters": config_payload,
                "calculation_crs": calculation_crs,
                "source_crs": "EPSG:4326",
                "random_seed": RANDOM_SEED,
                "created_at": record.created_at.isoformat(),
                "completed_at": completed_at.isoformat(),
                "software_versions": _software_versions(),
                "warnings": list(dict.fromkeys(warnings)),
                "generated_artifacts": sorted(
                    {path.name for path in artifacts}
                    | {
                        "analysis_manifest.json",
                        "results.json",
                    }
                ),
                "download_package": zip_path.name,
            }
            manifest_path = _write_json(
                output / "analysis_manifest.json", manifest
            )
            layer_urls = {
                name: f"{settings.api_prefix}/analyses/{record.id}/layers/{name}"
                for name in layer_paths
            }
            raw_results = {
                **_compact_analysis_sections(results),
                "methodology": results["methodology"],
                "caveats": results["caveats"],
                "executive_summary": public_summary,
                "findings": public_summary["findings"],
                "implications": public_summary["implications"],
                "manifest": manifest,
                "parameters": config_payload,
                "metadata": {
                    "calculation_crs": calculation_crs,
                    "dataset_fingerprint": dataset.fingerprint,
                    "completed_at": completed_at.isoformat(),
                },
            }
            results_payload = {
                "analysis_id": record.id,
                "dataset_id": dataset.id,
                "status": "completed",
                "results": raw_results,
                "metrics": metrics,
                "headline_metrics": public_summary["headline_metrics"],
                "findings": public_summary["findings"],
                "implications": public_summary["implications"],
                "tables": {
                    "cluster_summary": table_specs["cluster_summary.csv"],
                    "highest_overlap_pairs": table_specs["overlap_pairs.csv"][:100],
                    "cannibalization_risks": table_specs[
                        "cannibalization_risks.csv"
                    ][:100],
                    "candidate_site_risks": table_specs[
                        "candidate_site_risks.csv"
                    ][:100]
                    if "candidate_site_risks.csv" in table_specs
                    else [],
                    "white_space_opportunities": table_specs[
                        "white_space_opportunities.csv"
                    ],
                },
                "methodology": results["methodology"],
                "caveats": results["caveats"],
                "parameters": config_payload,
                "metadata": raw_results["metadata"],
                "layers": layer_urls,
                "download_url": (
                    f"{settings.api_prefix}/analyses/{record.id}/download"
                ),
            }
            results_path = _write_json(output / "results.json", results_payload)
            package_files = list(
                dict.fromkeys(artifacts + [manifest_path, results_path])
            )
            _stage(session, record, "Packaging downloads", 94)
            with zipfile.ZipFile(
                zip_path, "w", compression=zipfile.ZIP_DEFLATED
            ) as archive:
                for path in package_files:
                    archive.write(path, arcname=path.name)

            record.status = "completed"
            record.stage = "Completed"
            record.progress = 100
            record.metrics_json = metrics
            record.artifacts_json = {
                "results": str(results_path),
                "download": str(zip_path),
                "layers": layer_paths,
                "files": [str(path) for path in package_files],
            }
            record.warnings_json = list(dict.fromkeys(warnings))
            record.error = None
            record.calculation_crs = calculation_crs
            record.completed_at = completed_at
            session.commit()
        except Exception as exc:
            logger.exception("Analysis %s failed", record.id)
            session.rollback()
            failed = session.get(AnalysisRecord, record.id)
            if failed:
                failed.status = "failed"
                failed.stage = "Failed"
                failed.error = (
                    str(exc)
                    if isinstance(exc, ValueError)
                    else "The analysis could not be completed. Review the inputs and try again."
                )
                failed.completed_at = datetime.now(timezone.utc)
                session.commit()
