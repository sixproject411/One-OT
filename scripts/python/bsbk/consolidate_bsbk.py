#!/usr/bin/env python3
"""
Consolidate BS BK daily percentage metrics from a single REKAP_BS sheet.

Output format:
- Header row 1: LINE | METRIC | day/P/YTD columns
- Blocks for each line and Total
"""

from __future__ import annotations

import argparse
import calendar
import csv
import re
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Any

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter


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


TARGET_LINES = [
    "Line 09",
    "Line 18",
    "Line 19",
    "Line 20",
    "Line 21",
    "Line 22",
    "Line 23",
    "Line 24",
]

TOTAL_SOURCE_LABEL = "TOTAL PANDAAN"
TOTAL_DISPLAY_LABEL = "Total"

TARGET_METRICS = [
    "Persentase allu 240 g",
    "Persentase allu 200 g",
    "Persentase allu 100 g",
    "Persentase allu 37 g",
    "Persentase allu 35 g",
    "Persentase allu 33 g",
    "Persentase allu 22.5 g",
    "Persentase allu 15 g",
    "Persentase allu 4 g",
    "Persentase kotak",
    "Persentase karton 240 g",
    "Persentase karton 200 g",
    "Persentase karton 100 g",
    "Persentase karton 37 g",
    "Persentase karton 35 g",
    "Persentase karton 33 g",
    "Persentase karton 22.5 g",
    "Persentase karton 15 g",
    "Persentase karton 4 g",
    "Persentase kaleng",
    "Persentase bucket",
    "Persentase sealware",
]


@dataclass(frozen=True)
class Section:
    key: str
    display: str
    start_row: int
    end_row: int


@dataclass(frozen=True)
class OutputColumn:
    kind: str  # day | p | ytd
    label: Any
    source_col: int | None = None
    week_no: int | None = None
    day: int | None = None


def normalize_text(value: Any) -> str:
    if value is None:
        return ""
    text = str(value).strip().lower()
    return re.sub(r"\s+", " ", text)


def clean_cell_value(value: Any) -> Any:
    if value is None:
        return ""
    if isinstance(value, (int, float)):
        return f"{value * 100:.2f}%"
    if isinstance(value, str):
        stripped = value.strip()
        upper = stripped.upper()
        if stripped in {"", "-", "KOSONG", "kosong"}:
            return ""
        if upper in {"#REF!", "#DIV/0!"} or upper.startswith("#"):
            return ""
        if stripped.endswith("%"):
            numeric_part = stripped[:-1].strip().replace(",", ".")
            try:
                return f"{float(numeric_part):.2f}%"
            except ValueError:
                return stripped
        numeric_text = stripped.replace(",", ".")
        try:
            return f"{float(numeric_text) * 100:.2f}%"
        except ValueError:
            pass
        return stripped
    return value


def detect_day_columns(ws) -> tuple[list[tuple[int, int]], str]:
    day_columns: list[tuple[int, int]] = []
    for col in range(1, ws.max_column + 1):
        value = ws.cell(3, col).value
        if isinstance(value, int) and 1 <= value <= 31:
            day_columns.append((col, value))

    if not day_columns:
        raise ValueError(
            "Tidak menemukan kolom tanggal (1..31) pada baris 3 sheet REKAP_BS"
        )

    day_columns = sorted(day_columns, key=lambda item: item[1])

    source_name = Path(ws.parent.properties.title or "").stem
    month_label = "BULAN"
    title_match = re.search(
        r"(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)",
        source_name.lower(),
    )
    if title_match:
        month_label = title_match.group(1).upper()
    else:
        month_label = "JANUARI"

    return day_columns, month_label


def detect_p_columns(ws) -> dict[int, int]:
    p_columns: dict[int, int] = {}
    pattern = re.compile(r"^P(\d+)$", re.IGNORECASE)

    for row in range(1, min(ws.max_row, 10) + 1):
        for col in range(1, ws.max_column + 1):
            value = ws.cell(row, col).value
            if not isinstance(value, str):
                continue
            match = pattern.fullmatch(value.strip())
            if not match:
                continue
            period = int(match.group(1))
            if period not in p_columns:
                p_columns[period] = col

    return p_columns


def detect_total_column(ws) -> int | None:
    for col in range(1, ws.max_column + 1):
        value = ws.cell(3, col).value
        if isinstance(value, str) and normalize_text(value) == "total":
            return col
    return None


