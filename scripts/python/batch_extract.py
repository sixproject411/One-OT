#!/usr/bin/env python3
"""
Batch Extract Script - Proses semua file Excel EEPE PDN
Auto-detect dan export ke CSV untuk setiap file
Selalu menghasilkan output CSV
"""

import os
import sys
import glob
import time
import argparse
from pathlib import Path

# Import functions from main script
from extract_total_column import (
    extract_line_data_dynamic,
    export_to_csv,
    DATA_LABELS,
    find_all_line_headers,
)
from openpyxl import load_workbook


def find_excel_files(folder_path):
    """Cari semua file .xlsx di folder"""
    pattern = os.path.join(folder_path, "*.xlsx")
    files = glob.glob(pattern)
    return sorted(files)


def process_single_file(file_path, output_folder):
    """Proses satu file Excel dan export ke CSV"""
    file_name = os.path.basename(file_path)

    # Generate output filename
    base_name = os.path.splitext(file_name)[0]
    output_file = os.path.join(output_folder, f"{base_name}.csv")

    # Load workbook
    wb = load_workbook(file_path, read_only=True, data_only=True)

    try:
        ws = wb["PERSHIFT"]

        # Auto-discover LINE headers
        lines = find_all_line_headers(ws)

        if not lines:
            print(f"  ⚠️  Tidak ditemukan LINE headers!")
            return False, "No LINE headers found"

        # Extract data untuk setiap LINE
        all_data = []
        line_count = 0

        for line_info in lines:
            line_name = line_info["name"]

            # Extract data untuk LINE ini
            line_name_clean, data = extract_line_data_dynamic(ws, line_info)
            all_data.append((line_name_clean, data))

            # Count non-empty data
            non_empty = sum(1 for _, val in data if val != "KOSONG")
            if non_empty > 0:
                line_count += 1
                print(f"  ✓ {line_name}: {non_empty} data")
            else:
                print(f"  ⚠️  {line_name}: Data kosong")

        # SELALU export ke CSV
        export_to_csv(all_data, output_file)

        return True, f"{line_count} LINE dengan data"

    finally:
        wb.close()


def main():
    parser = argparse.ArgumentParser(
        description="Batch extract data EEPE PDN dari semua file Excel"
    )
    parser.add_argument(
        "--input-folder",
        default="EEPE PDN",
        help="Folder berisi file Excel (default: EEPE PDN)",
    )
    parser.add_argument(
        "--output-folder",
        default="output",
        help="Folder untuk menyimpan CSV (default: output)",
    )
    parser.add_argument(
        "--pattern",
        default="*.xlsx",
        help="Pattern file yang akan diproses (default: *.xlsx)",
    )

    args = parser.parse_args()

    # Setup folder
    input_folder = args.input_folder
    output_folder = args.output_folder

    # Buat output folder jika belum ada
    os.makedirs(output_folder, exist_ok=True)

    # Cari semua file Excel
    pattern = os.path.join(input_folder, args.pattern)
    excel_files = sorted(glob.glob(pattern))

    if not excel_files:
        print(f"❌ Tidak ditemukan file Excel di '{input_folder}/'")
        print(f"   Pattern: {args.pattern}")
        return

    # Header
    print("=" * 80)
    print("BATCH EXTRACT - EEPE PDN Files")
    print("=" * 80)
    print(f"📁 Input folder: {input_folder}")
    print(f"📁 Output folder: {output_folder}")
    print(f"📊 Found {len(excel_files)} file(s) to process")
    print("=" * 80)
    print()

    # Progress tracking
    success_count = 0
    failed_count = 0
    failed_files = []
    start_time = time.time()

    # Proses setiap file
    for idx, file_path in enumerate(excel_files, 1):
        file_name = os.path.basename(file_path)

        print(f"[{idx}/{len(excel_files)}] Processing: {file_name}")
        print("-" * 80)

        try:
            success, message = process_single_file(file_path, output_folder)

            if success:
                success_count += 1
                print(f"   ✅ {message}")
                print(
                    f"   💾 Saved to: {output_folder}/{os.path.splitext(file_name)[0]}.csv"
                )
            else:
                failed_count += 1
                failed_files.append((file_name, message))
                print(f"   ❌ Failed: {message}")

        except Exception as e:
            failed_count += 1
            failed_files.append((file_name, str(e)))
            print(f"   ❌ Error: {str(e)}")

        print()

    # Summary
    elapsed_time = time.time() - start_time

    print("=" * 80)
    print("SUMMARY")
    print("=" * 80)
    print(f"✅ Successful: {success_count} file(s)")
    print(f"❌ Failed: {failed_count} file(s)")
    print(f"⏱️  Total time: {elapsed_time:.1f} seconds")
    print(f"📁 Output folder: {output_folder}/")

    if failed_files:
        print()
        print("Failed files:")
        for fname, reason in failed_files:
            print(f"  - {fname}: {reason}")

    print("=" * 80)

    # Return exit code
    sys.exit(0 if failed_count == 0 else 1)


if __name__ == "__main__":
    main()
