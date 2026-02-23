# Excel Sanitizer (Python)

Sanitizer ini dirancang untuk:

- mengambil **nilai akhir** dari workbook (`data_only=True`), bukan rumus
- menghapus semua data dari **hidden rows** dan **hidden columns**
- mengganti semua nilai error Excel (teks diawali `#`, contoh `#REF!`, `#DIV/0!`) menjadi **blank**
- membuang baris yang kosong total setelah disanitize
- menghasilkan output **Excel + CSV + report JSON**

## Lokasi file

- Entry point CLI: `scripts/python/sanitizer/sanitize_excel.py`
- Core sanitizer: `scripts/python/sanitizer/sanitizer_core.py`

## Prasyarat

Gunakan virtual environment yang sudah ada di repo:

`scripts/python/venv/bin/python`

Pastikan `openpyxl` tersedia di venv.

## Cara jalanin

### 1) Satu file

```bash
/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/venv/bin/python \
  /home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/sanitize_excel.py \
  --input "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/input/EEPE PND 21 FEBRUARI 2026.xlsx" \
  --outdir "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/output"
```

### 2) Batch satu folder

```bash
/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/venv/bin/python \
  /home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/sanitize_excel.py \
  --input-dir "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/input" \
  --outdir "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/output"
```

### 3) Hanya sheet tertentu

```bash
/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/venv/bin/python \
  /home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/sanitize_excel.py \
  --input-dir "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/input" \
  --outdir "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/output" \
  --sheets "Input FG,PERSHIFT,PERIODICALLY,REKAP_BS"
```

### 3a) Contoh pilih sheet per file (recommended)

Gunakan `--sheets` supaya proses lebih cepat dan kamu bebas pilih target sheet.

#### A. File LHP Oracle (fokus `Input FG` saja)

```bash
/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/venv/bin/python \
  /home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/sanitize_excel.py \
  --input "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/input/2. LHP Oracle All - Pandaan Februari 21 Februari 2026.xlsx" \
  --outdir "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/output" \
  --sheets "Input FG" \
  --row-empty-streak-stop 500 \
  --row-buffer 50 \
  --verbose
```

#### B. File EEPE (fokus `PERSHIFT` dan `PERIODICALLY`)

```bash
/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/venv/bin/python \
  /home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/sanitize_excel.py \
  --input "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/input/EEPE PND 21 FEBRUARI 2026.xlsx" \
  --outdir "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/output" \
  --sheets "PERSHIFT,PERIODICALLY" \
  --verbose
```

#### C. File BP Pandaan (fokus `REKAP_BS`)

```bash
/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/venv/bin/python \
  /home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/sanitize_excel.py \
  --input "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/input/BP Pandaan Februari 2026 21 Februari 2026.xlsx" \
  --outdir "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/output" \
  --sheets "REKAP_BS" \
  --verbose
```

#### D. Kombinasi bebas (contoh)

```bash
--sheets "Input FG,PERSHIFT"
--sheets "REKAP_BS,TRM_SPL"
--sheets "PERIODICALLY"
```

Catatan:

- Nama sheet harus sama persis dengan nama di workbook.
- Pisahkan pakai koma tanpa perlu spasi tambahan.
- Untuk file besar, mulai dari 1-2 sheet dulu.

### 4) Verbose + debug progress

```bash
/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/venv/bin/python \
  /home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/sanitize_excel.py \
  --input-dir "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/input" \
  --outdir "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/output" \
  --verbose \
  --debug-rows \
  --debug-cells \
  --progress-every 200 \
  --max-cell-logs 3000
```

Keterangan flag debug:

- `--verbose`: progress per sheet + checkpoint setiap N row.
- `--debug-rows`: log saat row di-skip (hidden) dan saat row dibuang karena kosong.
- `--debug-cells`: log saat cell di-blank-kan (error `#...` atau token kosong ter-normalisasi).
- `--progress-every`: interval progress saat `--verbose`.
- `--max-cell-logs`: batas maksimum log cell agar terminal tidak terlalu besar.

## Opsi performa (disarankan untuk file besar)

Sanitizer memakai pembatas baris efektif untuk menghindari iterasi jutaan baris kosong.

- `--row-scan-col` (default `1`): kolom acuan scan data (`1 = A`).
- `--row-empty-streak-stop` (default `500`): stop scan saat ketemu N baris kosong beruntun.
- `--row-buffer` (default `50`): tambah buffer setelah baris non-kosong terakhir.
- `--max-source-rows` (default `0`): hard cap scan baris sumber (`0` = nonaktif).

Contoh aman untuk workbook sangat besar:

```bash
/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/venv/bin/python \
  /home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/sanitize_excel.py \
  --input "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/input/2. LHP Oracle All - Pandaan Februari 21 Februari 2026.xlsx" \
  --outdir "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/output" \
  --sheets "Input FG" \
  --row-scan-col 1 \
  --row-empty-streak-stop 500 \
  --row-buffer 50 \
  --verbose
```

## Bentuk output

Untuk setiap file input `<nama>.xlsx`:

- Excel sanitasi: `<outdir>/<nama>.sanitized.xlsx`
- CSV per sheet: `<outdir>/<nama>.csv/<sheet>.csv`

Dan report gabungan:

- `<outdir>/report.json`

## Catatan penting

- `openpyxl` **tidak menghitung ulang rumus**. Nilai yang dipakai adalah cached result yang tersimpan di file Excel.
- Jika formula tidak punya cached result, nilainya bisa kosong (`None`) di output sanitizer.