def parse_date_from_daily_filename(file_path: Path) -> date | None:
    matches = re.findall(r"(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})", file_path.stem)
    if not matches:
        return None

    day_str, month_name, year_str = matches[-1]
    month = MONTH_MAP.get(month_name.upper())
    if month is None:
        return None

    return date(int(year_str), month, int(day_str))


def build_daily_file_index(
    daily_dir: Path, year: int, month: int
) -> tuple[dict[date, Path], list[str]]:
    warnings: list[str] = []
    indexed: dict[date, Path] = {}

    if not daily_dir.exists():
        warnings.append(f"Folder daily tidak ditemukan: {daily_dir}")
        return indexed, warnings

    files = sorted(daily_dir.glob("*.xlsx"))
    for file_path in files:
        parsed_date = parse_date_from_daily_filename(file_path)
        if parsed_date is None:
            warnings.append(f"Tanggal tidak terbaca dari file daily: {file_path.name}")
            continue
        if parsed_date.year != year or parsed_date.month != month:
            continue

        prev = indexed.get(parsed_date)
        if prev is None or file_path.name > prev.name:
            indexed[parsed_date] = file_path

    return indexed, warnings


def build_week_candidate_dates(year: int, month: int) -> dict[int, list[date]]:
    candidates: dict[int, list[date]] = {}
    cal = calendar.monthcalendar(year, month)
    for week_idx, week in enumerate(cal, start=1):
        days = [day for day in week if day != 0]
        if not days:
            continue
        candidates[week_idx] = [
            date(year, month, day) for day in range(days[-1], days[0] - 1, -1)
        ]
    return candidates


def collect_daily_ytd_values(
    daily_index: dict[date, Path],
    sheet_name: str,
) -> tuple[dict[date, dict[str, dict[str, str]]], list[str]]:
    # ytd_by_date[date][line][metric] = total_value
    ytd_by_date: dict[date, dict[str, dict[str, str]]] = {}
    warnings: list[str] = []

    for dt in sorted(daily_index.keys()):
        file_path = daily_index[dt]
        wb = load_workbook(file_path, data_only=True)
        try:
            if sheet_name not in wb.sheetnames:
                warnings.append(
                    f"{file_path.name}: sheet '{sheet_name}' tidak ditemukan, YTD harian dilewati"
                )
                continue

            ws = wb[sheet_name]
            total_col = detect_total_column(ws)
            if total_col is None:
                warnings.append(
                    f"{file_path.name}: kolom TOTAL tidak ditemukan di baris 3, YTD harian dilewati"
                )
                continue

            sections = find_sections(ws)
            line_map: dict[str, dict[str, str]] = {}
            for section in sections:
                metric_rows, anchor_row = extract_metric_rows(ws, section)
                if anchor_row is None:
                    continue

                values: dict[str, str] = {}
                for metric in TARGET_METRICS:
                    metric_key = normalize_text(metric)
                    row_idx = metric_rows.get(metric_key)
                    if row_idx is None:
                        values[metric] = ""
                        continue
                    values[metric] = clean_cell_value(ws.cell(row_idx, total_col).value)

                line_map[section.display] = values

            ytd_by_date[dt] = line_map
        finally:
            wb.close()

    return ytd_by_date, warnings


def infer_year_month(excel_path: Path, month_label: str) -> tuple[int, int]:
    month = MONTH_MAP.get(month_label.upper(), 1)
    match = re.search(r"(20\d{2})", excel_path.stem)
    year = int(match.group(1)) if match else 2026
    return year, month


def day_label(dt: date) -> str:
    return f"{DAY_ABBR[dt.weekday()]} {dt.day:02d} {MONTH_ABBR[dt.month]}"


