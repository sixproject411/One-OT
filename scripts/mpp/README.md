# MPP - Daily Attendance Recap and Manpower Planning

## Folder Structure

```
scripts/mpp/
├── 01_JANUARI/                    ← empty
├── 02_FEBRUARI/                    ← empty
├── 03_MARET/
│   ├── HKHT.xlsx
│   ├── HL.xlsx
│   ├── MPP MARET 2026.xlsx    ← Source: Manpower Planning
│   ├── Rekap_Harian_Mar2026.xlsx  ← Attendance recap output
│   ├── Rekap_MPP_Mar2026.xlsx     ← MPP recap output
│   └── Rekap_Selisih_Mar2026.xlsx  ← MPP difference output
├── 04_APRIL/
│   ├── HKHT.xlsx
│   ├── HL.xlsx
│   ├── MPP APRIL 2026.xlsx    ← Source: Manpower Planning
│   ├── Rekap_Harian_Apr2026.xlsx  ← Attendance recap output
│   ├── Rekap_MPP_Apr2026.xlsx     ← MPP recap output
│   └── Rekap_Selisih_Apr2026.xlsx  ← MPP difference output
├── 05_MEI/
│   ├── HKHT.xlsx
│   ├── HL.xlsx
│   ├── MPP MEI 2026.xlsx
│   ├── Rekap_Harian_Mei2026.xlsx
│   ├── Rekap_MPP_Mei2026.xlsx
│   └── Rekap_Selisih_Mei2026.xlsx
├── 06_JUNI/
├── 07_JULI/
│   ├── HKHT.xlsx
│   ├── HL.xlsx
│   ├── MPP JULI 2026.xlsx
│   ├── Rekap_Harian_Jul2026.xlsx
│   ├── Rekap_MPP_Jul2026.xlsx
│   └── Rekap_Selisih_Jul2026.xlsx
├── 08_AGUSTUS/
│   ├── HKHT.xlsx
│   ├── HL.xlsx
│   ├── MPP AGUSTUS 2026.xlsx
│   ├── Rekap_Harian_Agu2026.xlsx
│   ├── Rekap_MPP_Agu2026.xlsx
│   └── Rekap_Selisih_Agu2026.xlsx
├── gen_rekap_monthly.py       ← Attendance recap generator
├── gen_rekap_mpp.py           ← MPP recap generator
└── README.md
```

---

## 1. Daily Attendance Recap

Attendance per team per date from HR exports (HKHT + HL).

### Filters

Data passes **3 rules** with AND logic:

#### 1. Group (Team)

Include every Work Group that matches pattern `Regu X` or `Rg X`.

**Excluded:**
- `Bulanan` (monthly employees)
- `Ka Shift Makloon` (makloon shift head)
- Empty or NaN Work Group

> Admin, Checker, Kebersihan, and similar roles still count when they carry `Regu X` or `Rg X`.

#### 2. Attendance (In)

| Code | Description |
|------|-------------|
| `HDIR - Hadir` | Present |
| `TLMBT - Terlambat` | Late arrival |
| `HOVT - Holiday Overtime` | Holiday overtime |
| `IMSSG - Izin Masuk Siang` | Late entry permission |

#### 3. Job Title Name

Include only **3 worker titles** (non-staff):

| Job Title | Description |
|-----------|-------------|
| Daily Worker of Production | Production daily worker |
| Operator Staff (NS) | Operator staff |
| Day Pay Worker | Casual daily worker |

**Excluded:** Shift Leader, Factory Administration Staff

### Output Format

- **Rows**: Regu 1, Regu 2, Regu 3, Total
- **Columns**: Every date in the month (includes holidays, value is 0 when no attendance)
- **Cell value**: Headcount present
- **Total** equals Regu 1 + 2 + 3 per date

### Summary

