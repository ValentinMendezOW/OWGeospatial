import io
import json
import zipfile
from pathlib import Path

import geopandas as gpd
import pandas as pd
import pytest
from shapely.geometry import box


PROJECT_ROOT = Path(__file__).resolve().parents[3]
SAMPLE_DIR = PROJECT_ROOT / "sample_data"


def test_upload_clean_analyze_and_download_workflow(tmp_path, monkeypatch):
    monkeypatch.setenv("OWGEO_DATA_DIR", str(tmp_path / "runtime"))
    monkeypatch.setenv(
        "OWGEO_DATABASE_URL",
        f"sqlite:///{(tmp_path / 'runtime' / 'metadata.db').as_posix()}",
    )

    from fastapi.testclient import TestClient

    from app.config import settings
    from app.main import app

    monkeypatch.setattr(settings, "proxy_token", "")
    with TestClient(app) as client:
        health = client.get("/api/health")
        assert health.status_code == 200
        assert health.json()["database"] == "ok"
        assert health.json()["max_upload_mb"] == 50
        with monkeypatch.context() as proxy_settings:
            proxy_settings.setattr(settings, "proxy_token", "render-proxy-token")
            assert client.get("/api/health").status_code == 200
            assert client.get("/api/providers").status_code == 401
            assert (
                client.get(
                    "/api/providers",
                    headers={"x-owgeo-proxy-token": "render-proxy-token"},
                ).status_code
                == 200
            )
        assert len(client.get("/api/providers").json()["providers"]) == 8

        with (SAMPLE_DIR / "stores_messy.csv").open("rb") as stream:
            upload = client.post(
                "/api/datasets/upload",
                files={"file": ("stores_messy.csv", stream, "text/csv")},
            )
        assert upload.status_code == 201, upload.text
        dataset = upload.json()
        dataset_id = dataset["id"]
        assert dataset["row_count"] == 76
        assert dataset["mapping"]["latitude"]
        assert dataset["mapping"]["longitude"]

        preview = client.get(f"/api/datasets/{dataset_id}/preview")
        assert preview.status_code == 200
        assert preview.json()["detections"]

        mapping = client.post(
            f"/api/datasets/{dataset_id}/field-mapping",
            json={"mapping": dataset["mapping"]},
        )
        assert mapping.status_code == 200, mapping.text

        clean = client.post(
            f"/api/datasets/{dataset_id}/clean",
            json={
                "mapping": mapping.json()["mapping"],
                "auto_swap_coordinates": True,
            },
        )
        assert clean.status_code == 200, clean.text
        quality = clean.json()["quality"]
        assert (quality["valid_rows"], quality["rejected_rows"]) == (71, 4)
        assert client.get(clean.json()["artifacts"]["cleaned_csv"]).status_code == 200
        assert client.get(clean.json()["artifacts"]["rejected_csv"]).status_code == 200

        mismatched_enrichment = client.post(
            "/api/analyses",
            data={
                "dataset_id": dataset_id,
                "parameters_json": json.dumps({"enrichment_provider": "none"}),
            },
            files={
                "enrichment_file": (
                    "synthetic_enrichment.geojson",
                    (SAMPLE_DIR / "synthetic_enrichment.geojson").read_bytes(),
                    "application/geo+json",
                )
            },
        )
        assert mismatched_enrichment.status_code == 422
        assert "Local spatial" in mismatched_enrichment.json()["detail"]

        parameters = {
            "radius_km": 3,
            "cluster_distance_km": 1.5,
            "min_cluster_points": 3,
            "grid_size_km": 1,
            "risk_thresholds": [35, 65],
            "weight_field": "annual_demand_index",
            "enrichment_provider": "local_spatial",
            "demand_field": "demand_index",
            "enrichment_fields": ["population", "income_index"],
            "candidate_ids": ["US-001"],
            "whitespace_weights": {
                "distance_gap": 0.5,
                "demand_signal": 0.35,
                "competitor_pressure": 0.15,
            },
        }
        supporting_files = {
            "competitor_file": (
                "competitors.csv",
                (SAMPLE_DIR / "competitors.csv").read_bytes(),
                "text/csv",
            ),
            "boundary_file": (
                "market_boundary.geojson",
                (SAMPLE_DIR / "market_boundary.geojson").read_bytes(),
                "application/geo+json",
            ),
            "enrichment_file": (
                "synthetic_enrichment.geojson",
                (SAMPLE_DIR / "synthetic_enrichment.geojson").read_bytes(),
                "application/geo+json",
            ),
        }
        created = client.post(
            "/api/analyses",
            data={
                "dataset_id": dataset_id,
                "parameters_json": json.dumps(parameters),
            },
            files=supporting_files,
        )
        assert created.status_code == 202, created.text
        analysis_id = created.json()["analysis_id"]

        status = client.get(f"/api/analyses/{analysis_id}")
        assert status.status_code == 200
        assert status.json()["status"] == "completed", status.text
        assert status.json()["progress"] == 100

        result_response = client.get(f"/api/analyses/{analysis_id}/results")
        assert result_response.status_code == 200, result_response.text
        result = result_response.json()
        assert set(result["metrics"]) == {
            "coverage",
            "clustering",
            "overlap",
            "cannibalization",
            "whitespace",
        }
        assert result["metrics"]["coverage"]["location_count"] == 71
        assert result["tables"]["candidate_site_risks"]
        assert result["parameters"]["actual_whitespace_weights"] == {
            "distance_gap": 0.5,
            "demand_signal": 0.35,
            "competitor_pressure": 0.15,
        }
        assert result["parameters"]["retained_enrichment_fields"] == [
            "demand_index",
            "population",
            "income_index",
        ]
        assert "population" in result["tables"]["white_space_opportunities"][0]
        assert len(result_response.content) < 1_500_000
        for section in result["results"].values():
            if isinstance(section, dict) and "metrics" in section:
                assert "layers" not in section

        assert len(result["layers"]) == 11
        for layer_name, layer_url in result["layers"].items():
            layer = client.get(layer_url)
            assert layer.status_code == 200, layer_url
            assert layer.json()["type"] == "FeatureCollection"
            if layer_name == "whitespace":
                properties = layer.json()["features"][0]["properties"]
                assert {"demand_index", "population", "income_index"} <= set(
                    properties
                )

        archive_response = client.get(result["download_url"])
        assert archive_response.status_code == 200
        with zipfile.ZipFile(io.BytesIO(archive_response.content)) as archive:
            names = set(archive.namelist())
            required = {
                "cleaned_locations.csv",
                "rejected_records.csv",
                "locations.geojson",
                "catchments.geojson",
                "clusters.geojson",
                "overlap.geojson",
                "white_space.geojson",
                "metrics.json",
                "analysis_configuration.json",
                "methodology.txt",
                "executive_summary.md",
                "executive_summary.html",
                "static_map.png",
                "analysis_manifest.json",
                "results.json",
            }
            assert required <= names
            manifest = json.loads(archive.read("analysis_manifest.json"))
            assert set(manifest["generated_artifacts"]) <= names
            assert manifest["download_package"].endswith(".zip")
            assert manifest["download_package"] not in names
            assert manifest["dataset_fingerprint"] == dataset["fingerprint"]


