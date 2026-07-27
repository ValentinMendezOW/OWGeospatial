from dataclasses import dataclass
from typing import Mapping

import pandas as pd
from shapely import wkt

from ..schemas import QualityReport
from .detection import normalize_label
from .ingestion import blank_row_mask


class CleaningError(ValueError):
    """A dataset or field mapping cannot be cleaned as requested."""


@dataclass
class CleaningResult:
    valid: pd.DataFrame
    rejected: pd.DataFrame
    quality: QualityReport


def normalized_column_names(columns: list[str]) -> list[str]:
    output: list[str] = []
    counts: dict[str, int] = {}
    for position, column in enumerate(columns, start=1):
        base = normalize_label(column) or f"column_{position}"
        counts[base] = counts.get(base, 0) + 1
        output.append(base if counts[base] == 1 else f"{base}_{counts[base]}")
    return output


def validate_mapping(frame: pd.DataFrame, mapping: Mapping[str, str | None]) -> dict[str, str]:
    selected = {field: column for field, column in mapping.items() if column}
    missing = sorted({column for column in selected.values() if column not in frame.columns})
    if missing:
        raise CleaningError(
            "Mapped column(s) were not found in the selected sheet: " + ", ".join(missing) + "."
        )
    if selected.get("latitude") == selected.get("longitude") and selected.get("latitude"):
        raise CleaningError("Latitude and longitude must use different columns.")
    return selected


def _blank_values(series: pd.Series) -> pd.Series:
    return series.isna() | series.astype("string").str.strip().eq("").fillna(False)


def _wkt_coordinates(series: pd.Series) -> tuple[pd.Series, pd.Series, pd.Series, pd.Series]:
    latitudes: list[float] = []
    longitudes: list[float] = []
    missing: list[bool] = []
    invalid: list[bool] = []
    for value in series:
        is_missing = pd.isna(value) or not str(value).strip()
        if is_missing:
            latitudes.append(float("nan"))
            longitudes.append(float("nan"))
            missing.append(True)
            invalid.append(False)
            continue
        try:
            geometry = wkt.loads(str(value))
            if geometry.is_empty or geometry.geom_type != "Point":
                raise ValueError
            longitudes.append(float(geometry.x))
            latitudes.append(float(geometry.y))
            missing.append(False)
            invalid.append(False)
        except Exception:
            latitudes.append(float("nan"))
            longitudes.append(float("nan"))
            missing.append(False)
            invalid.append(True)
    index = series.index
    return (
        pd.Series(latitudes, index=index),
        pd.Series(longitudes, index=index),
        pd.Series(missing, index=index),
        pd.Series(invalid, index=index),
    )


