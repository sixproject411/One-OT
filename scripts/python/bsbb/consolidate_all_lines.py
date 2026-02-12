#!/usr/bin/env python3
"""
Build one consolidated report file for all LINE and all dates.

Output format per section (single sheet):
- Row header: LINE name + date columns
- Metric rows: EFFISIENSI..TOTAL BS down the rows
"""

from __future__ import annotations

import argparse
import csv
import glob
import os
import re
from datetime import date
from typing import Dict, List, Sequence, Tuple

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

from extract_total_column import DATA_LABELS, extract_from_file


MONTH_MAP = {
    "JANUARI": 1,
    "FEBRUARI": 2,
    "MARET": 3,
    "APRIL": 4,
    "MEI": 5,
    "JUNI": 6,
    "JULI": 7,
    "AGUSTUS": 8,
    "SEPTEMBER": 9,
    "OKTOBER": 10,
    "NOVEMBER": 11,
    "DESEMBER": 12,
}

MONTH_ABBR = {
    1: "Jan",
    2: "Feb",
    3: "Mar",
    4: "Apr",
    5: "Mei",
    6: "Jun",
    7: "Jul",
    8: "Agu",
    9: "Sep",
    10: "Okt",
    11: "Nov",
    12: "Des",
}

DAY_ABBR = {
    0: "Sen",
    1: "Sel",
    2: "Rab",
    3: "Kam",
    4: "Jum",
    5: "Sab",
    6: "Min",
}

LINE_PATTERN = re.compile(r"\bLINE\s+([IVXLCDM]+)\b", re.IGNORECASE)
DATE_PATTERN = re.compile(r"(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Consolidate all dates into one file per all LINE."
    )
    parser.add_argument(
        "--source",
        default="input/daily",
        help="Folder sumber .xlsx (default: input/daily)",
    )
    parser.add_argument(
        "--sheet",
        default="PERSHIFT",
        help="Nama sheet (default: PERSHIFT)",
    )
    parser.add_argument(
        "--output-dir",
        default="output/consolidated",
        help="Folder output laporan konsolidasi.",
    )
    parser.add_argument(
        "--excel-name",
        default="all_lines_all_dates.xlsx",
        help="Nama file Excel konsolidasi.",
    )
    parser.add_argument(
        "--csv-name",
        default="all_lines_all_dates.csv",
        help="Nama file CSV konsolidasi.",
    )
    parser.add_argument(
        "--line-format",
        choices=["number", "roman"],
        default="number",
        help="Format nama LINE di output: number (default) atau roman.",
    )
    return parser.parse_args()


def find_excel_files(source_dir: str) -> List[str]:
    return sorted(glob.glob(os.path.join(source_dir, "*.xlsx")))


def extract_date_info(file_path: str) -> Tuple[date, str]:
    stem = os.path.splitext(os.path.basename(file_path))[0]
    match = DATE_PATTERN.search(stem)
    if not match:
        return date.max, stem

    day = int(match.group(1))
    month_name = match.group(2).upper()
    year = int(match.group(3))
    month = MONTH_MAP.get(month_name)
    if month is None:
        return date.max, stem

    dt = date(year, month, day)
    day_name = DAY_ABBR[dt.weekday()]
    label = f"{day_name} {day:02d} {MONTH_ABBR[month]}"
    return dt, label


def line_sort_key(line_name: str) -> Tuple[int, str]:
    match = LINE_PATTERN.search(line_name)
    if not match:
        return 10**9, line_name
    roman = match.group(1).upper()
    return roman_to_int(roman), line_name


def display_line_name(line_name: str, line_format: str) -> str:
    if line_format == "roman":
        return line_name

    match = LINE_PATTERN.search(line_name)
    if not match:
        return line_name

    roman = match.group(1).upper()
    number = roman_to_int(roman)
    return f"LINE {number}"


def roman_to_int(roman: str) -> int:
    values = {"I": 1, "V": 5, "X": 10, "L": 50, "C": 100, "D": 500, "M": 1000}
    total = 0
    prev = 0
    for ch in reversed(roman):
        val = values.get(ch, 0)
        if val < prev:
            total -= val
        else:
            total += val
            prev = val
    return total


def normalize_extracted(
    extracted: Sequence[Tuple[str, Sequence[Tuple[str, str]]]],
) -> Dict[str, Dict[str, str]]:
    out: Dict[str, Dict[str, str]] = {}
    for line_name, rows in extracted:
        metric_map: Dict[str, str] = {}
        for label, value in rows:
            metric_map[label] = "" if value in {"-", "KOSONG"} else value
        out[line_name] = metric_map
    return out


