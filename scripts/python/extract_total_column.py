#!/usr/bin/env python3
"""
Script untuk mengekstrak kolom TOTAL dari setiap LINE di sheet PERSHIFT.
Menggunakan posisi kolom yang sudah diketahui dari investigasi manual.
"""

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


def main():
    file_path = "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/EEPE PDN/EEPE PDN 30 JANUARI 2026-1.xlsx"

    print("=" * 80)
    print("EKSTRAKSI DATA TOTAL PER LINE")
    print("=" * 80)
    print()

    wb = load_workbook(file_path, data_only=True)
    ws = wb["PERSHIFT"]

    for line_name, cols in LINE_COLUMNS.items():
        header_col = cols["header_col"]
        data_col = cols["data_col"]

        # Verifikasi header
        header_value = ws.cell(row=30, column=header_col).value
        if header_value:
            header_str = str(header_value).strip()
        else:
            header_str = line_name

        print(f"{header_str}")
        print(f"{'=' * 40}")

        # Ekstrak data
        data = extract_line_data(ws, line_name, header_col, data_col)

        for label, value in data:
            print(f"{label:<24} : {value:>8}")

        print()  # Baris kosong antar LINE

    print("=" * 80)
    print("SELESAI")
    print("=" * 80)


if __name__ == "__main__":
    main()
