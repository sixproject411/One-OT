#!/usr/bin/env python3

from __future__ import annotations

import argparse
import csv
import json
import re
from datetime import datetime
from pathlib import Path
from typing import Any

from openpyxl import Workbook, load_workbook
from openpyxl.utils import get_column_letter

import extract_total_column as ext
from extract_total_column import DATA_LABELS


TOTAL_WORD_RE = re.compile(r"\btotal\b", re.IGNORECASE)
GRAM_TOKEN_RE = re.compile(r"\d+(?:\.\d+)?\s*gr\b", re.IGNORECASE)


def parse_args() -> argparse.Namespace:
    script_dir = Path(__file__).resolve().parent
    parser = argparse.ArgumentParser(
        description="Export per-file per-line total/GR variants from daily sheets to JSON."
    )
    parser.add_argument(
        "--source-daily",
        default=str(script_dir / "input" / "daily"),
        help="Folder sumber file daily .xlsx",
    )
    parser.add_argument(
        "--sheet",
        default="PERSHIFT",
        help="Nama sheet yang discan",
    )
    parser.add_argument(
        "--output-json",
        default=str(script_dir / "output" / "daily-line-variants.json"),
        help="Path file JSON output",
    )
    parser.add_argument(
        "--output-csv",
        default=str(script_dir / "output" / "daily-line-variants.csv"),
        help="Path file CSV output",
    )
    parser.add_argument(
        "--output-excel",
        default=str(script_dir / "output" / "daily-line-variants.xlsx"),
        help="Path file XLSX output",
    )
    return parser.parse_args()


def collapse_spaces(value: Any) -> str:
    if value is None:
        return ""
    return " ".join(str(value).split())


def normalize_grams(text: str) -> str:
    return re.sub(r"(?<=\d)\s+GR\b", "GR", text, flags=re.IGNORECASE)


def canonical_variant_label(header_text: str) -> str | None:
    text = collapse_spaces(header_text)
    if not text:
        return None
    if text == "TOTAL":
        return "TOTAL"

    stripped = text
    match = re.match(r"^\s*total\s+(.*)$", text, flags=re.IGNORECASE)
    if match:
        stripped = match.group(1).strip()

    if not stripped:
        return None

    stripped = normalize_grams(stripped)
    stripped = collapse_spaces(stripped)
    stripped = stripped.upper()
    stripped = re.sub(r"([A-Z]+)(\d+(?:\.\d+)?GR)\b", r"\1 \2", stripped)
    return stripped


def dedupe_variants(variants: list[dict[str, Any]]) -> list[dict[str, Any]]:
    grouped: dict[str, list[dict[str, Any]]] = {}
    for variant in variants:
        label = variant.get("variantLabel")
        if not label:
            continue
        grouped.setdefault(label, []).append(variant)

    selected: list[dict[str, Any]] = []
    for label, items in grouped.items():
        ranked = sorted(
            items,
            key=lambda item: (
                bool(item.get("hasTotalWord", False)),
                int(item.get("hits", 0)),
                int(item.get("col", 0)),
            ),
            reverse=True,
        )
        winner = dict(ranked[0])
        winner["duplicateCount"] = len(items)
        selected.append(winner)

    selected.sort(
        key=lambda item: (
            str(item.get("variantLabel", "")),
            -int(item.get("hits", 0)),
            -int(item.get("col", 0)),
        )
    )
    return selected


def column_address(row: int, col: int) -> str:
    return f"{get_column_letter(col)}{row}"


def is_error_marker(value: object) -> bool:
    return isinstance(value, str) and value.strip().upper().startswith("#")


def find_first_percentage_row(ws: Any, col: int, header_row: int) -> int | None:
    start = header_row + 2
    stop = min(ws.max_row, header_row + 40)
    for row in range(start, stop + 1):
        if ext.parse_percentage(ws.cell(row=row, column=col).value) is not None:
            return row
    return None


def count_percentage_hits(ws: Any, col: int, header_row: int) -> int:
    start = header_row + 2
    stop = min(ws.max_row, header_row + 40)
    hits = 0
    for row in range(start, stop + 1):
        if ext.parse_percentage(ws.cell(row=row, column=col).value) is not None:
            hits += 1
    return hits


