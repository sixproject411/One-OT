# Production Flow — Issues Tracker

**Generated:** 2026-02-26
**Status:** Belum ada yang di-fix
**Total:** 28 CRITICAL, 30 MODERATE, 18 LOW = 76 issues

---

## VERDICT PER TAB

| Tab | Status | Alasan |
|-----|--------|--------|
| **Input** | TIDAK FULLY DYNAMIC | Deteksi file pakai hardcoded sheet names, fixed cell addresses, fixed column indices |
| **Rekap Data** | TIDAK FULLY DYNAMIC | BP preset pakai "TANGGAL" exact match, fixed LABEL_COL=1/UNIT_COL=2, "REKAP_BS" sheet name |
| **Item Mapping** | TIDAK FULLY DYNAMIC | Data model rigid 2 source (RP+LHP only), unsafe type casts, no error handling di subscription |
| **Plan vs Actual** | TIDAK FULLY DYNAMIC | Magic number 3 di 18+ lokasi, column indices 0-4 hardcoded, P1-P4 only (P5 tidak dikenali) |

---

## CRITICAL ISSUES (28)

### Group A — Hardcoded Sheet Names & Detection (5 issues)

#### A1: Hardcoded sheet name "rp feb 26 revisi"
- **File:** `model/presets/rp-wafer-utils.ts:9`
- **Code:** `sheet.trim().toLowerCase() === "rp feb 26 revisi"`
- **Dampak:** Ganti bulan/revisi = exact match gagal, fallback ke regex `/^rp\s+/i` terlalu broad
- **Fix:** Hapus exact match, pakai content-based detection (cari "RENCANA PRODUKSI HARIAN" di cell)
- **Status:** [ ] Belum di-fix

#### A2: Case-sensitive "Input FG" sheet lookup
- **File:** `model/presets/lhp-input-fg-preset.ts:4`, `model/presets/lhp-input-fg-extractor.ts:5,37`
- **Code:** `workbook.Sheets["Input FG"]` (direct dictionary key, case-sensitive)
- **Dampak:** Sheet "INPUT FG" atau "input fg" = tidak terdeteksi. BP dan EEPE preset sudah pakai `findSheetName()` case-insensitive, tapi LHP tidak
- **Fix:** Pakai `findSheetName(workbook, "Input FG")` case-insensitive, konsisten dengan preset lain
- **Status:** [ ] Belum di-fix

#### A3: Fixed cell addresses untuk LHP header validation
- **File:** `model/presets/lhp-input-fg-preset.ts:9-21`
- **Code:**
  ```typescript
  a1 === "TGL" && b1 === "LINE" && d1 === "ITEM NO" && e1 === "DESCRIPTION" && g1 === "ACTUAL QTY"
  ```
- **Dampak:** Insert 1 row di atas atau 1 kolom = semua 5 cell checks gagal, preset tidak aktif
- **Fix:** Scan first N rows untuk row yang mengandung keyword markers, bukan hardcode cell address
- **Status:** [ ] Belum di-fix

#### A4: Fixed cell "A2" untuk BP title detection
- **File:** `model/presets/bp-rekap-bs-preset.ts:87-88`
- **Code:** `readString(bulananSheet, "A2")` lalu `.includes(BULANAN_TITLE)`
- **Dampak:** Insert row di atas title = BP tidak terdeteksi
- **Fix:** Scan first ~10 rows untuk substring match
- **Status:** [ ] Belum di-fix

#### A5: "TANGGAL" sebagai satu-satunya block marker
- **File:** `model/presets/bp-rekap-bs-preset.ts:487-496, 791-794`
- **Code:** `marker !== "TANGGAL"` — hanya terima exact "TANGGAL"
- **Dampak:** Template pakai "TGL", "TANGGAL:", "DATE" = 0 blocks found, pivot return null
- **Fix:** Accept multiple synonyms: `["TANGGAL", "TGL", "DATE"]`
- **Status:** [ ] Belum di-fix

---

### Group B — Hardcoded Column Indices (5 issues)

