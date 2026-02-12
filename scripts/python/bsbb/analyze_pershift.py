#!/usr/bin/env python3
"""
Script untuk menganalisis sheet PERSHIFT dari file Excel harian.
"""

from openpyxl import load_workbook
import sys
from pathlib import Path


def analyze_pershift(file_path):
    """Analisis sheet PERSHIFT dengan detail"""

    print("=" * 80)
    print(f"ANALISIS SHEET PERSHIFT: {Path(file_path).name}")
    print("=" * 80)

    # Load workbook
    wb = load_workbook(file_path, data_only=True)

    # Cek apakah sheet PERSHIFT ada
    if "PERSHIFT" not in wb.sheetnames:
        print(f"\n❌ Error: Sheet 'PERSHIFT' tidak ditemukan!")
        print(f"   Sheet yang tersedia: {', '.join(wb.sheetnames)}")
        wb.close()
        return

    # Ambil sheet PERSHIFT
    ws = wb["PERSHIFT"]

    print(f"\n📊 INFO UMUM:")
    print(f"   Total Baris: {ws.max_row}")
    print(f"   Total Kolom: {ws.max_column}")

    # Scan kolom untuk menemukan kolom yang berisi data
    print(f"\n🔍 MENCARI KOLOM DENGAN DATA...")

    cols_with_data = []
    for col in range(1, ws.max_column + 1):
        has_data = False
        for row in range(1, min(ws.max_row + 1, 20)):  # Cek 20 baris pertama
            if ws.cell(row=row, column=col).value is not None:
                has_data = True
                break
        if has_data:
            cols_with_data.append(col)

    print(f"   Kolom dengan data: {len(cols_with_data)} dari {ws.max_column}")

    # Analisis struktur header (baris 5-7 biasanya berisi header)
    print(f"\n📋 HEADER ANALYSIS (Baris 5-7):")
    print("-" * 80)

    for row_num in [5, 6, 7]:
        if row_num <= ws.max_row:
            row_data = []
            for col in cols_with_data[:15]:  # Tampilkan 15 kolom pertama saja
                val = ws.cell(row=row_num, column=col).value
                if val is None:
                    row_data.append("-")
                elif isinstance(val, str):
                    text = val[:20] + "..." if len(val) > 20 else val
                    row_data.append(text)
                else:
                    row_data.append(str(val)[:20])
            print(f"Row {row_num}: {' | '.join(row_data)}")

    # Tampilkan semua data (baris 8 sampai akhir)
    print(f"\n📈 DATA LENGKAP ({ws.max_row - 7} baris data):")
    print("=" * 80)

    # Tentukan lebar kolom untuk formatting
    col_widths = [5, 25, 12]  # No, Kategori, Standard BS

    for row_num in range(8, ws.max_row + 1):
        row_values = []
        for col in cols_with_data[:15]:  # 15 kolom pertama
            val = ws.cell(row=row_num, column=col).value
            if val is None:
                row_values.append("-")
            elif isinstance(val, (int, float)):
                row_values.append(f"{val:.4f}" if isinstance(val, float) else str(val))
            else:
                text = str(val)[:15]
                row_values.append(text)

        # Format output
        no_val = (
            ws.cell(row=row_num, column=cols_with_data[0]).value
            if cols_with_data
            else ""
        )
        kat_val = (
            ws.cell(row=row_num, column=cols_with_data[1]).value
            if len(cols_with_data) > 1
            else ""
        )

        print(f"\nRow {row_num:2d}:")
        line = " | ".join(row_values)
        print(f"  {line}")

    # Summary kolom produk
    print(f"\n\n📊 SUMMARY KOLOM PRODUK:")
    print("-" * 80)

    # Ambil nama produk dari baris 7 (header produk)
    if ws.max_row >= 7:
        products = []
        for col in cols_with_data[2:]:  # Skip 2 kolom pertama (No dan Kategori)
            val = ws.cell(row=7, column=col).value
            if val and val != "-":
                products.append((col, str(val)[:30]))

        print(f"   Jumlah produk: {len(products)}")
        print(f"\n   Daftar produk (10 pertama):")
        for i, (col, name) in enumerate(products[:10], 1):
            print(f"     {i:2d}. {name}")

        if len(products) > 10:
            print(f"     ... dan {len(products) - 10} produk lainnya")

    wb.close()
    print(f"\n{'=' * 80}")
    print("✅ Analisis PERSHIFT selesai")
    print(f"{'=' * 80}")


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

    analyze_pershift(file_path)
