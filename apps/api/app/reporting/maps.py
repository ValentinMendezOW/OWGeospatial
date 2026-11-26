"""Offline static analytical map helper for generated reports."""

from __future__ import annotations

from pathlib import Path

import geopandas as gpd


def save_static_map(
    layers: dict[str, gpd.GeoDataFrame | dict],
    output_path: str | Path,
    *,
    title: str = "GeoSpatial Capabilities — Analytical Overview",
) -> str:
    """Render available GeoDataFrame/GeoJSON layers without requiring a basemap."""
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.lines import Line2D
    from matplotlib.patches import Patch

    prepared = {
        name: _as_frame(layer)
        for name, layer in layers.items()
        if layer is not None
    }
    prepared = {
        name: frame.to_crs(4326) if frame.crs else frame.set_crs(4326)
        for name, frame in prepared.items()
        if not frame.empty
    }
    if not prepared:
        raise ValueError("At least one non-empty map layer is required.")

    figure, axis = plt.subplots(figsize=(10, 7))
    legend = []
    order = sorted(prepared, key=_layer_order)
    for name in order:
        frame = prepared[name]
        lowered = name.lower()
        if lowered == "area_of_interest" or "boundary" in lowered:
            frame.boundary.plot(ax=axis, color="#5f6b73", linewidth=1.2)
            legend.append(
                Line2D(
                    [0],
                    [0],
                    color="#5f6b73",
                    label=name.replace("_", " ").title(),
                )
            )
        elif "extent" in lowered:
            frame.boundary.plot(
                ax=axis,
                color="#7a8790",
                linewidth=1,
                linestyle="--",
            )
            legend.append(
                Line2D(
                    [0],
                    [0],
                    color="#7a8790",
                    linestyle="--",
                    label=name.replace("_", " ").title(),
                )
            )
        elif "uncovered" in lowered:
            frame.plot(
                ax=axis,
                facecolor="#edf1f2",
                edgecolor="#9aa8ad",
                linewidth=0.35,
                alpha=0.35,
            )
            legend.append(
                Patch(
                    facecolor="#edf1f2",
                    edgecolor="#9aa8ad",
                    alpha=0.45,
                    label="Uncovered area",
                )
            )
        elif "whitespace" in lowered:
            column = "opportunity_score" if "opportunity_score" in frame else None
            frame.plot(
                ax=axis,
                column=column,
                cmap="YlGnBu",
                edgecolor="#ffffff",
                linewidth=0.2,
                alpha=0.55,
            )
            legend.append(Patch(facecolor="#58a6a6", alpha=0.55, label="White-space cells"))
        elif "overlap" in lowered:
            frame.dissolve().plot(
                ax=axis, color="#c53b3d", alpha=0.24, edgecolor="#a72f31", linewidth=0.5
            )
            legend.append(
                Patch(facecolor="#c53b3d", alpha=0.3, label="Catchment overlap")
            )
        elif "coverage" in lowered or "catchment" in lowered:
            frame.plot(
                ax=axis,
                color="#f0b44d",
                alpha=0.22,
                edgecolor="#d9901b",
                linewidth=0.4,
            )
            legend.append(Patch(facecolor="#f0b44d", alpha=0.3, label="Coverage"))
        elif "competitor" in lowered:
            frame.plot(ax=axis, color="#a1286b", marker="^", markersize=26)
            legend.append(
                Line2D(
                    [0],
                    [0],
                    marker="^",
                    color="w",
                    markerfacecolor="#a1286b",
                    label="Competitors",
                )
            )
        elif _is_polygonal(frame):
            frame.boundary.plot(ax=axis, color="#7a8790", linewidth=0.8)
            legend.append(
                Line2D(
                    [0],
                    [0],
                    color="#7a8790",
                    label=name.replace("_", " ").title(),
                )
            )
        else:
            frame.plot(
                ax=axis,
                color="#006d77",
                edgecolor="white",
                linewidth=0.4,
                markersize=24,
            )
            legend.append(
                Line2D(
                    [0],
                    [0],
                    marker="o",
                    color="w",
                    markerfacecolor="#006d77",
                    label=name.replace("_", " ").title(),
                )
            )
    axis.set_title(title, loc="left", fontsize=16, fontweight="bold")
    axis.set_xlabel("Longitude")
    axis.set_ylabel("Latitude")
    axis.grid(color="#e5e9ec", linewidth=0.5)
    axis.legend(handles=_deduplicate_legend(legend), loc="best", frameon=True)
    figure.text(
        0.01,
        0.01,
        "Straight-line analytical view; no basemap shown. Boundaries and scores require business validation.",
        fontsize=8,
        color="#596670",
    )
    figure.tight_layout(rect=(0, 0.025, 1, 1))
    destination = Path(output_path)
    destination.parent.mkdir(parents=True, exist_ok=True)
    figure.savefig(destination, dpi=180, bbox_inches="tight")
    plt.close(figure)
    return str(destination)


def _as_frame(layer: gpd.GeoDataFrame | dict) -> gpd.GeoDataFrame:
    if isinstance(layer, gpd.GeoDataFrame):
        return layer.copy()
    if isinstance(layer, dict) and layer.get("type") == "FeatureCollection":
        features = layer.get("features", [])
        return (
            gpd.GeoDataFrame.from_features(features, crs=4326)
            if features
            else gpd.GeoDataFrame(geometry=[], crs=4326)
        )
    raise TypeError("Map layers must be GeoDataFrames or GeoJSON FeatureCollections.")


def _layer_order(name: str) -> int:
    lowered = name.lower()
    if (
        lowered == "area_of_interest"
        or "extent" in lowered
        or "boundary" in lowered
    ):
        return 0
    if "uncovered" in lowered:
        return 1
    if "whitespace" in lowered:
        return 2
    if "coverage" in lowered or "catchment" in lowered:
        return 3
    if "overlap" in lowered:
        return 4
    if "cluster_extents" in lowered:
        return 5
    if "competitor" in lowered:
        return 7
    if "location" in lowered or "cluster_assignments" in lowered:
        return 8
    return 6


def _is_polygonal(frame: gpd.GeoDataFrame) -> bool:
    return bool(
        frame.geometry.geom_type.isin(["Polygon", "MultiPolygon"]).all()
    )


def _deduplicate_legend(handles):
    return list({handle.get_label(): handle for handle in handles}.values())
