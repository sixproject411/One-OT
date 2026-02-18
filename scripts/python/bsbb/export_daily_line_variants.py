#!/usr/bin/env python3

from __future__ import annotations

import argparse
import json
import re
from datetime import datetime
from pathlib import Path
from typing import Any

from openpyxl import load_workbook
from openpyxl.utils import get_column_letter

import extract_total_column as ext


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
        "--output",
        default=str(script_dir / "output" / "daily-line-variants.json"),
        help="Path file JSON output",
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
    return stripped.upper()


def column_address(row: int, col: int) -> str:
    return f"{get_column_letter(col)}{row}"


def export_variants(
    source_daily: Path, sheet_name: str, output_path: Path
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
                variants: list[dict[str, Any]] = []

                for col, (row, header_text) in sorted(col_to_header.items()):
                    if header_text == "TOTAL":
                        grand_total_cells.append(
                            {
                                "header": header_text,
                                "row": row,
                                "col": col,
                                "address": column_address(row, col),
                            }
                        )
                        continue

                    has_total_word = bool(TOTAL_WORD_RE.search(header_text))
                    has_gr_token = bool(GRAM_TOKEN_RE.search(header_text))
                    if not has_total_word and not has_gr_token:
                        continue

                    variants.append(
                        {
                            "header": header_text,
                            "variantLabel": canonical_variant_label(header_text),
                            "hasTotalWord": has_total_word,
                            "hasGrToken": has_gr_token,
                            "row": row,
                            "col": col,
                            "address": column_address(row, col),
                        }
                    )

                lines_map[line_name] = {
                    "lineRow": line.row,
                    "lineCol": line.col,
                    "segmentEndCol": segment_end_col,
                    "grandTotalCount": len(grand_total_cells),
                    "grandTotalCells": grand_total_cells,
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

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(
        json.dumps(result, ensure_ascii=True, indent=2), encoding="utf-8"
    )
    return result


def main() -> int:
    args = parse_args()
    source_daily = Path(args.source_daily).expanduser().resolve()
    output_path = Path(args.output).expanduser().resolve()

    if not source_daily.exists():
        print(f"ERROR: Folder source daily tidak ditemukan: {source_daily}")
        return 1

    data = export_variants(source_daily, args.sheet, output_path)
    file_count = len(data.get("files", {}))
    print("=== Export Daily LINE Variants ===")
    print(f"Source daily: {source_daily}")
    print(f"Sheet: {args.sheet}")
    print(f"Files scanned: {file_count}")
    print(f"Output JSON: {output_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