#### B1: Fixed column indices 0,1,3,4,6 untuk LHP data extraction
- **File:** `model/presets/lhp-input-fg-extractor.ts:46-51`
- **Code:**
  ```typescript
  dateCell = getCell(worksheet, rowIndex, 0)       // col A
  lineCell = getCell(worksheet, rowIndex, 1)       // col B
  itemNoCell = getCell(worksheet, rowIndex, 3)     // col D
  descriptionCell = getCell(worksheet, rowIndex, 4) // col E
  actualQtyCell = getCell(worksheet, rowIndex, 6)  // col G
  ```
- **Dampak:** Insert 1 kolom di Excel = semua data extraction salah (silent wrong data)
- **Fix:** Dynamically discover column positions dari header row labels
- **Status:** [ ] Belum di-fix

#### B2: LABEL_COL=1, UNIT_COL=2 hardcoded untuk BP REKAP_BS
- **File:** `model/presets/bp-rekap-bs-preset.ts:12-13`
- **Code:** `const LABEL_COL = 1; const UNIT_COL = 2;`
- **Used at:** lines 192, 193, 492, 504, 741, 793
- **Dampak:** Geser layout REKAP_BS = item labels & units salah
- **Fix:** Discover columns dynamically dari "TANGGAL" marker row
- **Status:** [ ] Belum di-fix

#### B3: Hardcoded row[0]=LINE, row[1]=ITEM NO, row[2]=ITEM di item extraction
- **File:** `data/production-items-firestore.ts:77-82`
- **Code:**
  ```typescript
  for (let i = 3; i < aoa.length; i++) {
      const lineVal = String(row[0] ?? "").trim()
      const itemNo = String(row[1] ?? "").trim()
      const item = String(row[2] ?? "").trim()
  ```
- **Dampak:** Semua item extraction jadi garbage jika column order berubah
- **Fix:** Accept `ColumnLayout` config sebagai parameter
- **Status:** [ ] Belum di-fix

#### B4: Column offset 3 di 7+ lokasi di plan-vs-actual-builder
- **File:** `data/plan-vs-actual-builder.ts:33,112,196,235,264-265,289,292,330-331,370`
- **Code:** `tglRow[3 + i]`, `rpAoa[0]?.[3 + desc.originalIndex]`, `sourceRow[3 + idx]`, dll
- **Dampak:** Tambah meta column = semua data shift, wrong values everywhere
- **Fix:** Extract `const SRC_COL = { LINE: 0, ITEM_NO: 1, ITEM: 2, DATA_START: 3 } as const`
- **Status:** [ ] Belum di-fix

#### B5: PvA output column indices 1-4 hardcoded + colIndex<5 + c>=5
- **File:** `ui/dashboard.tsx:1429-1440,1459,1662,1671,1928`
- **Code:**
  ```typescript
  if (hideRpMeta && String(row[3] ?? '') === '—') return false
  if (hideLhpMeta && String(row[1] ?? '') === '—') return false
  hideCols.add(1); hideCols.add(2)  // Plan cols
  hideCols.add(3); hideCols.add(4)  // Actual cols
  const metaCount = hideRpMeta && hideLhpMeta ? 1 : hideRpMeta || hideLhpMeta ? 3 : 5
  if (colIndex < 5) return ''  // getCellClassName
  if (c >= 5)                   // Excel export styling
  ```
- **Dampak:** Hide toggle = styling salah, filter salah. Excel export salah ketika cols hidden.
- **Fix:** Define `PVA_COL = { LINE:0, PLAN_ITEM_NO:1, PLAN_ITEM:2, ACTUAL_ITEM_NO:3, ACTUAL_ITEM:4, DATA_START:5 }`, compute metaCount from DATA_START - hiddenCount
- **Status:** [ ] Belum di-fix

---

### Group C — Hardcoded Row Counts & Structure (3 issues)

#### C1: Magic number 3 for header rows di 18+ lokasi
- **Files:**
  - `ui/dashboard.tsx:1426-27,1452,1456,1500,1585-86`
  - `data/plan-vs-actual-builder.ts:30,33,196,235,264-265,289,330-331,370`
  - `data/production-items-firestore.ts:77`
- **Code:** `slice(0,3)`, `slice(3)`, `length - 3`, `i = 3`, `length < 3`
- **Dampak:** Jika preset produce AoA dengan 2 atau 4 header rows = semua consumer break
- **Fix:** Export `HEADER_ROW_COUNT` dari builder, atau carry as metadata `{ aoa, headerRowCount: 3 }`
- **Status:** [ ] Belum di-fix

