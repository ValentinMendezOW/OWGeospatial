"""Spatial-index-pruned pairwise catchment overlap."""

from __future__ import annotations

import geopandas as gpd
import pandas as pd

from ._geo import as_points, identity_values, scalar, to_geojson
from .crs import project_points


def analyze_overlap(
    points: gpd.GeoDataFrame | pd.DataFrame,
    radius_km: float = 3,
    *,
    minimum_overlap_ratio: float = 0,
    id_column: str | None = None,
    name_column: str | None = None,
    weight_column: str | None = None,
) -> dict:
    """Calculate exact intersections only for spatial-index candidates."""
    if radius_km <= 0:
        raise ValueError("radius_km must be greater than zero.")
    if not 0 <= minimum_overlap_ratio <= 1:
        raise ValueError("minimum_overlap_ratio must be between zero and one.")
    source = as_points(points)
    projected, crs_metadata = project_points(source)
    ids, names = identity_values(source, id_column, name_column)
    weights = (
        pd.to_numeric(source[weight_column], errors="coerce").tolist()
        if weight_column and weight_column in source
        else None
    )
    catchments = gpd.GeoSeries(
        projected.geometry.buffer(radius_km * 1_000), crs=projected.crs
    )
    spatial_index = catchments.sindex
    candidate_count = 0
    rows: list[dict] = []
    geometries = []
    for left, left_geometry in enumerate(catchments):
        for right_value in spatial_index.query(left_geometry, predicate="intersects"):
            right = int(right_value)
            if right <= left:
                continue
            candidate_count += 1
            intersection = left_geometry.intersection(catchments.iloc[right])
            intersection_area = float(intersection.area)
            if intersection_area <= 0:
                continue
            left_area = float(left_geometry.area)
            right_area = float(catchments.iloc[right].area)
            overlap_ratio = intersection_area / min(left_area, right_area)
            if overlap_ratio < minimum_overlap_ratio:
                continue
            row = {
                "location_a_id": ids[left],
                "location_a_name": names[left],
                "location_b_id": ids[right],
                "location_b_name": names[right],
                "distance_km": round(
                    float(projected.geometry.iloc[left].distance(projected.geometry.iloc[right]))
                    / 1_000,
                    6,
                ),
                "intersection_area_km2": round(intersection_area / 1_000_000, 6),
                "overlap_ratio": round(overlap_ratio, 8),
                "overlap_pct_a": round(100 * intersection_area / left_area, 4),
                "overlap_pct_b": round(100 * intersection_area / right_area, 4),
                "overlap_pct_smaller": round(100 * overlap_ratio, 4),
            }
            if weights is not None:
                row["location_a_weight"] = scalar(weights[left])
                row["location_b_weight"] = scalar(weights[right])
            rows.append(row)
            geometries.append(intersection)
    order = sorted(range(len(rows)), key=lambda index: rows[index]["overlap_ratio"], reverse=True)
    rows = [rows[index] for index in order]
    geometries = [geometries[index] for index in order]
    overlap_layer = gpd.GeoDataFrame(rows, geometry=geometries, crs=projected.crs)

    return {
        "metrics": {
            "candidate_pairs_examined": candidate_count,
            "overlapping_pair_count": len(rows),
            "total_pairwise_intersection_area_km2": round(
                sum(row["intersection_area_km2"] for row in rows), 6
            ),
            "highest_overlap_pct": rows[0]["overlap_pct_smaller"] if rows else 0,
        },
        "layers": {"overlap": to_geojson(overlap_layer)},
        "tables": {"overlap_pairs": rows},
        "parameters": {
            "radius_km": float(radius_km),
            "minimum_overlap_ratio": float(minimum_overlap_ratio),
            "weight_column": weight_column,
        },
        "metadata": crs_metadata,
        "methodology": (
            "A spatial index first identified catchment bounding-box candidates. Exact "
            "intersections were then calculated in the selected metric CRS. Pair overlap "
            "is reported against each catchment and against the smaller catchment."
        ),
        "caveats": [
            "Pairwise intersection areas can count the same geography more than once when three or more catchments overlap.",
            "Geographic overlap is a proximity screen and does not by itself demonstrate customer or sales transfer.",
        ]
        + ([str(crs_metadata["extent_warning"])] if crs_metadata["extent_warning"] else []),
    }
