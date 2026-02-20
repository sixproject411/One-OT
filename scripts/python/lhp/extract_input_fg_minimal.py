#!/usr/bin/env python3
from __future__ import annotations

import argparse
import csv
from datetime import date, datetime
from pathlib import Path
from typing import Any

from openpyxl import load_workbook


OUTPUT_HEADERS = [
    "Tgl",
    "Line",
    "Resources",
    "Item No",
    "Description",
    "RP",
    "Actual Qty",
]


def normalize_date(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, datetime):
        return value.date().isoformat()
    if isinstance(value, date):
        return value.isoformat()
    return str(value).strip()


def normalize_text(value: Any) -> str:
    if value is None:
        return ""
    return str(value).strip()


def normalize_number(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, (int, float)):
        if isinstance(value, float) and value.is_integer():
            return str(int(value))
        return str(value)

    text = str(value).strip()
    if not text:
        return ""
    return text.replace(",", "")


def extract_to_csv(
    input_path: Path,
    output_path: Path,
    sheet_name: str,
    start_row: int,
    empty_streak_stop: int,
) -> int:
    wb = load_workbook(input_path, read_only=True, data_only=True)
    if sheet_name not in wb.sheetnames:
        wb.close()
        raise ValueError(f"Sheet '{sheet_name}' not found. Available: {wb.sheetnames}")

    ws = wb[sheet_name]
    output_path.parent.mkdir(parents=True, exist_ok=True)

    rows_written = 0
    empty_streak = 0

    try:
        with output_path.open("w", newline="", encoding="utf-8") as f:
            writer = csv.writer(f)
            writer.writerow(OUTPUT_HEADERS)

            for row in ws.iter_rows(min_row=start_row, max_col=7, values_only=True):
                tgl, line, resources, item_no, description, rp, actual_qty = row

                if tgl is None or str(tgl).strip() == "":
                    empty_streak += 1
                    if empty_streak >= empty_streak_stop:
                        break
                    continue

                empty_streak = 0

                writer.writerow(
                    [
                        normalize_date(tgl),
                        normalize_text(line),
                        normalize_text(resources),
                        normalize_text(item_no),
                        normalize_text(description),
                        normalize_number(rp),
                        normalize_number(actual_qty),
                    ]
                )
                rows_written += 1
    finally:
        wb.close()

    return rows_written


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Extract Input FG minimal columns to CSV with empty-row streak early stop."
    )
    parser.add_argument("--input", required=True, help="Path to source .xlsx")
    parser.add_argument("--output", required=True, help="Path to output .csv")
    parser.add_argument(
        "--sheet", default="Input FG", help="Sheet name (default: Input FG)"
    )
    parser.add_argument(
        "--start-row", type=int, default=4, help="First data row (default: 4)"
    )
    parser.add_argument(
        "--empty-streak-stop",
        type=int,
        default=200,
        help="Stop after this many consecutive rows with empty Tgl (default: 200)",
    )

    args = parser.parse_args()

    rows = extract_to_csv(
        input_path=Path(args.input),
        output_path=Path(args.output),
        sheet_name=args.sheet,
        start_row=args.start_row,
        empty_streak_stop=args.empty_streak_stop,
    )
    print(f"Done. Wrote {rows} rows to {args.output}")


if __name__ == "__main__":
    main()