def build_output_columns(
    day_columns: list[tuple[int, int]],
    year: int,
    month: int,
    p_columns: dict[int, int] | None = None,
) -> list[OutputColumn]:
    columns: list[OutputColumn] = []
    day_to_col = {day: col for col, day in day_columns}
    p_columns = p_columns or {}

    cal = calendar.monthcalendar(year, month)
    for week_idx, week in enumerate(cal, start=1):
        added_day = False
        for day in week:
            if day == 0:
                continue
            source_col = day_to_col.get(day)
            if source_col is None:
                continue
            columns.append(
                OutputColumn(
                    kind="day",
                    label=day_label(date(year, month, day)),
                    source_col=source_col,
                    week_no=week_idx,
                    day=day,
                )
            )
            added_day = True

        if added_day:
            columns.append(
                OutputColumn(
                    kind="p",
                    label=f"P{week_idx}",
                    source_col=p_columns.get(week_idx),
                    week_no=week_idx,
                )
            )
            columns.append(
                OutputColumn(kind="ytd", label=f"YTD P{week_idx}", week_no=week_idx)
            )

    return columns


def find_sections(ws) -> list[Section]:
    markers: list[tuple[str, str, int]] = []
    for row in range(1, ws.max_row + 1):
        value = ws.cell(row, 2).value
        if not isinstance(value, str):
            continue
        normalized = normalize_text(value)

        if re.fullmatch(r"line\s+0?9", normalized):
            markers.append(("line 09", "Line 09", row))
        elif re.fullmatch(r"line\s+18", normalized):
            markers.append(("line 18", "Line 18", row))
        elif re.fullmatch(r"line\s+19", normalized):
            markers.append(("line 19", "Line 19", row))
        elif re.fullmatch(r"line\s+20", normalized):
            markers.append(("line 20", "Line 20", row))
        elif re.fullmatch(r"line\s+21", normalized):
            markers.append(("line 21", "Line 21", row))
        elif re.fullmatch(r"line\s+22", normalized):
            markers.append(("line 22", "Line 22", row))
        elif re.fullmatch(r"line\s+23", normalized):
            markers.append(("line 23", "Line 23", row))
        elif re.fullmatch(r"line\s+24", normalized):
            markers.append(("line 24", "Line 24", row))
        elif normalized == normalize_text(TOTAL_SOURCE_LABEL):
            markers.append(
                (normalize_text(TOTAL_SOURCE_LABEL), TOTAL_DISPLAY_LABEL, row)
            )

    if not markers:
        raise ValueError(
            "Tidak menemukan blok line/total di kolom B pada sheet REKAP_BS"
        )

    markers = sorted(markers, key=lambda item: item[2])
    sections: list[Section] = []
    for index, (key, display, start_row) in enumerate(markers):
        next_start = (
            markers[index + 1][2] if index + 1 < len(markers) else ws.max_row + 1
        )
        sections.append(
            Section(
                key=key, display=display, start_row=start_row, end_row=next_start - 1
            )
        )
    return sections


def extract_metric_rows(ws, section: Section) -> tuple[dict[str, int], int | None]:
    targets = {normalize_text(metric): metric for metric in TARGET_METRICS}
    found: dict[str, int] = {}

    anchor_row: int | None = None
    for row in range(section.start_row + 1, section.end_row + 1):
        raw_label = ws.cell(row, 2).value
        if not isinstance(raw_label, str):
            continue
        if normalize_text(raw_label) == "per gramasi":
            anchor_row = row
            break

    if anchor_row is None:
        return found, None

    for row in range(anchor_row + 1, section.end_row + 1):
        raw_label = ws.cell(row, 2).value
        if not isinstance(raw_label, str):
            continue
        normalized = normalize_text(raw_label)
        if normalized in targets and normalized not in found:
            found[normalized] = row

    return found, anchor_row


