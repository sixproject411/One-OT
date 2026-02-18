#!/usr/bin/env python3
"""
Consolidate daily (PERSHIFT) and weekly P data (PERIODICALLY) into one file.

Output columns follow calendar-week format per month:
day columns (Mon..Sun) + Pn + YTD Pn.
"""

from __future__ import annotations

import argparse
import calendar
import csv
import glob
import json
import os
import re
from dataclasses import dataclass
from datetime import date
from typing import Dict, List, Optional, Sequence, Tuple

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

import extract_total_column as ext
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
DAILY_DATE_PATTERN = re.compile(r"(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})")
DAILY_DATE_VERSION_PATTERN = re.compile(
    r"(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})(?:-(\d+))?",
    re.IGNORECASE,
)
WEEKLY_PATTERN = re.compile(
    r"\bP(?P<p>\d+)\b\s*\(\s*(?P<start>\d{1,2})\s*-\s*(?P<end>\d{1,2})\s+(?P<month>[A-Za-z]+)\s*\)\s*(?P<year>\d{4})",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class ColumnSpec:
    kind: str  # day | p | ytd
    label: str
    year: int
    month: int
    week_no: int
    day: Optional[int] = None


@dataclass(frozen=True)
class PeriodRange:
    p: int
    start_day: int
    end_day: int


@dataclass(frozen=True)
class PeriodMapConfig:
    mode: str
    months: Dict[str, List[PeriodRange]]


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Consolidate daily + weekly P columns into one report file."
    )
    parser.add_argument(
        "--source-daily",
        default="input/daily",
        help="Folder sumber file harian (.xlsx), default: input/daily",
    )
    parser.add_argument(
        "--source-weekly",
        default="input/weekly",
        help="Folder sumber file mingguan (.xlsx), default: input/weekly",
    )
    parser.add_argument(
        "--sheet-daily",
        default="PERSHIFT",
        help="Sheet data harian, default: PERSHIFT",
    )
    parser.add_argument(
        "--sheet-weekly",
        default="PERIODICALLY",
        help="Sheet data weekly, default: PERIODICALLY",
    )
    parser.add_argument(
        "--sheet-ytd",
        default=None,
        help="Sheet sumber YTD dari file harian (default: mengikuti --sheet-weekly).",
    )
    parser.add_argument(
        "--period-mode",
        choices=["calendar", "custom"],
        default="custom",
        help="Mode period mapping (default: custom).",
    )
    parser.add_argument(
        "--period-config",
        default="period-map.json",
        help="Path file JSON period map (default: period-map.json).",
    )
    parser.add_argument(
        "--output-dir",
        default="output",
        help="Folder output.",
    )
    parser.add_argument(
        "--csv-name",
        default="consolidate_bsbb.csv",
        help="Nama file CSV output.",
    )
    parser.add_argument(
        "--excel-name",
        default="consolidate_bsbb.xlsx",
        help="Nama file Excel output.",
    )
    parser.add_argument(
        "--line-format",
        choices=["number", "roman"],
        default="number",
        help="Format nama LINE di output (default: number).",
    )
    return parser.parse_args()


def normalize_metric_rows(
    extracted: Sequence[Tuple[str, Sequence[Tuple[str, str]]]],
) -> Dict[str, Dict[str, str]]:
    normalized: Dict[str, Dict[str, str]] = {}
    for line_name, rows in extracted:
        metric_map: Dict[str, str] = {}
        for label, value in rows:
            metric_map[label] = "" if value in {"-", "KOSONG"} else value
        normalized[line_name] = metric_map
    return normalized


def extract_date_from_daily_filename(file_path: str) -> Optional[date]:
    stem = os.path.splitext(os.path.basename(file_path))[0]
    match = DAILY_DATE_PATTERN.search(stem)
    if not match:
        return None

    day = int(match.group(1))
    month_name = match.group(2).upper()
    year = int(match.group(3))
    month = MONTH_MAP.get(month_name)
    if month is None:
        return None

    return date(year, month, day)


def extract_date_and_version_from_daily_filename(
    file_path: str,
) -> Optional[Tuple[date, int]]:
    stem = os.path.splitext(os.path.basename(file_path))[0]
    match = DAILY_DATE_VERSION_PATTERN.search(stem)
    if not match:
        return None

    day = int(match.group(1))
    month_name = match.group(2).upper()
    year = int(match.group(3))
    month = MONTH_MAP.get(month_name)
    if month is None:
        return None

    version = int(match.group(4)) if match.group(4) else 0
    return date(year, month, day), version