#### C2: metaCount ternary 1/3/5
- **File:** `ui/dashboard.tsx:1459,1465,1471,1481`
- **Code:** `const metaCount = hideRpMeta && hideLhpMeta ? 1 : hideRpMeta || hideLhpMeta ? 3 : 5`
- **Dampak:** Tambah/hapus meta column = summary calculation salah
- **Fix:** Compute `PVA_COL.DATA_START - hideCols.size`
- **Status:** [ ] Belum di-fix

#### C3: % column assumes c-2=Plan, c-1=Actual
- **File:** `ui/dashboard.tsx:1483-1486`
- **Code:**
  ```typescript
  if (lbl === '%') {
    const totalPlan = sums[c - 2] ?? 0
    const totalActual = sums[c - 1] ?? 0
  ```
- **Dampak:** Ubah sub-column layout (misal tambah "Variance" column) = persentase salah
- **Fix:** Track sub-column structure dari header descriptors, bukan relative offset
- **Status:** [ ] Belum di-fix

---

### Group D — Hardcoded Business Rules (4 issues)

#### D1: ALLOWED_LINES = {9,17-24} duplicated
- **File:** `model/presets/rp-wafer-filter.ts:23`, `model/presets/lhp-input-fg-extractor.ts:6`
- **Code:**
  ```typescript
  const RP_WAFER_ALLOWED_LINES = new Set([9, 17, 18, 19, 20, 21, 22, 23, 24])
  const DEFAULT_ALLOWED_LINES = new Set([9, 17, 18, 19, 20, 21, 22, 23, 24])
  ```
- **Also in UI:** `ui/dashboard.tsx:717` — hardcoded display text "LINE09, LINE17..."
- **Dampak:** Tambah LINE 25 atau hapus LINE 9 = butuh deploy ulang. Data silently dibuang.
- **Fix:** Extract ke shared config, buat configurable per project di Firestore/UI
- **Status:** [ ] Belum di-fix

#### D2: PERIOD_ONLY_LABELS = Set(['P1','P2','P3','P4']) — misses P5
- **File:** `data/plan-vs-actual-builder.ts:169`
- **Also in UI:** `ui/dashboard.tsx:1931` — `tgl === 'P1' || tgl === 'P2' || ...`
- **Code:** `const PERIOD_ONLY_LABELS = new Set(['P1', 'P2', 'P3', 'P4'])`
- **Dampak:** P5 ditreat sebagai daily column (2 sub-cols bukan 3), break interleaving, % hilang
- **Fix:** Pakai regex `/^P\d+$/` atau dynamic `new Set(Array.from({length: MAX_PERIODS}, (_, i) => 'P'+(i+1)))`
- **Status:** [ ] Belum di-fix

#### D3: Blanket +1 day shift via milliseconds (DST unsafe)
- **File:** `model/presets/rp-wafer-utils.ts:17-34`
- **Code:** `new Date(cell.v.getTime() + 24 * 60 * 60 * 1000)`
- **Dampak:** DST boundary = shift salah (23 atau 25 jam). Month boundary Jan 31 -> Feb 1 = bulan salah.
- **Fix:** Prefer `dayFromDisplay` logic, detect 1900 vs 1904 date system, document the xlsx bug
- **Status:** [ ] Belum di-fix

#### D4: ItemMapping data model rigid 2 source (RP + LHP only)
- **File:** `data/item-mapping-firestore.ts:15-34`
- **Code:**
  ```typescript
  interface ItemMapping {
    rpItemNo: string; rpItemName: string; rpLines: string[]
    lhpItemNo: string; lhpItemName: string; lhpLines: string[]
  }
  ```
- **Dampak:** Tidak bisa tambah data source baru (BP, EEPE) tanpa schema migration + code changes di 4+ files
- **Fix:** Generalize ke source-agnostic structure atau array of `MappingEntry[]`
- **Status:** [ ] Belum di-fix

---

### Group E — Firebase Data Integrity (5 issues)

#### E1: JSON.parse tanpa try-catch (3 files, dalam onSnapshot)
- **Files:**
  - `data/production-items-firestore.ts:143`
  - `data/lhp-input-fg-firestore.ts:107`
  - `data/rp-wafer-firestore.ts:129`
