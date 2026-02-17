#!/usr/bin/env python3
"""
Dynamic extractor for TOTAL values per LINE in PERSHIFT sheet.

Key properties:
- No hardcoded LINE positions.
- Auto-detect LINE headers per file.
- Auto-detect TOTAL column per LINE.
- Auto-detect data start row based on percentage-like values.
"""

from __future__ import annotations

import argparse
import csv
import math
import os
import re
from collections import defaultdict
from dataclasses import dataclass
from typing import Dict, List, Optional, Sequence, Tuple

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.worksheet.worksheet import Worksheet


LINE_PATTERN = re.compile(r"\bLINE\b\s*([IVXLCDM]+)\b", re.IGNORECASE)

DATA_LABELS = [
    "EFFISIENSI",
    "BS Adonan",
    "BS Cream",
    "Co Product 1",
    "BS Oven Basah",
    "Co Product Book",
    "Co Product Cutting",
    "Co Product Baik Cutting",
    "BS Bubuk",
    "Co Product Baik Packing",
    "BS Lantai",
    "BS Uji Bocor",
    "BS Overweight",
    "BS Proses",
    "TOTAL BS",
]


@dataclass
class LineHeader:
    name: str
    row: int
    col: int


@dataclass
class ExtractedLine:
    name: str
    col: int
    total_col: Optional[int]
    values: List[str]
    non_missing: int
    eff_percent: float
    total_bs_percent: float


def normalize_line_name(value: object) -> Optional[str]:
    if not isinstance(value, str):
        return None
    match = LINE_PATTERN.search(value)
    if not match:
        return None
    roman = match.group(1).upper()
    return f"LINE {roman}"


def parse_percentage(value: object) -> Optional[float]:
    """Return percentage in 0..100 scale, or None if invalid."""
    if value is None or isinstance(value, bool):
        return None

    if isinstance(value, (int, float)):
        number = float(value)
    elif isinstance(value, str):
        text = value.strip()
        if not text:
            return None
        has_percent = text.endswith("%")
        if has_percent:
            text = text[:-1].strip()
        text = text.replace(",", ".")
        try:
            number = float(text)
        except ValueError:
            return None
        if has_percent:
            if math.isfinite(number):
                return max(0.0, min(number, 100.0))
            return None
    else:
        return None

    if not math.isfinite(number):
        return None
    if number < 0:
        return None
    if number <= 1:
        return number * 100
    if number <= 100:
        return number
    return None


def format_percentage(percent_value: Optional[float]) -> str:
    if percent_value is None:
        return "-"
    return f"{percent_value:.2f}%"


def find_line_headers(
    ws: Worksheet, max_scan_rows: int = 120
) -> Dict[int, List[LineHeader]]:
    grouped: Dict[int, List[LineHeader]] = defaultdict(list)
    scan_rows = min(max_scan_rows, ws.max_row)

    for row in range(1, scan_rows + 1):
        for col in range(1, ws.max_column + 1):
            line_name = normalize_line_name(ws.cell(row=row, column=col).value)
            if line_name:
                grouped[row].append(LineHeader(name=line_name, row=row, col=col))

    for row in grouped:
        grouped[row].sort(key=lambda x: x.col)

    return grouped


def _collect_total_header_columns(
    ws: Worksheet,
    header_row: int,
    start_col: int,
    end_col: int,
    strict_total_exact: bool = False,
) -> Dict[int, int]:
    """
    Return candidate total columns with priority score.
    Priority:
      3 => exact 'TOTAL'
      2 => startswith 'TOTAL '
      1 => contains 'TOTAL'
    """
    candidates: Dict[int, int] = {}
    row_stop = min(ws.max_row, header_row + 3)
    col_start = max(1, start_col)
    col_stop = min(ws.max_column, end_col)

    for row in range(header_row + 1, row_stop + 1):
        for col in range(col_start, col_stop + 1):
            value = ws.cell(row=row, column=col).value
            if not isinstance(value, str):
                continue
            normalized = " ".join(value.upper().split())
            if "TOTAL" not in normalized:
                continue

            if strict_total_exact and normalized != "TOTAL":
                continue

            if normalized == "TOTAL":
                priority = 3
            elif normalized.startswith("TOTAL "):
                priority = 2
            else:
                priority = 1

            candidates[col] = max(priority, candidates.get(col, 0))

    return candidates


