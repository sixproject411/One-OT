from __future__ import annotations

import csv
import json
import re
from dataclasses import asdict, dataclass
from datetime import date, datetime
from pathlib import Path
from typing import Any

import openpyxl
from openpyxl.utils import get_column_letter


EMPTY_TOKENS = {"", "-", "KOSONG"}
INVALID_FILE_CHARS = re.compile(r"[\\/:*?\"<>|]+")


@dataclass
class SheetReport:
    sheet_name: str
    source_max_row: int
    source_max_col: int
    hidden_rows_skipped: int
    hidden_cols_skipped: int
    rows_written: int
    cols_written: int
    empty_rows_dropped: int
    error_cells_blank: int
    cells_written_non_empty: int


@dataclass
class FileReport:
    input_file: str
    output_excel: str
    output_csv_dir: str
    sheets_processed: int
    totals: dict[str, int]
    sheet_reports: list[SheetReport]


def _is_hidden_row(ws: Any, row_idx: int) -> bool:
    dim = ws.row_dimensions.get(row_idx)
    return bool(dim and dim.hidden)


def _is_hidden_col(ws: Any, col_idx: int) -> bool:
    dim = ws.column_dimensions.get(get_column_letter(col_idx))
    return bool(dim and dim.hidden)


def _normalize_value(value: Any) -> tuple[Any, bool]:
    if value is None:
        return None, False

    if isinstance(value, (datetime, date)):
        return value, False

    if isinstance(value, str):
        text = value.strip()
        if text.startswith("#"):
            return None, True
        if text.upper() in EMPTY_TOKENS:
            return None, False
        return text, False

    return value, False


def _sanitize_sheet(
    source_ws: Any,
    target_ws: Any,
    csv_path: Path,
) -> SheetReport:
    max_row = source_ws.max_row
    max_col = source_ws.max_column

    hidden_rows = {
        row for row in range(1, max_row + 1) if _is_hidden_row(source_ws, row)
    }
    hidden_cols = {
        col for col in range(1, max_col + 1) if _is_hidden_col(source_ws, col)
    }
    visible_cols = [col for col in range(1, max_col + 1) if col not in hidden_cols]

    target_row = 1
    rows_written = 0
    empty_rows_dropped = 0
    error_cells_blank = 0
    non_empty_cells = 0

    csv_path.parent.mkdir(parents=True, exist_ok=True)
    with csv_path.open("w", newline="", encoding="utf-8") as csv_file:
        writer = csv.writer(csv_file)

        for source_row in range(1, max_row + 1):
            if source_row in hidden_rows:
                continue

            row_values: list[Any] = []
            row_has_data = False

            for source_col in visible_cols:
                value = source_ws.cell(row=source_row, column=source_col).value
                normalized, is_error = _normalize_value(value)
                if is_error:
                    error_cells_blank += 1

                row_values.append(normalized)
                if normalized is not None:
                    row_has_data = True

            if not row_has_data:
                empty_rows_dropped += 1
                continue

            for target_col, value in enumerate(row_values, start=1):
                if value is not None:
                    target_ws.cell(row=target_row, column=target_col, value=value)
                    non_empty_cells += 1

            writer.writerow(["" if value is None else value for value in row_values])

            target_row += 1
            rows_written += 1

    return SheetReport(
        sheet_name=source_ws.title,
        source_max_row=max_row,
        source_max_col=max_col,
        hidden_rows_skipped=len(hidden_rows),
        hidden_cols_skipped=len(hidden_cols),
        rows_written=rows_written,
        cols_written=len(visible_cols),
        empty_rows_dropped=empty_rows_dropped,
        error_cells_blank=error_cells_blank,
        cells_written_non_empty=non_empty_cells,
    )


def _safe_file_name(name: str) -> str:
    sanitized = INVALID_FILE_CHARS.sub("_", name).strip()
    return sanitized or "sheet"


def _unique_sheet_title(existing_titles: set[str], original_title: str) -> str:
    base = original_title[:31] if original_title else "Sheet"
    if base not in existing_titles:
        return base

    index = 2
    while True:
        suffix = f"_{index}"
        candidate = f"{base[: 31 - len(suffix)]}{suffix}"
        if candidate not in existing_titles:
            return candidate
        index += 1


def sanitize_workbook(
    input_path: Path,
    output_excel_path: Path,
    output_csv_dir: Path,
    selected_sheets: set[str] | None = None,
) -> FileReport:
    workbook = openpyxl.load_workbook(input_path, data_only=True, read_only=False)
    sanitized_workbook = openpyxl.Workbook()
    if sanitized_workbook.active is not None:
        sanitized_workbook.remove(sanitized_workbook.active)

    output_csv_dir.mkdir(parents=True, exist_ok=True)
    output_excel_path.parent.mkdir(parents=True, exist_ok=True)

    sheet_reports: list[SheetReport] = []

    existing_titles: set[str] = set()

    for sheet_name in workbook.sheetnames:
        if selected_sheets is not None and sheet_name not in selected_sheets:
            continue

        source_ws = workbook[sheet_name]
        output_sheet_title = _unique_sheet_title(existing_titles, sheet_name)
        existing_titles.add(output_sheet_title)
        target_ws = sanitized_workbook.create_sheet(title=output_sheet_title)
        csv_path = output_csv_dir / f"{_safe_file_name(sheet_name)}.csv"
        report = _sanitize_sheet(source_ws, target_ws, csv_path)
        sheet_reports.append(report)

    if not sheet_reports:
        workbook.close()
        raise ValueError("No sheets processed. Check --sheets names.")

    sanitized_workbook.save(output_excel_path)
    workbook.close()

    totals = {
        "hidden_rows_skipped": sum(item.hidden_rows_skipped for item in sheet_reports),
        "hidden_cols_skipped": sum(item.hidden_cols_skipped for item in sheet_reports),
        "rows_written": sum(item.rows_written for item in sheet_reports),
        "empty_rows_dropped": sum(item.empty_rows_dropped for item in sheet_reports),
        "error_cells_blank": sum(item.error_cells_blank for item in sheet_reports),
        "cells_written_non_empty": sum(
            item.cells_written_non_empty for item in sheet_reports
        ),
    }

    return FileReport(
        input_file=str(input_path),
        output_excel=str(output_excel_path),
        output_csv_dir=str(output_csv_dir),
        sheets_processed=len(sheet_reports),
        totals=totals,
        sheet_reports=sheet_reports,
    )


def save_report_json(report_path: Path, file_reports: list[FileReport]) -> None:
    report_path.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "files": [
            {
                **asdict(file_report),
                "sheet_reports": [
                    asdict(sheet_report) for sheet_report in file_report.sheet_reports
                ],
            }
            for file_report in file_reports
        ]
    }
    with report_path.open("w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2, ensure_ascii=True)
