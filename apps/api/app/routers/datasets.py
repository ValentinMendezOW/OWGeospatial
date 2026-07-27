from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_session
from ..models import DatasetRecord
from ..schemas import (
    CleanRequest,
    CleanResponse,
    DatasetDetail,
    FieldDetection,
    FieldMapping,
    FieldMappingRequest,
    FieldMappingResponse,
    PreviewResponse,
)
from ..services.cleaning import CleaningError, clean_dataset, validate_mapping
from ..services.detection import detect_fields, detected_mapping
from ..services.ingestion import (
    IngestionError,
    UnsupportedFileError,
    UploadTooLargeError,
    data_quality_issues,
    inferred_types,
    preview_records,
    read_table,
    save_upload,
    workbook_sheets,
)


router = APIRouter(prefix="/datasets", tags=["datasets"])


def _dataset_or_404(session: Session, dataset_id: str) -> DatasetRecord:
    dataset = session.get(DatasetRecord, dataset_id)
    if not dataset:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Dataset not found. It may have been removed or the ID is incorrect.",
        )
    return dataset


def _detail(dataset: DatasetRecord) -> DatasetDetail:
    return DatasetDetail(
        id=dataset.id,
        original_filename=dataset.original_filename,
        file_extension=dataset.file_extension,
        content_type=dataset.content_type,
        size_bytes=dataset.size_bytes,
        fingerprint=dataset.fingerprint,
        sheets=list(dataset.sheets_json or []),
        selected_sheet=dataset.selected_sheet,
        row_count=dataset.row_count,
        column_count=dataset.column_count,
        columns=list(dataset.columns_json or []),
        inferred_types=dict(dataset.inferred_types_json or {}),
        data_quality_issues=list(dataset.data_quality_issues_json or []),
        detections=[
            FieldDetection.model_validate(detection)
            for detection in dataset.detected_fields_json or []
        ],
        mapping=FieldMapping.model_validate(dataset.field_mapping_json or {}),
        cleaned=bool(dataset.cleaned_path),
        created_at=dataset.created_at,
    )


def _raise_dataset_error(exc: Exception) -> None:
    if isinstance(exc, UploadTooLargeError):
        code = status.HTTP_413_REQUEST_ENTITY_TOO_LARGE
    elif isinstance(exc, UnsupportedFileError):
        code = status.HTTP_415_UNSUPPORTED_MEDIA_TYPE
    else:
        code = status.HTTP_422_UNPROCESSABLE_ENTITY
    raise HTTPException(status_code=code, detail=str(exc)) from exc


@router.post(
    "/upload",
    response_model=DatasetDetail,
    status_code=status.HTTP_201_CREATED,
)
async def upload_dataset(
    file: UploadFile = File(...),
    selected_sheet: str | None = Form(default=None),
    session: Session = Depends(get_session),
) -> DatasetDetail:
    dataset_id = str(uuid4())
    saved = None
    try:
        saved = await save_upload(
            file, settings.upload_dir, settings.max_upload_bytes, dataset_id
        )
        frame, selected_sheet = read_table(saved.path, selected_sheet)
        sheets = workbook_sheets(saved.path)
        detections = detect_fields(frame)
        mapping = detected_mapping(detections)
        dataset = DatasetRecord(
            id=dataset_id,
            original_filename=saved.original_filename,
            upload_path=str(saved.path),
            file_extension=saved.extension,
            content_type=saved.content_type,
            size_bytes=saved.size_bytes,
            fingerprint=saved.fingerprint,
            sheets_json=sheets,
            selected_sheet=selected_sheet,
            row_count=len(frame),
            column_count=len(frame.columns),
            columns_json=[str(column) for column in frame.columns],
            inferred_types_json=inferred_types(frame),
            data_quality_issues_json=data_quality_issues(frame),
            detected_fields_json=[
                detection.model_dump(mode="json") for detection in detections
            ],
            field_mapping_json=mapping,
        )
        session.add(dataset)
        session.commit()
        session.refresh(dataset)
        return _detail(dataset)
    except (IngestionError, CleaningError) as exc:
        if saved:
            saved.path.unlink(missing_ok=True)
        _raise_dataset_error(exc)
    except Exception:
        if saved:
            saved.path.unlink(missing_ok=True)
        session.rollback()
        raise


@router.get("/{dataset_id}", response_model=DatasetDetail)
def get_dataset(
    dataset_id: str, session: Session = Depends(get_session)
) -> DatasetDetail:
    return _detail(_dataset_or_404(session, dataset_id))


@router.get("/{dataset_id}/preview", response_model=PreviewResponse)
def preview_dataset(
    dataset_id: str,
    sheet: str | None = Query(default=None),
    limit: int = Query(default=30, ge=1, le=50),
    session: Session = Depends(get_session),
) -> PreviewResponse:
    dataset = _dataset_or_404(session, dataset_id)
    try:
        frame, selected_sheet = read_table(
            Path(dataset.upload_path), sheet if sheet is not None else dataset.selected_sheet
        )
    except IngestionError as exc:
        _raise_dataset_error(exc)
    detections = detect_fields(frame)
    return PreviewResponse(
        dataset_id=dataset.id,
        sheet=selected_sheet,
        row_count=len(frame),
        column_count=len(frame.columns),
        columns=[str(column) for column in frame.columns],
        inferred_types=inferred_types(frame),
        rows=preview_records(frame, limit),
        data_quality_issues=data_quality_issues(frame),
        detections=detections,
    )


