# MPP - Rekap Harian Attendance & Manpower Planning

## Struktur Folder

```
scripts/mpp/
├── 01_JANUARI/                    ← (belum ada data)
├── 02_FEBRUARI/
│   ├── HKHT.xlsx              ← Source: Harian Kerap/Tetap
│   ├── HL.xlsx                 ← Source: Harian Lepas
│   └── Rekap_Harian_Feb2026.xlsx  ← Output rekap absensi
├── 03_MARET/
│   ├── HKHT.xlsx
│   ├── HL.xlsx
│   ├── MPP MARET 2026.xlsx    ← Source: Manpower Planning
│   ├── Rekap_Harian_Mar2026.xlsx  ← Output rekap absensi
│   └── Rekap_MPP_Mar2026.xlsx     ← Output rekap MPP
├── 04_APRIL/
│   ├── HKHT.xlsx
│   ├── HL.xlsx
│   ├── MPP APRIL 2026.xlsx    ← Source: Manpower Planning
│   ├── Rekap_Harian_Apr2026.xlsx  ← Output rekap absensi
│   └── Rekap_MPP_Apr2026.xlsx     ← Output rekap MPP
├── 05_MEI/                        ← (belum ada data)
├── 06_JUNI/                       ← (belum ada data)
├── gen_rekap_monthly.py       ← Script generate rekap absensi
├── gen_rekap_mpp.py           ← Script generate rekap MPP
└── README.md
```

---

## 1. Rekap Harian Absensi

Rekap kehadiran karyawan per regu per tanggal dari data absensi HR (HKHT + HL).

### Filter

Data difilter dengan **3 aturan** (AND logic):

#### 1. Group (Regu)

Semua Work Group yang mengandung pola `Regu X` atau `Rg X` **diikutsertakan**.

**Dikecualikan:**
- `Bulanan` — karyawan bulanan
- `Ka Shift Makloon` — shift makloon
- Work Group kosong / NaN

> Admin, Checker, Kebersihan, Lain-lain yang punya `Regu X`/`Rg X` tetap dihitung.

#### 2. Attendance (In)

| Code | Keterangan |
|------|-----------|
| `HDIR - Hadir` | Hadir normal |
| `TLMBT - Terlambat` | Hadir terlambat |
| `HOVT - Holiday Overtime` | Lembur hari libur |
| `IMSSG - Izin Masuk Siang` | Izin masuk siang |

#### 3. Job Title Name

Hanya **3 jabatan pekerja** (non-staf):

| Job Title | Keterangan |
|-----------|-----------|
| Daily Worker of Production | Pekerja harian produksi |
| Operator Staff (NS) | Staf operator |
| Day Pay Worker | Pekerja harian lepas |

**Dikecualikan:** Shift Leader, Factory Administration Staff

### Output Format

- **Baris**: Regu 1, Regu 2, Regu 3, Total
- **Kolom**: Semua tanggal dalam bulan (termasuk hari libur, nilai = 0)
- **Cell value**: Jumlah karyawan hadir (count)
- **Total** = Regu 1 + 2 + 3 per tanggal

### Summary

| Bulan | Status | Raw Records | After Filters | Regu 1 | Regu 2 | Regu 3 | Total |
|-------|--------|------------|---------------|--------|--------|--------|-------|
| Januari | belum ada data | - | - | - | - | - | - |
| Februari | ✓ | 22,208 | 11,582 | 3,866 | 4,043 | 3,673 | **11,582** |
| Maret | ✓ | 10,690 | 5,558 | 1,944 | 1,897 | 1,717 | **5,558** |
| April | ✓ | 13,398 | 10,725 | 3,490 | 3,836 | 3,399 | **10,725** |
| Mei | belum ada data | - | - | - | - | - | - |
| Juni | belum ada data | - | - | - | - | - | - |

### Run

```bash
# Generate semua bulan sekaligus
python3 scripts/mpp/gen_rekap_monthly.py

# Generate per bulan
python3 scripts/mpp/gen_rekap_monthly.py 02_FEBRUARI
python3 scripts/mpp/gen_rekap_monthly.py 03_MARET
python3 scripts/mpp/gen_rekap_monthly.py 04_APRIL
```

---

## 2. Rekap MPP (Manpower Planning)

Rekap alokasi tenaga kerja per regu per tanggal dari file MPP.

### Sumber Data

File `MPP BULAN TAHUN.xlsx` berisi 30-31 sheet harian (satu per tanggal) + sheet `Borongan` + `Harian`.

**Struktur per sheet harian:**

| Kolom | Isi |
|-------|-----|
| B | Line (9, 18, 19, 20, 21, 22, 23, 24) |
| C | Shift (1, 2, 3) |
| D | Regu (`1/G`, `2/H`, `3/I`) |
| E | Nama (supervisor) |
| F-H | In line (HT, HK, HL) |
| I-K | Alokasi lain-lain (HT, HK, HL) |
| L | Keterangan / Grand Total (di TOTAL row) |

### Regu Mapping

| MPP Value | Regu Output |
|-----------|------------|
| `1/G` | Regu 1 |
| `2/H` | Regu 2 |
| `3/I` | Regu 3 |

### Cara Hitung

1. **Carry-forward**: Row tanpa Regu → ikut Regu dari row terakhir yang punya Regu
2. **Sum F-K**: Semua angka di kolom F-K (In line + Alokasi lain-lain) dijumlahkan per Regu
3. **TOTAL row**: Grand total dari kolom L (validasi: R1+R2+R3 = TOTAL)
4. **Skip sub-header**: Row yang berisi "HT"/"HK"/"HL" sebagai text tidak dihitung

### Output Format

Sama seperti rekap absensi:
- **Baris**: Regu 1, Regu 2, Regu 3, Total
- **Kolom**: Semua tanggal dalam bulan
- **Cell value**: Jumlah alokasi tenaga kerja

### Verified ✓

Semua output TELAH DIVERIFIKASI — 0 selisih antara recap output dan source MPP.

| Bulan | Hari | Status |
|-------|------|--------|
| Maret | 31 hari | ✓ All match |
| April | 30 hari | ✓ All match |
| Mei | - | belum ada data |
| Juni | - | belum ada data |

### Run

```bash
# Generate MPP rekap (Maret + April)
python3 scripts/mpp/gen_rekap_mpp.py
```

---

## Catatan Teknis

### Perbedaan Format Sumber Data Absensi

| | Februari | Maret & April |
|---|---|---|
| **Sheet name** | `Attendance List` | `Attendance Display` |
| **Attendance (In)** | Kolom 14 | Kolom 12 |
| **Work Group** | Kolom 17 (`Work Group`) | Kolom 58 (`Work Group Name`) |
| **Job Title Name** | Kolom 51 | Kolom 64 |

Script `gen_rekap_monthly.py` auto-detect sheet name dan posisi kolom berdasarkan nama kolom.

### Perbedaan Format MPP

Maret dan April memiliki format kolom yang sedikit berbeda (posisi header, jumlah baris), tetapi **kolom data F-K tetap sama**. Script `gen_rekap_mpp.py` menggunakan XML parsing langsung dengan auto-detection, sehingga kompatibel dengan kedua format.

### Dependencies

```bash
pip install pandas openpyxl
```

### Data Source

- **Absensi**: Export dari sistem HR (Mekari Talenta / sejenisnya) untuk PT Ultra Prima Abadi — UPA Pandaan
- **MPP**: File Manpower Planning (alokasi tenaga kerja harian) dari PT Ultra Prima Abadi — UPA Pandaan