def has_error_in_metric_window(ws: Any, col: int, first_row: int) -> bool:
    stop = min(ws.max_row, first_row + len(DATA_LABELS) - 1)
    for row in range(first_row, stop + 1):
        if is_error_marker(ws.cell(row=row, column=col).value):
            return True
    return False


def export_variants(
    source_daily: Path, sheet_name: str, output_json_path: Path
) -> dict[str, Any]:
    files = sorted(source_daily.glob("*.xlsx"))
    result: dict[str, Any] = {
        "schema": {
            "version": 1,
            "generatedAt": datetime.now().isoformat(timespec="seconds"),
            "sourceDaily": str(source_daily),
            "sheet": sheet_name,
            "rules": {
                "grandTotal": "Header exact 'TOTAL' (case-sensitive, whitespace-collapsed)",
                "variant": "Header contains word 'total' (any case) OR grams token (e.g. 4Gr, 100 GR)",
                "variantLabel": "Leading 'total ' stripped (if present), grams spacing normalized, uppercased",
            },
        },
        "files": {},
    }

    for file_path in files:
        wb = load_workbook(file_path, data_only=True)
        try:
            if sheet_name not in wb.sheetnames:
                result["files"][file_path.name] = {
                    "sheetFound": False,
                    "sheet": sheet_name,
                    "lines": {},
                    "warnings": [f"Sheet '{sheet_name}' tidak ditemukan"],
                }
                continue

            ws = wb[sheet_name]
            grouped = ext.find_line_headers(ws)
            header_row, lines = ext.select_best_header_row(ws, grouped)

            lines_map: dict[str, Any] = {}
            for idx, line in enumerate(lines):
                line_name = collapse_spaces(line.name).upper()
                segment_end_col = (
                    lines[idx + 1].col - 1 if idx + 1 < len(lines) else ws.max_column
                )

                col_to_header: dict[int, tuple[int, str]] = {}
                row_stop = min(ws.max_row, line.row + 3)
                for row in range(line.row + 1, row_stop + 1):
                    for col in range(line.col, min(segment_end_col, ws.max_column) + 1):
                        value = ws.cell(row=row, column=col).value
                        if not isinstance(value, str):
                            continue
                        text = collapse_spaces(value)
                        if not text:
                            continue
                        if col not in col_to_header:
                            col_to_header[col] = (row, text)

                grand_total_cells: list[dict[str, Any]] = []
                variants_raw: list[dict[str, Any]] = []

                for col, (row, header_text) in sorted(col_to_header.items()):
                    has_total_word = bool(TOTAL_WORD_RE.search(header_text))
                    has_gr_token = bool(GRAM_TOKEN_RE.search(header_text))
                    is_grand_total = header_text == "TOTAL"
                    if not is_grand_total and not has_total_word and not has_gr_token:
                        continue

                    first_row = find_first_percentage_row(ws, col, line.row)
                    if first_row is None:
                        continue
                    if has_error_in_metric_window(ws, col, first_row):
                        continue
                    hits = count_percentage_hits(ws, col, line.row)
                    if hits <= 0:
                        continue

                    if is_grand_total:
                        grand_total_cells.append(
                            {
                                "header": header_text,
                                "row": row,
                                "col": col,
                                "address": column_address(row, col),
                                "firstMetricRow": first_row,
                                "hits": hits,
                            }
                        )
                        continue

                    variants_raw.append(
                        {
                            "header": header_text,
                            "variantLabel": canonical_variant_label(header_text),
                            "hasTotalWord": has_total_word,
                            "hasGrToken": has_gr_token,
                            "row": row,
                            "col": col,
                            "address": column_address(row, col),
                            "firstMetricRow": first_row,
                            "hits": hits,
                        }
                    )

                if not grand_total_cells:
                    continue

                grand_total_cells.sort(
                    key=lambda item: (int(item["hits"]), int(item["col"])),
                    reverse=True,
                )
                selected_grand_total = grand_total_cells[0]

                variants = dedupe_variants(variants_raw)

                lines_map[line_name] = {
                    "lineRow": line.row,
                    "lineCol": line.col,
                    "segmentEndCol": segment_end_col,
                    "grandTotalCount": len(grand_total_cells),
                    "grandTotalCells": grand_total_cells,
                    "selectedGrandTotal": selected_grand_total,
                    "variantRawCount": len(variants_raw),
                    "variantCount": len(variants),
                    "variants": variants,
                }

            result["files"][file_path.name] = {
                "sheetFound": True,
                "sheet": sheet_name,
                "headerRow": header_row,
                "lineCount": len(lines),
                "lines": lines_map,
            }
        finally:
            wb.close()

    output_json_path.parent.mkdir(parents=True, exist_ok=True)
    output_json_path.write_text(
        json.dumps(result, ensure_ascii=True, indent=2), encoding="utf-8"
    )
    return result


