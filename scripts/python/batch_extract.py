#!/usr/bin/env python3
"""
Batch Extract Script for EEPE PDN Excel Files
Proses semua file Excel di folder EEPE PDN/ dan export ke CSV
Selalu export ke CSV untuk setiap file yang diproses
"""

import os
import sys
import glob
import time
from datetime import datetime
from pathlib import Path

# Import dari extract_total_column
from extract_total_column import (
    extract_line_data,
    export_to_csv,
    DATA_LABELS,
    LINE_COLUMNS,
)


def find_excel_files(folder_path):
    """Cari semua file .xlsx di folder"""
    pattern = os.path.join(folder_path, "*.xlsx")
    files = glob.glob(pattern)
    return sorted(files)


def process_single_file(file_path, output_folder):
    """Proses satu file Excel"""
    from openpyxl import load_workbook

    filename = os.path.basename(file_path)
    file_stem = Path(filename).stem

    print(f"\n[{filename}]")
    print("  Loading workbook...")

    try:
        wb = load_workbook(file_path, read_only=True, data_only=True)
        ws = wb["PERSHIFT"]

        print("  Extracting data...")
        all_data = []

        # Proses setiap LINE yang didefinisikan
        for line_name, positions in LINE_COLUMNS.items():
            line_data = extract_line_data(
                ws, line_name, positions["header_col"], positions["data_col"]
            )
            all_data.append((line_name, line_data))

            # Status
            kosong_count = sum(1 for _, val in line_data if val == "KOSONG")
            if kosong_count == 15:
                print(f"    ⚠ {line_name}: All data empty")
            elif kosong_count > 0:
                print(f"    ✓ {line_name}: {15 - kosong_count}/15 data extracted")
            else:
                print(f"    ✓ {line_name}: 15/15 data extracted")

        wb.close()

        # Export ke CSV
        csv_filename = f"{file_stem}.csv"
        csv_path = os.path.join(output_folder, csv_filename)
        export_to_csv(all_data, csv_path)
        print(f"    ✓ CSV saved: {csv_path}")

        return True, None

    except Exception as e:
        error_msg = str(e)
        print(f"    ✗ Error: {error_msg}")
        return False, error_msg


def main():
    # Konfigurasi
    SOURCE_FOLDER = "EEPE PDN"
    OUTPUT_FOLDER = "output"

    print("=" * 80)
    print("BATCH EXTRACT - EEPE PDN Files")
    print("=" * 80)

    # Buat output folder
    os.makedirs(OUTPUT_FOLDER, exist_ok=True)

    # Cari semua file Excel
    print(f"\n📁 Scanning folder: {SOURCE_FOLDER}/")
    excel_files = find_excel_files(SOURCE_FOLDER)

    if not excel_files:
        print(f"❌ Tidak ditemukan file .xlsx di folder {SOURCE_FOLDER}/")
        sys.exit(1)

    print(f"✅ Ditemukan {len(excel_files)} file Excel")
    print(f"📂 Output folder: {OUTPUT_FOLDER}/")
    print(f"⏰ Mulai: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")

    # Proses setiap file
    start_time = time.time()
    success_count = 0
    failed_count = 0
    failed_files = []

    for i, file_path in enumerate(excel_files, 1):
        print(f"\n[{i}/{len(excel_files)}] Processing: {os.path.basename(file_path)}")

        success, error = process_single_file(file_path, OUTPUT_FOLDER)

        if success:
            success_count += 1
        else:
            failed_count += 1
            failed_files.append((os.path.basename(file_path), error))

    # Summary
    elapsed_time = time.time() - start_time

    print("\n" + "=" * 80)
    print("SUMMARY")
    print("=" * 80)
    print(f"Total files: {len(excel_files)}")
    print(f"✅ Success: {success_count}")
    print(f"❌ Failed: {failed_count}")
    print(f"⏱️  Total time: {elapsed_time:.2f} seconds")
    print(f"📁 Output folder: {OUTPUT_FOLDER}/")
    print(f"⏰ Selesai: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")

    if failed_files:
        print("\n⚠️  Failed files:")
        for fname, error in failed_files:
            print(f"  - {fname}: {error}")

    print("=" * 80)


if __name__ == "__main__":
    main()
