"""Radius-based footprint coverage analysis."""

from __future__ import annotations

import geopandas as gpd
import numpy as np
import pandas as pd
from sklearn.neighbors import BallTree

from ._geo import (
    EARTH_RADIUS_KM,
    as_area,
    as_points,
    identity_values,
    scalar,
    to_geojson,
    union_geometry,
)
from .crs import project_points


def analyze_coverage(
    points: gpd.GeoDataFrame | pd.DataFrame,
    radius_km: float = 3,
    aoi: object | None = None,
    *,
    id_column: str | None = None,
    name_column: str | None = None,
) -> dict:
    """Measure unique, redundant, and AOI coverage using metric catchments."""
    if radius_km <= 0:
        raise ValueError("radius_km must be greater than zero.")
    source = as_points(points)
    projected, crs_metadata = project_points(source, area=aoi)
    ids, names = identity_values(source, id_column, name_column)
    radius_m = radius_km * 1_000

    catchments = gpd.GeoDataFrame(
        {"location_id": ids, "location_name": names},
        geometry=projected.geometry.buffer(radius_m),
        crs=projected.crs,
    )
    dissolved = union_geometry(catchments.geometry)
    individual_area_km2 = float(catchments.geometry.area.sum()) / 1_000_000
    unique_area_km2 = float(dissolved.area) / 1_000_000
    redundant_area_km2 = max(0.0, individual_area_km2 - unique_area_km2)

    if aoi is None:
        extent_geometry = union_geometry(projected.geometry).convex_hull.buffer(radius_m)
        extent_source = "generated_buffered_convex_hull"
        extent_label = "Generated analytical extent (not an official market boundary)"
    else:
        extent_geometry = union_geometry(as_area(aoi).to_crs(projected.crs).geometry)
        extent_source = "user_supplied_area_of_interest"
        extent_label = "User-supplied area of interest"
    covered_in_extent = dissolved.intersection(extent_geometry)
    uncovered = extent_geometry.difference(dissolved)
    extent_area_km2 = float(extent_geometry.area) / 1_000_000
    covered_area_km2 = float(covered_in_extent.area) / 1_000_000
    uncovered_area_km2 = max(0.0, float(uncovered.area) / 1_000_000)
    nearest = _nearest_neighbor_distances(source)

    location_layer = source.copy()
    location_layer["location_id"] = ids
    location_layer["location_name"] = names
    dissolved_layer = gpd.GeoDataFrame(
        {"layer": ["dissolved_coverage"]}, geometry=[dissolved], crs=projected.crs
    )
    extent_layer = gpd.GeoDataFrame(
        {"label": [extent_label]}, geometry=[extent_geometry], crs=projected.crs
    )
    uncovered_layer = gpd.GeoDataFrame(
        {"layer": ["uncovered_area"]}, geometry=[uncovered], crs=projected.crs
    )
    coverage_pct = 100 * covered_area_km2 / extent_area_km2 if extent_area_km2 else 0

    caveats = [
        "Catchments are straight-line radius buffers, not drive-time or customer-origin areas.",
        "Overlapping catchment area indicates geographic duplication, not duplicated sales.",
    ]
    if aoi is None:
        caveats.append(
            "The analytical extent is a generated buffered convex hull and is not an official market boundary."
        )
    if crs_metadata["extent_warning"]:
        caveats.append(str(crs_metadata["extent_warning"]))

    return {
        "metrics": {
            "location_count": len(source),
            "analysis_radius_km": float(radius_km),
            "total_individual_catchment_area_km2": round(individual_area_km2, 6),
            "unique_coverage_area_km2": round(unique_area_km2, 6),
            "redundant_coverage_area_km2": round(redundant_area_km2, 6),
            "redundancy_pct": round(
                100 * redundant_area_km2 / individual_area_km2
                if individual_area_km2
                else 0,
                3,
            ),
            "average_nearest_neighbor_km": scalar(np.mean(nearest))
            if len(nearest)
            else None,
            "median_nearest_neighbor_km": scalar(np.median(nearest))
            if len(nearest)
            else None,
            "area_of_interest_km2": round(extent_area_km2, 6),
            "covered_area_within_aoi_km2": round(covered_area_km2, 6),
            "uncovered_area_within_aoi_km2": round(uncovered_area_km2, 6),
            "area_covered_pct": round(coverage_pct, 3),
        },
        "layers": {
            "locations": to_geojson(location_layer),
            "catchments": to_geojson(catchments),
            "dissolved_coverage": to_geojson(dissolved_layer),
            "analysis_extent": to_geojson(extent_layer),
            "uncovered_area": to_geojson(uncovered_layer),
        },
        "tables": {},
        "metadata": {
            **crs_metadata,
            "extent_source": extent_source,
            "source_crs": "EPSG:4326",
        },
        "methodology": (
            f"Each valid point was buffered by {radius_km:g} km in "
            f"{crs_metadata['calculation_crs']}. Unique coverage is the dissolved "
            "buffer area; redundancy is summed individual area minus unique area. "
            "Nearest-neighbor distances use WGS84 haversine distance."
        ),
        "caveats": caveats,
    }


def _nearest_neighbor_distances(points: gpd.GeoDataFrame) -> np.ndarray:
    if len(points) < 2:
        return np.array([], dtype=float)
    radians = np.radians(
        np.column_stack((points.geometry.y.to_numpy(), points.geometry.x.to_numpy()))
    )
    distances, _ = BallTree(radians, metric="haversine").query(radians, k=2)
    return distances[:, 1] * EARTH_RADIUS_KM
