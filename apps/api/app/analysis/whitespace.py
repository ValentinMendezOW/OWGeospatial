"""Hex-grid structural coverage-gap and optional demand scoring."""

from __future__ import annotations

import math
from collections.abc import Mapping, Sequence

import geopandas as gpd
import numpy as np
import pandas as pd
from shapely.geometry import Polygon
from sklearn.neighbors import BallTree

from ._geo import (
    as_area,
    as_points,
    identity_values,
    minmax,
    scalar,
    to_geojson,
    union_geometry,
)
from .crs import project_points

DEFAULT_WEIGHTS = {
    "distance_gap": 0.50,
    "demand_signal": 0.35,
    "competitor_pressure": 0.15,
}


def redistribute_weights(
    *,
    demand_available: bool,
    competitor_available: bool,
    weights: Mapping[str, float] | None = None,
) -> dict[str, float]:
    """Normalize the available component magnitudes while preserving the penalty sign."""
    unknown = set(weights or {}) - set(DEFAULT_WEIGHTS)
    if unknown:
        raise ValueError(f"Unknown white-space weights: {', '.join(sorted(unknown))}.")
    supplied = {**DEFAULT_WEIGHTS, **(weights or {})}
    if any(
        float(value) < 0 or not math.isfinite(float(value))
        for value in supplied.values()
    ):
        raise ValueError("White-space component weights must be finite and non-negative.")
    available = ["distance_gap"]
    if demand_available:
        available.append("demand_signal")
    if competitor_available:
        available.append("competitor_pressure")
    denominator = sum(float(supplied[name]) for name in available)
    if denominator <= 0:
        raise ValueError("At least one available component must have a positive weight.")
    return {
        name: round(float(supplied[name]) / denominator, 8) if name in available else 0.0
        for name in DEFAULT_WEIGHTS
    }