def _find_first_data_row(
    ws: Worksheet, total_col: int, header_row: int
) -> Optional[int]:
    start = header_row + 2
    stop = min(ws.max_row, header_row + 40)

    for row in range(start, stop + 1):
        percent = parse_percentage(ws.cell(row=row, column=total_col).value)
        if percent is not None:
            return row
    return None


def _count_percentage_hits(ws: Worksheet, total_col: int, header_row: int) -> int:
    start = header_row + 2
    stop = min(ws.max_row, header_row + 40)
    hits = 0
    for row in range(start, stop + 1):
        if parse_percentage(ws.cell(row=row, column=total_col).value) is not None:
            hits += 1
    return hits


def _is_error_marker(value: object) -> bool:
    if not isinstance(value, str):
        return False
    text = value.strip().upper()
    return text.startswith("#")


def _count_error_markers(
    ws: Worksheet,
    col: int,
    start_row: int,
    window: int = len(DATA_LABELS),
) -> int:
    count = 0
    stop = min(ws.max_row, start_row + window - 1)
    for row in range(start_row, stop + 1):
        if _is_error_marker(ws.cell(row=row, column=col).value):
            count += 1
    return count


def find_best_total_column(
    ws: Worksheet,
    line: LineHeader,
    segment_end_col: int,
    strict_total_exact: bool = False,
) -> Tuple[Optional[int], Optional[int], int]:
    """
    Determine best TOTAL column and first data row.
    Returns: (total_col, first_data_row, hit_count)
    """
    candidate_map = _collect_total_header_columns(
        ws=ws,
        header_row=line.row,
        start_col=line.col,
        end_col=segment_end_col,
        strict_total_exact=strict_total_exact,
    )

    ranked: List[Tuple[int, int, int, int]] = []
    # tuple: (hit_count, priority, col, first_row)

    for col, priority in candidate_map.items():
        first_row = _find_first_data_row(ws, col, line.row)
        probe_start = first_row if first_row is not None else line.row + 2
        # If this candidate contains spreadsheet error markers in the
        # expected metric window, skip it.
        if _count_error_markers(ws, col, probe_start) > 0:
            continue
        hit_count = _count_percentage_hits(ws, col, line.row)
        ranked.append((hit_count, priority, col, first_row or 10**9))

    if ranked:
        # Prefer most data hits, then higher header priority, then rightmost col,
        # then earliest first row.
        ranked.sort(key=lambda x: (x[0], x[1], x[2], -x[3]), reverse=True)
        hit_count, _priority, col, first_row = ranked[0]
        return col, (None if first_row == 10**9 else first_row), hit_count

    # If explicit TOTAL headers exist but all candidates are invalid (e.g. #REF!
    # in the metric window), do not fallback to unrelated aggregate columns.
    # This avoids false positives for inactive lines.
    if candidate_map:
        return None, None, 0

    if strict_total_exact:
        return None, None, 0

    # Fallback: no TOTAL header found, scan data-like columns inside segment.
    best_col: Optional[int] = None
    best_first: Optional[int] = None
    best_hits = 0
    for col in range(line.col, min(segment_end_col, ws.max_column) + 1):
        first_row = _find_first_data_row(ws, col, line.row)
        if first_row is None:
            continue
        if _count_error_markers(ws, col, first_row) > 0:
            continue
        hit_count = _count_percentage_hits(ws, col, line.row)
        if (hit_count, col) > (best_hits, best_col or -1):
            best_col = col
            best_first = first_row
            best_hits = hit_count

    return best_col, best_first, best_hits


def extract_values(
    ws: Worksheet, total_col: Optional[int], first_row: Optional[int]
) -> List[str]:
    if total_col is None or first_row is None:
        return ["-"] * len(DATA_LABELS)

    values: List[str] = []
    numeric_values: List[float] = []

    for idx in range(len(DATA_LABELS)):
        row = first_row + idx
        if row > ws.max_row:
            values.append("-")
            continue
        parsed = parse_percentage(ws.cell(row=row, column=total_col).value)
        if parsed is None:
            values.append("-")
        else:
            values.append(format_percentage(parsed))
            numeric_values.append(parsed)

    # If almost empty and only zero-like artifacts exist, treat as empty line.
    non_missing = sum(1 for v in values if v != "-")
    if non_missing <= 1 and all(v in {"-", "0.00%"} for v in values):
        return ["-"] * len(DATA_LABELS)

    return values


