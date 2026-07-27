import math

import geopandas as gpd
from shapely.geometry import Point, box

from app.analysis import (
    analyze_coverage,
    analyze_overlap,
    analyze_whitespace,
    cluster_locations,
    redistribute_weights,
    score_cannibalization,
    select_projected_crs,
)
from app.analysis.engine import _candidate_comparison_pairs


def locations(coordinates=None):
    coordinates = coordinates or [
        (-99.1300, 19.4300),
        (-99.1290, 19.4302),
        (-99.1000, 19.4500),
        (-99.0990, 19.4502),
        (-99.0000, 19.5200),
    ]
    return gpd.GeoDataFrame(
        {
            "location_id": [f"L{index + 1}" for index in range(len(coordinates))],
            "location_name": [f"Location {index + 1}" for index in range(len(coordinates))],
            "weight": [100 + index * 10 for index in range(len(coordinates))],
        },
        geometry=[Point(longitude, latitude) for longitude, latitude in coordinates],
        crs=4326,
    )


def test_projected_crs_and_extent_warning():
    local = select_projected_crs(locations())
    assert "32614" in local["calculation_crs"]
    assert local["extent_warning"] is None

    broad = locations([(-120, 30), (-70, 45)])
    warning = select_projected_crs(broad)
    assert warning["extent_diagonal_km"] > 250
    assert "unusually broad" in warning["extent_warning"]

    broad_area = gpd.GeoDataFrame(
        geometry=[box(-120, 10, -70, 50)],
        crs=4326,
    )
    area_warning = select_projected_crs(locations(), area=broad_area)
    assert area_warning["extent_diagonal_km"] > 250
    assert "unusually broad" in area_warning["extent_warning"]


def test_coverage_reports_unique_redundancy_and_aoi_uncovered_area():
    points = locations([(-99.13, 19.43), (-99.129, 19.43)])
    aoi = gpd.GeoDataFrame(
        geometry=[box(-99.15, 19.41, -99.11, 19.45)], crs=4326
    )
    result = analyze_coverage(points, radius_km=0.75, aoi=aoi)
    metrics = result["metrics"]

    assert metrics["location_count"] == 2
    assert metrics["unique_coverage_area_km2"] < metrics[
        "total_individual_catchment_area_km2"
    ]
    # Two nearly coincident catchments approach 50% redundancy because unique
    # coverage is compared with the sum of both individual areas.
    assert metrics["redundancy_pct"] > 40
    assert 0 < metrics["area_covered_pct"] < 100
    assert metrics["uncovered_area_within_aoi_km2"] > 0
    assert result["metadata"]["extent_source"] == "user_supplied_area_of_interest"
    assert len(result["layers"]["catchments"]["features"]) == 2


def test_dbscan_haversine_returns_two_clusters_and_outlier():
    result = cluster_locations(
        locations(), distance_km=0.25, min_points=2, weight_column="weight"
    )
    assignments = result["layers"]["cluster_assignments"]["features"]

    assert result["metrics"]["cluster_count"] == 2
    assert result["metrics"]["outlier_count"] == 1
    assert sorted(row["location_count"] for row in result["tables"]["clusters"]) == [2, 2]
    assert {feature["properties"]["cluster_id"] for feature in assignments} == {-1, 0, 1}
    assert all(
        row["average_weight"] is not None for row in result["tables"]["clusters"]
    )


def test_overlap_uses_candidate_pruning_and_exact_intersection():
    points = locations(
        [(-99.1300, 19.4300), (-99.1290, 19.4300), (-99.0000, 19.5200)]
    )
    result = analyze_overlap(points, radius_km=0.5, weight_column="weight")
    row = result["tables"]["overlap_pairs"][0]

    assert result["metrics"]["candidate_pairs_examined"] == 1
    assert result["metrics"]["overlapping_pair_count"] == 1
    assert 0 < row["distance_km"] < 0.2
    assert 0 < row["overlap_ratio"] <= 1
    assert row["overlap_pct_smaller"] > 80
    assert row["location_a_weight"] == 100
    assert len(result["layers"]["overlap"]["features"]) == 1


