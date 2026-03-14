# SPEC SQL-Like Minimal (4 Tabel Inti)

Tujuan: bikin struktur "mirip SQL" tapi tetap mudah dipakai di Excel/CSV dan parser TypeScript.

## Relasi Ringkas

- `spec_profiles` (master kombinasi product + machine group)
- `spec_metrics` (nilai input/hardcoded)
- `spec_calculations` (nilai turunan/formula)
- `spec_formula_registry` (rumus Excel + lineage)

## 1) spec_profiles

Satu baris = satu profil spesifikasi produksi.

| spec_id | product_name | machine_group_label | machine_start | machine_end | source_workbook | source_sheet | is_active |
|---|---|---|---:|---:|---|---|---|
| PS001 | TANGO | 1 | 1 | 1 | L19032026CH.xls | SPEC | true |
| PS002 | TANGO | 2 s/d 6 | 2 | 6 | L19032026CH.xls | SPEC | true |
| PS003 | TANGO | 7 | 7 | 7 | L19032026CH.xls | SPEC | true |

## 2) spec_metrics

Satu baris = satu metric input (hardcoded/referensi), belum hasil rumus.

| metric_id | spec_id | section | subsection | metric_key | metric_name | unit | numeric_value | text_value | value_kind | source_cell |
|---|---|---|---|---|---|---|---:|---|---|---|
| M001 | PS001 | SPESIFICATION PRODUCTION WAFER | BAKING PLATE | baking_plate_length_mm | Panjang Baking Plate | mm | 288 |  | number | C7 |
| M002 | PS002 | SPESIFICATION PRODUCTION WAFER | BAKING PLATE | baking_plate_length_mm | Panjang Baking Plate | mm | 347 |  | number | D7 |
| M003 | PS001 | SPESIFICATION PRODUCTION WAFER | BAKING PLATE | baking_plate_width_mm | Lebar Baking Plate | mm | 468 |  | number | C9 |
| M004 | PS002 | SPESIFICATION PRODUCTION WAFER | BAKING PLATE | baking_plate_width_mm | Lebar Baking Plate | mm | 486 |  | number | D9 |
| M005 | PS001 | SPESIFICATION PRODUCTION WAFER | OVEN | speed_oven_sheet_per_min | Speed Oven | sheet/min | 32 |  | number | C10 |
| M006 | PS002 | SPESIFICATION PRODUCTION WAFER | OVEN | speed_oven_sheet_per_min | Speed Oven | sheet/min | 44 |  | number | D10 |
| M007 | PS001 | SPESIFICATION PRODUCTION WAFER | RATIO | sheet_cream_ratio | Rasio Sheet:Cream | ratio |  | 40.15:59.85 | ratio | C11 |
| M008 | PS001 | SPESIFICATION PRODUCTION WAFER | BOOK | sheet_per_book | Jumlah Sheet per Book | sheet | 4 |  | number | C16 |
| M009 | PS003 | SPESIFICATION PRODUCTION WAFER | BOOK | sheet_per_book | Jumlah Sheet per Book | sheet | 5 |  | number | F16 |
| M010 | PS001 | SPESIFICATION PRODUCTION WAFER | PIECE | piece_length_mm | Panjang Piece | mm | 37 |  | number | C20 |
| M011 | PS001 | SPESIFICATION PRODUCTION WAFER | PIECE | piece_width_mm | Lebar Piece | mm | 39 |  | number | C21 |
| M012 | PS003 | SPESIFICATION PRODUCTION WAFER | PIECE | piece_width_mm | Lebar Piece | mm | 23 |  | number | F21 |
| M013 | PS001 | BS STANDARD | BS | bs_adonan_pct | BS Adonan | % | 0.2 |  | number | T7 |
| M014 | PS001 | BS STANDARD | BS | bs_oven_basah_pct | BS Oven Basah | % | 5 |  | number | T9 |
| M015 | PS001 | BS STANDARD | BS | bs_sheet_pct | BS Sheet | % | 0.6 |  | number | T10 |
| M016 | PS001 | BS STANDARD | BS | bs_cream_pct | BS Cream | % | 0.5 |  | number | T11 |
| M017 | PS001 | BS STANDARD | BS | bs_book_pct | BS Book | % | 0.5 |  | number | T12 |
| M018 | PS001 | BS STANDARD | BS | bs_wafer_baik_pct | BS Wafer Baik | % | 2 |  | number | T14 |

## 3) spec_calculations

Satu baris = satu metric turunan (hasil formula atau kalkulasi).

