import hashlib
import json
import re
import unicodedata
from dataclasses import dataclass
from pathlib import Path
from typing import TYPE_CHECKING, Any
from uuid import uuid4

import pandas as pd
from pandas.api.types import infer_dtype

if TYPE_CHECKING:
    from fastapi import UploadFile
else:
    UploadFile = Any


ALLOWED_EXTENSIONS = {".csv", ".xls", ".xlsx"}
GENERIC_MIME_TYPES = {"", "application/octet-stream", "binary/octet-stream"}
MIME_TYPES = {
    ".csv": {"text/csv", "application/csv", "text/plain", "application/vnd.ms-excel"},
    ".xls": {"application/vnd.ms-excel"},
    ".xlsx": {
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "application/zip",
    },
}


class IngestionError(ValueError):
    """An uploaded file cannot be safely read."""


class UploadTooLargeError(IngestionError):
    pass


class UnsupportedFileError(IngestionError):
    pass


@dataclass(frozen=True)
class SavedUpload:
    original_filename: str
    path: Path
    extension: str
    content_type: str | None
    size_bytes: int
    fingerprint: str


def display_filename(filename: str | None) -> str:
    if not filename or "\x00" in filename:
        raise UnsupportedFileError("The uploaded file must have a valid filename.")
    basename = filename.replace("\\", "/").rsplit("/", 1)[-1]
    basename = unicodedata.normalize("NFKC", basename).strip()
    basename = "".join(
        character
        for character in basename
        if not unicodedata.category(character).startswith("C")
    ).strip()
    if not basename:
        raise UnsupportedFileError("The uploaded file must have a valid filename.")
    suffix = Path(basename).suffix
    if len(basename) > 255:
        basename = f"{Path(basename).stem[: 255 - len(suffix)]}{suffix}"
    return basename


def safe_filename(filename: str | None) -> str:
    basename = display_filename(filename)
    stem, extension = Path(basename).stem, Path(basename).suffix.lower()
    if not stem or extension not in ALLOWED_EXTENSIONS:
        allowed = ", ".join(sorted(ALLOWED_EXTENSIONS))
        raise UnsupportedFileError(f"Upload a supported file type: {allowed}.")
    clean_stem = re.sub(r"[^A-Za-z0-9._-]+", "_", stem).strip("._-") or "dataset"
    return f"{clean_stem[:200]}{extension}"


def validate_mime_type(extension: str, content_type: str | None) -> None:
    mime = (content_type or "").lower().split(";", 1)[0].strip()
    if mime not in GENERIC_MIME_TYPES and mime not in MIME_TYPES[extension]:
        raise UnsupportedFileError(
            f"The file content type '{mime}' does not match a {extension} file."
        )


async def save_upload(
    upload: UploadFile,
    destination: Path,
    max_bytes: int,
    internal_id: str | None = None,
) -> SavedUpload:
    original_filename = display_filename(upload.filename)
    filename = safe_filename(original_filename)
    extension = Path(filename).suffix.lower()
    validate_mime_type(extension, upload.content_type)
    destination.mkdir(parents=True, exist_ok=True)
    path = destination / f"{internal_id or uuid4()}{extension}"
    digest = hashlib.sha256()
    size = 0

    try:
        with path.open("xb") as output:
            while chunk := await upload.read(1024 * 1024):
                size += len(chunk)
                if size > max_bytes:
                    raise UploadTooLargeError(
                        f"The file exceeds the {max_bytes // (1024 * 1024)} MB upload limit."
                    )
                digest.update(chunk)
                output.write(chunk)
    except Exception:
        path.unlink(missing_ok=True)
        raise

    if size == 0:
        path.unlink(missing_ok=True)
        raise IngestionError("The uploaded file is empty.")

    return SavedUpload(
        original_filename=original_filename,
        path=path,
        extension=extension,
        content_type=upload.content_type,
        size_bytes=size,
        fingerprint=digest.hexdigest(),
    )


