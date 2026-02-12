#!/usr/bin/env python3
"""
Script untuk menganalisis file Excel harian.
"""

from openpyxl import load_workbook
import sys
from pathlib import Path


def analyze_excel(file_path):
    """Analisis file Excel dan tampilkan preview"""

    print("=" * 70)
    print(f"ANALISIS FILE: {Path(file_path).name}")
    print("=" * 70)

    # Load workbook
    wb = load_workbook(file_path, data_only=True)

    # Tampilkan daftar sheet
    print(f"\nJUMLAH SHEET: {len(wb.sheetnames)}")
    for i, sheet_name in enumerate(wb.sheetnames, 1):
        print(f"   {i}. {sheet_name}")

    # Analisis setiap sheet
    for sheet_name in wb.sheetnames:
        ws = wb[sheet_name]

        print(f"\n{'=' * 70}")
        print(f"SHEET: {sheet_name}")
        print(f"{'=' * 70}")
        print(f"   Baris: {ws.max_row}")
        print(f"   Kolom: {ws.max_column}")

        # Tampilkan header
        if ws.max_row > 0:
            print(f"\nHEADER/KOLOM:")
            headers = []
            for col in range(1, min(ws.max_column + 1, 15)):
                val = ws.cell(row=1, column=col).value
                headers.append(str(val) if val else f"Kolom_{col}")
                print(f"   {col:2d}. {val}")

            # Preview data (10 baris)
            print(f"\nPREVIEW DATA (10 baris pertama):")
            print("-" * 70)

            for row in range(1, min(11, ws.max_row + 1)):
                row_data = []
                for col in range(1, min(ws.max_column + 1, 15)):
                    val = ws.cell(row=row, column=col).value
                    if val is None:
                        row_data.append("-")
                    elif isinstance(val, str):
                        text = val[:25] + "..." if len(val) > 25 else val
                        row_data.append(text)
                    else:
                        row_data.append(str(val))

                print(f"Row {row:2d}: {' | '.join(row_data[:10])}")

            if ws.max_row > 10:
                print(f"\n   ... dan {ws.max_row - 10} baris lainnya")

    wb.close()
    print(f"\n{'=' * 70}")
    print("Analisis selesai")
    print(f"{'=' * 70}")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        default_file = (
            Path(__file__).resolve().parent
            / "input"
            / "daily"
            / "EEPE PDN 30 JANUARI 2026-1.xlsx"
        )
        file_path = str(default_file)
        print(f"Menggunakan file default: {file_path}\n")
    else:
        file_path = sys.argv[1]

    analyze_excel(file_path)