class _FakeRegistry:
    def __init__(self, **providers):
        self.providers = providers

    def get(self, name):
        return self.providers[name]


def _set_provenance(frame, provider, **details):
    frame.attrs["enrichment_provenance"] = {provider: details}
    return frame


class _FakeCensus:
    name = "census_acs"
    available_fields = (
        "census_tract_geoid",
        "acs_population",
        "acs_population_density_km2",
    )

    def __init__(self, secret):
        self.api_key = secret

    def tract_layer(self, points, area):
        west, south, east, north = points.to_crs(4326).total_bounds
        layer = gpd.GeoDataFrame(
            {
                "STATE": ["06"],
                "COUNTY": ["037"],
                "census_tract_geoid": ["06037101100"],
                "acs_population": [42_000.0],
                "acs_population_density_km2": [3_200.0],
            },
            geometry=[box(west - 0.2, south - 0.2, east + 0.2, north + 0.2)],
            crs=4326,
        )
        return _set_provenance(
            layer,
            self.name,
            source="U.S. Census Bureau",
            vintage="2024 ACS 5-year",
        )


class _FakeBEA:
    name = "bea_regional"
    available_fields = (
        "bea_geofips",
        "bea_per_capita_personal_income",
        "bea_year",
    )

    def __init__(self, secret):
        self.api_key = secret

    def enrich(self, data):
        result = data.copy()
        result["bea_geofips"] = "06037"
        result["bea_per_capita_personal_income"] = 81_500.0
        result["bea_year"] = "2024"
        return _set_provenance(
            result,
            self.name,
            source="U.S. Bureau of Economic Analysis",
            vintage="2024",
        )