def quality_metrics(values: Sequence[str]) -> Tuple[int, float, float]:
    non_missing = sum(1 for v in values if v != "-")
    eff = 0.0
    total_bs = 0.0

    if values and values[0] != "-":
        eff = float(values[0].rstrip("%"))
    if len(values) >= len(DATA_LABELS) and values[-1] != "-":
        total_bs = float(values[-1].rstrip("%"))

    return non_missing, eff, total_bs


def evaluate_header_row(ws: Worksheet, lines: Sequence[LineHeader]) -> int:
    score = 0
    ordered = sorted(lines, key=lambda x: x.col)
    for idx, line in enumerate(ordered):
        next_col = ordered[idx + 1].col - 1 if idx + 1 < len(ordered) else ws.max_column
        _col, _first_row, hits = find_best_total_column(ws, line, next_col)
        score += hits
    return score


def select_best_header_row(
    ws: Worksheet, grouped: Dict[int, List[LineHeader]]
) -> Tuple[int, List[LineHeader]]:
    candidates = [(row, lines) for row, lines in grouped.items() if len(lines) >= 1]
    if not candidates:
        raise ValueError("Tidak menemukan header LINE yang valid di sheet PERSHIFT.")

    # For these reports, the desired summary table is the last LINE block
    # (typically lower in the sheet, e.g. around row 30).
    row, lines = max(candidates, key=lambda x: x[0])
    return row, sorted(lines, key=lambda x: x.col)


def extract_from_sheet(
    ws: Worksheet,
    include_empty_lines: bool = False,
    strict_total_exact: bool = False,
) -> Tuple[List[Tuple[str, List[Tuple[str, str]]]], List[str]]:
    warnings_list: List[str] = []
    grouped = find_line_headers(ws)
    header_row, lines = select_best_header_row(ws, grouped)

    extracted_candidates: List[ExtractedLine] = []
    for idx, line in enumerate(lines):
        next_col = lines[idx + 1].col - 1 if idx + 1 < len(lines) else ws.max_column
        total_col, first_row, hits = find_best_total_column(
            ws,
            line,
            next_col,
            strict_total_exact=strict_total_exact,
        )

        if total_col is None:
            warnings_list.append(
                f"WARNING: {line.name} (row {line.row}, col {line.col}) tidak punya kolom TOTAL."
            )
        elif hits == 0:
            warnings_list.append(
                f"WARNING: {line.name} (TOTAL col {total_col}) tidak punya data persen."
            )

        values = extract_values(ws, total_col, first_row)
        non_missing, eff, total_bs = quality_metrics(values)

        extracted_candidates.append(
            ExtractedLine(
                name=line.name,
                col=line.col,
                total_col=total_col,
                values=values,
                non_missing=non_missing,
                eff_percent=eff,
                total_bs_percent=total_bs,
            )
        )

    # Deduplicate same LINE name by best quality.
    best_per_line: Dict[str, ExtractedLine] = {}
    for item in extracted_candidates:
        if item.name not in best_per_line:
            best_per_line[item.name] = item
            continue

        current = best_per_line[item.name]
        current_rank = (
            current.non_missing,
            current.eff_percent,
            current.total_bs_percent,
            -current.col,
        )
        new_rank = (
            item.non_missing,
            item.eff_percent,
            item.total_bs_percent,
            -item.col,
        )
        if new_rank > current_rank:
            best_per_line[item.name] = item

    final_lines = sorted(best_per_line.values(), key=lambda x: x.col)

    if not include_empty_lines:
        filtered_lines: List[ExtractedLine] = []
        for item in final_lines:
            if item.non_missing == 0:
                warnings_list.append(
                    f"WARNING: {item.name} dilewati karena tidak ada data persen (kosong)."
                )
                continue
            filtered_lines.append(item)
        final_lines = filtered_lines

    # If duplicates existed, report once.
    name_counts: Dict[str, int] = defaultdict(int)
    for item in extracted_candidates:
        name_counts[item.name] += 1
    for name, count in name_counts.items():
        if count > 1:
            warnings_list.append(
                f"WARNING: {name} muncul {count} kali di row header {header_row}; dipakai kandidat terbaik."
            )

    all_data: List[Tuple[str, List[Tuple[str, str]]]] = []
    for item in final_lines:
        row_data = list(zip(DATA_LABELS, item.values))
        all_data.append((item.name, row_data))

    return all_data, warnings_list