def clean_dataset(
    source: pd.DataFrame,
    mapping: Mapping[str, str | None],
    *,
    auto_swap_coordinates: bool = True,
) -> CleaningResult:
    selected = validate_mapping(source, mapping)
    input_rows = len(source)
    blank = blank_row_mask(source)
    blank_rows_removed = int(blank.sum())
    working = source.loc[~blank].copy()
    source_row_numbers = working.index.to_series() + 2
    working = working.reset_index(drop=True)
    source_row_numbers = source_row_numbers.reset_index(drop=True)

    if working.empty:
        raise CleaningError("No records remain after entirely blank rows are removed.")

    original_columns = [str(column) for column in working.columns]
    cleaned_columns = normalized_column_names(original_columns)
    renamed = dict(zip(original_columns, cleaned_columns, strict=True))
    cleaned = working.copy()
    cleaned.columns = cleaned_columns
    cleaned.insert(0, "source_row_number", source_row_numbers)
    corrections: list[str] = []
    renamed_count = sum(original != normalized for original, normalized in renamed.items())
    if renamed_count:
        corrections.append(f"Normalized {renamed_count} column name(s).")

    latitude_column = selected.get("latitude")
    longitude_column = selected.get("longitude")
    wkt_column = selected.get("wkt")
    if latitude_column and longitude_column:
        latitude_original = working[latitude_column].copy()
        longitude_original = working[longitude_column].copy()
        latitude = pd.to_numeric(latitude_original, errors="coerce").copy()
        longitude = pd.to_numeric(longitude_original, errors="coerce").copy()
        missing_coordinates = _blank_values(latitude_original) | _blank_values(
            longitude_original
        )
        invalid_wkt = pd.Series(False, index=working.index)
    elif wkt_column:
        wkt_original = working[wkt_column].copy()
        latitude, longitude, missing_coordinates, invalid_wkt = _wkt_coordinates(
            wkt_original
        )
        latitude_original = latitude.copy()
        longitude_original = longitude.copy()
        cleaned["wkt_original"] = wkt_original
        derived = int((~missing_coordinates & ~invalid_wkt).sum())
        if derived:
            corrections.append(f"Derived coordinates from WKT for {derived} row(s).")
    else:
        if selected.get("address"):
            raise CleaningError(
                "This dataset has addresses but no mapped coordinates. Configure a geocoding "
                "provider before cleaning an address-only dataset."
            )
        raise CleaningError(
            "Map both latitude and longitude columns, or map a WKT point geometry column."
        )

    numeric_pair = latitude.notna() & longitude.notna()
    normal_valid = latitude.between(-90, 90) & longitude.between(-180, 180)
    swapped_valid = longitude.between(-90, 90) & latitude.between(-180, 180)
    swap_candidates = numeric_pair & ~normal_valid & swapped_valid & ~missing_coordinates
    swaps_applied = int(swap_candidates.sum()) if auto_swap_coordinates else 0
    if swaps_applied:
        old_latitude = latitude.copy()
        latitude.loc[swap_candidates] = longitude.loc[swap_candidates]
        longitude.loc[swap_candidates] = old_latitude.loc[swap_candidates]
        corrections.append(
            f"Swapped likely reversed latitude/longitude values for {swaps_applied} row(s)."
        )

    final_valid = latitude.between(-90, 90) & longitude.between(-180, 180)
    invalid_coordinates = ~missing_coordinates & (~final_valid | invalid_wkt)
    cleaned["latitude_original"] = latitude_original
    cleaned["longitude_original"] = longitude_original
    cleaned["latitude"] = latitude
    cleaned["longitude"] = longitude

    for field in (
        "location_id",
        "location_name",
        "address",
        "city",
        "state_region",
        "postal_code",
        "country",
        "weight",
    ):
        column = selected.get(field)
        if column:
            cleaned[field] = working[column]

    if "location_id" in cleaned:
        identifiers = cleaned["location_id"].astype("string").str.strip()
        identifiers_present = identifiers.notna() & identifiers.ne("")
        duplicate_ids = identifiers_present & identifiers.duplicated(keep=False)
    else:
        duplicate_ids = pd.Series(False, index=cleaned.index)

    geographically_valid = ~missing_coordinates & ~invalid_coordinates
    duplicate_coordinates = pd.Series(False, index=cleaned.index)
    duplicate_coordinates.loc[geographically_valid] = cleaned.loc[
        geographically_valid, ["latitude", "longitude"]
    ].duplicated(keep=False)

    issue_lists: list[list[str]] = [[] for _ in range(len(cleaned))]
    for index in cleaned.index[missing_coordinates]:
        issue_lists[index].append("Missing latitude or longitude")
    for index in cleaned.index[invalid_coordinates]:
        issue_lists[index].append("Coordinate is non-numeric or outside the valid range")
    for index in cleaned.index[duplicate_ids]:
        issue_lists[index].append("Duplicate location ID")
    for index in cleaned.index[duplicate_coordinates]:
        issue_lists[index].append("Duplicate coordinate")
    if auto_swap_coordinates:
        for index in cleaned.index[swap_candidates]:
            issue_lists[index].append("Latitude/longitude values were swapped automatically")
    else:
        for index in cleaned.index[swap_candidates]:
            issue_lists[index].append("Latitude/longitude values appear to be swapped")

    rejected_mask = missing_coordinates | invalid_coordinates
    cleaned["row_status"] = [
        "rejected"
        if rejected_mask.iloc[index]
        else "valid_with_warnings"
        if issue_lists[index]
        else "valid"
        for index in range(len(cleaned))
    ]
    cleaned["issue_description"] = ["; ".join(issues) for issues in issue_lists]

    warnings: list[str] = []
    duplicate_id_count = int(duplicate_ids.sum())
    duplicate_coordinate_count = int(duplicate_coordinates.sum())
    if duplicate_id_count:
        warnings.append(
            f"{duplicate_id_count} row(s) share a location ID; they were retained and flagged."
        )
    if duplicate_coordinate_count:
        warnings.append(
            f"{duplicate_coordinate_count} row(s) share coordinates; "
            "they were retained and flagged."
        )
    if "location_id" not in cleaned:
        warnings.append("No location ID was mapped; downstream outputs will use row numbers.")
    if not auto_swap_coordinates and swap_candidates.any():
        warnings.append(
            f"{int(swap_candidates.sum())} row(s) appear to have swapped coordinates "
            "and were rejected."
        )

    valid = cleaned.loc[~rejected_mask].reset_index(drop=True)
    rejected = cleaned.loc[rejected_mask].reset_index(drop=True)
    duplicate_records = int((duplicate_ids | duplicate_coordinates).sum())
    quality = QualityReport(
        input_rows=input_rows,
        total_rows=len(cleaned),
        valid_rows=len(valid),
        rejected_rows=len(rejected),
        blank_rows_removed=blank_rows_removed,
        missing_coordinates=int(missing_coordinates.sum()),
        invalid_coordinates=int(invalid_coordinates.sum()),
        duplicate_ids=duplicate_id_count,
        duplicate_coordinates=duplicate_coordinate_count,
        duplicate_records=duplicate_records,
        corrections_applied=corrections,
        warnings=warnings,
    )
    return CleaningResult(valid=valid, rejected=rejected, quality=quality)
