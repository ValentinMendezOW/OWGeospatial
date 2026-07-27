"""One-call orchestration for the independent analytical modules."""

from __future__ import annotations

import math

import geopandas as gpd
import pandas as pd

from ._geo import EARTH_RADIUS_KM, as_points, identity_values
from .cannibalization import score_cannibalization
from .clustering import cluster_locations
from .coverage import analyze_coverage
from .overlap import analyze_overlap
from .whitespace import analyze_whitespace


def run_analysis(
    points: gpd.GeoDataFrame | pd.DataFrame,
    *,
    radius_km: float = 3,
    cluster_distance_km: float = 1.5,
    min_cluster_points: int = 3,
    grid_size_km: float = 1,
    aoi: object | None = None,
    competitors: gpd.GeoDataFrame | pd.DataFrame | None = None,
    demand_layer: gpd.GeoDataFrame | None = None,
    demand_field: str | None = None,
    weight_field: str | None = None,
    risk_thresholds: tuple[float, float] = (35, 65),
    id_column: str | None = None,
    name_column: str | None = None,
    candidate_ids: list[str] | None = None,
    whitespace_weights: dict[str, float] | None = None,
) -> dict:
    """Run every core MVP analysis and return a serializable result bundle."""
    coverage = analyze_coverage(
        points,
        radius_km,
        aoi,
        id_column=id_column,
        name_column=name_column,
    )
    clustering = cluster_locations(
        points,
        cluster_distance_km,
        min_cluster_points,
        id_column=id_column,
        name_column=name_column,
        weight_column=weight_field,
    )
    overlap = analyze_overlap(
        points,
        radius_km,
        id_column=id_column,
        name_column=name_column,
        weight_column=weight_field,
    )
    cannibalization = score_cannibalization(
        overlap,
        radius_km,
        medium_threshold=risk_thresholds[0],
        high_threshold=risk_thresholds[1],
        candidate_ids=candidate_ids,
    )
    if candidate_ids:
        candidate_screen = score_cannibalization(
            _candidate_comparison_pairs(
                points,
                radius_km,
                candidate_ids,
                id_column=id_column,
            ),
            radius_km,
            medium_threshold=risk_thresholds[0],
            high_threshold=risk_thresholds[1],
            candidate_ids=candidate_ids,
        )
        cannibalization["tables"]["candidate_site_risks"] = candidate_screen[
            "tables"
        ]["candidate_site_risks"]
        cannibalization["parameters"]["candidate_comparison_basis"] = (
            "All candidate-to-existing location pairs"
        )
    whitespace = analyze_whitespace(
        points,
        grid_size_km,
        radius_km,
        aoi,
        competitors,
        demand_layer,
        demand_field,
        weights=whitespace_weights,
        id_column=id_column,
        name_column=name_column,
    )
    return {
        "coverage": coverage,
        "clustering": clustering,
        "overlap": overlap,
        "cannibalization": cannibalization,
        "whitespace": whitespace,
        "methodology": [
            coverage["methodology"],
            clustering["methodology"],
            overlap["methodology"],
            cannibalization["methodology"],
            whitespace["methodology"],
        ],
        "caveats": list(
            dict.fromkeys(
                caveat
                for result in (
                    coverage,
                    clustering,
                    overlap,
                    cannibalization,
                    whitespace,
                )
                for caveat in result["caveats"]
            )
        ),
    }


def _candidate_comparison_pairs(
    points: gpd.GeoDataFrame | pd.DataFrame,
    radius_km: float,
    candidate_ids: list[str],
    *,
    id_column: str | None = None,
) -> list[dict]:
    source = as_points(points)
    identifiers, _ = identity_values(source, id_column=id_column)
    candidates = set(str(value) for value in candidate_ids)
    rows = []
    for candidate_index, candidate_id in enumerate(identifiers):
        if candidate_id not in candidates:
            continue
        for existing_index, existing_id in enumerate(identifiers):
            if existing_id in candidates:
                continue
            distance = _haversine_km(
                source.geometry.iloc[candidate_index].x,
                source.geometry.iloc[candidate_index].y,
                source.geometry.iloc[existing_index].x,
                source.geometry.iloc[existing_index].y,
            )
            rows.append(
                {
                    "location_a_id": candidate_id,
                    "location_b_id": existing_id,
                    "distance_km": distance,
                    "overlap_ratio": _equal_circle_overlap_ratio(
                        distance,
                        radius_km,
                    ),
                }
            )
    return rows


def _haversine_km(
    longitude_a: float,
    latitude_a: float,
    longitude_b: float,
    latitude_b: float,
) -> float:
    latitude_a, latitude_b = map(math.radians, (latitude_a, latitude_b))
    delta_latitude = latitude_b - latitude_a
    delta_longitude = math.radians(longitude_b - longitude_a)
    value = (
        math.sin(delta_latitude / 2) ** 2
        + math.cos(latitude_a)
        * math.cos(latitude_b)
        * math.sin(delta_longitude / 2) ** 2
    )
    return 2 * EARTH_RADIUS_KM * math.asin(min(1, math.sqrt(value)))


def _equal_circle_overlap_ratio(distance_km: float, radius_km: float) -> float:
    if distance_km >= 2 * radius_km:
        return 0.0
    if distance_km <= 0:
        return 1.0
    intersection = (
        2 * radius_km**2 * math.acos(distance_km / (2 * radius_km))
        - 0.5
        * distance_km
        * math.sqrt(max(0, 4 * radius_km**2 - distance_km**2))
    )
    return max(0.0, min(1.0, intersection / (math.pi * radius_km**2)))
