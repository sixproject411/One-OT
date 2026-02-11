#!/usr/bin/env python3
"""
Batch process all Excel files in a source folder and always write CSV output.
"""

from __future__ import annotations

import argparse
import glob
import os
import time
from datetime import datetime
from typing import List, Tuple

from extract_total_column import extract_from_file, export_to_csv


def find_excel_files(folder_path: str) -> List[str]:
    pattern = os.path.join(folder_path, "*.xlsx")
    return sorted(glob.glob(pattern))


def build_csv_path(output_folder: str, excel_file_path: str) -> str:
    stem = os.path.splitext(os.path.basename(excel_file_path))[0]
    return os.path.join(output_folder, f"{stem}.csv")


def process_file(
    excel_file: str,
    output_folder: str,
    sheet_name: str,
    include_empty_lines: bool,
) -> Tuple[bool, List[str], str]:
    csv_path = build_csv_path(output_folder, excel_file)
    warnings_list: List[str] = []

    try:
        all_data, warnings_list = extract_from_file(
            excel_file,
            sheet_name=sheet_name,
            include_empty_lines=include_empty_lines,
        )
        export_to_csv(all_data, csv_path)
        return True, warnings_list, csv_path
    except Exception as exc:
        # Always produce CSV even on failure (header-only CSV).
        export_to_csv([], csv_path)
        warnings_list.append(f"ERROR: {exc}")
        return False, warnings_list, csv_path


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Batch extract TOTAL data per LINE from Excel files (always CSV output)."
    )
    parser.add_argument(
        "--source",
        default="EEPE PDN",
        help="Folder sumber file .xlsx (default: EEPE PDN)",
    )
    parser.add_argument(
        "--output-folder",
        default="output",
        help="Folder output CSV (default: output)",
    )
    parser.add_argument(
        "--sheet",
        default="PERSHIFT",
        help="Nama sheet (default: PERSHIFT)",
    )
    parser.add_argument(
        "--include-empty-lines",
        action="store_true",
        help="Tetap simpan LINE kosong di CSV (default: LINE kosong dilewati).",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()

    script_dir = os.path.dirname(os.path.abspath(__file__))
    source_folder = (
        args.source
        if os.path.isabs(args.source)
        else os.path.join(script_dir, args.source)
    )
    output_folder = (
        args.output_folder
        if os.path.isabs(args.output_folder)
        else os.path.join(script_dir, args.output_folder)
    )
    os.makedirs(output_folder, exist_ok=True)

    print("=" * 80)
    print("BATCH EXTRACT - DYNAMIC (NO HARDCODE)")
    print("=" * 80)
    print(f"Source folder : {source_folder}")
    print(f"Output folder : {output_folder}")
    print(f"Sheet         : {args.sheet}")
    print(f"Keep empty    : {args.include_empty_lines}")
    print(f"Started       : {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")

    excel_files = find_excel_files(source_folder)
    if not excel_files:
        print("\nTidak ada file .xlsx ditemukan.")
        return

    print(f"\nDitemukan {len(excel_files)} file .xlsx")

    started_at = time.time()
    ok_count = 0
    fail_count = 0

    for idx, excel_file in enumerate(excel_files, start=1):
        filename = os.path.basename(excel_file)
        print(f"\n[{idx}/{len(excel_files)}] {filename}")

        ok, warnings_list, csv_path = process_file(
            excel_file,
            output_folder,
            args.sheet,
            args.include_empty_lines,
        )

        if ok:
            ok_count += 1
            print(f"  OK  -> {csv_path}")
        else:
            fail_count += 1
            print(f"  FAIL -> {csv_path}")

        for warning in warnings_list:
            print(f"  {warning}")

    elapsed = time.time() - started_at
    print("\n" + "=" * 80)
    print("SUMMARY")
    print("=" * 80)
    print(f"Total files : {len(excel_files)}")
    print(f"Success     : {ok_count}")
    print(f"Failed      : {fail_count}")
    print(f"Elapsed     : {elapsed:.2f}s")
    print(f"Finished    : {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")


if __name__ == "__main__":
    main()
