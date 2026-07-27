"""Coordinate-reference-system selection and compact-region warnings."""

from __future__ import annotations

import geopandas as gpd
import pandas as pd

from ._geo import as_area, as_points, choose_metric_crs, extent_diagonal_km


def select_projected_crs(
    points: gpd.GeoDataFrame | pd.DataFrame,
    warning_extent_km: float = 250,
    area: object | None = None,
) -> dict[str, str | float | None]:
    """Choose a local metric CRS and flag data too broad for one local projection."""
    frame = as_points(points)
    crs = choose_metric_crs(frame)
    warning_geometry = frame
    if area is not None:
        area_frame = as_area(area).to_crs(4326)
        warning_geometry = gpd.GeoDataFrame(
            geometry=pd.concat(
                [frame.to_crs(4326).geometry, area_frame.geometry],
                ignore_index=True,
            ),
            crs=4326,
        )
    extent_km = extent_diagonal_km(warning_geometry)
    warning = (
        f"The {extent_km:.0f} km geographic extent is unusually broad; "
        "local projected distances and areas should be treated as approximate."
        if extent_km > warning_extent_km
        else None
    )
    return {
        "calculation_crs": crs.to_string(),
        "extent_diagonal_km": round(extent_km, 3),
        "extent_warning": warning,
    }


def project_points(
    points: gpd.GeoDataFrame | pd.DataFrame,
    warning_extent_km: float = 250,
    area: object | None = None,
) -> tuple[gpd.GeoDataFrame, dict[str, str | float | None]]:
    frame = as_points(points)
    metadata = select_projected_crs(frame, warning_extent_km, area)
    return frame.to_crs(str(metadata["calculation_crs"])), metadata