def analyze_whitespace(
    points: gpd.GeoDataFrame | pd.DataFrame,
    grid_size_km: float = 1,
    analysis_radius_km: float = 3,
    aoi: object | None = None,
    competitors: gpd.GeoDataFrame | pd.DataFrame | None = None,
    demand_layer: gpd.GeoDataFrame | None = None,
    demand_field: str | None = None,
    demand_values: Sequence[float] | None = None,
    *,
    weights: Mapping[str, float] | None = None,
    id_column: str | None = None,
    name_column: str | None = None,
    top_n: int = 20,
) -> dict:
    """Generate and rank hex cells using proximity, demand, and competitor pressure."""
    if grid_size_km <= 0 or analysis_radius_km <= 0:
        raise ValueError("Grid size and analysis radius must be greater than zero.")
    if top_n < 1:
        raise ValueError("top_n must be at least one.")
    source = as_points(points)
    projected, crs_metadata = project_points(source, area=aoi)
    ids, names = identity_values(source, id_column, name_column)
    extent_source = "user_supplied_area_of_interest"
    if aoi is None:
        extent = union_geometry(projected.geometry).convex_hull.buffer(
            max(grid_size_km, analysis_radius_km) * 1_000
        )
        extent_source = "generated_buffered_convex_hull"
    else:
        extent = union_geometry(as_area(aoi).to_crs(projected.crs).geometry)
    grid = _hex_grid(extent, grid_size_km * 1_000, projected.crs)
    centroids = grid.geometry.centroid

    location_xy = np.column_stack((projected.geometry.x, projected.geometry.y))
    cell_xy = np.column_stack((centroids.x, centroids.y))
    location_tree = BallTree(location_xy, metric="euclidean")
    nearest_distance_m, nearest_index = location_tree.query(cell_xy, k=1)
    nearby_existing = location_tree.query_radius(
        cell_xy, r=analysis_radius_km * 1_000, count_only=True
    )
    nearest_distance_km = nearest_distance_m[:, 0] / 1_000
    nearest_index = nearest_index[:, 0]

    competitor_available = competitors is not None
    if competitor_available and len(competitors):
        competitor_points = as_points(competitors)
        competitor_projected = competitor_points.to_crs(projected.crs)
        competitor_xy = np.column_stack(
            (competitor_projected.geometry.x, competitor_projected.geometry.y)
        )
        nearby_competitors = BallTree(
            competitor_xy, metric="euclidean"
        ).query_radius(cell_xy, r=analysis_radius_km * 1_000, count_only=True)
    else:
        nearby_competitors = np.zeros(len(grid), dtype=int)

    demand = _resolve_demand(
        grid,
        centroids,
        demand_layer=demand_layer,
        demand_field=demand_field,
        demand_values=demand_values,
    )
    demand_available = demand is not None
    demand_is_synthetic = bool(
        demand_layer is not None
        and any(
            column in demand_layer
            and demand_layer[column].fillna(False).astype(bool).any()
            for column in ("synthetic", "enrichment_is_synthetic")
        )
    )
    actual_weights = redistribute_weights(
        demand_available=demand_available,
        competitor_available=competitor_available,
        weights=weights,
    )
    distance_component = minmax(nearest_distance_km)
    demand_component = (
        _component(demand) if demand_available else np.zeros(len(grid))
    )
    competitor_component = (
        _component(nearby_competitors)
        if competitor_available
        else np.zeros(len(grid), dtype=float)
    )
    score = 100 * (
        actual_weights["distance_gap"] * distance_component
        + actual_weights["demand_signal"] * demand_component
        - actual_weights["competitor_pressure"] * competitor_component
    )
    score = np.clip(score, 0, 100)
    score_label = (
        "white-space opportunity score"
        if demand_available
        else "structural coverage-gap score"
    )

    grid["cell_id"] = [f"hex_{index + 1:05d}" for index in range(len(grid))]
    grid["centroid_latitude"] = (
        gpd.GeoSeries(centroids, crs=projected.crs).to_crs(4326).y.to_numpy()
    )
    grid["centroid_longitude"] = (
        gpd.GeoSeries(centroids, crs=projected.crs).to_crs(4326).x.to_numpy()
    )
    grid["nearest_location_id"] = [ids[index] for index in nearest_index]
    grid["nearest_location_name"] = [names[index] for index in nearest_index]
    grid["nearest_location_km"] = nearest_distance_km
    grid["outside_current_coverage"] = nearest_distance_km > analysis_radius_km
    grid["nearby_existing_locations"] = nearby_existing.astype(int)
    grid["nearby_competitor_locations"] = nearby_competitors.astype(int)
    grid["demand_value"] = demand if demand_available else np.nan
    grid["distance_gap_component"] = distance_component
    grid["demand_signal_component"] = demand_component
    grid["competitor_pressure_component"] = competitor_component
    grid["opportunity_score"] = score
    grid["score_label"] = score_label
    grid["explanation"] = [
        _explanation(
            outside=bool(outside),
            distance_km=float(distance),
            demand_score=float(demand_score),
            competitor_count=int(competitor_count),
            demand_available=demand_available,
            competitor_available=competitor_available,
        )
        for outside, distance, demand_score, competitor_count in zip(
            grid["outside_current_coverage"],
            nearest_distance_km,
            demand_component,
            nearby_competitors,
        )
    ]
    grid = grid.sort_values(
        ["opportunity_score", "nearest_location_km", "cell_id"],
        ascending=[False, False, True],
    ).reset_index(drop=True)
    top_columns = [
        "cell_id",
        "centroid_latitude",
        "centroid_longitude",
        "nearest_location_id",
        "nearest_location_name",
        "nearest_location_km",
        "outside_current_coverage",
        "nearby_existing_locations",
        "nearby_competitor_locations",
        "demand_value",
        "distance_gap_component",
        "demand_signal_component",
        "competitor_pressure_component",
        "opportunity_score",
        "score_label",
        "explanation",
    ]
    top_cells = [
        {key: scalar(value) for key, value in row.items()}
        for row in grid.head(top_n)[top_columns].to_dict(orient="records")
    ]
    caveats = [
        "Hex-cell rankings are screening signals and require site, customer, access, and commercial validation.",
        "Distances are straight-line distances to existing locations.",
    ]
    if not demand_available:
        caveats.append(
            "No demand measure was supplied, so this is a structural coverage-gap score, not a market-demand score."
        )
    if demand_is_synthetic:
        caveats.append(
            "Demand values are synthetic demonstration data and are unsuitable for real business decisions."
        )
    if aoi is None:
        caveats.append(
            "The grid uses a generated buffered convex hull, not an official market boundary."
        )
    if crs_metadata["extent_warning"]:
        caveats.append(str(crs_metadata["extent_warning"]))
    weight_text = ", ".join(
        f"{name}={value:.3f}" for name, value in actual_weights.items()
    )
    return {
        "metrics": {
            "grid_cell_count": len(grid),
            "outside_coverage_cell_count": int(grid["outside_current_coverage"].sum()),
            "top_score": round(float(grid["opportunity_score"].max()), 3),
            "top_cells_outside_coverage": sum(
                bool(row["outside_current_coverage"]) for row in top_cells
            ),
            "score_label": score_label,
        },
        "layers": {"whitespace": to_geojson(grid)},
        "tables": {"top_opportunities": top_cells},
        "parameters": {
            "grid_size_km": float(grid_size_km),
            "analysis_radius_km": float(analysis_radius_km),
            "requested_weights": {**DEFAULT_WEIGHTS, **(weights or {})},
            "actual_weights": actual_weights,
            "demand_field": demand_field,
        },
        "metadata": {
            **crs_metadata,
            "extent_source": extent_source,
            "demand_is_synthetic": demand_is_synthetic,
        },
        "methodology": (
            f"Pointy-top hexagons use a {grid_size_km:g} km side length. Components "
            "were min-max normalized; constant non-zero components receive a neutral "
            "0.5 and all-zero components receive 0. "
            f"Score = 100 × (distance + demand - competitor penalty), with {weight_text}. "
            "Unavailable optional-component weights were redistributed proportionally."
        ),
        "caveats": caveats,
    }


