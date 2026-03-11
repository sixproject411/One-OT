# OEE Compare Workspace

Folder ini dipakai untuk membandingkan data OEE antara file `Entry` (template analisis) dan file `Reports` (flat export), lalu menghasilkan workbook pembanding.

## File utama

- `2. OEE & EPE Report - UPA - WF - Analysis Format Februari 2026 Pandaan Rev2.xlsx`
  - Sumber utama `Entry`.
- `Reports.xls`
  - Sumber flat export (`Sheet1`).
- `OEE-Pivot.xlsm`
  - Workbook output yang menjalankan macro compare.
- `refresh-compare-calendar-time.bas`
  - Source VBA macro utama.
- `ENTRY-REPORTS-HEADER-MAPPING.md`
  - Referensi mapping header Entry vs Reports.

## Cara pakai cepat

1. Pastikan `OEE-Pivot.xlsm`, file Entry, dan `Reports.xls` berada di folder yang sama.
2. Buka `OEE-Pivot.xlsm` lalu `Enable Content` (macro).
3. Import/update module VBA dari `refresh-compare-calendar-time.bas` jika perlu.
4. Jalankan macro: `RefreshCompareCalendarTime`.

## Output macro

- `Compare`
  - Tabel lengkap per key `DateKey|LineKey|ShiftKey|ReguKey|ItemKey`.
  - Berisi compare Calendar Time, AR/PR/QR/OEE, schedule loss/downtime, standard output, good output kg, status, delta.
- `Diff`
  - Hanya baris perbedaan (status selain `OK`, `NoItem`, `BothMissing`).
  - Kolom ringkas: key, metric, status, delta.
- `LINE09`, `LINE18`, `LINE19`, `LINE20`, `LINE21`, `LINE22`, `LINE23`, `LINE24`
  - Hasil split dari `Compare` per line.

## Aturan compare yang dipakai

- Key utama: `Tanggal + Line + Shift + Regu`.
- Breakdown compare: per `ItemKey` (multi-item per shift didukung).
- Nilai kosong untuk metrik menit/output diperlakukan sebagai `0`.
- `Good Output` yang dipakai untuk compare adalah `Good Output [kg]` (Entry) vs `TotalGoodQty` (Reports).
- AR/PR/QR/OEE dari Reports dinormalisasi ke rasio (`/100`) sebelum dibandingkan.
- Selisih item yang dianggap konsolidasi wajar (`Item No.` kosong menjadi `(none)` atau item WIP prefix `1215-`) akan diberi status `ExpectedConsolidation` bila total `Calendar Time` group tetap match.
- Selisih kode item FG dalam group yang sama akan dicoba dipasangkan otomatis dari kemiripan `Description` dan diberi status `AutoDescMatch` (tidak dianggap missing murni).
- Toleransi `GoodOutputKg` memakai ambang khusus `0.5` (bukan toleransi rate) agar mismatch kecil karena rounding tidak terlalu noisy.
- Output utama sekarang berbasis group key `Tanggal|Line|Shift|Regu` (sheet `Compare`) agar tidak muncul double-row akibat mismatch item.

## Jika nama file sumber berubah

Ubah konstanta/path di macro `RefreshCompareCalendarTime` pada bagian:

- `entryPath = ... "<nama-file-entry>.xlsx"`
- `reportsPath = ... "<nama-file-reports>.xls"`

Jika nama sheet berubah, sesuaikan alias pada:

- `LoadEntryAgg` (`GetWorksheetByAliases(..., Array("Entry"))`)
- `LoadReportsAgg` (`GetWorksheetByAliases(..., Array("Sheet1", "Reports", "Report"))`)