def extract_values(
    ws,
    sections: list[Section],
    output_columns: list[OutputColumn],
    ytd_by_date: dict[date, dict[str, dict[str, str]]],
    week_candidate_dates: dict[int, list[date]],
) -> tuple[list[list[Any]], list[str]]:
    rows: list[list[Any]] = []
    warnings: list[str] = []

    section_order = TARGET_LINES + [TOTAL_DISPLAY_LABEL]
    section_map = {section.display: section for section in sections}

    for section_label in section_order:
        section = section_map.get(section_label)
        if section is None:
            warnings.append(
                f"Blok '{section_label}' tidak ditemukan, nilai akan dikosongkan"
            )
            for metric_index, metric in enumerate(TARGET_METRICS):
                line_label = section_label if metric_index == 0 else ""
                rows.append([line_label, metric, *([""] * len(output_columns))])
            rows.append([""])
            continue

        metric_rows, anchor_row = extract_metric_rows(ws, section)
        if anchor_row is None:
            warnings.append(
                f"{section_label}: anchor 'Per Gramasi' tidak ditemukan, metric dikosongkan"
            )
            for metric_index, metric in enumerate(TARGET_METRICS):
                line_label = section_label if metric_index == 0 else ""
                rows.append([line_label, metric, *([""] * len(output_columns))])
            rows.append([""])
            continue

        for metric_index, metric in enumerate(TARGET_METRICS):
            metric_key = normalize_text(metric)
            line_label = section_label if metric_index == 0 else ""

            if metric_key not in metric_rows:
                warnings.append(f"{section_label}: metric '{metric}' tidak ditemukan")
                rows.append([line_label, metric, *([""] * len(output_columns))])
                continue

            source_row = metric_rows[metric_key]
            values: list[Any] = []
            for column in output_columns:
                if column.kind == "day" and column.source_col is not None:
                    values.append(
                        clean_cell_value(ws.cell(source_row, column.source_col).value)
                    )
                elif column.kind == "p" and column.source_col is not None:
                    values.append(
                        clean_cell_value(ws.cell(source_row, column.source_col).value)
                    )
                elif column.kind == "ytd" and column.week_no is not None:
                    resolved = ""
                    for candidate_dt in week_candidate_dates.get(column.week_no, []):
                        line_map = ytd_by_date.get(candidate_dt, {}).get(section_label)
                        if not line_map:
                            continue
                        candidate_value = line_map.get(metric, "")
                        if candidate_value:
                            resolved = candidate_value
                            break
                    values.append(resolved)
                else:
                    values.append("")
            rows.append([line_label, metric, *values])

        rows.append([""])

    if rows and rows[-1] == [""]:
        rows.pop()

    return rows, warnings


