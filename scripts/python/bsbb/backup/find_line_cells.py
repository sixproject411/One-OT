#!/usr/bin/env python3
"""
Script untuk mencari lokasi cell dengan teks LINE IX, LINE XVIII, dll di sheet PERSHIFT
"""

from openpyxl import load_workbook
import sys
from pathlib import Path


def find_line_cells(file_path):
    """Cari cell yang berisi teks LINE IX, LINE XVIII, dll"""

    # Teks yang dicari (case-insensitive)
    target_texts = [
        "LINE IX",
        "LINE XVIII",
        "LINE XIX",
        "LINE XX",
        "LINE XXI",
        "LINE XXII",
        "LINE XXIII",
        "LINE XXIV",
    ]

    print("=" * 80)
    print(f"PENCARIAN TEKS 'LINE' DI SHEET PERSHIFT")
    print(f"File: {Path(file_path).name}")
    print("=" * 80)

    # Load workbook
    wb = load_workbook(file_path, data_only=True)

    # Cek apakah sheet PERSHIFT ada
    if "PERSHIFT" not in wb.sheetnames:
        print(f"\n❌ Error: Sheet 'PERSHIFT' tidak ditemukan!")
        wb.close()
        return

    ws = wb["PERSHIFT"]

    print(f"\n🔍 Scanning {ws.max_row} baris x {ws.max_column} kolom...")
    print("-" * 80)

    found_cells = []
    partial_matches = []

    # Scan semua cell
    for row in range(1, ws.max_row + 1):
        for col in range(1, ws.max_column + 1):
            cell = ws.cell(row=row, column=col)
            cell_value = cell.value

            if cell_value is not None:
                cell_str = str(cell_value).strip()

                # Cek exact match (case-insensitive)
                for target in target_texts:
                    if target.upper() in cell_str.upper():
                        found_cells.append(
                            {
                                "row": row,
                                "col": col,
                                "value": cell_str,
                                "target": target,
                            }
                        )
                        break

                # Cek partial match (jika mengandung "LINE")
                if "LINE" in cell_str.upper() and not any(
                    t.upper() in cell_str.upper() for t in target_texts
                ):
                    partial_matches.append({"row": row, "col": col, "value": cell_str})

    # Tampilkan hasil exact match
    if found_cells:
        print(f"\n✅ DITEMUKAN {len(found_cells)} CELL EXACT MATCH:")
        print("-" * 80)
        for item in found_cells:
            print(f'  📍 Cell [{item["row"]:2d}, {item["col"]:3d}] = "{item["value"]}"')
            print(f"     ↳ Mencocokkan: {item['target']}")
            print()
    else:
        print(f"\n❌ Tidak ditemukan exact match untuk: {', '.join(target_texts)}")

    # Tampilkan partial matches (cell yang mengandung "LINE")
    if partial_matches:
        print(f"\n🔎 PARTIAL MATCHES (mengandung 'LINE'):")
        print("-" * 80)
        for item in partial_matches[:20]:  # Batasi 20 hasil pertama
            print(f'  Cell [{item["row"]:2d}, {item["col"]:3d}] = "{item["value"]}"')

        if len(partial_matches) > 20:
            print(f"  ... dan {len(partial_matches) - 20} cell lainnya")

    # Tampilkan context untuk cell yang ditemukan
    if found_cells:
        print(f"\n📋 CONTEXT (isi baris lengkap):")
        print("=" * 80)

        for item in found_cells:
            row = item["row"]
            col = item["col"]
            print(f"\nBaris {row} (Cell [{row}, {col}]):")
            print("-" * 80)

            # Tampilkan 15 cell di baris tersebut
            row_data = []
            for c in range(1, min(16, ws.max_column + 1)):
                val = ws.cell(row=row, column=c).value
                if val is None:
                    row_data.append("-")
                else:
                    text = str(val)[:20]
                    # Tandai cell yang ditemukan
                    if c == col:
                        text = f">>>{text}<<<"
                    row_data.append(text)

            print(" | ".join(row_data))

    wb.close()
    print(f"\n{'=' * 80}")
    print("✅ Pencarian selesai")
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

    find_line_cells(file_path)