def build_flat_rows(data: dict[str, Any]) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    files = data.get("files", {})
    for file_name, file_data in files.items():
        sheet = file_data.get("sheet")
        if not file_data.get("sheetFound", False):
            rows.append(
                {
                    "file": file_name,
                    "sheet": sheet,
                    "line": "",
                    "kind": "warning",
                    "variantLabel": "",
                    "header": "",
                    "address": "",
                    "row": "",
                    "col": "",
                    "hasTotalWord": "",
                    "hasGrToken": "",
                    "note": "; ".join(file_data.get("warnings", [])),
                }
            )
            continue

        lines = file_data.get("lines", {})
        for line_name, line_data in lines.items():
            for grand in line_data.get("grandTotalCells", []):
                rows.append(
                    {
                        "file": file_name,
                        "sheet": sheet,
                        "line": line_name,
                        "kind": "grand_total",
                        "variantLabel": "TOTAL",
                        "header": grand.get("header", ""),
                        "address": grand.get("address", ""),
                        "row": grand.get("row", ""),
                        "col": grand.get("col", ""),
                        "hasTotalWord": True,
                        "hasGrToken": False,
                        "note": "",
                    }
                )

            for variant in line_data.get("variants", []):
                rows.append(
                    {
                        "file": file_name,
                        "sheet": sheet,
                        "line": line_name,
                        "kind": "variant",
                        "variantLabel": variant.get("variantLabel") or "",
                        "header": variant.get("header", ""),
                        "address": variant.get("address", ""),
                        "row": variant.get("row", ""),
                        "col": variant.get("col", ""),
                        "hasTotalWord": variant.get("hasTotalWord", False),
                        "hasGrToken": variant.get("hasGrToken", False),
                        "note": "",
                    }
                )
    return rows


def write_csv_rows(rows: list[dict[str, Any]], output_csv_path: Path) -> None:
    output_csv_path.parent.mkdir(parents=True, exist_ok=True)
    fieldnames = [
        "file",
        "sheet",
        "line",
        "kind",
        "variantLabel",
        "header",
        "address",
        "row",
        "col",
        "hasTotalWord",
        "hasGrToken",
        "note",
    ]
    with output_csv_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)


def write_excel_rows(rows: list[dict[str, Any]], output_excel_path: Path) -> None:
    output_excel_path.parent.mkdir(parents=True, exist_ok=True)
    wb = Workbook()
    ws = wb.active
    if ws is None:
        ws = wb.create_sheet("Variants")
    ws.title = "Variants"

    headers = [
        "file",
        "sheet",
        "line",
        "kind",
        "variantLabel",
        "header",
        "address",
        "row",
        "col",
        "hasTotalWord",
        "hasGrToken",
        "note",
    ]
    ws.append(headers)
    for row in rows:
        ws.append([row.get(h, "") for h in headers])

    wb.save(output_excel_path)
    wb.close()


def main() -> int:
    args = parse_args()
    source_daily = Path(args.source_daily).expanduser().resolve()
    output_json_path = Path(args.output_json).expanduser().resolve()
    output_csv_path = Path(args.output_csv).expanduser().resolve()
    output_excel_path = Path(args.output_excel).expanduser().resolve()

    if not source_daily.exists():
        print(f"ERROR: Folder source daily tidak ditemukan: {source_daily}")
        return 1

    data = export_variants(source_daily, args.sheet, output_json_path)
    rows = build_flat_rows(data)
    write_csv_rows(rows, output_csv_path)
    write_excel_rows(rows, output_excel_path)
    file_count = len(data.get("files", {}))
    print("=== Export Daily LINE Variants ===")
    print(f"Source daily: {source_daily}")
    print(f"Sheet: {args.sheet}")
    print(f"Files scanned: {file_count}")
    print(f"Rows exported: {len(rows)}")
    print(f"Output JSON: {output_json_path}")
    print(f"Output CSV: {output_csv_path}")
    print(f"Output Excel: {output_excel_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
