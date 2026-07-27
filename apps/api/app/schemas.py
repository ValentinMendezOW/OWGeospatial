from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator


SemanticField = Literal[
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
]


class FieldDetection(BaseModel):
    field: SemanticField
    column: str | None = None
    confidence: float = Field(ge=0, le=1)
    explanation: str
    alternatives: list[str] = Field(default_factory=list)


class FieldMapping(BaseModel):
    model_config = ConfigDict(extra="forbid")

    location_id: str | None = None
    location_name: str | None = None
    latitude: str | None = None
    longitude: str | None = None
    wkt: str | None = None
    address: str | None = None
    city: str | None = None
    state_region: str | None = None
    postal_code: str | None = None
    country: str | None = None
    weight: str | None = None

    @model_validator(mode="after")
    def coordinates_are_distinct(self) -> "FieldMapping":
        if self.latitude and self.latitude == self.longitude:
            raise ValueError("Latitude and longitude must use different columns.")
        return self


class DatasetDetail(BaseModel):
    id: str
    original_filename: str
    file_extension: str
    content_type: str | None
    size_bytes: int
    fingerprint: str
    sheets: list[str]
    selected_sheet: str | None
    row_count: int
    column_count: int
    columns: list[str]
    inferred_types: dict[str, str]
    data_quality_issues: list[str]
    detections: list[FieldDetection]
    mapping: FieldMapping
    cleaned: bool
    created_at: datetime


class PreviewResponse(BaseModel):
    dataset_id: str
    sheet: str | None
    row_count: int
    column_count: int
    columns: list[str]
    inferred_types: dict[str, str]
    rows: list[dict]
    data_quality_issues: list[str]
    detections: list[FieldDetection]


class FieldMappingRequest(BaseModel):
    mapping: FieldMapping
    selected_sheet: str | None = None


class FieldMappingResponse(BaseModel):
    dataset_id: str
    selected_sheet: str | None
    mapping: FieldMapping
    detections: list[FieldDetection]


class CleanRequest(BaseModel):
    mapping: FieldMapping | None = None
    selected_sheet: str | None = None
    auto_swap_coordinates: bool = True


class QualityReport(BaseModel):
    input_rows: int
    total_rows: int
    valid_rows: int
    rejected_rows: int
    blank_rows_removed: int
    missing_coordinates: int
    invalid_coordinates: int
    duplicate_ids: int
    duplicate_coordinates: int
    duplicate_records: int
    corrections_applied: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)


class CleanResponse(BaseModel):
    dataset_id: str
    selected_sheet: str | None
    mapping: FieldMapping
    quality: QualityReport
    valid_preview: list[dict]
    rejected_preview: list[dict]
    artifacts: dict[str, str]


class HealthResponse(BaseModel):
    status: Literal["ok"]
    service: str
    version: str
    database: Literal["ok"]
    max_upload_mb: int