- **Code:** `const parsed = typeof raw === "string" ? JSON.parse(raw) : raw`
- **Dampak:** 1 corrupted Firestore document = onSnapshot listener crash, UI stale forever, no error shown
- **Fix:** Wrap in try-catch, create shared `safeJsonParse()` utility
- **Status:** [ ] Belum di-fix

#### E2: Missing onError callback di subscribeItemMappings
- **File:** `data/item-mapping-firestore.ts:77-82`
- **Code:** `return onSnapshot(q, (snap) => { ... })` — no error handler
- **Contrast:** `production-items-firestore.ts:217`, `lhp-input-fg-firestore.ts:190`, `rp-wafer-firestore.ts:212` all pass `(error) => onError?.(error)`
- **Dampak:** Permission error atau network failure = loading spinner forever, no error message
- **Fix:** Add `onError` parameter, pass to `onSnapshot` 3rd argument
- **Status:** [ ] Belum di-fix

#### E3: No try-catch di addItemMapping / deleteItemMapping
- **File:** `data/item-mapping-firestore.ts:53-70`
- **Code:** `await addDoc(...)` / `await deleteDoc(...)` — raw exception propagation
- **Contrast:** Semua file Firestore lain pakai try-catch + `{ error: string | null }` pattern
- **Dampak:** Firestore error = unhandled exception crash app
- **Fix:** Adopt `{ data, error }` pattern konsisten dengan file lain
- **Status:** [ ] Belum di-fix

#### E4: Unsafe `as ItemMappingFirestore` cast tanpa runtime validation
- **File:** `data/item-mapping-firestore.ts:79, 89`
- **Code:** `d.data() as ItemMappingFirestore`
- **Contrast:** `production-items-firestore.ts` pakai proper `isRecord()` + type guards
- **Dampak:** Corrupted/old-schema document = silent wrong data, potential runtime crash
- **Fix:** Add `parseItemMappingDocument()` dengan field-by-field validation
- **Status:** [ ] Belum di-fix

#### E5: Silent empty return on insufficient rows
- **File:** `data/plan-vs-actual-builder.ts:30`
- **Code:** `if (rpAoa.length < 3 || lhpAoa.length < 3) return []`
- **Dampak:** Caller tidak bisa bedakan "no data" vs "data rejected". Legitimate 2-row data = empty output.
- **Fix:** Return discriminated result `{ rows: [], error: "Insufficient header rows" }`
- **Status:** [ ] Belum di-fix

---

### Group F — Duplicated Code (6 issues)

#### F1: mapDayCode() triplicated
- **Files:**
  - `model/presets/rp-wafer-utils.ts:54-58`
  - `model/presets/lhp-input-fg-extractor.ts:622-626`
  - `model/presets/bp-rekap-bs-preset.ts:853-857`
- **Code:** `const codes = ["MG", "SN", "SL", "RB", "KM", "JM", "SB"]`
- **Fix:** Extract ke shared utility
- **Status:** [ ] Belum di-fix

#### F2: readString() quadruplicated
- **Files:**
  - `model/presets/rp-wafer-utils.ts:251-257`
  - `model/presets/lhp-input-fg-preset.ts:24-29`
  - `model/presets/bp-rekap-bs-preset.ts:859-866`
  - `model/presets/eepe-preset.ts:163-169`
- **Fix:** Export dari single shared module
- **Status:** [ ] Belum di-fix

#### F3: parseMonthKey() duplicated + INCONSISTENT behavior
- **Files:**
  - `model/presets/lhp-input-fg-extractor.ts:598-620` — fallback ke current date (DANGEROUS)
  - `model/presets/bp-rekap-bs-preset.ts:830-851` — fallback ke current date (DANGEROUS)
  - `model/presets/rp-wafer-utils.ts:284-303` — returns null (CORRECT)
- **Fix:** Unify, adopt null-return pattern, never silent fallback to current date
- **Status:** [ ] Belum di-fix

#### F4: ensureMaxFivePeriods() triplicated
- **Files:**
  - `model/presets/rp-wafer-preset.ts:416-425`
  - `model/presets/lhp-input-fg-extractor.ts:412-421`
  - `model/presets/bp-rekap-bs-preset.ts:597-605`
- **Fix:** Extract ke shared `ensureMaxPeriods(groups, maxPeriods)` function
- **Status:** [ ] Belum di-fix