def extract_week_info_from_weekly_filename(
    file_path: str,
) -> Optional[Tuple[int, int, int]]:
    stem = os.path.splitext(os.path.basename(file_path))[0]
    match = WEEKLY_PATTERN.search(stem)
    if not match:
        return None

    week_no = int(match.group("p"))
    month_name = match.group("month").upper()
    year = int(match.group("year"))
    month = MONTH_MAP.get(month_name)
    if month is None:
        return None

    return year, month, week_no


def find_excel_files(folder_path: str) -> List[str]:
    return sorted(glob.glob(os.path.join(folder_path, "*.xlsx")))


def build_daily_file_index(files: Sequence[str]) -> Dict[date, str]:
    """
    Index daily files by date.
    If multiple files share same date, highest suffix version wins (e.g. -2 over -1).
    """
    chosen: Dict[date, Tuple[int, str]] = {}

    for file_path in files:
        parsed = extract_date_and_version_from_daily_filename(file_path)
        if parsed is None:
            continue
        dt, version = parsed

        prev = chosen.get(dt)
        if prev is None:
            chosen[dt] = (version, file_path)
            continue

        prev_version, prev_path = prev
        if version > prev_version:
            chosen[dt] = (version, file_path)
        elif version == prev_version and os.path.basename(file_path) > os.path.basename(
            prev_path
        ):
            chosen[dt] = (version, file_path)

    return {dt: path for dt, (_ver, path) in chosen.items()}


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


def line_sort_key(line_name: str) -> Tuple[int, str]:
    match = LINE_PATTERN.search(line_name)
    if not match:
        return 10**9, line_name
    return roman_to_int(match.group(1).upper()), line_name


def display_line_name(line_name: str, line_format: str) -> str:
    if line_format == "roman":
        return line_name
    match = LINE_PATTERN.search(line_name)
    if not match:
        return line_name
    number = roman_to_int(match.group(1).upper())
    return f"LINE {number}"


def day_label(dt: date) -> str:
    return f"{DAY_ABBR[dt.weekday()]} {dt.day:02d} {MONTH_ABBR[dt.month]}"


def month_key(year: int, month: int) -> str:
    return f"{year}-{month:02d}"


def parse_period_map_config(file_path: str) -> PeriodMapConfig:
    if not os.path.exists(file_path):
        return PeriodMapConfig(mode="custom", months={})

    with open(file_path, encoding="utf-8") as f:
        raw = json.load(f)

    mode = raw.get("mode", "custom") if isinstance(raw, dict) else "custom"
    if mode not in {"calendar", "custom"}:
        mode = "custom"

    months_raw = raw.get("months", {}) if isinstance(raw, dict) else {}
    months: Dict[str, List[PeriodRange]] = {}
    if isinstance(months_raw, dict):
        for key, value in months_raw.items():
            if not isinstance(value, dict):
                continue
            periods_raw = value.get("periods", [])
            if not isinstance(periods_raw, list):
                continue

            periods: List[PeriodRange] = []
            for period in periods_raw:
                if not isinstance(period, dict):
                    continue
                try:
                    periods.append(
                        PeriodRange(
                            p=int(period.get("p", 0)),
                            start_day=int(period.get("startDay", 0)),
                            end_day=int(period.get("endDay", 0)),
                        )
                    )
                except (TypeError, ValueError):
                    continue
            months[key] = periods

    return PeriodMapConfig(mode=mode, months=months)


