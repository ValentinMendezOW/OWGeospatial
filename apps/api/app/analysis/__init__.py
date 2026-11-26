"""Public, framework-independent GeoSpatial Capabilities analytical API."""

from .cannibalization import score_cannibalization
from .clustering import cluster_locations
from .coverage import analyze_coverage
from .crs import project_points, select_projected_crs
from .engine import run_analysis
from .overlap import analyze_overlap
from .whitespace import analyze_whitespace, redistribute_weights

__all__ = [
    "analyze_coverage",
    "analyze_overlap",
    "analyze_whitespace",
    "cluster_locations",
    "project_points",
    "redistribute_weights",
    "run_analysis",
    "score_cannibalization",
    "select_projected_crs",
]
