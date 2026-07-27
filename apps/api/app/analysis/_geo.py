"""Small shared geospatial helpers used by the analytical modules."""

from __future__ import annotations

import json
import math
from collections.abc import Mapping
from typing import Any

import geopandas as gpd
import numpy as np
import pandas as pd
from pyproj import CRS, Geod
from shapely.geometry import shape
from shapely.geometry.base import BaseGeometry

EARTH_RADIUS_KM = 6_371.0088
EMPTY_GEOJSON = {"type": "FeatureCollection", "features": []}


def as_points(
    data: gpd.GeoDataFrame | pd.DataFrame,
    latitude_column: str | None = None,
    longitude_column: str | None = None,
) -> gpd.GeoDataFrame:
    """Return non-empty WGS84 points, accepting either geometry or lat/lon columns."""
    if isinstance(data, gpd.GeoDataFrame) and data.geometry.name in data:
        frame = data.copy()
        if frame.crs is None:
            frame = frame.set_crs(4326)
        else:
            frame = frame.to_crs(4326)
    else:
        frame = pd.DataFrame(data).copy()
        latitude_column = latitude_column or _first_column(
            frame, ("latitude", "lat", "y")
        )
        longitude_column = longitude_column or _first_column(
            frame, ("longitude", "lon", "lng", "long", "x")
        )
        if not latitude_column or not longitude_column:
            raise ValueError("Provide WGS84 geometry or latitude and longitude columns.")
        latitude = pd.to_numeric(frame[latitude_column], errors="coerce")
        longitude = pd.to_numeric(frame[longitude_column], errors="coerce")
        frame = gpd.GeoDataFrame(
            frame,
            geometry=gpd.points_from_xy(longitude, latitude, crs=4326),
            crs=4326,
        )

    valid_geometry = (
        _usable_geometry_mask(frame.geometry)
        & frame.geometry.is_valid
        & frame.geometry.geom_type.eq("Point")
    )
    frame = frame.loc[valid_geometry].copy()
    if not frame.empty:
        frame = frame.loc[
            frame.geometry.x.between(-180, 180)
            & frame.geometry.y.between(-90, 90)
        ].copy()
    if frame.empty:
        raise ValueError("At least one valid point is required.")
    return frame.reset_index(drop=True)


def as_area(
    value: gpd.GeoDataFrame
    | gpd.GeoSeries
    | BaseGeometry
    | Mapping[str, Any],
    default_crs: str | int = 4326,
) -> gpd.GeoDataFrame:
    """Coerce a geometry, GeoJSON mapping, or GeoPandas object into a valid area."""
    if isinstance(value, gpd.GeoDataFrame):
        frame = value.copy()
    elif isinstance(value, gpd.GeoSeries):
        frame = gpd.GeoDataFrame(geometry=value.copy(), crs=value.crs)
    elif isinstance(value, BaseGeometry):
        frame = gpd.GeoDataFrame(geometry=[value], crs=default_crs)
    elif isinstance(value, Mapping) and value.get("type") == "FeatureCollection":
        frame = gpd.GeoDataFrame.from_features(value["features"], crs=default_crs)
    elif isinstance(value, Mapping) and value.get("type") == "Feature":
        frame = gpd.GeoDataFrame.from_features([value], crs=default_crs)
    elif isinstance(value, Mapping):
        frame = gpd.GeoDataFrame(geometry=[shape(value)], crs=default_crs)
    else:
        raise TypeError("Area must be a GeoDataFrame, geometry, or GeoJSON mapping.")
    if frame.crs is None:
        frame = frame.set_crs(default_crs)
    frame = frame.loc[_usable_geometry_mask(frame.geometry)].copy()
    if frame.empty:
        raise ValueError("Area of interest contains no usable geometry.")
    frame.geometry = frame.geometry.map(_repair_geometry)
    frame = frame.loc[
        frame.geometry.is_valid
        & ~frame.geometry.is_empty
        & frame.geometry.geom_type.isin(["Polygon", "MultiPolygon"])
    ]
    if frame.empty:
        raise ValueError("Area of interest contains no valid polygon geometry.")
    return frame