#### F5: normalizeWeeklyOptions() triplicated
- **Files:**
  - `model/presets/rp-wafer-preset.ts:427-449`
  - `model/presets/lhp-input-fg-extractor.ts:450-470`
  - `model/presets/bp-rekap-bs-preset.ts:632-652`
- **Fix:** Extract ke shared utility dengan generic WeeklyOptions interface
- **Status:** [ ] Belum di-fix

#### F6: findSheetName() duplicated (+ LHP tidak pakai)
- **Files:**
  - `model/presets/bp-rekap-bs-preset.ts:868-871`
  - `model/presets/eepe-preset.ts:171-174`
  - `model/presets/lhp-input-fg-preset.ts` — TIDAK pakai (pakai direct key lookup, BUG)
- **Fix:** Extract ke shared, apply ke LHP juga (fixes A2)
- **Status:** [ ] Belum di-fix

---

## MODERATE ISSUES (30)

### M1: .xlsx only file restriction
- **File:** `ui/dashboard.tsx:359-360, 641`
- **Code:** `file.name.toLowerCase().endsWith(".xlsx")` dan `accept=".xlsx"`
- **Fix:** Expand ke `.xls,.xlsx,.xlsm,.xlsb,.csv` (library support semua)
- **Status:** [ ] Belum di-fix

### M2: Default custom end days "8,15,22" repeated 7x
- **File:** `ui/dashboard.tsx:202,206,210,296,343,504,506`
- **Fix:** Extract ke constant `DEFAULT_CUSTOM_END_DAYS = "8,15,22"`, reference everywhere
- **Status:** [ ] Belum di-fix

### M3: Max 5 periods hard limit with silent merge
- **Files:** `rp-wafer-preset.ts:416`, `lhp-extractor.ts:412`, `bp-preset.ts:597`
- **Fix:** Make configurable, or at minimum support P5 properly throughout pipeline
- **Status:** [ ] Belum di-fix

### M4: Hardcoded "REKAP_BS" / "Bulanan" sheet names
- **File:** `model/presets/bp-rekap-bs-preset.ts:9-11`
- **Fix:** Use fuzzy/normalized matching, shorter keyword substring
- **Status:** [ ] Belum di-fix

### M5: Hardcoded "PERIODICALLY" / "PERSHIFT" sheet names
- **File:** `model/presets/eepe-preset.ts:18-20`
- **Fix:** Use structural content detection as primary, sheet names as hints
- **Status:** [ ] Belum di-fix

### M6: Fixed cell "A1" for RP Wafer detection
- **File:** `model/presets/rp-wafer-preset.ts:56-57`
- **Code:** `readString(worksheet, "A1").includes("RENCANA PRODUKSI HARIAN")`
- **Fix:** Scan first ~10 rows
- **Status:** [ ] Belum di-fix

### M7: Fixed columns 0,1 + 40-row limit for EEPE detection
- **File:** `model/presets/eepe-preset.ts:122-129`
- **Fix:** Scan wider column range (0-4), name the 40-row constant
- **Status:** [ ] Belum di-fix

### M8: "TOTAL" and "P1" exact string matching in findTotalCol()
- **File:** `model/presets/bp-rekap-bs-preset.ts:776-789`
- **Fix:** Accept synonyms: `["TOTAL", "JUMLAH", "SUM", "TTL"]`, regex for P-stop
- **Status:** [ ] Belum di-fix

### M9: PAKAI/BS/PERSENTASE regex patterns hardcoded
- **File:** `model/presets/bp-rekap-bs-preset.ts:660-691`
- **Fix:** Make prefix-to-kind mapping configurable
- **Status:** [ ] Belum di-fix

### M10: Max 4 custom end days silently truncated
- **Files:** `rp-wafer-preset.ts:446`, `lhp-extractor.ts:468`, `bp-preset.ts:650`, `dashboard.tsx:2982`
- **Code:** `normalizedDays.slice(0, 4)`
- **Fix:** Derive from MAX_WEEKLY_PERIODS - 1, show warning on truncation
- **Status:** [ ] Belum di-fix

### M11: Marker search limited to first 8 columns (6 occurrences)
- **Files:** `rp-wafer-preset.ts:309`, `rp-wafer-filter.ts:39,46`, `rp-wafer-utils.ts:107,121,135`, `dashboard.tsx:3088`
- **Fix:** Extract `MARKER_SCAN_COL_LIMIT = 8`, consider increasing
- **Status:** [ ] Belum di-fix

