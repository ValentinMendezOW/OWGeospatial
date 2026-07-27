"""Deterministic DBSCAN location clustering with haversine distance."""

from __future__ import annotations

import geopandas as gpd
import numpy as np
import pandas as pd
from pyproj import Transformer
from sklearn.cluster import DBSCAN

from ._geo import (
    EARTH_RADIUS_KM,
    as_points,
    identity_values,
    scalar,
    to_geojson,
    union_geometry,
)
from .crs import project_points


def cluster_locations(
    points: gpd.GeoDataFrame | pd.DataFrame,
    distance_km: float = 1.5,
    min_points: int = 3,
    *,
    id_column: str | None = None,
    name_column: str | None = None,
    weight_column: str | None = None,
) -> dict:
    """Cluster WGS84 points and return assignments plus cluster envelopes."""
    if distance_km <= 0:
        raise ValueError("distance_km must be greater than zero.")
    if min_points < 1:
        raise ValueError("min_points must be at least one.")
    source = as_points(points)
    ids, names = identity_values(source, id_column, name_column)
    coordinates = np.radians(
        np.column_stack((source.geometry.y.to_numpy(), source.geometry.x.to_numpy()))
    )
    labels = DBSCAN(
        eps=distance_km / EARTH_RADIUS_KM,
        min_samples=min_points,
        metric="haversine",
        algorithm="ball_tree",
    ).fit_predict(coordinates)
    projected, crs_metadata = project_points(source)
    assignments = source.copy()
    assignments["location_id"] = ids
    assignments["location_name"] = names
    assignments["cluster_id"] = labels.astype(int)
    assignments["is_outlier"] = labels == -1
    sizes = pd.Series(labels[labels >= 0]).value_counts().to_dict()
    assignments["cluster_size"] = [int(sizes.get(label, 1)) for label in labels]

    weight = (
        pd.to_numeric(source[weight_column], errors="coerce")
        if weight_column and weight_column in source
        else None
    )
    cluster_rows: list[dict] = []
    extent_rows: list[dict] = []
    extent_geometries = []
    to_wgs84 = Transformer.from_crs(projected.crs, 4326, always_xy=True)
    for cluster_id in sorted(set(labels) - {-1}):
        mask = labels == cluster_id
        cluster_points = projected.loc[mask]
        envelope = union_geometry(cluster_points.geometry).convex_hull.buffer(
            distance_km * 500
        )
        centroid_longitude, centroid_latitude = to_wgs84.transform(
            envelope.centroid.x, envelope.centroid.y
        )
        bounds = source.loc[mask].total_bounds
        area_km2 = float(envelope.area) / 1_000_000
        row = {
            "cluster_id": int(cluster_id),
            "location_count": int(mask.sum()),
            "centroid_latitude": round(float(centroid_latitude), 7),
            "centroid_longitude": round(float(centroid_longitude), 7),
            "extent_area_km2": round(area_km2, 6),
            "density_locations_per_km2": round(float(mask.sum()) / area_km2, 6)
            if area_km2
            else None,
            "bbox": [round(float(value), 7) for value in bounds],
            "average_weight": scalar(weight.loc[mask].mean()) if weight is not None else None,
        }
        cluster_rows.append(row)
        extent_rows.append({key: value for key, value in row.items() if key != "bbox"})
        extent_geometries.append(envelope)

    extents = gpd.GeoDataFrame(
        extent_rows,
        geometry=extent_geometries,
        crs=projected.crs,
    )
    cluster_count = len(cluster_rows)
    outlier_count = int((labels == -1).sum())
    largest = max(cluster_rows, key=lambda row: row["location_count"], default=None)
    densest = max(
        cluster_rows,
        key=lambda row: row["density_locations_per_km2"] or 0,
        default=None,
    )
    caveats = [
        "DBSCAN clusters geographic proximity only; they do not establish common customer behavior.",
        "Cluster envelopes are convex hulls buffered by half the clustering distance for a stable density proxy.",
    ]
    if crs_metadata["extent_warning"]:
        caveats.append(str(crs_metadata["extent_warning"]))

    return {
        "metrics": {
            "cluster_count": cluster_count,
            "outlier_count": outlier_count,
            "outlier_pct": round(100 * outlier_count / len(source), 3),
            "largest_cluster_id": largest["cluster_id"] if largest else None,
            "largest_cluster_size": largest["location_count"] if largest else 0,
            "densest_cluster_id": densest["cluster_id"] if densest else None,
        },
        "layers": {
            "cluster_assignments": to_geojson(assignments),
            "cluster_extents": to_geojson(extents),
        },
        "tables": {"clusters": cluster_rows},
        "parameters": {
            "distance_km": float(distance_km),
            "min_points": int(min_points),
            "metric": "haversine",
            "weight_column": weight_column,
        },
        "metadata": crs_metadata,
        "methodology": (
            f"DBSCAN used haversine distance on WGS84 coordinates with eps={distance_km:g} km "
            f"and min_samples={min_points}. Label -1 denotes an outlier. Cluster density is "
            "location count divided by the area of a half-epsilon-buffered convex hull."
        ),
        "caveats": caveats,
    }