def extract_from_file(
    file_path: str,
    sheet_name: str = "PERSHIFT",
    include_empty_lines: bool = False,
    strict_total_exact: bool = False,
) -> Tuple[List[Tuple[str, List[Tuple[str, str]]]], List[str]]:
    wb = load_workbook(file_path, data_only=True, read_only=False)
    try:
        resolved_sheet_name = sheet_name
        if sheet_name not in wb.sheetnames:
            wanted = "".join(sheet_name.upper().split())
            for existing in wb.sheetnames:
                candidate = "".join(existing.upper().split())
                if candidate == wanted:
                    resolved_sheet_name = existing
                    break

        if resolved_sheet_name not in wb.sheetnames:
            raise ValueError(
                f"Sheet '{sheet_name}' tidak ditemukan. Sheet tersedia: {', '.join(wb.sheetnames)}"
            )

        ws = wb[resolved_sheet_name]
        return extract_from_sheet(
            ws,
            include_empty_lines=include_empty_lines,
            strict_total_exact=strict_total_exact,
        )
    finally:
        wb.close()


def print_terminal_output(
    all_data: Sequence[Tuple[str, Sequence[Tuple[str, str]]]],
) -> None:
    print("=" * 80)
    print("EKSTRAKSI DATA TOTAL PER LINE")
    print("=" * 80)
    print()

    for line_name, data in all_data:
        print(line_name)
        print("=" * 40)
        for label, value in data:
            print(f"{label:<24} : {value:>8}")
        print()

    print("=" * 80)
    print("SELESAI")
    print("=" * 80)


def export_to_csv(
    all_data: Sequence[Tuple[str, Sequence[Tuple[str, str]]]], output_path: str
) -> str:
    os.makedirs(os.path.dirname(output_path) or ".", exist_ok=True)

    with open(output_path, "w", newline="", encoding="utf-8") as csvfile:
        writer = csv.writer(csvfile)
        writer.writerow(["LINE", *DATA_LABELS])

        for line_name, data in all_data:
            row = [line_name]
            for _label, value in data:
                row.append("" if value in {"-", "KOSONG"} else value)
            writer.writerow(row)

    return output_path


def export_to_excel(
    all_data: Sequence[Tuple[str, Sequence[Tuple[str, str]]]],
    output_path: str,
    sheet_title: str = "TOTAL Data",
) -> str:
    os.makedirs(os.path.dirname(output_path) or ".", exist_ok=True)

    wb = Workbook()
    ws = wb.active
    if ws is None:
        ws = wb.create_sheet(title=sheet_title)
    else:
        ws.title = sheet_title

    header_fill = PatternFill(fill_type="solid", fgColor="D9E1F2")
    section_fill = PatternFill(fill_type="solid", fgColor="EDF2F7")
    header_font = Font(bold=True, size=12)
    label_font = Font(bold=False, size=10)
    value_font = Font(bold=False, size=10)
    center = Alignment(horizontal="center", vertical="center")
    left = Alignment(horizontal="left", vertical="center")
    right = Alignment(horizontal="right", vertical="center")
    thin = Side(style="thin", color="D0D7DE")
    section_border = Border(top=thin, bottom=thin)

    current_row = 1
    for index, (line_name, data) in enumerate(all_data):
        # LINE header (merged A:B)
        ws.merge_cells(
            start_row=current_row, start_column=1, end_row=current_row, end_column=2
        )
        header_cell = ws[f"A{current_row}"]
        header_cell.value = line_name
        header_cell.font = header_font
        header_cell.fill = header_fill
        header_cell.alignment = center
        header_cell.border = section_border

        current_row += 1

        # Vertical key-value rows
        for label, value in data:
            label_cell = ws[f"A{current_row}"]
            value_cell = ws[f"B{current_row}"]

            label_cell.value = f"{label}:"
            label_cell.font = label_font
            label_cell.alignment = left

            value_cell.value = "" if value in {"-", "KOSONG"} else value
            value_cell.font = value_font
            value_cell.alignment = right

            current_row += 1

        # Separator row between LINE blocks
        if index < len(all_data) - 1:
            for col in (1, 2):
                sep_cell = ws.cell(row=current_row, column=col)
                sep_cell.fill = section_fill
            current_row += 1

    ws.column_dimensions["A"].width = 34
    ws.column_dimensions["B"].width = 14

    wb.save(output_path)
    wb.close()
    return output_path


