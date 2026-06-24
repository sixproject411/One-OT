# MPP - Rekap Harian Attendance

## File

- `HKHT.xlsx` — Data absensi karyawan **Harian Kerap/Tetap** (298 orang, Feb 2026)
- `HL.xlsx` — Data absensi karyawan **Harian Lepas** (569 orang, Feb 2026)
- `Rekap_Harian_Feb2026.xlsx` — Output rekap harian gabungan
- `gen_rekap_v3.py` — Script untuk generate ulang rekap

## Filter yang Digunakan

Data dari kedua file difilter dengan **3 aturan** sebelum masuk rekap. Ketiga filter berjalan **berurutan** (AND logic).

### 1. Group (Regu)

Semua Work Group yang mengandung pola `Regu X` atau `Rg X` **diikutsertakan**.

**Dikecualikan** (tidak masuk rekap):
- `Bulanan` — karyawan bulanan (bukan produksi)
- `Ka Shift Makloon` — shift makloon (Regu 2 & 3)
- Work Group kosong / NaN (540 records dari HL)

> **Catatan:** Admin, Checker, Kebersihan, Lain-lain yang punya `Regu X`/`Rg X` tetap dihitung karena merupakan bagian dari struktur regu.

### 2. Attendance (In)

Hanya baris dengan status kehadiran berikut yang dihitung:

| Code | Keterangan |
|------|-----------|
| `HDIR - Hadir` | Hadir normal |
| `TLMBT - Terlambat` | Hadir terlambat |
| `HOVT - Holiday Overtime` | Lembur hari libur |
| `IMSSG - Izin Masuk Siang` | Izin masuk siang |

### 3. Job Title Name

Hanya **3 jabatan pekerja** (non-staf) yang dihitung:

| Job Title | Keterangan |
|-----------|-----------|
| Daily Worker of Production | Pekerja harian produksi |
| Operator Staff (NS) | Staf operator |
| Day Pay Worker | Pekerja harian lepas |

**Dikecualikan:**
- Shift Leader of Production (200 records)
- Factory Administration Staff of Production (87 records)
- Factory Administration Staff (NS) (46 records)

> **Catatan:** Group yang di-include di filter 1 tapi Jabatannya "Factory Administration Staff" akan menghasilkan **0 records** di rekap karena tidak lolos filter 3. Ini expected behavior — yang dicari hanya pekerja non-staf.

---

## Work Groups Detail

### ✅ Yang Diikutsertakan

#### Regu 1 (23 Work Groups)

| Work Group | Source | Raw | After Filters |
|-----------|--------|-----|--------------|
| Pd001 - Hrn Rg 1 Line 09 | HKHT | 298 | 274 |
| Pd004 - Hrn Rg 1 Line 18 | HKHT | 267 | 267 |
| Pd007 - Hrn Rg 1 Line 19 | HKHT | 341 | 341 |
| Pd010 - Hrn Rg 1 Line 20 | HKHT | 74 | 74 |
| Pd013 - Hrn Rg 1 Line 21 | HKHT | 3 | 3 |
| Pd016 - Hrn Rg 1 Line 22 | HKHT | 26 | 9 |
| Pd019 - Hrn Regu 1 Line 17 | HKHT | 21 | 21 |
| Pd022 - Hrn Regu 1 Line 23 | HKHT | 300 | 276 |
| Pd025 - Hrn Regu 1 Line 24 | HKHT | 719 | 714 |
| Pd028 - Bln Adm Regu 1 | HKHT | 22 | **0** |
| Pd031 - Hrn Adm Regu 1 | HKHT | 21 | **0** |
| Pd040 - Hrn Regu 1 Lain | HKHT | 29 | 29 |
| Pd043 - Regu 1 Checker dan Supir | HKHT | 79 | 79 |
| Pd001 - HL Rg 1 Line 09 | HL | 1,096 | 1,096 |
| Pd004 - HL Rg 1 Line 18 | HL | 653 | 653 |
| Pd007 - HL Rg 1 Line 19 | HL | 1,334 | 1,334 |
| Pd013 - HL Regu 1 Line 21 | HL | 1,001 | 1,001 |
| Pd016 - HL Regu 1 Line 22 | HL | 158 | 158 |
| Pd025 - HL Regu 1 Line 23 | HL | 213 | 213 |
| Pd028 - HL Regu 1 Line 24 | HL | 213 | 213 |
| Pd031 - HL Regu 1 Lain-lain | HL | 11 | 11 |
| Pd034 - Kebersihan Regu 1 Line 9 | HL | 14 | 14 |
| Pd049 - Kebersihan Regu 1 Line 22 | HL | 3 | 3 |

#### Regu 2 (16 Work Groups)

