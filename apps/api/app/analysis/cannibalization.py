"""Directional cannibalization-risk scoring from overlap pairs."""

from __future__ import annotations

import math
from collections.abc import Iterable

import pandas as pd


def score_cannibalization(
    overlap_pairs: pd.DataFrame | list[dict] | dict,
    analysis_radius_km: float,
    *,
    medium_threshold: float = 35,
    high_threshold: float = 65,
    candidate_ids: Iterable[str] | None = None,
) -> dict:
    """Apply the documented directional proxy and optional candidate-site rollup."""
    if analysis_radius_km <= 0:
        raise ValueError("analysis_radius_km must be greater than zero.")
    if not 0 <= medium_threshold < high_threshold <= 100:
        raise ValueError("Thresholds must satisfy 0 <= medium < high <= 100.")
    if isinstance(overlap_pairs, dict):
        overlap_pairs = overlap_pairs.get("tables", {}).get("overlap_pairs", [])
    frame = pd.DataFrame(overlap_pairs).copy()
    if frame.empty:
        rows: list[dict] = []
    else:
        required = {"distance_km"}
        if not required.issubset(frame):
            raise ValueError("Overlap pairs must include distance_km.")
        if "overlap_ratio" not in frame:
            if "overlap_pct_smaller" not in frame:
                raise ValueError("Overlap pairs must include overlap_ratio or overlap_pct_smaller.")
            frame["overlap_ratio"] = (
                pd.to_numeric(frame["overlap_pct_smaller"], errors="coerce") / 100
            )
        frame["overlap_ratio"] = (
            pd.to_numeric(frame["overlap_ratio"], errors="coerce").fillna(0).clip(0, 1)
        )
        frame["distance_km"] = (
            pd.to_numeric(frame["distance_km"], errors="coerce").fillna(float("inf"))
        )
        frame["distance_score"] = frame["distance_km"].map(
            lambda distance: math.exp(-distance / analysis_radius_km)
        )
        frame["cannibalization_score"] = (
            100 * (0.70 * frame["overlap_ratio"] + 0.30 * frame["distance_score"])
        ).clip(0, 100)
        frame["risk_category"] = frame["cannibalization_score"].map(
            lambda score: "High"
            if score >= high_threshold
            else ("Medium" if score >= medium_threshold else "Low")
        )
        frame = frame.sort_values(
            ["cannibalization_score", "overlap_ratio"], ascending=False
        )
        rows = [
            {key: _serializable(value) for key, value in row.items()}
            for row in frame.to_dict(orient="records")
        ]

    candidate_set = {
        str(value) for value in (candidate_ids if candidate_ids is not None else [])
    }
    candidate_rows = _candidate_summary(rows, candidate_set)
    category_counts = pd.Series(
        [row["risk_category"] for row in rows], dtype="object"
    ).value_counts()
    return {
        "metrics": {
            "screened_pair_count": len(rows),
            "low_risk_pair_count": int(category_counts.get("Low", 0)),
            "medium_risk_pair_count": int(category_counts.get("Medium", 0)),
            "high_risk_pair_count": int(category_counts.get("High", 0)),
            "maximum_score": round(
                max((row["cannibalization_score"] for row in rows), default=0), 3
            ),
        },
        "layers": {},
        "tables": {
            "cannibalization_risks": rows,
            "candidate_site_risks": candidate_rows,
        },
        "parameters": {
            "analysis_radius_km": float(analysis_radius_km),
            "medium_threshold": float(medium_threshold),
            "high_threshold": float(high_threshold),
        },
        "methodology": (
            "Directional screening score = 100 × (0.70 × intersection area / "
            "smaller catchment area + 0.30 × exp(-distance_km / analysis_radius_km)). "
            f"Low is below {medium_threshold:g}, Medium is {medium_threshold:g} to below "
            f"{high_threshold:g}, and High is {high_threshold:g} or above."
        ),
        "caveats": [
            "This score is a directional cannibalization-risk proxy, not a sales forecast.",
            "Location weights are contextual only; the formula does not estimate causal revenue loss.",
        ],
    }


def _candidate_summary(rows: list[dict], candidate_ids: set[str]) -> list[dict]:
    summaries = []
    for candidate_id in sorted(candidate_ids):
        matching = []
        for row in rows:
            location_a = str(row.get("location_a_id", ""))
            location_b = str(row.get("location_b_id", ""))
            if (
                location_a == candidate_id
                and location_b not in candidate_ids
            ) or (
                location_b == candidate_id
                and location_a not in candidate_ids
            ):
                matching.append(row)
        if matching:
            scores = [float(row["cannibalization_score"]) for row in matching]
            summaries.append(
                {
                    "candidate_id": candidate_id,
                    "comparison_count": len(scores),
                    "maximum_risk_score": round(max(scores), 6),
                    "average_risk_score": round(sum(scores) / len(scores), 6),
                }
            )
    return summaries


def _serializable(value):
    if isinstance(value, float):
        return round(value, 6) if math.isfinite(value) else None
    return value