class _FakeHUD:
    name = "hud_usps"

    def __init__(self, secret):
        self.token = secret

    def enrich(self, data, **kwargs):
        result = data.copy()
        result["hud_primary_tract"] = "06037101100"
        result["hud_primary_tract_ratio"] = 0.82
        return _set_provenance(
            result,
            self.name,
            source="HUD User",
            vintage="2025 Q4",
        )


class _FakeORS:
    name = "openrouteservice"
    available_fields = (
        "ors_nearest_drive_minutes",
        "ors_nearest_drive_km",
        "ors_nearest_reference_id",
    )
    warning_field = "ors_warning"

    def __init__(self, secret):
        self.api_key = secret

    def enrich(self, data, **kwargs):
        result = data.copy()
        result["ors_nearest_drive_minutes"] = 7.5
        result["ors_nearest_drive_km"] = 4.2
        result["ors_nearest_reference_id"] = "US-01"
        result[self.warning_field] = None
        return _set_provenance(
            result,
            self.name,
            source="openrouteservice / OpenStreetMap contributors",
            profile="driving-car",
        )


class _FailSoftHUD:
    name = "hud_usps"

    def enrich(self, data, **kwargs):
        result = data.copy()
        result["hud_primary_tract"] = None
        result.attrs["enrichment_warnings"] = [
            "HUD-USPS test service was unavailable; structural analysis continued."
        ]
        return result


@pytest.fixture
def offline_analysis_runner(tmp_path, monkeypatch):
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker

    from app.database import Base
    from app.models import AnalysisRecord, DatasetRecord
    from app.routers import analyses

    engine = create_engine(
        f"sqlite:///{(tmp_path / 'metadata.db').as_posix()}",
        connect_args={"check_same_thread": False},
    )
    sessions = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    Base.metadata.create_all(engine)
    analysis_dir = tmp_path / "analyses"
    analysis_dir.mkdir()
    monkeypatch.setattr(analyses, "SessionLocal", sessions)
    monkeypatch.setattr(analyses.settings, "analysis_dir", analysis_dir)

    def save_map(_, output, **kwargs):
        Path(output).write_bytes(b"offline-test-map")
        return str(output)

    def write_summary(_, output, *args, **kwargs):
        markdown = Path(output) / "executive_summary.md"
        html = Path(output) / "executive_summary.html"
        markdown.write_text("# Offline orchestration test\n", encoding="utf-8")
        html.write_text("<h1>Offline orchestration test</h1>", encoding="utf-8")
        return {"markdown": str(markdown), "html": str(html)}

    def summary(*args, **kwargs):
        return {
            "headline_metrics": {},
            "findings": ["Structural analysis completed."],
            "implications": ["Review public-service context."],
        }

    monkeypatch.setattr(analyses, "save_static_map", save_map)
    monkeypatch.setattr(analyses, "write_executive_summary", write_summary)
    monkeypatch.setattr(analyses, "generate_executive_summary", summary)

    cleaned = tmp_path / "cleaned.csv"
    frame = pd.DataFrame(
        {
            "location_id": ["US-01", "US-02", "US-03", "US-04"],
            "location_name": ["Central", "North", "East", "South"],
            "postal_code": ["90012", "90026", "90022", "90011"],
            "latitude": [34.0522, 34.0782, 34.0239, 34.0079],
            "longitude": [-118.2437, -118.2606, -118.1720, -118.2587],
        }
    )
    frame.to_csv(cleaned, index=False)
    dataset = DatasetRecord(
        id="offline-dataset",
        original_filename="offline.csv",
        upload_path=str(cleaned),
        file_extension=".csv",
        content_type="text/csv",
        size_bytes=cleaned.stat().st_size,
        fingerprint="f" * 64,
        row_count=len(frame),
        column_count=len(frame.columns),
        columns_json=list(frame.columns),
        field_mapping_json={
            "location_id": "location_id",
            "location_name": "location_name",
            "postal_code": "postal_code",
            "latitude": "latitude",
            "longitude": "longitude",
        },
        quality_report_json={
            "valid_rows": len(frame),
            "rejected_rows": 0,
            "warnings": [],
        },
        cleaned_path=str(cleaned),
    )
    with sessions() as session:
        session.add(dataset)
        session.commit()

    run_count = 0

    def run(parameters, registry):
        nonlocal run_count
        run_count += 1
        analysis_id = f"offline-analysis-{run_count}"
        monkeypatch.setattr(analyses, "default_registry", lambda: registry)
        with sessions() as session:
            session.add(
                AnalysisRecord(
                    id=analysis_id,
                    dataset_id=dataset.id,
                    status="pending",
                    stage="Queued",
                    progress=0,
                    parameters_json=parameters,
                    artifacts_json={"inputs": {}},
                    warnings_json=[],
                )
            )
            session.commit()

        analyses._execute_analysis(analysis_id)

        with sessions() as session:
            record = session.get(AnalysisRecord, analysis_id)
            state = {
                "status": record.status,
                "error": record.error,
                "warnings": record.warnings_json,
                "artifacts": record.artifacts_json,
            }
        results_path = Path(state["artifacts"].get("results", ""))
        results = (
            json.loads(results_path.read_text(encoding="utf-8"))
            if results_path.is_file()
            else None
        )
        return state, results

    yield run
    engine.dispose()