def get_custom_periods_for_month(
    period_config: Optional[PeriodMapConfig],
    year: int,
    month: int,
    warnings: List[str],
) -> List[PeriodRange]:
    if period_config is None:
        return []

    periods = list(period_config.months.get(month_key(year, month), []))
    if not periods:
        return []

    days_in_month = calendar.monthrange(year, month)[1]
    valid: List[PeriodRange] = []
    seen_p: set[int] = set()

    for period in sorted(periods, key=lambda x: (x.p, x.start_day, x.end_day)):
        if period.p < 1 or period.start_day < 1 or period.end_day < 1:
            warnings.append(
                f"WARNING: Period mapping invalid untuk {month_key(year, month)} (P{period.p}: {period.start_day}-{period.end_day}) diabaikan."
            )
            continue
        if period.start_day > period.end_day or period.end_day > days_in_month:
            warnings.append(
                f"WARNING: Period mapping out of range untuk {month_key(year, month)} (P{period.p}: {period.start_day}-{period.end_day}) diabaikan."
            )
            continue
        if period.p in seen_p:
            warnings.append(
                f"WARNING: Period mapping duplikat P{period.p} untuk {month_key(year, month)} diabaikan."
            )
            continue
        seen_p.add(period.p)
        valid.append(period)

    day_used: Dict[int, int] = {}
    for period in valid:
        for day in range(period.start_day, period.end_day + 1):
            if day in day_used:
                warnings.append(
                    f"WARNING: Period mapping overlap untuk {month_key(year, month)}. Fallback ke calendar mode untuk bulan ini."
                )
                return []
            day_used[day] = period.p

    return valid


def build_custom_period_columns(
    year: int,
    month: int,
    periods: Sequence[PeriodRange],
) -> Tuple[
    List[ColumnSpec], Dict[Tuple[int, int, int], List[date]], set[Tuple[int, int, int]]
]:
    columns: List[ColumnSpec] = []
    candidates: Dict[Tuple[int, int, int], List[date]] = {}
    allowed: set[Tuple[int, int, int]] = set()

    period_end_map: Dict[int, List[PeriodRange]] = {}
    for period in periods:
        period_end_map.setdefault(period.end_day, []).append(period)
        key = (year, month, period.p)
        allowed.add(key)
        candidates[key] = [
            date(year, month, day)
            for day in range(period.end_day, period.start_day - 1, -1)
        ]

    days_in_month = calendar.monthrange(year, month)[1]
    for day in range(1, days_in_month + 1):
        dt = date(year, month, day)
        columns.append(
            ColumnSpec(
                kind="day",
                label=day_label(dt),
                year=year,
                month=month,
                week_no=0,
                day=day,
            )
        )

        ended = sorted(period_end_map.get(day, []), key=lambda x: x.p)
        for period in ended:
            columns.append(
                ColumnSpec(
                    kind="p",
                    label=f"P{period.p}",
                    year=year,
                    month=month,
                    week_no=period.p,
                )
            )
            columns.append(
                ColumnSpec(
                    kind="ytd",
                    label=f"YTD P{period.p}",
                    year=year,
                    month=month,
                    week_no=period.p,
                )
            )

    return columns, candidates, allowed


def build_month_columns(year: int, month: int) -> List[ColumnSpec]:
    cols: List[ColumnSpec] = []
    cal = calendar.monthcalendar(year, month)  # Monday-first

    for week_idx, week in enumerate(cal, start=1):
        days = [d for d in week if d != 0]
        if not days:
            continue

        for d in days:
            dt = date(year, month, d)
            cols.append(
                ColumnSpec(
                    kind="day",
                    label=day_label(dt),
                    year=year,
                    month=month,
                    week_no=week_idx,
                    day=d,
                )
            )

        cols.append(
            ColumnSpec(
                kind="p",
                label=f"P{week_idx}",
                year=year,
                month=month,
                week_no=week_idx,
            )
        )
        cols.append(
            ColumnSpec(
                kind="ytd",
                label=f"YTD P{week_idx}",
                year=year,
                month=month,
                week_no=week_idx,
            )
        )

    return cols


def build_columns(month_keys: Sequence[Tuple[int, int]]) -> List[ColumnSpec]:
    cols: List[ColumnSpec] = []
    for year, month in sorted(set(month_keys)):
        cols.extend(build_month_columns(year, month))
    return cols


def build_week_day_ranges(year: int, month: int) -> Dict[int, Tuple[int, int]]:
    ranges: Dict[int, Tuple[int, int]] = {}
    cal = calendar.monthcalendar(year, month)
    for week_idx, week in enumerate(cal, start=1):
        days = [d for d in week if d != 0]
        if not days:
            continue
        ranges[week_idx] = (days[0], days[-1])
    return ranges


