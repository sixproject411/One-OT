#!/usr/bin/env python3
"""
Script untuk mengekstrak kolom TOTAL dari setiap LINE di sheet PERSHIFT.
Menggunakan posisi kolom yang sudah diketahui dari investigasi manual.
"""

import argparse
import csv
import os
from datetime import datetime
from openpyxl import load_workbook
from openpyxl.utils import get_column_letter

# Definisi posisi kolom TOTAL untuk setiap LINE (dari investigasi manual)
# Format: 'NAMA_LINE': {'header_col': kolom_header, 'data_col': kolom_total_data}
LINE_COLUMNS = {
    "LINE IX": {"header_col": 22, "data_col": None},  # Kosong
    "LINE XVIII": {"header_col": 38, "data_col": 53},
    "LINE XIX": {"header_col": 54, "data_col": 69},
    "LINE XX": {"header_col": 70, "data_col": 87},
    "LINE XXI": {"header_col": 88, "data_col": 106},
    "LINE XXII": {"header_col": 108, "data_col": 126},
    "LINE XXIII": {
        "header_col": 143,
        "data_col": 168,
    },  # Mengambil yang pertama (ada duplikat di kolom 127)
    "LINE XXIV": {"header_col": 169, "data_col": 186},
}

# Label untuk 15 baris data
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


def format_percentage(value):
    """Format nilai menjadi persentase dengan 2 desimal."""
    if value is None:
        return None
    if isinstance(value, (int, float)):
        return f"{value * 100:.2f}%"
    return str(value)


def extract_line_data(ws, line_name, header_col, data_col):
    """Ekstrak data TOTAL untuk satu LINE."""
    results = []

    # Jika tidak ada kolom data, kembalikan kosong
    if data_col is None:
        return [(label, "KOSONG") for label in DATA_LABELS]

    # Baca 15 baris data dimulai dari baris 32
    for i, label in enumerate(DATA_LABELS):
        row = 32 + i
        value = ws.cell(row=row, column=data_col).value
        formatted = format_percentage(value)
        results.append((label, formatted))

    return results


def print_terminal_output(all_data):
    """Print output ke terminal dengan format rapi."""
    print("=" * 80)
    print("EKSTRAKSI DATA TOTAL PER LINE")
    print("=" * 80)
    print()

    for line_name, data in all_data:
        print(f"{line_name}")
        print(f"{'=' * 40}")

        for label, value in data:
            print(f"{label:<24} : {value:>8}")

        print()  # Baris kosong antar LINE

    print("=" * 80)
    print("SELESAI")
    print("=" * 80)


def export_to_csv(all_data, output_path):
    """Export data ke CSV file dengan best practices (RFC 4180)."""
    # Best practice: gunakan newline='' untuk cross-platform (Windows/Mac/Linux)
    # dan utf-8 encoding untuk international standard
    with open(output_path, "w", newline="", encoding="utf-8") as csvfile:
        writer = csv.writer(csvfile)

        # Header row
        header = ["LINE"] + DATA_LABELS
        writer.writerow(header)

        # Data rows
        for line_name, data in all_data:
            row = [line_name]
            for label, value in data:
                # Untuk LINE IX (kosong), biarkan blank sesuai best practice CSV
                if value == "KOSONG":
                    row.append("")
                else:
                    row.append(value)
            writer.writerow(row)

    return output_path


def main():
    # Setup argument parser
    parser = argparse.ArgumentParser(
        description="Ekstrak data TOTAL per LINE dari Excel PERSHIFT ke CSV (Support Multiple Files)",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Contoh penggunaan:
  python extract_total_column.py                                              # Default file
  python extract_total_column.py "EEPE PDN/EEPE PDN 05 JANUARI 2026-1.xlsx"   # File lain
  python extract_total_column.py --csv                                        # Terminal + CSV
  python extract_total_column.py --csv-only                                   # Hanya CSV
  python extract_total_column.py --csv --output custom.csv                    # Custom filename
  
Batch Processing:
  for file in EEPE\\ PDN/*.xlsx; do python extract_total_column.py "$file" --csv-only; done
        """,
    )

    parser.add_argument(
        "--csv",
        action="store_true",
        help="Simpan juga ke CSV file (default: eepe_pdn_data.csv)",
    )

    parser.add_argument(
        "--csv-only",
        action="store_true",
        help="Hanya simpan ke CSV, tanpa output terminal",
    )

    parser.add_argument(
        "--output",
        type=str,
        default=None,
        help="Nama file CSV output (default: auto-generated dari nama Excel)",
    )

    parser.add_argument(
        "excel_file",
        nargs="?",
        default="/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/EEPE PDN/EEPE PDN 30 JANUARI 2026-1.xlsx",
        help="Path ke file Excel (default: EEPE PDN 30 JANUARI 2026-1.xlsx)",
    )

    args = parser.parse_args()

    # Setup paths
    file_path = args.excel_file
    script_dir = os.path.dirname(os.path.abspath(__file__))

    # Auto-generate output filename jika tidak di-specify
    if args.output is None:
        # Ambil nama file Excel tanpa extension, tambahkan .csv
        excel_name = os.path.basename(file_path)
        csv_name = os.path.splitext(excel_name)[0] + ".csv"
        args.output = csv_name
    csv_path = os.path.join(script_dir, args.output)

    # Load workbook
    wb = load_workbook(file_path, data_only=True)
    ws = wb["PERSHIFT"]

    # Ekstrak semua data
    all_data = []
    for line_name, cols in LINE_COLUMNS.items():
        header_col = cols["header_col"]
        data_col = cols["data_col"]

        # Verifikasi header
        header_value = ws.cell(row=30, column=header_col).value
        if header_value:
            header_str = str(header_value).strip()
        else:
            header_str = line_name

        # Ekstrak data
        data = extract_line_data(ws, line_name, header_col, data_col)
        all_data.append((header_str, data))

    # Output ke terminal jika tidak --csv-only
    if not args.csv_only:
        print_terminal_output(all_data)

    # Export ke CSV jika --csv atau --csv-only
    if args.csv or args.csv_only:
        export_to_csv(all_data, csv_path)

        # Print info tentang CSV file
        if not args.csv_only:
            print(f"\n{'=' * 80}")
            print(f"CSV file tersimpan: {csv_path}")
            print(f"{'=' * 80}")
        else:
            print(f"CSV file tersimpan: {csv_path}")


if __name__ == "__main__":
    main()