def build_consolidated(
    files: Sequence[str],
    sheet_name: str,
) -> Tuple[List[str], List[str], Dict[str, Dict[str, Dict[str, str]]]]:
    # data[line][date_label][metric] = value
    data: Dict[str, Dict[str, Dict[str, str]]] = {}
    date_order: List[str] = []
    seen_dates: set[str] = set()

    dated_files = []
    for file_path in files:
        dt, label = extract_date_info(file_path)
        dated_files.append((dt, label, file_path))
    dated_files.sort(key=lambda x: (x[0], x[2]))

    # Make date labels unique if duplicates exist.
    date_counter: Dict[str, int] = {}

    for _dt, base_label, file_path in dated_files:
        extracted, _warnings = extract_from_file(
            file_path,
            sheet_name=sheet_name,
            include_empty_lines=False,
        )
        normalized = normalize_extracted(extracted)

        date_counter.setdefault(base_label, 0)
        date_counter[base_label] += 1
        if date_counter[base_label] > 1:
            date_label = f"{base_label} ({date_counter[base_label]})"
        else:
            date_label = base_label

        if date_label not in seen_dates:
            date_order.append(date_label)
            seen_dates.add(date_label)

        for line_name, metric_map in normalized.items():
            data.setdefault(line_name, {})
            data[line_name][date_label] = metric_map

    line_order = sorted(data.keys(), key=line_sort_key)
    return line_order, date_order, data


def write_consolidated_csv(
    output_path: str,
    lines: Sequence[str],
    dates: Sequence[str],
    data: Dict[str, Dict[str, Dict[str, str]]],
    line_format: str,
) -> str:
    os.makedirs(os.path.dirname(output_path) or ".", exist_ok=True)
    with open(output_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        for idx, line_name in enumerate(lines):
            writer.writerow([display_line_name(line_name, line_format), *dates])
            for metric in DATA_LABELS:
                row = [f"{metric}:"]
                for dt in dates:
                    row.append(data.get(line_name, {}).get(dt, {}).get(metric, ""))
                writer.writerow(row)
            if idx < len(lines) - 1:
                writer.writerow([])
    return output_path


def write_consolidated_excel(
    output_path: str,
    lines: Sequence[str],
    dates: Sequence[str],
    data: Dict[str, Dict[str, Dict[str, str]]],
    line_format: str,
) -> str:
    os.makedirs(os.path.dirname(output_path) or ".", exist_ok=True)

    wb = Workbook()
    ws = wb.active
    if ws is None:
        ws = wb.create_sheet("Consolidated")
    else:
        ws.title = "Consolidated"

    header_fill = PatternFill(fill_type="solid", fgColor="D9E1F2")
    line_fill = PatternFill(fill_type="solid", fgColor="EDF2F7")
    header_font = Font(bold=True, size=11)
    line_font = Font(bold=True, size=12)
    left = Alignment(horizontal="left", vertical="center")
    center = Alignment(horizontal="center", vertical="center")
    right = Alignment(horizontal="right", vertical="center")

    current_row = 1
    total_cols = max(2, 1 + len(dates))

    for idx, line_name in enumerate(lines):
        # Section header row: A=LINE, B..=dates
        ws.cell(
            row=current_row,
            column=1,
            value=display_line_name(line_name, line_format),
        )
        c = ws.cell(row=current_row, column=1)
        c.font = line_font
        c.fill = line_fill
        c.alignment = left

        for col_idx, dt in enumerate(dates, start=2):
            dc = ws.cell(row=current_row, column=col_idx, value=dt)
            dc.font = header_font
            dc.fill = header_fill
            dc.alignment = center

        current_row += 1

        # Metric rows
        for metric in DATA_LABELS:
            mc = ws.cell(row=current_row, column=1, value=f"{metric}:")
            mc.alignment = left

            for col_idx, dt in enumerate(dates, start=2):
                value = data.get(line_name, {}).get(dt, {}).get(metric, "")
                vc = ws.cell(row=current_row, column=col_idx, value=value)
                vc.alignment = right

            current_row += 1

        # Separator row
        if idx < len(lines) - 1:
            for col_idx in range(1, total_cols + 1):
                ws.cell(row=current_row, column=col_idx).fill = line_fill
            current_row += 1

    ws.column_dimensions["A"].width = 30
    for col_idx in range(2, total_cols + 1):
        col_letter = get_column_letter(col_idx)
        ws.column_dimensions[col_letter].width = 12

    wb.save(output_path)
    wb.close()
    return output_path


def main() -> None:
    args = parse_args()
    script_dir = os.path.dirname(os.path.abspath(__file__))

    source_dir = (
        args.source
        if os.path.isabs(args.source)
        else os.path.join(script_dir, args.source)
    )
    output_dir = (
        args.output_dir
        if os.path.isabs(args.output_dir)
        else os.path.join(script_dir, args.output_dir)
    )
    os.makedirs(output_dir, exist_ok=True)

    files = find_excel_files(source_dir)
    if not files:
        raise SystemExit(f"Tidak ada file .xlsx di: {source_dir}")

    lines, dates, data = build_consolidated(files, sheet_name=args.sheet)

    csv_path = os.path.join(output_dir, args.csv_name)
    excel_path = os.path.join(output_dir, args.excel_name)

    write_consolidated_csv(
        csv_path,
        lines,
        dates,
        data,
        line_format=args.line_format,
    )
    write_consolidated_excel(
        excel_path,
        lines,
        dates,
        data,
        line_format=args.line_format,
    )

    print("=" * 80)
    print("CONSOLIDATED REPORT GENERATED")
    print("=" * 80)
    print(f"Source files : {len(files)}")
    print(f"Total LINE   : {len(lines)}")
    print(f"Total dates  : {len(dates)}")
    print(f"Line format  : {args.line_format}")
    print(f"CSV output   : {csv_path}")
    print(f"Excel output : {excel_path}")


if __name__ == "__main__":
    main()
