import pandas as pd

from app.services.cleaning import clean_dataset
from app.services.detection import (
    detect_fields,
    detected_mapping,
    likely_swapped_columns,
)
from app.services.ingestion import display_filename, safe_filename


def _by_field(frame: pd.DataFrame):
    return {detection.field: detection for detection in detect_fields(frame)}


def test_preserves_safe_original_filename_while_sanitizing_storage_name():
    supplied = r"C:\incoming\Client locations – México.xlsx"

    assert display_filename(supplied) == "Client locations – México.xlsx"
    assert safe_filename(supplied) == "Client_locations_M_xico.xlsx"


def test_detects_business_and_coordinate_fields_with_evidence():
    frame = pd.DataFrame(
        {
            "Store ID": ["MX-01", "MX-02", "MX-03"],
            "Store Name": ["Centro", "Norte", "Sur"],
            "LATITUDE": [19.4326, "19.45", 19.38],
            "Longitude": [-99.1332, "-99.15", -99.11],
            "Annual Revenue": [12_000, 9_500, 10_100],
            "City": ["Mexico City"] * 3,
        }
    )

    detections = _by_field(frame)

    assert detections["location_id"].column == "Store ID"
    assert detections["location_name"].column == "Store Name"
    assert detections["latitude"].column == "LATITUDE"
    assert detections["longitude"].column == "Longitude"
    assert detections["weight"].column == "Annual Revenue"
    assert detections["latitude"].confidence >= 0.95
    assert detections["longitude"].confidence >= 0.95
    assert "100.0% form a valid latitude/longitude pair" in detections["latitude"].explanation


def test_does_not_invent_coordinates_for_address_only_data():
    frame = pd.DataFrame(
        {
            "Street Address": ["1 Reforma", "2 Reforma"],
            "City": ["Mexico City", "Mexico City"],
            "Sales": [100, 200],
        }
    )

    detections = _by_field(frame)

    assert detections["address"].column == "Street Address"
    assert detections["latitude"].column is None
    assert detections["longitude"].column is None


def test_detects_address_state_and_zip_fields():
    frame = pd.DataFrame(
        {
            "Street Address": ["1 Main St", "2 Main St"],
            "City": ["Boston", "Cambridge"],
            "State": ["MA", "MA"],
            "ZIP Code": ["02108", "02139"],
            "Country": ["US", "US"],
            "Latitude": [42.36, 42.37],
            "Longitude": [-71.06, -71.10],
        }
    )

    mapping = detected_mapping(detect_fields(frame))

    assert mapping["address"] == "Street Address"
    assert mapping["city"] == "City"
    assert mapping["state_region"] == "State"
    assert mapping["postal_code"] == "ZIP Code"
    assert mapping["country"] == "Country"


def test_flags_columns_whose_ranges_strongly_suggest_a_swap():
    frame = pd.DataFrame(
        {
            "Latitude": [-99.13, -99.20, -99.08],
            "Longitude": [19.43, 19.51, 19.36],
        }
    )

    detections = _by_field(frame)

    assert likely_swapped_columns(frame, "Latitude", "Longitude")
    assert "may be swapped" in detections["latitude"].explanation


def test_cleaning_keeps_usable_duplicates_rejects_bad_coordinates_and_applies_swap():
    frame = pd.DataFrame(
        {
            " Store ID ": ["A", "A", "B", "C", "D", "E", None],
            "Store Name": ["One", "Two", "Three", "Four", "Five", "Six", None],
            " LAT ": [19.0, 19.1, 19.0, "", 120, -99.2, None],
            "LON ": [-99.0, -99.1, -99.0, -99.3, 250, 19.4, None],
        }
    )
    mapping = {
        "location_id": " Store ID ",
        "location_name": "Store Name",
        "latitude": " LAT ",
        "longitude": "LON ",
    }

    result = clean_dataset(frame, mapping)

    assert result.quality.model_dump() == {
        "input_rows": 7,
        "total_rows": 6,
        "valid_rows": 4,
        "rejected_rows": 2,
        "blank_rows_removed": 1,
        "missing_coordinates": 1,
        "invalid_coordinates": 1,
        "duplicate_ids": 2,
        "duplicate_coordinates": 2,
        "duplicate_records": 3,
        "corrections_applied": [
            "Normalized 4 column name(s).",
            "Swapped likely reversed latitude/longitude values for 1 row(s).",
        ],
        "warnings": [
            "2 row(s) share a location ID; they were retained and flagged.",
            "2 row(s) share coordinates; they were retained and flagged.",
        ],
    }
    swapped = result.valid.loc[result.valid["location_id"] == "E"].iloc[0]
    assert swapped["latitude"] == 19.4
    assert swapped["longitude"] == -99.2
    assert swapped["latitude_original"] == -99.2
    assert swapped["longitude_original"] == 19.4
    assert "swapped automatically" in swapped["issue_description"]
    assert set(result.rejected["row_status"]) == {"rejected"}


def test_cleaning_canonicalizes_mapped_address_fields_in_valid_and_rejected_rows():
    frame = pd.DataFrame(
        {
            "Store ID": ["US-01", "US-02"],
            "Street Address": ["1 Main St", "2 Main St"],
            "Municipality": ["Boston", "Cambridge"],
            "State/Province": ["MA", "MA"],
            "ZIP Code": ["02108", "02139"],
            "Country Code": ["US", "US"],
            "LAT": [42.36, None],
            "LON": [-71.06, -71.10],
        }
    )
    mapping = {
        "location_id": "Store ID",
        "address": "Street Address",
        "city": "Municipality",
        "state_region": "State/Province",
        "postal_code": "ZIP Code",
        "country": "Country Code",
        "latitude": "LAT",
        "longitude": "LON",
    }

    result = clean_dataset(frame, mapping)

    fields = ["address", "city", "state_region", "postal_code", "country"]
    assert result.valid.loc[0, fields].tolist() == [
        "1 Main St",
        "Boston",
        "MA",
        "02108",
        "US",
    ]
    assert result.rejected.loc[0, fields].tolist() == [
        "2 Main St",
        "Cambridge",
        "MA",
        "02139",
        "US",
    ]
    assert {
        "street_address",
        "municipality",
        "state_province",
        "zip_code",
        "country_code",
    }.issubset(result.valid.columns)


def test_cleaning_can_derive_coordinates_from_wkt_without_discarding_failures():
    frame = pd.DataFrame(
        {
            "Site": ["A", "B", "C"],
            "Geometry": [
                "POINT (-99.1332 19.4326)",
                "LINESTRING (-99 19, -98 20)",
                None,
            ],
        }
    )
    mapping = {"location_id": "Site", "wkt": "Geometry"}

    result = clean_dataset(frame, mapping)

    assert result.quality.valid_rows == 1
    assert result.quality.rejected_rows == 2
    assert result.quality.missing_coordinates == 1
    assert result.quality.invalid_coordinates == 1
    assert result.valid.loc[0, "latitude"] == 19.4326
    assert result.valid.loc[0, "longitude"] == -99.1332
    assert detected_mapping(detect_fields(frame))["wkt"] == "Geometry"