### M12: Indonesian-only month name parsing
- **File:** `ui/dashboard.tsx:2927-2958`
- **Fix:** Add English month patterns, numeric patterns (YYYY-MM, MM-YYYY)
- **Status:** [ ] Belum di-fix

### M13: English-only month abbreviations in LHP date parser
- **File:** `model/presets/lhp-input-fg-extractor.ts:501-533`
- **Fix:** Add Indonesian abbreviations: PEB, AGU, OKT, NOP, DES
- **Status:** [ ] Belum di-fix

### M14: "GRAND"/"TOTAL" exact match for row/col detection and styling
- **File:** `ui/dashboard.tsx:3098-3122, 1640-1641, 1666, 1931`
- **Fix:** Use `includes()` or regex matching
- **Status:** [ ] Belum di-fix

### M15: Row offset row+1, row+2 fixed for BP block structure
- **File:** `model/presets/bp-rekap-bs-preset.ts:504-507`
- **Code:** `lineLabel = readCellDisplay(worksheet, row + 1, LABEL_COL); dataStartRow = row + 2`
- **Fix:** Scan forward for LINE pattern instead of fixed offsets
- **Status:** [ ] Belum di-fix

### M16: Zero values silently nullified (business logic in data layer)
- **File:** `model/presets/bp-rekap-bs-preset.ts:466-474`
- **Fix:** Make `suppressZeroValues` configurable in preset options
- **Status:** [ ] Belum di-fix

### M17: No RP_WAFER_ALLOWED_LINES override path
- **File:** `model/presets/rp-wafer-filter.ts:396-423`
- **Fix:** Accept `allowedLines` parameter in RpWaferWeeklyOptions
- **Status:** [ ] Belum di-fix

### M18: Unsafe presetId casts in 3 files
- **Files:** `data/production-items-firestore.ts:134`, `data/lhp-input-fg-firestore.ts:94`, `data/rp-wafer-firestore.ts:114`
- **Code:** `raw.presetId as MonthlyPlanPresetId` — no runtime validation
- **Fix:** Validate against VALID_PRESET_IDS set
- **Status:** [ ] Belum di-fix

### M19: createdAt stored as locale-formatted string (not Firestore Timestamp)
- **File:** `data/item-mapping-firestore.ts:59`
- **Code:** `createdAt: formatDateJakarta(new Date())`
- **Fix:** Use `serverTimestamp()`, format for display at UI layer only
- **Status:** [ ] Belum di-fix

### M20: Silent error swallowing in get functions
- **Files:** `data/lhp-input-fg-firestore.ts:203-205`, `data/rp-wafer-firestore.ts:225-227`
- **Code:** `catch { return null }` — indistinguishable from "no document"
- **Fix:** Return discriminated result type `{ data, error }`
- **Status:** [ ] Belum di-fix

### M21: Hardcoded Jakarta timezone in date serialization
- **File:** `data/rp-wafer-firestore.ts:82`
- **Code:** `if (cell instanceof Date) return formatDateJakarta(cell)`
- **Fix:** Store as ISO 8601, format for display at UI layer
- **Status:** [ ] Belum di-fix

### M22: No update/edit operation for item mappings (only add/delete)
- **File:** `data/item-mapping-firestore.ts:53-70`
- **Fix:** Add `updateItemMapping()`, bulk operations, edit mode in UI
- **Status:** [ ] Belum di-fix

### M23: handleSync hardwired to 2 data sources
- **File:** `ui/dashboard.tsx:1993-2037`
- **Fix:** Create registry of syncable sources, loop instead of duplicate blocks
- **Status:** [ ] Belum di-fix

### M24: Hardcoded table column headers in mapping/item tables
- **File:** `ui/dashboard.tsx:2388-2398, 2631-2638`
- **Fix:** Define as data array `{ key, label, render }[]`, map to render
- **Status:** [ ] Belum di-fix

### M25: Sentinel values duplicated without shared constants
- **Files:** Multiple (3 files, 12+ locations)
- **Values:** `'—'` (6x), `'(Tanpa pasangan)'` (6x), `'zzz'` (6x across 3 files)
- **Fix:** Extract to shared constants file
- **Status:** [ ] Belum di-fix