def to_geojson(frame: gpd.GeoDataFrame | gpd.GeoSeries | None) -> dict[str, Any]:
    if frame is None or len(frame) == 0:
        return EMPTY_GEOJSON.copy()
    if isinstance(frame, gpd.GeoSeries):
        frame = gpd.GeoDataFrame(geometry=frame, crs=frame.crs)
    frame = frame.loc[_usable_geometry_mask(frame.geometry)].copy()
    if frame.empty:
        return EMPTY_GEOJSON.copy()
    web = frame.to_crs(4326) if frame.crs and CRS(frame.crs) != CRS(4326) else frame
    return json.loads(web.to_json(drop_id=True, to_wgs84=True))


def union_geometry(series: gpd.GeoSeries) -> BaseGeometry:
    # GeoPandas renamed unary_union to union_all; supporting both costs one line.
    return series.union_all() if hasattr(series, "union_all") else series.unary_union


def scalar(value: Any) -> Any:
    """Convert NumPy/Pandas scalars to JSON-safe Python values."""
    if value is None or value is pd.NA:
        return None
    if isinstance(value, (np.integer,)):
        return int(value)
    if isinstance(value, (np.floating, float)):
        return None if not math.isfinite(float(value)) else float(value)
    if isinstance(value, (np.bool_,)):
        return bool(value)
    if isinstance(value, pd.Timestamp):
        return value.isoformat()
    return value


def identity_values(
    frame: gpd.GeoDataFrame,
    id_column: str | None = None,
    name_column: str | None = None,
) -> tuple[list[str], list[str]]:
    id_column = id_column or _first_column(
        frame, ("location_id", "site_id", "store_id", "id")
    )
    name_column = name_column or _first_column(
        frame, ("location_name", "site_name", "store_name", "name")
    )
    ids = (
        frame[id_column].map(lambda value: str(value) if pd.notna(value) else "").tolist()
        if id_column
        else [str(index + 1) for index in range(len(frame))]
    )
    names = (
        frame[name_column]
        .map(lambda value: str(value) if pd.notna(value) else "")
        .tolist()
        if name_column
        else ids.copy()
    )
    return ids, names


def extent_diagonal_km(points: gpd.GeoDataFrame) -> float:
    west, south, east, north = points.to_crs(4326).total_bounds
    if not all(np.isfinite([west, south, east, north])):
        return 0.0
    _, _, distance_m = Geod(ellps="WGS84").inv(west, south, east, north)
    return abs(float(distance_m)) / 1_000


def choose_metric_crs(points: gpd.GeoDataFrame) -> CRS:
    try:
        estimated = points.to_crs(4326).estimate_utm_crs()
        if estimated:
            return CRS(estimated)
    except (RuntimeError, ValueError):
        pass
    centroid = union_geometry(points.to_crs(4326).geometry).centroid
    return CRS.from_proj4(
        f"+proj=aeqd +lat_0={centroid.y} +lon_0={centroid.x} "
        "+datum=WGS84 +units=m +no_defs"
    )


def minmax(values: np.ndarray | pd.Series) -> np.ndarray:
    array = np.asarray(values, dtype=float)
    finite = np.isfinite(array)
    result = np.zeros_like(array, dtype=float)
    if not finite.any():
        return result
    low, high = array[finite].min(), array[finite].max()
    result[finite] = 0.5 if math.isclose(low, high) else (array[finite] - low) / (high - low)
    return result


def _first_column(frame: pd.DataFrame, candidates: tuple[str, ...]) -> str | None:
    normalized = {str(column).strip().lower(): str(column) for column in frame.columns}
    return next((normalized[name] for name in candidates if name in normalized), None)


def _repair_geometry(geometry: BaseGeometry) -> BaseGeometry:
    if geometry.is_valid:
        return geometry
    try:
        from shapely import make_valid

        return make_valid(geometry)
    except ImportError:
        return geometry.buffer(0)


def _usable_geometry_mask(series: gpd.GeoSeries) -> pd.Series:
    return series.map(
        lambda geometry: isinstance(geometry, BaseGeometry) and not geometry.is_empty
    )
