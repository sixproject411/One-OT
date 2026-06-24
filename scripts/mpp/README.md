# MPP - Rekap Harian Attendance

## Struktur Folder

```
scripts/mpp/
├── 02_FEBRUARI/
│   ├── HKHT.xlsx              ← Source: Harian Kerap/Tetap
│   ├── HL.xlsx                 ← Source: Harian Lepas
│   └── Rekap_Harian_Feb2026.xlsx  ← Output rekap
├── 03_MARET/
│   ├── HKHT.xlsx
│   ├── HL.xlsx
│   └── Rekap_Harian_Mar2026.xlsx
├── 04_APRIL/
│   ├── HKHT.xlsx
│   ├── HL.xlsx
│   └── Rekap_Harian_Apr2026.xlsx
├── gen_rekap_monthly.py        ← Script generate rekap
└── README.md
```

## Filter yang Digunakan

Data dari kedua file difilter dengan **3 aturan** (AND logic):

### 1. Group (Regu)

Semua Work Group yang mengandung pola `Regu X` atau `Rg X` **diikutsertakan**.

**Dikecualikan:**
- `Bulanan` — karyawan bulanan
- `Ka Shift Makloon` — shift makloon
- Work Group kosong / NaN

> Admin, Checker, Kebersihan, Lain-lain yang punya `Regu X`/`Rg X` tetap dihitung.

### 2. Attendance (In)

| Code | Keterangan |
|------|-----------|
| `HDIR - Hadir` | Hadir normal |
| `TLMBT - Terlambat` | Hadir terlambat |
| `HOVT - Holiday Overtime` | Lembur hari libur |
| `IMSSG - Izin Masuk Siang` | Izin masuk siang |

### 3. Job Title Name

Hanya **3 jabatan pekerja** (non-staf):

| Job Title | Keterangan |
|-----------|-----------|
| Daily Worker of Production | Pekerja harian produksi |
| Operator Staff (NS) | Staf operator |
| Day Pay Worker | Pekerja harian lepas |

**Dikecualikan:** Shift Leader, Factory Administration Staff

> Group yang di-include tapi Jabatannya "Factory Administration Staff" → 0 di rekap (expected, karena yang dicari hanya pekerja non-staf).

---

## Output Format

Layout horizontal:
- **Baris**: Regu 1, Regu 2, Regu 3, Total
- **Kolom**: Semua tanggal dalam bulan (termasuk hari libur, nilai = 0)
- **Cell value**: Jumlah karyawan hadir (count)
- **Total** = Regu 1 + 2 + 3 per tanggal
- **Frozen pane**: Header row + kolom A

## Summary

| Bulan | Raw Records | After Filters | Regu 1 | Regu 2 | Regu 3 | Total |
|-------|------------|---------------|--------|--------|--------|-------|
| Februari | 22,208 | 11,582 | 3,866 | 4,043 | 3,673 | **11,582** |
| Maret | 10,690 | 5,558 | 1,944 | 1,897 | 1,717 | **5,558** |
| April | 13,398 | 10,725 | 3,490 | 3,836 | 3,399 | **10,725** |

## Run

```bash
# Install dependencies
pip install pandas openpyxl

# Generate semua bulan sekaligus
python3 scripts/mpp/gen_rekap_monthly.py

# Generate per bulan
python3 scripts/mpp/gen_rekap_monthly.py 02_FEBRUARI
python3 scripts/mpp/gen_rekap_monthly.py 03_MARET
python3 scripts/mpp/gen_rekap_monthly.py 04_APRIL
```

## Catatan Teknis

### Perbedaan Format Sumber Data

| | Februari | Maret & April |
|---|---|---|
| **Sheet name** | `Attendance List` | `Attendance Display` |
| **Attendance (In)** | Kolom 14 | Kolom 12 |
| **Work Group** | Kolom 17 (`Work Group`) | Kolom 58 (`Work Group Name`) |
| **Job Title Name** | Kolom 51 | Kolom 64 |

Script `gen_rekap_monthly.py` auto-detect sheet name dan posisi kolom berdasarkan nama kolom, jadi kompatibel dengan kedua format.

### Data Source

Export dari sistem HR (Mekari Talenta / sejenisnya) untuk PT Ultra Prima Abadi — UPA Pandaan.
