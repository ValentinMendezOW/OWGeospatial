import json
from pathlib import Path

import geopandas as gpd
from shapely.geometry import Point, box

from app.enrichment import (
    LocalSpatialProvider,
    OpenStreetMapPOIProvider,
    SyntheticDemonstrationProvider,
    default_registry,
)
from app.reporting import (
    generate_executive_summary,
    save_static_map,
    write_executive_summary,
)
from app.reporting.maps import _layer_order


def point_frame():
    return gpd.GeoDataFrame(
        {"location_id": ["A", "B"]},
        geometry=[Point(-99.13, 19.43), Point(-99.10, 19.45)],
        crs=4326,
    )


def analysis_results():
    return {
        "coverage": {
            "metrics": {
                "location_count": 10,
                "unique_coverage_area_km2": 42.5,
                "redundancy_pct": 45.0,
            },
            "methodology": "Coverage used projected radius buffers.",
            "caveats": ["Coverage is a radius screen."],
        },
        "clustering": {
            "metrics": {"cluster_count": 2, "outlier_pct": 10.0},
            "methodology": "Clustering used haversine DBSCAN.",
            "caveats": [],
        },
        "overlap": {
            "metrics": {"overlapping_pair_count": 4, "highest_overlap_pct": 72.0},
            "methodology": "Overlap used exact indexed intersections.",
            "caveats": [],
        },
        "cannibalization": {
            "metrics": {"high_risk_pair_count": 2},
            "methodology": "Risk used the directional proxy formula.",
            "caveats": ["Cannibalization is not a sales forecast."],
        },
        "whitespace": {
            "metrics": {
                "top_score": 84.0,
                "top_cells_outside_coverage": 3,
                "score_label": "structural coverage-gap score",
            },
            "methodology": "White-space components were normalized.",
            "caveats": [],
        },
    }


def test_provider_registry_and_deterministic_synthetic_enrichment():
    registry = default_registry()
    names = {provider["name"] for provider in registry.list()}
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
    assert OpenStreetMapPOIProvider(enabled=False).health()["status"] == "disabled"

    provider = SyntheticDemonstrationProvider()
    first = provider.enrich(point_frame(), key_field="location_id")
    second = provider.enrich(point_frame(), key_field="location_id")
    assert first["synthetic_demand_index"].tolist() == second[
        "synthetic_demand_index"
    ].tolist()
    assert first["synthetic_population"].between(1_000, 20_000).all()
    assert first["enrichment_is_synthetic"].all()
    assert "do not use" in first.attrs["enrichment_disclaimer"]


def test_local_spatial_enrichment_retains_selected_fields():
    layer = gpd.GeoDataFrame(
        {"demand": [80, 20], "market": ["Core", "Outer"]},
        geometry=[
            box(-99.14, 19.42, -99.12, 19.44),
            box(-99.11, 19.44, -99.09, 19.46),
        ],
        crs=4326,
    )
    enriched = LocalSpatialProvider().enrich(
        point_frame(), layer=layer, fields=["demand", "market"]
    )
    assert enriched["demand"].tolist() == [80.0, 20.0]
    assert enriched["market"].tolist() == ["Core", "Outer"]
    assert enriched.geometry.equals(point_frame().geometry)


def test_disabled_osm_provider_fails_gracefully_without_network():
    result = OpenStreetMapPOIProvider(enabled=False).enrich(point_frame())
    assert result["osm_poi_count"].isna().all()
    assert "Enable OpenStreetMap enrichment" in result.attrs["enrichment_warning"]


def test_enabled_osm_provider_uses_mocked_request_and_local_cache(
    tmp_path, monkeypatch
):
    calls = []
    payload = {
        "elements": [
            {
                "type": "node",
                "id": 1,
                "lat": 19.43,
                "lon": -99.13,
                "tags": {"amenity": "cafe"},
            },
            {
                "type": "node",
                "id": 2,
                "lat": 19.45,
                "lon": -99.10,
                "tags": {"amenity": "bank"},
            },
        ]
    }

    class MockResponse:
        def __enter__(self):
            return self

        def __exit__(self, *_):
            return False

        def read(self):
            return json.dumps(payload).encode()

    def urlopen(request, timeout):
        calls.append((request.full_url, request.data, timeout))
        return MockResponse()

    monkeypatch.setattr("urllib.request.urlopen", urlopen)
    provider = OpenStreetMapPOIProvider(
        enabled=True,
        endpoint="https://overpass.test/api",
        timeout_seconds=2,
        cache_directory=tmp_path,
        throttle_seconds=0,
    )

    first = provider.enrich(point_frame(), radius_km=0.25)
    second = provider.enrich(point_frame(), radius_km=0.25)

    assert first["osm_poi_count"].tolist() == [1, 1]
    assert second["osm_poi_count"].tolist() == [1, 1]
    assert len(calls) == 1
    assert calls[0][0] == "https://overpass.test/api"
    assert b"amenity" in calls[0][1]
    assert calls[0][2] == 2
    assert len(list(tmp_path.glob("*.json"))) == 1


def test_rule_based_summary_contains_calculated_findings_and_writes_files(tmp_path):
    report = generate_executive_summary(
        analysis_results(), {"valid_rows": 10, "rejected_rows": 2}
    )
    assert "45.0%" in report["findings"][0]
    assert "2 pair(s)" in report["findings"][3]
    assert "structural gaps" in " ".join(report["implications"])
    assert "sales forecast" in report["html"]

    paths = write_executive_summary(
        analysis_results(), tmp_path, {"valid_rows": 10, "rejected_rows": 2}
    )
    assert Path(paths["markdown"]).name == "executive_summary.md"
    assert Path(paths["html"]).name == "executive_summary.html"
    assert Path(paths["markdown"]).read_text(encoding="utf-8").startswith(
        "# GeoSpatial Capabilities"
    )


def test_static_map_helper_renders_available_layers(tmp_path):
    output = tmp_path / "static_map.png"
    boundary = gpd.GeoDataFrame(
        geometry=[box(-99.16, 19.41, -99.08, 19.47)],
        crs=4326,
    )
    uncovered = gpd.GeoDataFrame(
        geometry=[box(-99.15, 19.42, -99.12, 19.46)],
        crs=4326,
    )
    result = save_static_map(
        {
            "area_of_interest": boundary,
            "uncovered_area": uncovered,
            "locations": point_frame(),
        },
        output,
    )
    assert result == str(output)
    assert output.stat().st_size > 1_000
    assert _layer_order("area_of_interest") < _layer_order("locations")
    assert _layer_order("uncovered_area") < _layer_order("locations")