def build_week_candidate_dates(
    month_keys: Sequence[Tuple[int, int]],
) -> Dict[Tuple[int, int, int], List[date]]:
    """
    Candidate dates for YTD lookup, descending and restricted within the same P range.
    Example P2 (5-11): [11,10,9,8,7,6,5]
    """
    out: Dict[Tuple[int, int, int], List[date]] = {}

    for year, month in sorted(set(month_keys)):
        week_ranges = build_week_day_ranges(year, month)
        for week_no, (start_day, end_day) in week_ranges.items():
            out[(year, month, week_no)] = [
                date(year, month, day) for day in range(end_day, start_day - 1, -1)
            ]

    return out


def build_columns_and_candidates(
    month_keys: Sequence[Tuple[int, int]],
    period_mode: str,
    period_config: Optional[PeriodMapConfig],
    warnings: List[str],
) -> Tuple[
    List[ColumnSpec], Dict[Tuple[int, int, int], List[date]], set[Tuple[int, int, int]]
]:
    unique_months = sorted(set(month_keys))

    columns: List[ColumnSpec] = []
    week_candidate_dates: Dict[Tuple[int, int, int], List[date]] = {}
    allowed_week_keys: set[Tuple[int, int, int]] = set()

    for year, month in unique_months:
        if period_mode != "custom":
            month_columns = build_month_columns(year, month)
            columns.extend(month_columns)
            month_candidates = build_week_candidate_dates([(year, month)])
            week_candidate_dates.update(month_candidates)
            allowed_week_keys.update(month_candidates.keys())
            continue

        custom_periods = get_custom_periods_for_month(
            period_config, year, month, warnings
        )
        if not custom_periods:
            warnings.append(
                f"WARNING: Period mapping tidak ditemukan untuk {month_key(year, month)}. Fallback ke calendar mode untuk bulan ini."
            )
            month_columns = build_month_columns(year, month)
            columns.extend(month_columns)
            month_candidates = build_week_candidate_dates([(year, month)])
            week_candidate_dates.update(month_candidates)
            allowed_week_keys.update(month_candidates.keys())
            continue

        month_columns, month_candidates, month_allowed = build_custom_period_columns(
            year, month, custom_periods
        )
        columns.extend(month_columns)
        week_candidate_dates.update(month_candidates)
        allowed_week_keys.update(month_allowed)

    return columns, week_candidate_dates, allowed_week_keys


def collect_daily_data(
    files: Sequence[str],
    sheet_name: str,
) -> Tuple[
    Dict[str, Dict[date, Dict[str, str]]],
    List[Tuple[int, int]],
    List[str],
]:
    # daily_data[line][date][metric] = value
    daily_data: Dict[str, Dict[date, Dict[str, str]]] = {}
    month_keys: List[Tuple[int, int]] = []
    warnings: List[str] = []

    for file_path in files:
        dt = extract_date_from_daily_filename(file_path)
        if dt is None:
            warnings.append(
                f"WARNING: tanggal tidak terbaca dari file harian: {os.path.basename(file_path)}"
            )
            continue

        extracted, warn = extract_from_file(
            file_path, sheet_name=sheet_name, include_empty_lines=False
        )
        warnings.extend([f"{os.path.basename(file_path)}: {w}" for w in warn])
        normalized = normalize_metric_rows(extracted)

        month_keys.append((dt.year, dt.month))
        for line_name, metric_map in normalized.items():
            daily_data.setdefault(line_name, {})
            daily_data[line_name][dt] = metric_map

    return daily_data, month_keys, warnings


def collect_weekly_data(
    files: Sequence[str],
    sheet_name: str,
) -> Tuple[
    Dict[str, Dict[Tuple[int, int, int], Dict[str, str]]],
    List[Tuple[int, int]],
    List[str],
]:
    # weekly_data[line][(year,month,p)][metric] = value
    weekly_data: Dict[str, Dict[Tuple[int, int, int], Dict[str, str]]] = {}
    month_keys: List[Tuple[int, int]] = []
    warnings: List[str] = []

    for file_path in files:
        info = extract_week_info_from_weekly_filename(file_path)
        if info is None:
            warnings.append(
                f"WARNING: info P tidak terbaca dari file weekly: {os.path.basename(file_path)}"
            )
            continue

        year, month, p_no = info
        normalized, warn = extract_weekly_strict_total(
            file_path=file_path,
            sheet_name=sheet_name,
        )
        warnings.extend([f"{os.path.basename(file_path)}: {w}" for w in warn])

        month_keys.append((year, month))
        key = (year, month, p_no)
        for line_name, metric_map in normalized.items():
            weekly_data.setdefault(line_name, {})
            weekly_data[line_name][key] = metric_map

    return weekly_data, month_keys, warnings


