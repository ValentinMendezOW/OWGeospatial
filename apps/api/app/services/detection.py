from __future__ import annotations

import re
import unicodedata
from difflib import SequenceMatcher

import pandas as pd

from ..schemas import FieldDetection, SemanticField


FIELD_ORDER: tuple[SemanticField, ...] = (
    "location_id",
    "location_name",
    "latitude",
    "longitude",
    "wkt",
    "address",
    "city",
    "state_region",
    "postal_code",
    "country",
    "weight",
)

ALIASES: dict[SemanticField, tuple[str, ...]] = {
    "location_id": (
        "location_id",
        "store_id",
        "site_id",
        "branch_id",
        "outlet_id",
        "location_code",
        "store_code",
        "id",
    ),
    "location_name": (
        "location_name",
        "store_name",
        "site_name",
        "branch_name",
        "outlet_name",
        "name",
    ),
    "latitude": ("latitude", "lat", "lat_dd", "y_coord", "y_coordinate", "y"),
    "longitude": (
        "longitude",
        "long",
        "lon",
        "lng",
        "long_dd",
        "x_coord",
        "x_coordinate",
        "x",
    ),
    "wkt": ("wkt", "geometry", "geom", "the_geom", "point_geometry"),
    "address": (
        "street_address",
        "address",
        "address_line_1",
        "address1",
        "street",
    ),
    "city": ("city", "town", "municipality", "locality"),
    "state_region": ("state_region", "state", "region", "province", "territory"),
    "postal_code": ("postal_code", "postcode", "zip_code", "zipcode", "zip"),
    "country": ("country", "country_code", "nation"),
    "weight": (
        "weight",
        "demand",
        "revenue",
        "sales",
        "visits",
        "customers",
        "capacity",
        "volume",
    ),
}


def normalize_label(value: object) -> str:
    text = unicodedata.normalize("NFKD", str(value)).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "_", text.lower()).strip("_")


def _name_similarity(column: str, aliases: tuple[str, ...]) -> float:
    normalized = normalize_label(column)
    if normalized in aliases:
        return 1.0
    tokens = set(normalized.split("_"))
    if any(len(alias) >= 4 and alias in normalized for alias in aliases):
        return 0.82
    if any(set(alias.split("_")) <= tokens for alias in aliases if len(alias) >= 3):
        return 0.76
    return max(
        (SequenceMatcher(None, normalized, alias).ratio() for alias in aliases),
        default=0.0,
    )


def _populated(series: pd.Series) -> pd.Series:
    return ~(series.isna() | series.astype("string").str.strip().eq("").fillna(False))


def _numeric_profile(series: pd.Series, low: float, high: float) -> dict[str, float]:
    populated = _populated(series)
    numeric = pd.to_numeric(series, errors="coerce")
    parsed = numeric.notna()
    parse_rate = float(parsed.sum() / populated.sum()) if populated.any() else 0.0
    range_rate = float(numeric[parsed].between(low, high).mean()) if parsed.any() else 0.0
    coverage = float(parsed.mean()) if len(series) else 0.0
    return {
        "parse_rate": parse_rate,
        "range_rate": range_rate,
        "coverage": coverage,
    }


def _coordinate_candidates(frame: pd.DataFrame, field: str) -> list[dict]:
    low, high = (-90.0, 90.0) if field == "latitude" else (-180.0, 180.0)
    candidates: list[dict] = []
    for column in frame.columns:
        profile = _numeric_profile(frame[column], low, high)
        name = _name_similarity(str(column), ALIASES[field])
        score = (
            0.60 * name
            + 0.12 * profile["parse_rate"]
            + 0.20 * profile["range_rate"]
            + 0.05 * profile["coverage"]
        )
        candidates.append(
            {
                "column": str(column),
                "score": score,
                "name": name,
                **profile,
            }
        )
    return sorted(candidates, key=lambda candidate: candidate["score"], reverse=True)


def _pair_valid_rate(frame: pd.DataFrame, latitude: str, longitude: str) -> float:
    lat = pd.to_numeric(frame[latitude], errors="coerce")
    lon = pd.to_numeric(frame[longitude], errors="coerce")
    populated_pair = lat.notna() & lon.notna()
    if not populated_pair.any():
        return 0.0
    valid = lat.between(-90, 90) & lon.between(-180, 180)
    return float(valid[populated_pair].mean())


def likely_swapped_columns(frame: pd.DataFrame, latitude: str, longitude: str) -> bool:
    lat = pd.to_numeric(frame[latitude], errors="coerce")
    lon = pd.to_numeric(frame[longitude], errors="coerce")
    populated = lat.notna() & lon.notna()
    if not populated.any():
        return False
    normal = (lat.between(-90, 90) & lon.between(-180, 180))[populated].mean()
    swapped = (lon.between(-90, 90) & lat.between(-180, 180))[populated].mean()
    return bool(swapped >= 0.8 and swapped > normal + 0.25)