def test_cannibalization_formula_categories_and_candidate_rollup():
    pairs = [
        {
            "location_a_id": "candidate",
            "location_b_id": "existing",
            "distance_km": 1.0,
            "overlap_ratio": 0.5,
        }
    ]
    result = score_cannibalization(
        pairs, 2, candidate_ids=["candidate"], medium_threshold=35, high_threshold=65
    )
    row = result["tables"]["cannibalization_risks"][0]
    expected = 100 * (0.70 * 0.5 + 0.30 * math.exp(-0.5))

    assert row["cannibalization_score"] == round(expected, 6)
    assert row["risk_category"] == "Medium"
    assert result["tables"]["candidate_site_risks"][0]["maximum_risk_score"] == round(
        expected, 6
    )
    assert "not a sales forecast" in result["caveats"][0]


def test_candidate_rollup_excludes_candidate_to_candidate_pairs():
    pairs = [
        {
            "location_a_id": "candidate_a",
            "location_b_id": "candidate_b",
            "distance_km": 0.1,
            "overlap_ratio": 0.95,
        },
        {
            "location_a_id": "candidate_a",
            "location_b_id": "existing",
            "distance_km": 1.0,
            "overlap_ratio": 0.2,
        },
        {
            "location_a_id": "existing",
            "location_b_id": "candidate_b",
            "distance_km": 1.5,
            "overlap_ratio": 0.1,
        },
    ]

    result = score_cannibalization(
        pairs, 2, candidate_ids=["candidate_a", "candidate_b"]
    )
    summaries = {
        row["candidate_id"]: row
        for row in result["tables"]["candidate_site_risks"]
    }

    assert summaries["candidate_a"]["comparison_count"] == 1
    assert summaries["candidate_b"]["comparison_count"] == 1
    assert summaries["candidate_a"]["maximum_risk_score"] < 50
    assert summaries["candidate_b"]["maximum_risk_score"] < 50


def test_candidate_comparisons_cover_every_existing_location():
    points = locations(
        [
            (-99.130, 19.430),
            (-99.129, 19.431),
            (-99.100, 19.450),
            (-98.900, 19.600),
        ]
    )

    pairs = _candidate_comparison_pairs(
        points,
        2,
        ["L1", "L2"],
        id_column="location_id",
    )
    result = score_cannibalization(
        pairs,
        2,
        candidate_ids=["L1", "L2"],
    )
    summaries = {
        row["candidate_id"]: row
        for row in result["tables"]["candidate_site_risks"]
    }

    assert len(pairs) == 4
    assert summaries["L1"]["comparison_count"] == 2
    assert summaries["L2"]["comparison_count"] == 2


def test_whitespace_weight_redistribution_and_structural_scoring():
    actual = redistribute_weights(
        demand_available=False, competitor_available=True
    )
    assert actual["distance_gap"] == round(0.50 / 0.65, 8)
    assert actual["demand_signal"] == 0
    assert actual["competitor_pressure"] == round(0.15 / 0.65, 8)

    points = locations([(-99.13, 19.43), (-99.12, 19.43)])
    result = analyze_whitespace(
        points, grid_size_km=0.5, analysis_radius_km=0.75, top_n=5
    )
    top = result["tables"]["top_opportunities"]

    assert result["metrics"]["score_label"] == "structural coverage-gap score"
    assert result["parameters"]["actual_weights"] == {
        "distance_gap": 1.0,
        "demand_signal": 0.0,
        "competitor_pressure": 0.0,
    }
    assert len(top) == 5
    assert [row["opportunity_score"] for row in top] == sorted(
        [row["opportunity_score"] for row in top], reverse=True
    )
    assert all("nearest existing location" in row["explanation"] for row in top)
    assert "generated_buffered_convex_hull" == result["metadata"]["extent_source"]


def test_whitespace_accepts_point_demand_enrichment():
    points = locations([(-99.13, 19.43), (-99.12, 19.43)])
    demand = gpd.GeoDataFrame(
        {"demand": [80, 30]},
        geometry=[Point(-99.13, 19.43), Point(-99.12, 19.43)],
        crs=4326,
    )

    result = analyze_whitespace(
        points,
        grid_size_km=0.5,
        analysis_radius_km=0.75,
        demand_layer=demand,
        demand_field="demand",
        top_n=5,
    )

    assert result["metrics"]["score_label"] == "white-space opportunity score"
    assert result["parameters"]["actual_weights"]["demand_signal"] > 0
    assert any(
        feature["properties"]["demand_value"] > 0
        for feature in result["layers"]["whitespace"]["features"]
    )
