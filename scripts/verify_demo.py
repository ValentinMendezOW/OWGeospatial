"""Run the bundled GeoSpatial Capabilities workflow against an isolated in-process API."""

from __future__ import annotations

import argparse
import io
import json
import os
import sys
import tempfile
import time
import zipfile
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
API_DIR = ROOT / "apps" / "api"
SAMPLE_DIR = ROOT / "sample_data"


def _json(response, expected: int, action: str):
    if response.status_code != expected:
        raise RuntimeError(
            f"{action} returned {response.status_code}: {response.text[:500]}"
        )
    return response.json()


def _verify(client, *, public_services: bool = False) -> dict:
    providers = _json(client.get("/api/providers"), 200, "Provider listing")
    names = {provider["name"] for provider in providers["providers"]}
    assert names == {
        "none",
        "synthetic_demo",
        "local_spatial",
        "census_acs",
        "bea_regional",
        "hud_usps",
        "osm_poi",
        "openrouteservice",
    }

    stores = SAMPLE_DIR / "stores_messy.csv"
    uploaded = _json(
        client.post(
            "/api/datasets/upload",
            files={"file": (stores.name, stores.read_bytes(), "text/csv")},
        ),
        201,
        "Dataset upload",
    )
    dataset_id = uploaded["id"]
    mapping = uploaded["mapping"]
    assert mapping["latitude"] and mapping["longitude"]

    _json(
        client.post(
            f"/api/datasets/{dataset_id}/field-mapping",
            json={"mapping": mapping, "selected_sheet": None},
        ),
        200,
        "Field mapping",
    )
    cleaned = _json(
        client.post(
            f"/api/datasets/{dataset_id}/clean",
            json={
                "mapping": mapping,
                "selected_sheet": None,
                "auto_swap_coordinates": True,
            },
        ),
        200,
        "Dataset cleaning",
    )
    quality = cleaned["quality"]
    assert quality["valid_rows"] == 71
    assert quality["rejected_rows"] == 4

    parameters = {
        "radius_km": 3,
        "cluster_distance_km": 1.5,
        "min_cluster_points": 3,
        "grid_size_km": 1,
        "risk_thresholds": [35, 65],
        "weight_field": "weight",
        "enrichment_provider": "census_acs" if public_services else "local_spatial",
        "optional_services": (
            ["bea_regional", "hud_usps", "openrouteservice"]
            if public_services
            else []
        ),
        "demand_field": None if public_services else "demand_index",
        "whitespace_weights": {
            "distance_gap": 0.50,
            "demand_signal": 0.35,
            "competitor_pressure": 0.15,
        },
    }
    files = {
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
    }
    if not public_services:
        files["enrichment_file"] = (
            "synthetic_enrichment.geojson",
            (SAMPLE_DIR / "synthetic_enrichment.geojson").read_bytes(),
            "application/geo+json",
        )
    analysis = _json(
        client.post(
            "/api/analyses",
            data={
                "dataset_id": dataset_id,
                "parameters_json": json.dumps(parameters),
            },
            files=files,
        ),
        202,
        "Analysis creation",
    )
    analysis_id = analysis["analysis_id"]
    deadline = time.monotonic() + 90
    while True:
        job = _json(
            client.get(f"/api/analyses/{analysis_id}"),
            200,
            "Analysis status",
        )
        if job["status"] in {"completed", "failed"}:
            break
        if time.monotonic() >= deadline:
            raise RuntimeError(
                f"Analysis timed out at {job['stage']} ({job['progress']}%)."
            )
        time.sleep(0.1)
    if job["status"] != "completed":
        raise RuntimeError(f"Analysis failed: {job.get('error') or job['stage']}")
    assert job["progress"] == 100

    payload = _json(
        client.get(f"/api/analyses/{analysis_id}/results"),
        200,
        "Analysis results",
    )
    json.dumps(payload, allow_nan=False)
    bundle = payload["results"]
    expected_sections = {
        "coverage",
        "clustering",
        "overlap",
        "cannibalization",
        "whitespace",
    }
    assert expected_sections <= bundle.keys()
    assert payload["metrics"]["coverage"]["location_count"] == 71
    assert payload["metrics"]["coverage"]["unique_coverage_area_km2"] > 0
    assert payload["metrics"]["whitespace"]["grid_cell_count"] > 0
    assert payload["headline_metrics"] and payload["findings"]
    assert payload["tables"]["cluster_summary"]
    assert payload["tables"]["white_space_opportunities"]
    if public_services:
        top = payload["tables"]["white_space_opportunities"][0]
        assert top["acs_population_density_km2"] > 0
        assert top["bea_per_capita_personal_income"] > 0
        assert top["ors_nearest_drive_minutes"] > 0
        assert {
            "census_acs",
            "bea_regional",
            "hud_usps",
            "openrouteservice",
        } <= set(bundle["parameters"]["service_provenance"])

    expected_layers = {
        "locations",
        "catchments",
        "dissolved_coverage",
        "analysis_extent",
        "uncovered_area",
        "cluster_assignments",
        "cluster_extents",
        "overlap",
        "whitespace",
        "competitors",
        "area_of_interest",
    }
    assert expected_layers <= payload["layers"].keys()
    for name, url in payload["layers"].items():
        layer = _json(client.get(url), 200, f"Layer {name}")
        assert layer["type"] == "FeatureCollection"
        assert isinstance(layer["features"], list)

    manifest = bundle["manifest"]
    assert manifest["analysis_id"] == analysis_id
    assert manifest["dataset_fingerprint"] == uploaded["fingerprint"]
    assert manifest["calculation_crs"]
    assert manifest["source_crs"] == "EPSG:4326"
    assert manifest["random_seed"] == 20260727
    assert manifest["software_versions"]["geospatial_capabilities"]

    download = client.get(payload["download_url"])
    if download.status_code != 200:
        raise RuntimeError(
            f"Results download returned {download.status_code}: {download.text[:500]}"
        )
    with zipfile.ZipFile(io.BytesIO(download.content)) as archive:
        members = set(archive.namelist())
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
            "cluster_summary.csv",
            "cannibalization_risks.csv",
            "white_space_opportunities.csv",
        }
        assert required <= members, f"ZIP is missing: {sorted(required - members)}"
        zipped_manifest = json.loads(archive.read("analysis_manifest.json"))
        assert zipped_manifest == manifest
        assert required - {"analysis_manifest.json"} <= set(
            manifest["generated_artifacts"]
        )
        for env_name in (
            "OWGEO_CENSUS_API_KEY",
            "OWGEO_BEA_API_KEY",
            "OWGEO_HUD_USPS_TOKEN",
            "OWGEO_ORS_API_KEY",
        ):
            secret = os.getenv(env_name, "")
            if secret:
                assert secret not in json.dumps(payload)
                assert secret.encode() not in download.content

    return {
        "quality": quality,
        "metrics": payload["metrics"],
        "layer_count": len(payload["layers"]),
        "zip_file_count": len(members),
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--public",
        action="store_true",
        help="Exercise configured Census, BEA, HUD-USPS, and OpenRouteService connectors.",
    )
    args = parser.parse_args()
    try:
        with tempfile.TemporaryDirectory(prefix="geospatial-demo-") as temporary:
            data_dir = Path(temporary)
            os.environ["OWGEO_DATA_DIR"] = str(data_dir)
            os.environ["OWGEO_DATABASE_URL"] = (
                f"sqlite:///{(data_dir / 'metadata.db').as_posix()}"
            )
            sys.path.insert(0, str(API_DIR))
            from fastapi.testclient import TestClient

            from app.main import app

            with TestClient(app) as client:
                result = _verify(client, public_services=args.public)
        quality = result["quality"]
        metrics = result["metrics"]
        print(
            f"GeoSpatial Capabilities {'public-data ' if args.public else ''}demo verified: "
            f"{quality['valid_rows']} valid / {quality['rejected_rows']} rejected; "
            f"{metrics['clustering']['cluster_count']} clusters; "
            f"{metrics['overlap']['overlapping_pair_count']} overlap pairs; "
            f"{result['layer_count']} layers; {result['zip_file_count']} ZIP files."
        )
        return 0
    except Exception as exc:
        print(f"GeoSpatial Capabilities demo verification failed: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