| Work Group | Source | Raw | After Filters |
|-----------|--------|-----|--------------|
| Pd002 - Hrn Rg 2 Line 09 | HKHT | 308 | 283 |
| Pd005 - Hrn Rg 2 Line 18 | HKHT | 287 | 287 |
| Pd008 - Hrn Rg 2 Line 19 | HKHT | 766 | 742 |
| Pd014 - Hrn Rg 2 Line 21 | HKHT | 701 | 688 |
| Pd026 - Hrn Regu 2 Line 24 | HKHT | 24 | 24 |
| Pd029 - Bln Adm Regu 2 | HKHT | 22 | **0** |
| Pd032 - Hrn Adm Regu 2 | HKHT | 26 | 4 |
| Pd044 - Regu 2 Checker dan Supir | HKHT | 65 | 65 |
| Pd052 - Hrn Rg 2 Line 22 | HKHT | 34 | 24 |
| Pd002 - HL Rg 2 Line 09 | HL | 1,000 | 1,000 |
| Pd005 - HL Rg 2 Line 18 | HL | 859 | 859 |
| Pd008 - HL Rg 2 Line 19 | HL | 1,769 | 1,769 |
| Pd014 - HL Regu 2 Line 21 | HL | 1,631 | 1,631 |
| Pd017 - HL Regu 2 Line 22 | HL | 20 | 20 |
| Pd023 - HL Regu 2 Line 17 | HL | 10 | 10 |
| Pd029 - HL Regu 2 Line 24 | HL | 180 | 180 |

#### Regu 3 (19 Work Groups)

| Work Group | Source | Raw | After Filters |
|-----------|--------|-----|--------------|
| Pd003 - Hrn Rg 3 Line 09 | HKHT | 338 | 337 |
| Pd006 - Hrn Rg 3 Line 18 | HKHT | 252 | 229 |
| Pd009 - Hrn Rg 3 Line 19 | HKHT | 327 | 305 |
| Pd012 - Hrn Rg 3 Line 20 | HKHT | 18 | 18 |
| Pd015 - Hrn Rg 3 Line 21 | HKHT | 250 | 236 |
| Pd018 - Hrn Regu 3 Line 22 | HKHT | 254 | 254 |
| Pd024 - Hrn Regu 3 Line 23 | HKHT | 346 | 346 |
| Pd027 - Hrn Regu 3 Line 24 | HKHT | 243 | 243 |
| Pd030 - Bln Adm Regu 3 | HKHT | 22 | **0** |
| Pd033 - Hrn Adm Regu 3 | HKHT | 72 | 48 |
| Pd045 - Regu 3 Checker dan Supir | HKHT | 68 | 68 |
| Pd003 - HL Rg 3 Line 09 | HL | 1,584 | 1,584 |
| Pd006 - HL Rg 3 Line 18 | HL | 147 | 147 |
| Pd009 - HL Regu 3 Line 19 | HL | 1,275 | 1,275 |
| Pd012 - HL Regu 3 Line 20 | HL | 327 | 327 |
| Pd015 - HL Regu 3 Line 21 | HL | 671 | 671 |
| Pd018 - HL Regu 3 Line 22 | HL | 353 | 353 |
| Pd027 - HL Regu 3 Line 23 | HL | 223 | 223 |
| Pd030 - HL Regu 3 Line 24 | HL | 251 | 251 |

### ❌ Yang Dikecualikan

| Work Group | Source | Raw | Alasan |
|-----------|--------|-----|--------|
| HQWF0-Pdn Pc001 - HQ WF Pdn-Bulanan | HKHT | 3 | Bulanan |
| HQWF0-Pdn Pd038 - Ka Shift Makloon Regu 2 | HKHT | 24 | Makloon |
| HQWF0-Pdn Pd039 - Ka Shift Makloon Regu 3 | HKHT | 22 | Makloon |
| NaN (Work Group kosong) | HL | 540 | Tidak ada regu |

---

## Summary

| Regu | Work Groups | Raw Records | After All 3 Filters |
|------|------------|-------------|---------------------|
| Regu 1 | 23 | 6,896 | **3,866** |
| Regu 2 | 16 | 7,702 | **4,043** |
| Regu 3 | 19 | 7,021 | **3,673** |
| **Total** | **58** | **21,619** | **11,582** |

---

## Output Format

`Rekap_Harian_Feb2026.xlsx` — Layout horizontal:

- **Baris**: Regu 1, Regu 2, Regu 3, Total
- **Kolom**: 28 tanggal (01-Feb s/d 28-Feb 2026, termasuk 3 hari Minggu)
- **Cell value**: Jumlah karyawan yang hadir (count)
- **Total** = jumlah dari Regu 1 + 2 + 3 per tanggal
- **Hari libur** (Minggu 8, 15, 22 Feb): kolom tetap ada, nilai = 0
- **Frozen pane**: Header row + kolom A

## Run

```bash
# Install dependencies
pip install pandas openpyxl

# Regenerate output
python3 scripts/mpp/gen_rekap_v3.py

# Repack xlsx (jika ada perubahan XML manual)
python3 scripts/xlsx_pack.py /tmp/xlsx_work/ scripts/mpp/Rekap_Harian_Feb2026.xlsx
```

## Data Source

Export dari sistem HR (Mekari Talenta / sejenisnya) untuk PT Ultra Prima Abadi — UPA Pandaan.