def write_csv(
    output_path: Path,
    output_columns: list[OutputColumn],
    rows: list[list[Any]],
) -> None:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with output_path.open("w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file)
        writer.writerow(
            ["LINE", "METRIC", *[column.label for column in output_columns]]
        )

        for row in rows:
            if row == [""]:
                writer.writerow([])
                continue

            line_cell = row[0] if len(row) > 0 else ""
            metric_cell = f"{row[1]}:" if len(row) > 1 else ""
            values = row[2:] if len(row) > 2 else []
            writer.writerow([line_cell, metric_cell, *values])


def write_excel(
    output_path: Path,
    output_columns: list[OutputColumn],
    rows: list[list[Any]],
) -> None:
    output_path.parent.mkdir(parents=True, exist_ok=True)

    wb = Workbook()
    ws = wb.active
    if ws is None:
        ws = wb.create_sheet("BS_BK_Harian")
    ws.title = "BS_BK_Harian"

    end_col = 2 + len(output_columns)

    # Style follow BSBB workbook palette
    header_fill = PatternFill(fill_type="solid", fgColor="D9E1F2")
    line_fill = PatternFill(fill_type="solid", fgColor="EDF2F7")
    p_fill = PatternFill(fill_type="solid", fgColor="FFF2CC")
    ytd_fill = PatternFill(fill_type="solid", fgColor="F4CCCC")

    line_font = Font(bold=True, size=12)
    header_font = Font(bold=True, size=10)
    center = Alignment(horizontal="center", vertical="center")

    # Global header row (same pattern as BSBB)
    h_line = ws.cell(row=1, column=1, value="LINE")
    h_line.fill = header_fill
    h_line.font = header_font
    h_line.alignment = center

    h_metric = ws.cell(row=1, column=2, value="METRIC")
    h_metric.fill = header_fill
    h_metric.font = header_font
    h_metric.alignment = center

    for col_idx, column in enumerate(output_columns, start=3):
        fill = header_fill
        if column.kind == "p":
            fill = p_fill
        elif column.kind == "ytd":
            fill = ytd_fill

        cell = ws.cell(row=1, column=col_idx, value=column.label)
        cell.fill = fill
        cell.font = header_font
        cell.alignment = center

    current_row = 2
    for row in rows:
        if row == [""]:
            for col in range(1, end_col + 1):
                ws.cell(row=current_row, column=col).fill = line_fill
            current_row += 1
            continue

        line_cell = row[0] if len(row) > 0 else ""
        metric_cell = row[1] if len(row) > 1 else ""
        values = row[2:] if len(row) > 2 else []

        lc = ws.cell(row=current_row, column=1, value=line_cell)
        lc.alignment = Alignment(horizontal="left", vertical="center")
        if line_cell:
            lc.font = line_font
            lc.fill = line_fill

        mc = ws.cell(row=current_row, column=2, value=f"{metric_cell}:")
        mc.alignment = Alignment(horizontal="left", vertical="center")

        for value_idx, value in enumerate(values, start=3):
            vc = ws.cell(row=current_row, column=value_idx, value=value)
            vc.alignment = Alignment(horizontal="right", vertical="center")

        current_row += 1

    # Column widths
    ws.column_dimensions["A"].width = 12
    ws.column_dimensions["B"].width = 30
    for col in range(3, end_col + 1):
        ws.column_dimensions[get_column_letter(col)].width = 12

    # Freeze header and first two columns
    ws.freeze_panes = "C2"

    wb.save(output_path)


def parse_args() -> argparse.Namespace:
    script_dir = Path(__file__).resolve().parent
    parser = argparse.ArgumentParser(
        description="Konsolidasi data harian BS BK dari sheet REKAP_BS"
    )
    parser.add_argument(
        "excel_file",
        nargs="?",
        default=str(script_dir / "input" / "BP Pandaan Januari 2026.xlsx"),
        help="Path file Excel sumber BS BK",
    )
    parser.add_argument("--sheet", default="REKAP_BS", help="Nama sheet sumber")
    parser.add_argument(
        "--source-daily",
        default=str(script_dir / "input" / "daily"),
        help="Folder sumber file daily untuk lookup YTD",
    )
    parser.add_argument(
        "--output-dir",
        default=str(script_dir / "output"),
        help="Folder output CSV/XLSX",
    )
    parser.add_argument(
        "--csv-name", default="consolidate_bsbk.csv", help="Nama file CSV output"
    )
    parser.add_argument(
        "--excel-name", default="consolidate_bsbk.xlsx", help="Nama file XLSX output"
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    excel_path = Path(args.excel_file).expanduser().resolve()
    output_dir = Path(args.output_dir).expanduser().resolve()
    daily_dir = Path(args.source_daily).expanduser().resolve()

    if not excel_path.exists():
        print(f"ERROR: File tidak ditemukan: {excel_path}")
        return 1

    wb = load_workbook(excel_path, data_only=True)
    if args.sheet not in wb.sheetnames:
        print(f"ERROR: Sheet '{args.sheet}' tidak ditemukan. Pilihan: {wb.sheetnames}")
        return 1

    ws = wb[args.sheet]
    day_columns, month_label = detect_day_columns(ws)
    p_columns = detect_p_columns(ws)
    year, month = infer_year_month(excel_path, month_label)
    output_columns = build_output_columns(day_columns, year, month, p_columns)
    week_candidate_dates = build_week_candidate_dates(year, month)

    daily_index, daily_index_warnings = build_daily_file_index(daily_dir, year, month)
    ytd_by_date, ytd_warnings = collect_daily_ytd_values(daily_index, args.sheet)

    sections = find_sections(ws)
    rows, warnings = extract_values(
        ws,
        sections,
        output_columns,
        ytd_by_date,
        week_candidate_dates,
    )
    warnings.extend(daily_index_warnings)
    warnings.extend(ytd_warnings)

    csv_path = output_dir / args.csv_name
    xlsx_path = output_dir / args.excel_name

    write_csv(csv_path, output_columns, rows)
    write_excel(xlsx_path, output_columns, rows)

    print("=== Selesai Konsolidasi BS BK (REKAP_BS) ===")
    print(f"Sumber: {excel_path}")
    print(f"Sheet: {args.sheet}")
    print(f"Daily source: {daily_dir}")
    print(f"Daily files (YTD): {len(daily_index)}")
    print(f"Jumlah hari: {len(day_columns)}")
    print(f"Jumlah blok output: {len(TARGET_LINES) + 1} (termasuk Total)")
    print(f"CSV: {csv_path}")
    print(f"Excel: {xlsx_path}")

    if warnings:
        print(f"\nWarnings ({len(warnings)}):")
        for index, warning in enumerate(warnings[:20], start=1):
            print(f"  {index}. {warning}")
        if len(warnings) > 20:
            print(f"  ... {len(warnings) - 20} warning lainnya")
    else:
        print("\nWarnings: 0")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