def _resolve_sheet_name(wb: object, sheet_name: str) -> Optional[str]:
    # Case/space-insensitive resolver, compatible with naming variants.
    names = getattr(wb, "sheetnames", [])
    if sheet_name in names:
        return sheet_name
    wanted = "".join(sheet_name.upper().split())
    for existing in names:
        candidate = "".join(existing.upper().split())
        if candidate == wanted:
            return existing
    return None


def _is_error_marker(value: object) -> bool:
    return isinstance(value, str) and value.strip().upper().startswith("#")


def _find_first_percentage_row(ws: object, col: int, header_row: int) -> Optional[int]:
    start = header_row + 2
    stop = min(ws.max_row, header_row + 40)
    for row in range(start, stop + 1):
        if ext.parse_percentage(ws.cell(row=row, column=col).value) is not None:
            return row
    return None


def _count_percentage_hits(ws: object, col: int, header_row: int) -> int:
    start = header_row + 2
    stop = min(ws.max_row, header_row + 40)
    hits = 0
    for row in range(start, stop + 1):
        if ext.parse_percentage(ws.cell(row=row, column=col).value) is not None:
            hits += 1
    return hits


def _has_error_in_metric_window(ws: object, col: int, first_row: int) -> bool:
    stop = min(ws.max_row, first_row + len(DATA_LABELS) - 1)
    for row in range(first_row, stop + 1):
        if _is_error_marker(ws.cell(row=row, column=col).value):
            return True
    return False


def _extract_values_from_column(ws: object, col: int, first_row: int) -> List[str]:
    values: List[str] = []
    for i in range(len(DATA_LABELS)):
        row = first_row + i
        if row > ws.max_row:
            values.append("-")
            continue
        parsed = ext.parse_percentage(ws.cell(row=row, column=col).value)
        values.append("-" if parsed is None else f"{parsed:.2f}%")

    # Keep compatibility with existing skip behavior
    non_missing = sum(1 for v in values if v != "-")
    if non_missing <= 1 and all(v in {"-", "0.00%"} for v in values):
        return ["-"] * len(DATA_LABELS)
    return values


def _find_strict_total_column(
    ws: object, line: object, segment_end_col: int
) -> Tuple[Optional[int], Optional[int], int]:
    """
    Weekly strict mode: only accept columns whose subheader is exact 'TOTAL'.
    If TOTAL column contains '#REF!' in metric window, reject it.
    """
    candidates: List[Tuple[int, int, int]] = []  # (hits, col, first_row)

    row_stop = min(ws.max_row, line.row + 3)
    for row in range(line.row + 1, row_stop + 1):
        for col in range(line.col, min(segment_end_col, ws.max_column) + 1):
            value = ws.cell(row=row, column=col).value
            if not isinstance(value, str):
                continue
            normalized = " ".join(value.upper().split())
            if normalized != "TOTAL":
                continue

            first_row = _find_first_percentage_row(ws, col, line.row)
            if first_row is None:
                continue
            if _has_error_in_metric_window(ws, col, first_row):
                continue

            hits = _count_percentage_hits(ws, col, line.row)
            if hits > 0:
                candidates.append((hits, col, first_row))

    if not candidates:
        return None, None, 0

    # Prefer most hits, then rightmost column.
    candidates.sort(key=lambda x: (x[0], x[1]), reverse=True)
    hits, col, first_row = candidates[0]
    return col, first_row, hits