def default_output_name(excel_file: str) -> str:
    base = os.path.splitext(os.path.basename(excel_file))[0]
    return f"{base}.csv"


def default_excel_output_name(excel_file: str) -> str:
    base = os.path.splitext(os.path.basename(excel_file))[0]
    return f"{base}.xlsx"


def parse_args() -> argparse.Namespace:
    script_dir = os.path.dirname(os.path.abspath(__file__))
    default_excel_file = os.path.join(
        script_dir,
        "input",
        "daily",
        "EEPE PDN 30 JANUARI 2026-1.xlsx",
    )

    parser = argparse.ArgumentParser(
        description="Ekstrak data TOTAL per LINE dari sheet PERSHIFT (dinamis, tanpa hardcode posisi)."
    )
    parser.add_argument(
        "excel_file",
        nargs="?",
        default=default_excel_file,
        help="Path file Excel.",
    )
    parser.add_argument(
        "--sheet",
        default="PERSHIFT",
        help="Nama sheet (default: PERSHIFT).",
    )
    parser.add_argument(
        "--csv",
        action="store_true",
        help="Tampilkan terminal dan simpan CSV.",
    )
    parser.add_argument(
        "--csv-only",
        action="store_true",
        help="Hanya simpan CSV (tanpa output terminal).",
    )
    parser.add_argument(
        "--output",
        default=None,
        help="Path file CSV output (default: nama file Excel + .csv di folder script).",
    )
    parser.add_argument(
        "--include-empty-lines",
        action="store_true",
        help="Tetap tampilkan LINE kosong (default: LINE kosong dilewati).",
    )
    parser.add_argument(
        "--excel",
        action="store_true",
        help="Tampilkan terminal dan simpan Excel hasil ekstraksi.",
    )
    parser.add_argument(
        "--excel-only",
        action="store_true",
        help="Hanya simpan Excel (tanpa output terminal).",
    )
    parser.add_argument(
        "--output-excel",
        default=None,
        help="Path file Excel output (default: nama file Excel + .xlsx di folder script).",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    script_dir = os.path.dirname(os.path.abspath(__file__))

    output_name = args.output or default_output_name(args.excel_file)
    csv_output_path = (
        output_name
        if os.path.isabs(output_name)
        else os.path.join(script_dir, output_name)
    )
    excel_output_name = args.output_excel or default_excel_output_name(args.excel_file)
    excel_output_path = (
        excel_output_name
        if os.path.isabs(excel_output_name)
        else os.path.join(script_dir, excel_output_name)
    )

    all_data, warnings_list = extract_from_file(
        args.excel_file,
        sheet_name=args.sheet,
        include_empty_lines=args.include_empty_lines,
    )

    if not args.csv_only and not args.excel_only:
        print_terminal_output(all_data)
        if warnings_list:
            print("\nWarnings:")
            for warning in warnings_list:
                print(f"- {warning}")

    if args.csv or args.csv_only:
        export_to_csv(all_data, csv_output_path)
        print(f"CSV file tersimpan: {csv_output_path}")
        if warnings_list and args.csv_only:
            for warning in warnings_list:
                print(warning)

    if args.excel or args.excel_only:
        export_to_excel(all_data, excel_output_path)
        print(f"Excel file tersimpan: {excel_output_path}")
        if warnings_list and args.excel_only:
            for warning in warnings_list:
                print(warning)


if __name__ == "__main__":
    main()