def _hex_grid(extent, side_m: float, crs) -> gpd.GeoDataFrame:
    west, south, east, north = extent.bounds
    horizontal = math.sqrt(3) * side_m
    vertical = 1.5 * side_m
    estimated_cells = (
        math.ceil((east - west + 2 * horizontal) / horizontal)
        * math.ceil((north - south + 2 * side_m) / vertical)
    )
    if estimated_cells > 100_000:
        raise ValueError(
            "The requested grid would exceed 100,000 cells; use a larger grid size "
            "or a smaller area of interest."
        )
    geometries = []
    row = 0
    y = south - side_m
    while y <= north + side_m:
        x = west - horizontal + (horizontal / 2 if row % 2 else 0)
        while x <= east + horizontal:
            polygon = Polygon(
                [
                    (
                        x + side_m * math.cos(math.radians(30 + 60 * vertex)),
                        y + side_m * math.sin(math.radians(30 + 60 * vertex)),
                    )
                    for vertex in range(6)
                ]
            )
            if polygon.intersects(extent):
                clipped = polygon.intersection(extent)
                if not clipped.is_empty and clipped.area > 0:
                    geometries.append(clipped)
            x += horizontal
        row += 1
        y += vertical
    if not geometries:
        raise ValueError("Area of interest is too small to generate a grid.")
    return gpd.GeoDataFrame(geometry=geometries, crs=crs)


def _resolve_demand(
    grid: gpd.GeoDataFrame,
    centroids: gpd.GeoSeries,
    *,
    demand_layer: gpd.GeoDataFrame | None,
    demand_field: str | None,
    demand_values: Sequence[float] | None,
) -> np.ndarray | None:
    if demand_values is not None:
        values = np.asarray(demand_values, dtype=float)
        if len(values) != len(grid):
            raise ValueError("demand_values must contain one value per generated cell.")
        return values
    if demand_layer is None or demand_field is None:
        return None
    if demand_field not in demand_layer:
        raise ValueError(f"Demand field '{demand_field}' was not found.")
    layer = demand_layer.copy()
    if layer.crs is None:
        layer = layer.set_crs(4326)
    layer = layer.to_crs(grid.crs)
    numeric = pd.to_numeric(layer[demand_field], errors="coerce").fillna(0).to_numpy()
    index = layer.sindex
    is_points = layer.geometry.geom_type.eq("Point").all()
    result = np.zeros(len(grid), dtype=float)
    for position, (cell, centroid) in enumerate(zip(grid.geometry, centroids)):
        query_geometry = cell if is_points else centroid
        candidates = index.query(query_geometry, predicate="intersects")
        if len(candidates):
            result[position] = float(numeric[np.asarray(candidates, dtype=int)].sum())
    return result


def _component(values) -> np.ndarray:
    array = np.asarray(values, dtype=float)
    return np.zeros_like(array) if not np.nanmax(array, initial=0) else minmax(array)


def _explanation(
    *,
    outside: bool,
    distance_km: float,
    demand_score: float,
    competitor_count: int,
    demand_available: bool,
    competitor_available: bool,
) -> str:
    reasons = [
        f"{distance_km:.1f} km from the nearest existing location",
        "outside current radius coverage" if outside else "inside current radius coverage",
    ]
    if demand_available:
        reasons.append(f"demand signal is at the {demand_score * 100:.0f}% normalized level")
    if competitor_available:
        reasons.append(f"{competitor_count} nearby competitor location(s)")
    return "; ".join(reasons) + "."