def workbook_sheets(path: Path) -> list[str]:
    if path.suffix.lower() == ".csv":
        return []
    engine = "openpyxl" if path.suffix.lower() == ".xlsx" else "xlrd"
    try:
        with pd.ExcelFile(path, engine=engine) as workbook:
            return [str(sheet) for sheet in workbook.sheet_names]
    except Exception as exc:
        raise IngestionError(
            "The Excel workbook could not be read. Confirm that it is not corrupted "
            "or password-protected."
        ) from exc


def read_table(path: Path, sheet: str | None = None) -> tuple[pd.DataFrame, str | None]:
    extension = path.suffix.lower()
    try:
        if extension == ".csv":
            if sheet:
                raise IngestionError("CSV files do not contain workbook sheets.")
            try:
                frame = pd.read_csv(path, encoding="utf-8-sig")
            except UnicodeDecodeError:
                frame = pd.read_csv(path, encoding="latin-1")
            selected_sheet = None
        elif extension in {".xls", ".xlsx"}:
            sheets = workbook_sheets(path)
            if not sheets:
                raise IngestionError("The workbook contains no worksheets.")
            selected_sheet = sheet or sheets[0]
            if selected_sheet not in sheets:
                raise IngestionError(
                    f"Worksheet '{selected_sheet}' was not found. "
                    f"Available sheets: {', '.join(sheets)}."
                )
            engine = "openpyxl" if extension == ".xlsx" else "xlrd"
            frame = pd.read_excel(path, sheet_name=selected_sheet, engine=engine)
        else:
            raise UnsupportedFileError("The stored dataset has an unsupported file type.")
    except IngestionError:
        raise
    except (pd.errors.EmptyDataError, pd.errors.ParserError) as exc:
        raise IngestionError("The dataset is empty or malformed and could not be parsed.") from exc
    except Exception as exc:
        raise IngestionError(
            "The dataset could not be read. Confirm that the file is valid and "
            "not password-protected."
        ) from exc

    frame.columns = [str(column).strip() for column in frame.columns]
    if not len(frame.columns):
        raise IngestionError("The dataset does not contain any columns.")
    if frame.empty:
        raise IngestionError("The selected dataset or worksheet does not contain any data rows.")
    return frame, selected_sheet


def inferred_types(frame: pd.DataFrame) -> dict[str, str]:
    return {
        str(column): infer_dtype(frame[column].dropna(), skipna=True)
        for column in frame.columns
    }


def blank_row_mask(frame: pd.DataFrame) -> pd.Series:
    return pd.DataFrame(
        {
            column: frame[column].isna()
            | frame[column].astype("string").str.strip().eq("").fillna(False)
            for column in frame.columns
        }
    ).all(axis=1)


def data_quality_issues(frame: pd.DataFrame) -> list[str]:
    issues: list[str] = []
    blank_rows = int(blank_row_mask(frame).sum())
    if blank_rows:
        issues.append(f"{blank_rows:,} entirely blank row(s) will be removed during cleaning.")

    unnamed = [
        column
        for column in frame.columns
        if not column or column.lower().startswith("unnamed:")
    ]
    if unnamed:
        issues.append(f"{len(unnamed)} column(s) have blank or generated names.")

    duplicate_names = int(pd.Index(frame.columns).duplicated().sum())
    if duplicate_names:
        issues.append(f"{duplicate_names} duplicate column name(s) need review.")

    missing = frame.isna() | frame.astype("string").apply(lambda column: column.str.strip().eq(""))
    high_missing = [
        f"{column} ({rate:.0%})"
        for column, rate in missing.mean().items()
        if 0 < rate <= 1 and rate >= 0.25
    ]
    if high_missing:
        issues.append("High missing-value rates: " + ", ".join(high_missing[:5]) + ".")

    if len(frame) > 10_000:
        issues.append(
            "This dataset exceeds 10,000 rows; preview and cleaning are supported, "
            "but geospatial analysis may take longer."
        )
    return issues


def preview_records(frame: pd.DataFrame, limit: int = 30) -> list[dict]:
    return json.loads(frame.head(limit).to_json(orient="records", date_format="iso"))