@router.post("/{dataset_id}/field-mapping", response_model=FieldMappingResponse)
def save_field_mapping(
    dataset_id: str,
    request: FieldMappingRequest,
    session: Session = Depends(get_session),
) -> FieldMappingResponse:
    dataset = _dataset_or_404(session, dataset_id)
    try:
        frame, selected_sheet = read_table(
            Path(dataset.upload_path), request.selected_sheet or dataset.selected_sheet
        )
        mapping = request.mapping.model_dump(exclude_none=True)
        validate_mapping(frame, mapping)
    except (IngestionError, CleaningError) as exc:
        _raise_dataset_error(exc)

    detections = detect_fields(frame)
    dataset.selected_sheet = selected_sheet
    dataset.row_count = len(frame)
    dataset.column_count = len(frame.columns)
    dataset.columns_json = [str(column) for column in frame.columns]
    dataset.inferred_types_json = inferred_types(frame)
    dataset.data_quality_issues_json = data_quality_issues(frame)
    dataset.detected_fields_json = [
        detection.model_dump(mode="json") for detection in detections
    ]
    dataset.field_mapping_json = mapping
    dataset.cleaned_path = None
    dataset.rejected_path = None
    dataset.quality_report_json = {}
    session.commit()

    return FieldMappingResponse(
        dataset_id=dataset.id,
        selected_sheet=selected_sheet,
        mapping=request.mapping,
        detections=detections,
    )


@router.post("/{dataset_id}/clean", response_model=CleanResponse)
def clean_uploaded_dataset(
    dataset_id: str,
    request: CleanRequest,
    session: Session = Depends(get_session),
) -> CleanResponse:
    dataset = _dataset_or_404(session, dataset_id)
    try:
        frame, selected_sheet = read_table(
            Path(dataset.upload_path), request.selected_sheet or dataset.selected_sheet
        )
        if request.mapping:
            mapping_model = request.mapping
        elif dataset.field_mapping_json:
            mapping_model = FieldMapping.model_validate(dataset.field_mapping_json)
        else:
            mapping_model = FieldMapping(**detected_mapping(detect_fields(frame)))
        mapping = mapping_model.model_dump(exclude_none=True)
        result = clean_dataset(
            frame,
            mapping,
            auto_swap_coordinates=request.auto_swap_coordinates,
        )
    except (IngestionError, CleaningError) as exc:
        _raise_dataset_error(exc)

    output_dir = settings.cleaned_dir / dataset.id
    output_dir.mkdir(parents=True, exist_ok=True)
    cleaned_path = output_dir / "cleaned.csv"
    rejected_path = output_dir / "rejected_records.csv"
    result.valid.to_csv(cleaned_path, index=False)
    result.rejected.to_csv(rejected_path, index=False)

    dataset.selected_sheet = selected_sheet
    dataset.field_mapping_json = mapping
    dataset.cleaning_config_json = {
        "auto_swap_coordinates": request.auto_swap_coordinates,
        "canonical_coordinate_columns": ["latitude", "longitude"],
    }
    dataset.quality_report_json = result.quality.model_dump(mode="json")
    dataset.cleaned_path = str(cleaned_path)
    dataset.rejected_path = str(rejected_path)
    session.commit()

    return CleanResponse(
        dataset_id=dataset.id,
        selected_sheet=selected_sheet,
        mapping=mapping_model,
        quality=result.quality,
        valid_preview=preview_records(result.valid, settings.preview_rows),
        rejected_preview=preview_records(result.rejected, settings.preview_rows),
        artifacts={
            "cleaned_csv": f"{settings.api_prefix}/datasets/{dataset.id}/cleaned.csv",
            "rejected_csv": f"{settings.api_prefix}/datasets/{dataset.id}/rejected.csv",
        },
    )


@router.get("/{dataset_id}/cleaned.csv", include_in_schema=False)
def download_cleaned_dataset(
    dataset_id: str, session: Session = Depends(get_session)
) -> FileResponse:
    dataset = _dataset_or_404(session, dataset_id)
    if not dataset.cleaned_path or not Path(dataset.cleaned_path).is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Cleaned data is not available. Clean the dataset first.",
        )
    return FileResponse(
        dataset.cleaned_path,
        media_type="text/csv",
        filename=f"{Path(dataset.original_filename).stem}_cleaned.csv",
    )


@router.get("/{dataset_id}/rejected.csv", include_in_schema=False)
def download_rejected_dataset(
    dataset_id: str, session: Session = Depends(get_session)
) -> FileResponse:
    dataset = _dataset_or_404(session, dataset_id)
    if not dataset.rejected_path or not Path(dataset.rejected_path).is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Rejected-record data is not available. Clean the dataset first.",
        )
    return FileResponse(
        dataset.rejected_path,
        media_type="text/csv",
        filename=f"{Path(dataset.original_filename).stem}_rejected.csv",
    )