### M26: Implicit preset detection order
- **File:** `model/presets/preset-registry.ts:79-96`
- **Fix:** Each detector return confidence score, pick highest. Document priority order.
- **Status:** [ ] Belum di-fix

### M27: 2-digit year assumption 2000 + yearRaw
- **File:** `model/presets/lhp-input-fg-extractor.ts:531`
- **Fix:** Use windowing approach (0-49 -> 2000-2049, 50-99 -> 1950-1999)
- **Status:** [ ] Belum di-fix

### M28: Unsafe type cast in LHP save function
- **File:** `data/lhp-input-fg-firestore.ts:142`
- **Code:** `payload.aoa as unknown[][]`
- **Fix:** Fix `serializeAoa` signature to accept proper type
- **Status:** [ ] Belum di-fix

### M29: colIndex<5 / c>=5 ignores hide state (Excel export + UI styling)
- **File:** `ui/dashboard.tsx:1662,1671,1928`
- **Fix:** Use computed `metaCount` instead of literal 5
- **Status:** [ ] Belum di-fix

### M30: Inconsistent error handling across data layer
- **Pattern:**
  - `production-items-firestore.ts` — try-catch + `{error}` + onError callback
  - `item-mapping-firestore.ts` — raw exception propagation, NO error callback
  - `lhp-input-fg-firestore.ts` / `rp-wafer-firestore.ts` — silent swallow to null
- **Fix:** Standardize on `{ data, error }` pattern + always accept `onError` for subscriptions
- **Status:** [ ] Belum di-fix

---

## LOW ISSUES (18)

### L1: Magic fallback 40 columns
- **File:** `data/plan-vs-actual-builder.ts:33`
- **Code:** `(rpAoa[0]?.length ?? 40) - 3`
- **Fix:** Return early if `rpAoa[0]` missing
- **Status:** [ ] Belum di-fix

### L2: Month options limited to single year
- **File:** `ui/dashboard.tsx:2965-2972`
- **Fix:** Generate options spanning adjacent years
- **Status:** [ ] Belum di-fix

### L3: Limited empty tokens set
- **File:** `model/xlsx-preview-sanitizer.ts:3`
- **Code:** `new Set(["", "-", "KOSONG"])`
- **Fix:** Expand or make configurable
- **Status:** [ ] Belum di-fix

### L4: Probe columns limited to first 10
- **File:** `model/xlsx-preview-sanitizer.ts:317`
- **Fix:** Make configurable via SanitizerOptions
- **Status:** [ ] Belum di-fix

### L5: Hardcoded export filenames without project/month context
- **File:** `ui/dashboard.tsx:1602, 1709-1710`
- **Code:** `"plan-vs-actual.csv"`, `"plan-vs-actual.xlsx"`
- **Fix:** Include project name and monthKey
- **Status:** [ ] Belum di-fix

### L6: Badge count -4 ignores subtotal rows
- **File:** `ui/dashboard.tsx:1790`
- **Fix:** Count actual data rows before subtotals, or subtract known subtotal count
- **Status:** [ ] Belum di-fix

### L7: Row styling uses magic indices 0,1,2
- **File:** `ui/dashboard.tsx:1651-1654, 1920-1921`
- **Fix:** Use HEADER_ROW_COUNT constant
- **Status:** [ ] Belum di-fix

### L8: Subtotal detection by string prefix "TOTAL"
- **File:** `ui/dashboard.tsx:1640-1641`
- **Fix:** Use sentinel value or metadata array for row types
- **Status:** [ ] Belum di-fix

### L9: Sort rank magic numbers 0/1/2
- **File:** `data/plan-vs-actual-builder.ts:46-48`
- **Fix:** `const RANK = { MATCHED: 0, RP_ONLY: 1, LHP_ONLY: 2 } as const`
- **Status:** [ ] Belum di-fix

### L10: Percent >=100 hardcoded as "bad" (red)
- **File:** `ui/dashboard.tsx:1678-1684, 1942-1943`
- **Fix:** Make threshold and color semantics configurable per project
- **Status:** [ ] Belum di-fix

### L11: outCol = 3 magic number
- **Files:** `model/presets/bp-rekap-bs-preset.ts:609`, `model/presets/lhp-input-fg-extractor.ts:425`
- **Fix:** Derive from `metaHeaders.length`
- **Status:** [ ] Belum di-fix