def extract_weekly_strict_total(
    file_path: str,
    sheet_name: str,
) -> Tuple[Dict[str, Dict[str, str]], List[str]]:
    """
    Extract weekly metrics using strict TOTAL-only rule.
    Returns normalized map: line -> metric -> value.
    """
    from openpyxl import load_workbook

    warnings: List[str] = []
    wb = load_workbook(file_path, data_only=True, read_only=False)
    try:
        resolved = _resolve_sheet_name(wb, sheet_name)
        if resolved is None:
            raise ValueError(
                f"Sheet '{sheet_name}' tidak ditemukan. Sheet tersedia: {', '.join(wb.sheetnames)}"
            )

        ws = wb[resolved]
        grouped = ext.find_line_headers(ws)
        header_row, lines = ext.select_best_header_row(ws, grouped)

        candidates_by_line: Dict[str, Tuple[int, float, float, int, List[str]]] = {}
        # tuple: (non_missing, eff, total_bs, col, values)

        name_counts: Dict[str, int] = {}
        for idx, line in enumerate(lines):
            name_counts[line.name] = name_counts.get(line.name, 0) + 1

            seg_end = lines[idx + 1].col - 1 if idx + 1 < len(lines) else ws.max_column
            total_col, first_row, hits = _find_strict_total_column(ws, line, seg_end)

            if total_col is None or first_row is None:
                warnings.append(
                    f"WARNING: {line.name} (row {line.row}, col {line.col}) tidak punya kolom TOTAL valid."
                )
                values = ["-"] * len(DATA_LABELS)
            else:
                values = _extract_values_from_column(ws, total_col, first_row)
                if hits == 0:
                    warnings.append(
                        f"WARNING: {line.name} (TOTAL col {total_col}) tidak punya data persen."
                    )

            non_missing = sum(1 for v in values if v != "-")
            eff = float(values[0].rstrip("%")) if values and values[0] != "-" else 0.0
            total_bs = (
                float(values[-1].rstrip("%")) if values and values[-1] != "-" else 0.0
            )

            prev = candidates_by_line.get(line.name)
            rank = (non_missing, eff, total_bs, -line.col)
            if prev is None or rank > (prev[0], prev[1], prev[2], -prev[3]):
                candidates_by_line[line.name] = (
                    non_missing,
                    eff,
                    total_bs,
                    line.col,
                    values,
                )

        for name, count in name_counts.items():
            if count > 1:
                warnings.append(
                    f"WARNING: {name} muncul {count} kali di row header {header_row}; dipakai kandidat terbaik."
                )

        normalized: Dict[str, Dict[str, str]] = {}
        for line_name, (
            non_missing,
            _eff,
            _tbs,
            _col,
            values,
        ) in candidates_by_line.items():
            if non_missing == 0:
                warnings.append(
                    f"WARNING: {line_name} dilewati karena tidak ada data persen (kosong)."
                )
                continue
            normalized[line_name] = {
                label: ("" if val in {"-", "KOSONG"} else val)
                for label, val in zip(DATA_LABELS, values)
            }

        return normalized, warnings
    finally:
        wb.close()


def collect_periodically_by_date(
    daily_file_index: Dict[date, str],
    sheet_name: str,
) -> Tuple[Dict[date, Dict[str, Dict[str, str]]], List[str]]:
    """
    Load PERIODICALLY data from daily files by date.
    periodic_by_date[date][line][metric] = value
    """
    periodic_by_date: Dict[date, Dict[str, Dict[str, str]]] = {}
    warnings: List[str] = []

    for dt in sorted(daily_file_index.keys()):
        file_path = daily_file_index[dt]
        extracted, warn = extract_from_file(
            file_path,
            sheet_name=sheet_name,
            include_empty_lines=False,
            strict_total_exact=True,
        )
        warnings.extend([f"{os.path.basename(file_path)}: {w}" for w in warn])
        periodic_by_date[dt] = normalize_metric_rows(extracted)

    return periodic_by_date, warnings


def get_cell_value(
    line_name: str,
    metric: str,
    col: ColumnSpec,
    daily_data: Dict[str, Dict[date, Dict[str, str]]],
    weekly_data: Dict[str, Dict[Tuple[int, int, int], Dict[str, str]]],
    periodic_by_date: Dict[date, Dict[str, Dict[str, str]]],
    week_candidate_dates: Dict[Tuple[int, int, int], List[date]],
) -> str:
    if col.kind == "day":
        if col.day is None:
            return ""
        dt = date(col.year, col.month, col.day)
        return daily_data.get(line_name, {}).get(dt, {}).get(metric, "")

    if col.kind == "p":
        key = (col.year, col.month, col.week_no)
        return weekly_data.get(line_name, {}).get(key, {}).get(metric, "")

    # YTD: search backward within the same P range from periodic_by_date
    # (source: sheet PERIODICALLY from daily files), even if weekly P is missing.
    key = (col.year, col.month, col.week_no)
    for candidate_dt in week_candidate_dates.get(key, []):
        line_map = periodic_by_date.get(candidate_dt, {}).get(line_name)
        if not line_map:
            continue
        value = line_map.get(metric, "")
        if value:
            return value
    return ""