def _coordinate_detections(frame: pd.DataFrame) -> dict[str, FieldDetection]:
    lat_candidates = _coordinate_candidates(frame, "latitude")
    lon_candidates = _coordinate_candidates(frame, "longitude")
    pairs = [
        (
            lat["score"]
            + lon["score"]
            + 0.04 * _pair_valid_rate(frame, lat["column"], lon["column"]),
            lat,
            lon,
        )
        for lat in lat_candidates
        for lon in lon_candidates
        if lat["column"] != lon["column"]
    ]
    if not pairs:
        return {
            field: FieldDetection(
                field=field,
                confidence=0,
                explanation="No distinct numeric columns were available for a coordinate pair.",
            )
            for field in ("latitude", "longitude")
        }

    _, latitude, longitude = max(pairs, key=lambda pair: pair[0])
    pair_rate = _pair_valid_rate(frame, latitude["column"], longitude["column"])
    swapped = likely_swapped_columns(frame, latitude["column"], longitude["column"])
    output: dict[str, FieldDetection] = {}
    for field, candidate, bounds in (
        ("latitude", latitude, "-90 and 90"),
        ("longitude", longitude, "-180 and 180"),
    ):
        confidence = min(0.99, candidate["score"] + 0.04 * pair_rate)
        if confidence < 0.45 or candidate["name"] < 0.7:
            output[field] = FieldDetection(
                field=field,
                confidence=0,
                explanation=f"No column met the confidence threshold for {field}.",
            )
            continue
        name_phrase = (
            "column name matched"
            if candidate["name"] >= 0.75
            else "column name was a partial match"
            if candidate["name"] >= 0.5
            else "value profile matched"
        )
        explanation = (
            f"{name_phrase}; {candidate['parse_rate']:.1%} of populated values are numeric, "
            f"{candidate['range_rate']:.1%} fall between {bounds}, and "
            f"{pair_rate:.1%} form a valid latitude/longitude pair."
        )
        if swapped:
            explanation += " Values strongly suggest the two coordinate fields may be swapped."
        ranked = lat_candidates if field == "latitude" else lon_candidates
        alternatives = [
            item["column"]
            for item in ranked
            if item["column"] != candidate["column"] and item["score"] >= 0.45
        ][:3]
        output[field] = FieldDetection(
            field=field,
            column=candidate["column"],
            confidence=round(confidence, 3),
            explanation=explanation,
            alternatives=alternatives,
        )
    return output


def _wkt_rate(series: pd.Series) -> float:
    populated = series[_populated(series)].astype(str)
    if populated.empty:
        return 0.0
    return float(populated.str.match(r"^\s*POINT(?:\s+Z)?\s*\(", case=False).mean())


def _generic_candidate(frame: pd.DataFrame, field: SemanticField) -> FieldDetection:
    ranked: list[dict] = []
    for column in frame.columns:
        series = frame[column]
        name = _name_similarity(str(column), ALIASES[field])
        populated_rate = float(_populated(series).mean()) if len(series) else 0.0
        numeric = pd.to_numeric(series, errors="coerce")
        numeric_rate = (
            float(numeric.notna().sum() / _populated(series).sum())
            if _populated(series).any()
            else 0.0
        )
        if field == "location_id":
            populated = series[_populated(series)]
            trait = float(populated.nunique(dropna=True) / len(populated)) if len(populated) else 0
        elif field == "weight":
            trait = numeric_rate
        elif field == "wkt":
            trait = _wkt_rate(series)
        else:
            populated = series[_populated(series)]
            trait = (
                float(
                    populated.astype(str).str.contains(r"[A-Za-z]", regex=True).mean()
                )
                if len(populated)
                else 0
            )
        score = 0.65 * name + 0.2 * populated_rate + 0.15 * trait
        ranked.append(
            {
                "column": str(column),
                "score": score,
                "name": name,
                "populated": populated_rate,
                "trait": trait,
            }
        )

    ranked.sort(key=lambda candidate: candidate["score"], reverse=True)
    best = ranked[0]
    if best["score"] < 0.5 or best["name"] < 0.65:
        return FieldDetection(
            field=field,
            confidence=0,
            explanation=f"No column met the confidence threshold for {field.replace('_', ' ')}.",
        )

    trait_explanation = {
        "location_id": f"{best['trait']:.1%} of populated values are unique",
        "weight": f"{best['trait']:.1%} of populated values are numeric",
        "wkt": f"{best['trait']:.1%} of populated values look like WKT points",
    }.get(field, f"{best['populated']:.1%} of rows are populated")
    return FieldDetection(
        field=field,
        column=best["column"],
        confidence=round(min(best["score"], 0.99), 3),
        explanation=f"Column name matched; {trait_explanation}.",
        alternatives=[
            candidate["column"]
            for candidate in ranked[1:]
            if candidate["score"] >= 0.5 and candidate["name"] >= 0.65
        ][:3],
    )


def detect_fields(frame: pd.DataFrame) -> list[FieldDetection]:
    coordinates = _coordinate_detections(frame)
    return [
        coordinates[field]
        if field in coordinates
        else _generic_candidate(frame, field)
        for field in FIELD_ORDER
    ]


def detected_mapping(detections: list[FieldDetection] | list[dict]) -> dict[str, str]:
    mapping: dict[str, str] = {}
    for detection in detections:
        values = (
            detection.model_dump()
            if isinstance(detection, FieldDetection)
            else detection
        )
        if values.get("column"):
            mapping[str(values["field"])] = str(values["column"])
    return mapping