| Month | Status | Raw Records | After Filters | Regu 1 | Regu 2 | Regu 3 | Total |
|-------|--------|------------|---------------|--------|--------|--------|-------|
| January | no data yet | - | - | - | - | - | - |
| February | done | 22,208 | 11,582 | 3,866 | 4,043 | 3,673 | **11,582** |
| March | done | 10,690 | 5,558 | 1,944 | 1,897 | 1,717 | **5,558** |
| April | done | 13,398 | 10,725 | 3,490 | 3,836 | 3,399 | **10,725** |
| May | done | 11,757 | 8,374 | 2,827 | 2,839 | 2,708 | **8,374** |
| June | done | not summarized here | not summarized here | - | - | - | - |
| July | done | 4,091 | 1,583 | 558 | 470 | 555 | **1,583** |
| August | done | not summarized here | not summarized here | - | - | - | - |

### Run

```bash
# Generate all months at once
python3 scripts/mpp/gen_rekap_monthly.py

# Generate a single month
python3 scripts/mpp/gen_rekap_monthly.py 02_FEBRUARI
python3 scripts/mpp/gen_rekap_monthly.py 03_MARET
python3 scripts/mpp/gen_rekap_monthly.py 04_APRIL
python3 scripts/mpp/gen_rekap_monthly.py 05_MEI
python3 scripts/mpp/gen_rekap_monthly.py 06_JUNI
python3 scripts/mpp/gen_rekap_monthly.py 07_JULI
python3 scripts/mpp/gen_rekap_monthly.py 08_AGUSTUS
```

---

## 2. MPP Recap (Manpower Planning)

Workforce allocation per team per date from MPP files.

### Data Source

File `MPP BULAN TAHUN.xlsx` holds 30 to 31 daily sheets (one per date) plus `Borongan` and `Harian` sheets.

**Structure per daily sheet:**

| Column | Contents |
|--------|----------|
| B | Line (9, 18, 19, 20, 21, 22, 23, 24) |
| C | Shift (1, 2, 3) |
| D | Team (`1/G`, `2/H`, `3/I`) |
| E | Name (supervisor) |
| F-H | In line (HT, HK, HL) |
| I-K | Other allocations (HT, HK, HL) |
| L | Notes and Grand Total (in TOTAL row) |

### Team Mapping

| MPP Value | Output Team |
|-----------|-------------|
| `1/G` | Regu 1 |
| `2/H` | Regu 2 |
| `3/I` | Regu 3 |

### Calculation

1. **Carry-forward**: A row without Team inherits Team from the last row that has one
2. **Sum F-K**: Add all numbers in columns F through K (In line + Other allocations) per Team
3. **TOTAL row**: Grand total from column L (validate Regu1+Regu2+Regu3 equals TOTAL)
4. **Skip sub-header**: Skip rows that contain "HT" "HK" "HL" as text

### Output Format

Same as attendance recap:
- **Rows**: Regu 1, Regu 2, Regu 3, Total
- **Columns**: Every date in the month
- **Cell value**: Allocated headcount

### Verified

All outputs passed verification with 0 difference against MPP source.

| Month | Days | Status |
|-------|------|--------|
| March | 31 days | All match |
| April | 30 days | All match |
| May | 31 days | All match |
| June | 30 days | Output generated |
| July | 15 days (partial) | Internally consistent |

### Run

```bash
# Generate MPP recap (all months with data)
python3 scripts/mpp/gen_rekap_mpp.py
```

---

## Technical Notes

### Source Format Differences for Attendance

| | February | March and April |
|---|---|---|
| **Sheet name** | `Attendance List` | `Attendance Display` |
| **Attendance (In)** | Column 14 | Column 12 |
| **Work Group** | Column 17 (`Work Group`) | Column 58 (`Work Group Name`) |
| **Job Title Name** | Column 51 | Column 64 |

`gen_rekap_monthly.py` auto-detects sheet name and column positions by header name.

### MPP Format Differences

March and April have slightly different column positions and row counts, but **data columns F through K stay the same**. `gen_rekap_mpp.py` parses XML directly with auto-detection, so it handles both formats.

### Dependencies

```bash
pip install pandas openpyxl
```

### Data Source

- **Attendance**: HR system export (Mekari Talenta or similar) for PT Ultra Prima Abadi, UPA Pandaan
- **MPP**: Daily workforce allocation file (Manpower Planning) for PT Ultra Prima Abadi, UPA Pandaan