def write_csv(
    output_path: str,
    lines: Sequence[str],
    columns: Sequence[ColumnSpec],
    daily_data: Dict[str, Dict[date, Dict[str, str]]],
    weekly_data: Dict[str, Dict[Tuple[int, int, int], Dict[str, str]]],
    periodic_by_date: Dict[date, Dict[str, Dict[str, str]]],
    week_candidate_dates: Dict[Tuple[int, int, int], List[date]],
    line_format: str,
) -> str:
    os.makedirs(os.path.dirname(output_path) or ".", exist_ok=True)
    with open(output_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)

        header_cols = [c.label for c in columns]
        writer.writerow(["LINE", "METRIC", *header_cols])

        for idx, line_name in enumerate(lines):
            display_line = display_line_name(line_name, line_format)
            for metric_idx, metric in enumerate(DATA_LABELS):
                line_cell = display_line if metric_idx == 0 else ""
                row = [line_cell, f"{metric}:"]
                for col in columns:
                    row.append(
                        get_cell_value(
                            line_name,
                            metric,
                            col,
                            daily_data,
                            weekly_data,
                            periodic_by_date,
                            week_candidate_dates,
                        )
                    )
                writer.writerow(row)
            if idx < len(lines) - 1:
                writer.writerow([])

    return output_path


