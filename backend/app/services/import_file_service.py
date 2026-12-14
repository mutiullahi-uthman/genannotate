import csv
import json
from dataclasses import dataclass
from io import BytesIO, StringIO
from itertools import chain
from pathlib import Path
from zipfile import BadZipFile


XLSX_HEADER_SEARCH_ROWS = 10
XLSX_REQUIRED_HEADERS = {
    "record_id",
    "language",
    "instrument",
    "item_id",
    "transcript",
}


class ImportFileError(ValueError):
    pass


@dataclass(frozen=True)
class ParsedImportFile:
    columns: tuple[str, ...]
    rows: list[dict[str, object]]
    row_numbers: tuple[int, ...]
    header_row_number: int | None = None


def parse_import_file(
    file_name: str,
    contents: bytes,
) -> ParsedImportFile:
    extension = Path(file_name).suffix.lower()

    if extension == ".csv":
        return _parse_csv(contents)
    if extension == ".json":
        return _parse_json(contents)
    if extension == ".xlsx":
        return _parse_xlsx(contents)

    unsupported_format = extension or "no file extension"
    raise ImportFileError(
        f"Unsupported file format '{unsupported_format}'. Choose a .csv, "
        ".xlsx, or .json file, or export the file to one of those formats."
    )


class ImportFileService:
    def __init__(self, blob_storage=None):
        self.blob_storage = blob_storage

    def read_job_file(self, job, db) -> ParsedImportFile:
        from app.models.dataset_file import DatasetFile

        dataset_file = (
            db.query(DatasetFile)
            .filter(DatasetFile.id == job.dataset_file_id)
            .first()
        )
        if dataset_file is None:
            raise ImportFileError(
                "The uploaded source file was not found."
            )
        if dataset_file.dataset_id != job.dataset_id:
            raise ImportFileError(
                "The uploaded source file does not belong to this dataset."
            )
        if not dataset_file.upload_complete:
            raise ImportFileError(
                "The uploaded source file has not been completed."
            )

        if self.blob_storage is None:
            from app.services.blob_storage_service import BlobStorageService

            self.blob_storage = BlobStorageService()

        contents = self.blob_storage.download_file(
            dataset_file.object_key
        )
        return parse_import_file(
            dataset_file.file_name,
            contents,
        )


def _parse_csv(contents: bytes) -> ParsedImportFile:
    try:
        text = contents.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise ImportFileError(
            "CSV file is not valid UTF-8. Re-save or export it as a "
            "UTF-8-encoded CSV file."
        ) from exc

    reader = csv.DictReader(StringIO(text, newline=""))
    if not reader.fieldnames:
        raise ImportFileError(
            "CSV file has no header row. Add the column names as the first "
            "row, then upload it again."
        )

    columns = _normalize_columns(
        reader.fieldnames,
        header_row_number=1,
    )
    rows = []
    row_numbers = []

    try:
        for row in reader:
            if None in row:
                raise ImportFileError(
                    f"Row {reader.line_num} has more values than the header. "
                    "Check for extra delimiters in that row or add the "
                    "missing column name to header row 1."
                )

            rows.append(
                _normalize_row(row)
            )
            row_numbers.append(reader.line_num)
    except csv.Error as exc:
        raise ImportFileError(
            f"CSV could not be parsed near row {reader.line_num}: {exc}. "
            "Check the delimiters and quotation marks on that row."
        ) from exc

    return ParsedImportFile(
        columns=columns,
        rows=rows,
        row_numbers=tuple(row_numbers),
        header_row_number=1,
    )


def _parse_json(contents: bytes) -> ParsedImportFile:
    try:
        data = json.loads(contents.decode("utf-8-sig"))
    except UnicodeDecodeError as exc:
        raise ImportFileError(
            "JSON file is not valid UTF-8. Re-save it with UTF-8 encoding."
        ) from exc
    except json.JSONDecodeError as exc:
        raise ImportFileError(
            f"Invalid JSON at line {exc.lineno}, column {exc.colno}. "
            "Correct the JSON syntax at that location."
        ) from exc

    if not isinstance(data, list):
        raise ImportFileError(
            "JSON must be a top-level array of record objects. Put each "
            "record in an object inside the array, then upload it again."
        )
    for record_number, row in enumerate(data, start=1):
        if not isinstance(row, dict):
            raise ImportFileError(
                f"JSON record {record_number} is not an object. Replace it "
                "with an object containing the record's fields."
            )

    rows = [
        _normalize_row(row, record_number=record_number)
        for record_number, row in enumerate(data, start=1)
    ]
    columns = tuple(
        dict.fromkeys(
            column
            for row in rows
            for column in row
        )
    )

    return ParsedImportFile(
        columns=columns,
        rows=rows,
        row_numbers=tuple(
            range(1, len(rows) + 1)
        ),
    )


