# PvA Excel Export Migration Notes

Catatan ini merangkum perubahan yang dilakukan pada export Excel `Plan vs Actual` di `features/production-flow/ui/components/plan-vs-actual-tab.tsx`.

## Tujuan perubahan

- membuat freeze pane benar-benar berfungsi di file Excel hasil export
- mempertahankan logic, perhitungan, dan sumber data PvA
- merapikan tampilan workbook export agar lebih konsisten dengan kebutuhan user

## Perubahan library

### Sebelum

- export Excel memakai `xlsx-js-style`
- style dasar seperti border, fill, font, alignment bisa jalan
- freeze pane tidak bekerja secara andal pada writer/library yang dipakai di project ini

### Sesudah

- export Excel PvA dimigrasikan ke `exceljs`
- dependency baru ditambahkan di `package.json`:
  - `exceljs`
- export PvA sekarang membuat workbook melalui `ExcelJS.Workbook`

## Kenapa migrasi dilakukan

- kebutuhan utama user adalah freeze pane yang benar-benar aktif
- percobaan memakai `ws["!freeze"]` pada `xlsx-js-style` tidak menghasilkan freeze view yang bekerja
- setelah migrasi ke `exceljs`, freeze pane berhasil berjalan sesuai kebutuhan

## Scope perubahan

Perubahan hanya menyentuh layer export workbook `.xlsx` untuk PvA.

Yang diubah:

- writer export Excel
- style workbook export
- merge header export
- freeze pane export
- row height / column width export
- mekanisme download file hasil export

Yang tidak diubah:

- logic bisnis PvA
- perhitungan merge PvA
- sumber data PvA
- nilai dasar yang diexport
- pipeline display PvA di layar

## Sumber data export tetap sama

Export tetap memakai data yang sama seperti sebelumnya:

- `displayAoa`
- `buildNumericExcelExportAoa(...)`

Artinya:

- tidak ada rumus bisnis baru yang ditambahkan pada export
- tidak ada perubahan pembentukan `% Awal` / `% Update` selain representasi workbook Excel
- tidak ada perubahan precision sumber data yang disengaja

## Perubahan style/tampilan export yang aktif sekarang

### 1) Alignment

Semua cell export dibuat:

- horizontal center
- vertical middle
- `wrapText: true`

## 2) Row height

- semua row export diatur ke tinggi tetap `15 pt`

## 3) Column width

Aturan lebar kolom export PvA:

- `TGL` / `HARI` / `LINE` -> `12`
- `ACTUAL ITEM NO` -> `18`
- `ACTUAL ITEM` -> `50`
- semua kolom area data (`tanggal`, `P`, `YTD`, `GRAND`) -> `10`
- meta column lain tetap mengikuti auto width sederhana berbasis panjang isi

## 4) Header merge

Header export menggabungkan value berulang pada area data untuk:

- row `TGL`
- row `HARI`

Contoh:

- `01 01 01` menjadi satu merged range
- `MG MG MG` menjadi satu merged range

## 5) Freeze pane

Freeze pane sekarang memakai fitur native `exceljs`.

Konfigurasi aktif:

- freeze `3` row teratas
- freeze `3` kolom kiri
- `topLeftCell = D4`

Efeknya:

- tiga row header tetap terlihat saat scroll vertical
- tiga kolom kiri tetap terlihat saat scroll horizontal

## Mapping teknis singkat

Implementasi export baru secara umum sekarang melakukan:

1. ambil `displayAoa`
2. ubah ke `exportAoa` numerik lewat `buildNumericExcelExportAoa(...)`
3. buat workbook `ExcelJS`
4. tulis semua cell ke worksheet
5. apply styling per row dan per cell berdasarkan tint PvA
6. apply width, row height, merge header, dan freeze pane
7. generate buffer `.xlsx`
8. download file `plan-vs-actual.xlsx`

## Hal yang tetap dipertahankan dari export lama

- styling berbasis `getPvaRowTint(...)`
- styling berbasis `getPvaCellTint(...)`
- warna style dari `scopedPvaStyle`
- `% Awal` dan `% Update` tetap diexport sebagai numeric-percent Excel (`0.00%`)
- nama sheet tetap `Plan vs Actual`
- nama file export tetap `plan-vs-actual.xlsx`

## Catatan risiko / caveat

- karena writer workbook berubah, struktur internal file `.xlsx` tentu berubah walau nilai bisnisnya tidak diubah
- row height tetap `15 pt` dapat membuat text panjang terlihat lebih rapat/terpotong secara visual di Excel jika user memperkecil zoom
- migrasi ini baru diterapkan untuk export PvA, belum untuk export lain yang masih memakai `xlsx-js-style`

## Validasi yang sudah dijalankan

- `pnpm exec tsc --noEmit`
- `pnpm exec eslint "features/production-flow/ui/components/plan-vs-actual-tab.tsx"`

## Rekomendasi lanjutan

- bila export lain juga butuh freeze pane yang andal, pertimbangkan migrasi bertahap ke `exceljs`
- lakukan validasi output business-value bila ingin jaminan ekstra:
  - bandingkan `exportAoa` sebelum vs sesudah migrasi
  - cek numeric cell `% Awal` / `% Update`
  - cek subtotal dan grand total hasil export