def test_analysis_parameters_accept_and_deduplicate_optional_services():
    from app.routers.analyses import AnalysisParameters

    parameters = AnalysisParameters(
        optional_services=["hud_usps", "bea_regional", "hud_usps"]
    )

    assert parameters.optional_services == ["hud_usps", "bea_regional"]
    assert AnalysisParameters().optional_services == []


def test_public_services_reach_completed_results_without_secret_leakage(
    offline_analysis_runner,
):
    from app.enrichment import LocalSpatialProvider

    secret = "never-serialize-this-provider-secret"
    registry = _FakeRegistry(
        census_acs=_FakeCensus(secret),
        bea_regional=_FakeBEA(secret),
        hud_usps=_FakeHUD(secret),
        openrouteservice=_FakeORS(secret),
        local_spatial=LocalSpatialProvider(),
    )
    state, result = offline_analysis_runner(
        {
            "radius_km": 2,
            "cluster_distance_km": 5,
            "min_cluster_points": 2,
            "grid_size_km": 2,
            "enrichment_provider": "census_acs",
            "optional_services": [
                "bea_regional",
                "hud_usps",
                "openrouteservice",
            ],
        },
        registry,
    )

    assert state["status"] == "completed", state["error"]
    provenance = result["parameters"]["service_provenance"]
    assert set(provenance) == {
        "census_acs",
        "bea_regional",
        "hud_usps",
        "openrouteservice",
    }
    assert result["parameters"]["demand_field_used"] == "acs_population_density_km2"
    assert {
        "acs_population_density_km2",
        "bea_per_capita_personal_income",
    } <= set(result["parameters"]["retained_enrichment_fields"])
    route_context = result["results"]["whitespace"]["parameters"]["routing_context"]
    assert route_context["provider"] == "openrouteservice"
    opportunity = result["tables"]["white_space_opportunities"][0]
    assert opportunity["ors_nearest_drive_minutes"] == 7.5
    assert opportunity["ors_nearest_reference_id"] == "US-01"

    locations = json.loads(
        Path(state["artifacts"]["layers"]["locations"]).read_text(encoding="utf-8")
    )
    assert locations["features"][0]["properties"]["hud_primary_tract"] == "06037101100"
    assert secret not in json.dumps(result)


def test_fail_soft_public_service_preserves_structural_analysis_with_warning(
    offline_analysis_runner,
):
    state, result = offline_analysis_runner(
        {
            "radius_km": 2,
            "cluster_distance_km": 5,
            "min_cluster_points": 2,
            "grid_size_km": 2,
            "enrichment_provider": "none",
            "optional_services": ["hud_usps"],
        },
        _FakeRegistry(hud_usps=_FailSoftHUD()),
    )

    warning = "HUD-USPS test service was unavailable; structural analysis continued."
    assert state["status"] == "completed", state["error"]
    assert warning in state["warnings"]
    assert warning in result["results"]["manifest"]["warnings"]
    assert set(result["metrics"]) == {
        "coverage",
        "clustering",
        "overlap",
        "cannibalization",
        "whitespace",
    }