def write_excel(
    output_path: str,
    lines: Sequence[str],
    columns: Sequence[ColumnSpec],
    daily_data: Dict[str, Dict[date, Dict[str, str]]],
    weekly_data: Dict[str, Dict[Tuple[int, int, int], Dict[str, str]]],
    periodic_by_date: Dict[date, Dict[str, Dict[str, str]]],
    week_candidate_dates: Dict[Tuple[int, int, int], List[date]],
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
    p_fill = PatternFill(fill_type="solid", fgColor="FFF2CC")
    ytd_fill = PatternFill(fill_type="solid", fgColor="F4CCCC")

    line_font = Font(bold=True, size=12)
    header_font = Font(bold=True, size=10)
    left = Alignment(horizontal="left", vertical="center")
    center = Alignment(horizontal="center", vertical="center")
    right = Alignment(horizontal="right", vertical="center")

    current_row = 1
    total_cols = max(3, 2 + len(columns))

    # Global header row (sticky target)
    h_line = ws.cell(row=current_row, column=1, value="LINE")
    h_line.font = header_font
    h_line.alignment = center
    h_line.fill = header_fill

    h_metric = ws.cell(row=current_row, column=2, value="METRIC")
    h_metric.font = header_font
    h_metric.alignment = center
    h_metric.fill = header_fill

    for col_idx, spec in enumerate(columns, start=3):
        hc = ws.cell(row=current_row, column=col_idx, value=spec.label)
        hc.font = header_font
        hc.alignment = center
        if spec.kind == "p":
            hc.fill = p_fill
        elif spec.kind == "ytd":
            hc.fill = ytd_fill
        else:
            hc.fill = header_fill

    current_row += 1

    for idx, line_name in enumerate(lines):
        display_line = display_line_name(line_name, line_format)
        for metric_idx, metric in enumerate(DATA_LABELS):
            line_cell = display_line if metric_idx == 0 else ""

            lc = ws.cell(row=current_row, column=1, value=line_cell)
            lc.alignment = left
            if line_cell:
                lc.font = line_font
                lc.fill = line_fill

            mc = ws.cell(row=current_row, column=2, value=f"{metric}:")
            mc.alignment = left

            for col_idx, spec in enumerate(columns, start=3):
                value = get_cell_value(
                    line_name,
                    metric,
                    spec,
                    daily_data,
                    weekly_data,
                    periodic_by_date,
                    week_candidate_dates,
                )
                vc = ws.cell(row=current_row, column=col_idx, value=value)
                vc.alignment = right

            current_row += 1

        if idx < len(lines) - 1:
            for col_idx in range(1, total_cols + 1):
                ws.cell(row=current_row, column=col_idx).fill = line_fill
            current_row += 1

    ws.column_dimensions["A"].width = 12
    ws.column_dimensions["B"].width = 30
    for col_idx in range(3, total_cols + 1):
        col_letter = get_column_letter(col_idx)
        ws.column_dimensions[col_letter].width = 12

    # Sticky top row + left two columns
    ws.freeze_panes = "C2"

    wb.save(output_path)
    wb.close()
    return output_path


def main() -> None:
    args = parse_args()
    script_dir = os.path.dirname(os.path.abspath(__file__))

    source_daily = (
        args.source_daily
        if os.path.isabs(args.source_daily)
        else os.path.join(script_dir, args.source_daily)
    )
    source_weekly = (
        args.source_weekly
        if os.path.isabs(args.source_weekly)
        else os.path.join(script_dir, args.source_weekly)
    )
    output_dir = (
        args.output_dir
        if os.path.isabs(args.output_dir)
        else os.path.join(script_dir, args.output_dir)
    )
    period_config_path = (
        args.period_config
        if os.path.isabs(args.period_config)
        else os.path.join(script_dir, args.period_config)
    )
    os.makedirs(output_dir, exist_ok=True)

    daily_files = find_excel_files(source_daily)
    weekly_files = find_excel_files(source_weekly)

    if not daily_files and not weekly_files:
        raise SystemExit(
            "Tidak ada file .xlsx untuk diproses. "
            f"Daily: {source_daily} | Weekly: {source_weekly}"
        )

    sheet_ytd = args.sheet_ytd or args.sheet_weekly
    period_config = parse_period_map_config(period_config_path)
    period_mode = args.period_mode

    daily_data, daily_months, daily_warnings = collect_daily_data(
        daily_files, args.sheet_daily
    )
    weekly_data, weekly_months, weekly_warnings = collect_weekly_data(
        weekly_files, args.sheet_weekly
    )
    daily_file_index = build_daily_file_index(daily_files)
    periodic_by_date, periodic_warnings = collect_periodically_by_date(
        daily_file_index,
        sheet_name=sheet_ytd,
    )

    month_keys = sorted(set(daily_months + weekly_months))
    period_warnings: List[str] = []
    columns, week_candidate_dates, allowed_week_keys = build_columns_and_candidates(
        month_keys,
        period_mode=period_mode,
        period_config=period_config,
        warnings=period_warnings,
    )

    unknown_weekly_warnings: List[str] = []
    if period_mode == "custom":
        for line_name, week_map in weekly_data.items():
            for key in week_map:
                if key in allowed_week_keys:
                    continue
                unknown_weekly_warnings.append(
                    f"WARNING: Weekly data {line_name} pada {key[0]}-{key[1]:02d}-P{key[2]} diabaikan karena tidak ada di period mapping custom."
                )

    all_lines = sorted(
        set(daily_data.keys()) | set(weekly_data.keys()), key=line_sort_key
    )

    csv_path = os.path.join(output_dir, args.csv_name)
    excel_path = os.path.join(output_dir, args.excel_name)

    write_csv(
        csv_path,
        all_lines,
        columns,
        daily_data,
        weekly_data,
        periodic_by_date,
        week_candidate_dates,
        line_format=args.line_format,
    )
    write_excel(
        excel_path,
        all_lines,
        columns,
        daily_data,
        weekly_data,
        periodic_by_date,
        week_candidate_dates,
        line_format=args.line_format,
    )

    print("=" * 80)
    print("DAILY + WEEKLY CONSOLIDATED REPORT GENERATED")
    print("=" * 80)
    print(f"Daily files   : {len(daily_files)}")
    print(f"Weekly files  : {len(weekly_files)}")
    print(f"Sheet Daily   : {args.sheet_daily}")
    print(f"Sheet Weekly  : {args.sheet_weekly}")
    print(f"Sheet YTD     : {sheet_ytd}")
    print(f"Period mode   : {period_mode}")
    print(f"Period config : {period_config_path}")
    print(f"Total LINE    : {len(all_lines)}")
    print(f"Total columns : {len(columns)}")
    print(f"Line format   : {args.line_format}")
    print(f"CSV output    : {csv_path}")
    print(f"Excel output  : {excel_path}")

    combined_warnings = (
        daily_warnings
        + weekly_warnings
        + periodic_warnings
        + period_warnings
        + unknown_weekly_warnings
    )
    if combined_warnings:
        print("\nWarnings:")
        for w in combined_warnings[:20]:
            print(f"- {w}")
        if len(combined_warnings) > 20:
            print(f"- ... {len(combined_warnings) - 20} warning lain disembunyikan")


if __name__ == "__main__":
    main()