def _parse_xlsx(contents: bytes) -> ParsedImportFile:
    try:
        from openpyxl import load_workbook
        from openpyxl.utils.exceptions import InvalidFileException
    except ImportError as exc:
        raise ImportFileError(
            "XLSX support is unavailable; install the openpyxl dependency."
        ) from exc

    try:
        workbook = load_workbook(
            BytesIO(contents),
            read_only=True,
            data_only=True,
        )
    except (BadZipFile, InvalidFileException, OSError, ValueError) as exc:
        raise ImportFileError(
            "This file is not a readable .xlsx workbook. Open it in Excel "
            "or a compatible spreadsheet app, save it as an .xlsx file, "
            "and upload it again."
        ) from exc

    try:
        worksheet = workbook.active
        rows_iterator = worksheet.iter_rows(values_only=True)
        leading_rows = []
        for _, row in zip(
            range(XLSX_HEADER_SEARCH_ROWS),
            rows_iterator,
        ):
            leading_rows.append(row)

        if not leading_rows:
            raise ImportFileError(
                "XLSX worksheet is empty. Add a header row and data rows, "
                "then upload it again."
            )

        header_index = max(
            range(len(leading_rows)),
            key=lambda index: len(
                XLSX_REQUIRED_HEADERS
                & {
                    _normalize_column(value)
                    for value in leading_rows[index]
                }
            ),
        )
        header_row_number = header_index + 1
        header = leading_rows[header_index]
        header_values = list(header)
        while header_values and _is_blank(header_values[-1]):
            header_values.pop()
        if not header_values:
            raise ImportFileError(
                f"XLSX row {header_row_number} is blank. Add the column "
                "names to this row, then upload the workbook again."
            )
        if _is_blank(header_values[0]):
            header_values[0] = "index"

        columns = _normalize_columns(
            header_values,
            header_row_number=header_row_number,
        )
        rows = []
        row_numbers = []

        for row_number, values in enumerate(
            chain(leading_rows[header_index + 1:], rows_iterator),
            start=header_index + 2,
        ):
            if all(_is_blank(value) for value in values):
                continue

            if any(
                not _is_blank(value)
                for value in values[len(columns):]
            ):
                raise ImportFileError(
                    f"Row {row_number} has values beyond the last named "
                    "header column. Add the missing header or remove the "
                    "extra cell values from that row."
                )

            rows.append(
                _normalize_row(
                    dict(zip(columns, values[:len(columns)]))
                )
            )
            row_numbers.append(row_number)

        return ParsedImportFile(
            columns=columns,
            rows=rows,
            row_numbers=tuple(row_numbers),
            header_row_number=header_row_number,
        )
    finally:
        workbook.close()


def _normalize_columns(
    values,
    header_row_number: int | None = None,
) -> tuple[str, ...]:
    columns = []
    seen_columns = {}
    for column_number, value in enumerate(values, start=1):
        column = _normalize_column(value)
        location = (
            f"Header row {header_row_number}, column "
            f"{_excel_column_name(column_number)}"
            if header_row_number is not None
            else f"Column {column_number}"
        )
        if not column:
            raise ImportFileError(
                f"{location} is blank. Add a unique column name there or "
                "remove the empty column."
            )
        if column in seen_columns:
            first_column = _excel_column_name(seen_columns[column])
            raise ImportFileError(
                f"{location} duplicates the '{column}' header in column "
                f"{first_column}. Rename or remove one of the duplicate "
                "columns."
            )
        columns.append(column)
        seen_columns[column] = column_number
    return tuple(columns)


def _normalize_row(
    row: dict,
    record_number: int | None = None,
) -> dict[str, object]:
    normalized = {}
    original_columns = {}
    for column, value in row.items():
        if column is None:
            continue

        normalized_column = _normalize_column(column)
        if not normalized_column:
            location = (
                f"Record {record_number}"
                if record_number is not None
                else "File"
            )
            raise ImportFileError(
                f"{location} contains a blank field name. Add a name for "
                "the field or remove it."
            )
        if normalized_column in normalized:
            location = (
                f"Record {record_number}"
                if record_number is not None
                else "File"
            )
            previous_column = original_columns[normalized_column]
            raise ImportFileError(
                f"{location} has fields '{previous_column}' and '{column}' "
                f"that both normalize to '{normalized_column}'. Rename or "
                "remove one of those fields."
            )

        normalized[normalized_column] = value
        original_columns[normalized_column] = column

    return normalized


def _excel_column_name(column_number: int) -> str:
    name = ""
    while column_number:
        column_number, remainder = divmod(column_number - 1, 26)
        name = chr(ord("A") + remainder) + name
    return name


def _normalize_column(value) -> str:
    if value is None:
        return ""
    column = str(value).strip().lower()
    if column == "verified_transcript":
        return "transcript"
    return column


def _is_blank(value) -> bool:
    return value is None or (
        isinstance(value, str)
        and not value.strip()
    )