| calc_id | spec_id | section | subsection | metric_key | metric_name | unit | evaluated_value | value_kind | source_cell | formula_id |
|---|---|---|---|---|---|---|---:|---|---|---|
| C001 | PS001 | SPESIFICATION PRODUCTION WAFER | SHEET | sheet_weight_g | Berat Sheet Turunan | g | 49.95 | formula | C13 | F001 |
| C002 | PS001 | SPESIFICATION PRODUCTION WAFER | BOOK | cream_layer_count | Jumlah Cream Layer | layer | 3 | formula | C17 | F002 |
| C003 | PS003 | SPESIFICATION PRODUCTION WAFER | BOOK | cream_layer_count | Jumlah Cream Layer | layer | 4 | formula | F17 | F003 |
| C004 | PS001 | SPESIFICATION PRODUCTION WAFER | BOOK | book_weight_g | Berat Book | g | 497.7 | formula | C19 | F004 |
| C005 | PS001 | SPESIFICATION PRODUCTION WAFER | PIECE | piece_per_length | Piece per Length | piece | 7 | formula | C22 | F005 |
| C006 | PS001 | SPESIFICATION PRODUCTION WAFER | PIECE | piece_per_width | Piece per Width | piece | 12 | formula | C23 | F006 |
| C007 | PS001 | SPESIFICATION PRODUCTION WAFER | PIECE | piece_weight_g | Berat Piece | g | 5.33 | formula | C25 | F007 |
| C008 | PS001 | SPESIFICATION PRODUCTION WAFER | PACKAGING | piece_per_pack_actual_32g | Piece per Pack Aktual | piece | 6 | formula | C26 | F008 |
| C009 | PS001 | SPESIFICATION PRODUCTION WAFER | PACKAGING | piece_per_pack_actual_192g | Piece per Pack Aktual | piece | 36 | formula | C27 | F009 |
| C010 | PS001 | BS STANDARD | BS CUTTING | bs_cutting_pct | Standar BS Cutting | % | 10.07 | formula | T13 | F010 |
| C011 | PS002 | BS STANDARD | BS CUTTING | bs_cutting_pct | Standar BS Cutting | % | 7.59 | formula | U13 | F011 |
| C012 | PS003 | BS STANDARD | BS CUTTING | bs_cutting_pct | Standar BS Cutting | error |  | error | V13 | F012 |

## 4) spec_formula_registry

Satu baris = definisi formula Excel asli untuk menjaga business logic tetap terlacak.

| formula_id | source_sheet | source_cell | formula_excel | formula_desc | depends_on |
|---|---|---|---|---|---|
| F001 | SPEC | C13 | PRODUCT(SPEC!C7,SPEC!C9)/PRODUCT(SPEC!D7,SPEC!D9)*SPEC!D13 | Berat sheet turunan dari rasio luas baking plate | C7,C9,D7,D9,D13 |
| F002 | SPEC | C17 | SPEC!C16-1 | Jumlah cream layer = jumlah sheet - 1 | C16 |
| F003 | SPEC | F17 | SPEC!F16-1 | Jumlah cream layer (mesin 7) | F16 |
| F004 | SPEC | C19 | (1+(MID(SPEC!$C$11,7,5)/MID(SPEC!$C$11,1,5)))*SPEC!C13*SPEC!$C$16 | Berat book dari rasio sheet:cream, berat sheet, dan sheet/book | C11,C13,C16 |
| F005 | SPEC | C22 | INT(SPEC!C7/SPEC!$C21) | Piece sepanjang arah length | C7,C21 |
| F006 | SPEC | C23 | INT(SPEC!C9/SPEC!$C20) | Piece sepanjang arah width | C9,C20 |
| F007 | SPEC | C25 | PRODUCT(SPEC!C20,SPEC!C21)/PRODUCT(SPEC!C7,SPEC!C9)*SPEC!C19 | Berat piece dari rasio luas x berat book | C20,C21,C7,C9,C19 |
| F008 | SPEC | C26 | INT(SPEC!B26/SPEC!$C$25) | Konversi piece/pack 32g | B26,C25 |
| F009 | SPEC | C27 | INT(SPEC!B27/SPEC!$C$25) | Konversi piece/pack 192g | B27,C25 |
| F010 | SPEC | T13 | (PRODUCT(SPEC!C7,SPEC!C9)-PRODUCT(SPEC!C20,SPEC!C21,SPEC!C22,SPEC!C23))/PRODUCT(SPEC!C7,SPEC!C9)*100 | BS cutting dari selisih luas awal vs luas hasil cutting | C7,C9,C20,C21,C22,C23 |
| F011 | SPEC | U13 | (PRODUCT(SPEC!D7,SPEC!D9)-PRODUCT(SPEC!C20,SPEC!C21,SPEC!D22,SPEC!D23))/PRODUCT(SPEC!D7,SPEC!D9)*100 | BS cutting mesin 2 s/d 6 | D7,D9,C20,C21,D22,D23 |
| F012 | SPEC | V13 | (PRODUCT(SPEC!E7,SPEC!E9)-PRODUCT(SPEC!D20,SPEC!D21,SPEC!E22,SPEC!E23))/PRODUCT(SPEC!E7,SPEC!E9)*100 | Slot kosong -> potensi #DIV/0! | E7,E9,D20,D21,E22,E23 |

## Catatan Implementasi TS

- Prioritas parsing: baca `spec_profiles` -> `spec_metrics` -> `spec_calculations`.
- Jika `value_kind=error`, simpan sebagai `null` + metadata error, jangan dipaksa ke number.
- Gunakan `metric_key` sebagai kunci stabil di kode (jangan parsing dari `metric_name`).
- Semua nilai bisa di-export ke CSV per sheet agar tetap bisa dipakai di Excel.