### L12: 1e-9 epsilon threshold repeated 7+ times
- **Files:** Multiple preset files
- **Fix:** Define `NUMERIC_EPSILON = 1e-9`
- **Status:** [ ] Belum di-fix

### L13: EEPE 40-row scan depth unnamed
- **File:** `model/presets/eepe-preset.ts:122`
- **Fix:** Name constant `EEPE_HEADER_SCAN_DEPTH = 40`
- **Status:** [ ] Belum di-fix

### L14: 5000 yield interval unnamed + window.setTimeout browser-only
- **File:** `model/presets/lhp-input-fg-extractor.ts:71, 592-596`
- **Fix:** Name constant, use `globalThis.setTimeout`
- **Status:** [ ] Belum di-fix

### L15: Indonesian error messages (inconsistent language)
- **Files:** `model/presets/eepe-preset.ts:101`, `data/lhp-input-fg-firestore.ts:169,214`, `data/rp-wafer-firestore.ts:191,236`
- **Fix:** Use English or i18n keys
- **Status:** [ ] Belum di-fix

### L16: Hardcoded Firestore collection/document paths (4 files)
- **Files:** All 4 firestore files
- **Fix:** Centralize collection names in shared config
- **Status:** [ ] Belum di-fix

### L17: colCount assumes uniform row width
- **Files:** `data/lhp-input-fg-firestore.ts:156`, `data/rp-wafer-firestore.ts:178`
- **Fix:** Compute from `Math.max(...rows.map(r => r.length))`
- **Status:** [ ] Belum di-fix

### L18: Hardcoded percentage format to integer%
- **File:** `data/plan-vs-actual-builder.ts:385`
- **Code:** `${Math.round((a / p) * 100)}%`
- **Fix:** Return raw number, format at display layer
- **Status:** [ ] Belum di-fix

---

## RECOMMENDED FIX PRIORITY (Top 10)

| # | Fix | Resolves | Impact |
|---|-----|----------|--------|
| 1 | Extract shared constants: `HEADER_ROW_COUNT`, `SRC_COL`, `PVA_COL` + metadata from builder | C1,C2,C3,B3,B4,B5 | 18+ hardcoded `3` and column indices across 3 files |
| 2 | Extract 10+ shared utilities to `preset-shared-utils.ts` | F1-F6, A2 partial | 15+ duplicated functions eliminated |
| 3 | Fix `PERIOD_ONLY_LABELS` to regex `/^P\d+$/` | D2 | P5 data corruption prevented |
| 4 | Remove `"rp feb 26 revisi"` + case-insensitive sheet lookup for LHP | A1, A2 | File detection works any month/revision |
| 5 | Add try-catch to all 3 `JSON.parse` calls | E1 | onSnapshot listener crash prevention |
| 6 | Add error callback to `subscribeItemMappings` + try-catch CRUD | E2, E3 | Silent subscription death prevention |
| 7 | Dynamic column discovery for LHP (scan header row) | A3, B1 | Template layout changes won't break |
| 8 | Extract `ALLOWED_LINES` to shared config | D1 | No code change for new lines |
| 9 | Fix date shift to UTC-safe arithmetic | D3 | Month-boundary dates correct |
| 10 | Fix `colIndex<5` / `c>=5` to use computed `metaCount` | B5, M29 | Hide toggle styling correct |

---

## CROSS-CUTTING CONCERNS

### Inconsistent Patterns Across Files
1. **Sheet lookup**: LHP = direct key (BUGGY), RP = custom picker + regex, BP/EEPE = `findSheetName()` case-insensitive
2. **parseMonthKey**: RP returns null (correct), LHP/BP silently fallback to current date (dangerous)
3. **Error handling**: production-items = proper, item-mapping = raw exceptions, lhp/rp = silent null
4. **Type validation**: production-items = isRecord() guards, item-mapping = unsafe `as` cast

### Architecture Debt
1. **dashboard.tsx** = 3184 lines, monolithic, handles all 4 tabs
2. **No column layout metadata** passed between preset -> builder -> UI (all hardcode positions)
3. **No validation at layer boundaries** (presets produce AoA, consumers parse by position)
4. **Silent failures everywhere** — detection returns false, extraction returns [], no logging
