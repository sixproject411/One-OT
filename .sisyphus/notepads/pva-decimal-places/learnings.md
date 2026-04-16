# PVA Decimal Places — Learnings

## dashboard-utils.ts changes (T2)

### Call chain for decimal threading
`computeAutoFitColumnWidths` → `getDisplayValue` → `formatPreviewDisplayValue` → `formatPercentDisplay` / `formatDisplayCellValue`

All five functions needed updates:
- `formatPercentDisplay(value, decimalPlaces = 2)` — was hardcoded `toFixed(2)`
- `formatDisplayCellValue(value, dateDisplayMode, decimalPlaces = 2)` — was hardcoded `minimumFractionDigits: 2, maximumFractionDigits: 2`
- `formatPreviewDisplayValue(..., decimalPlaces = 2, percentDecimalPlaces = 2)` — threads to both formatters; percent paths use `percentDecimalPlaces`, numeric fallback uses `decimalPlaces`
- `getDisplayValue(..., decimalPlaces = 2, percentDecimalPlaces = 2)` — threads to `formatPreviewDisplayValue`
- `computeAutoFitColumnWidths(..., decimalPlaces = 2, percentDecimalPlaces = 2)` — threads to `getDisplayValue`

### Key insight: two separate decimal params
Percent formatting uses `percentDecimalPlaces`; numeric cell values use `decimalPlaces`. Both default to 2 for backward compatibility.

### Scope discipline
CSV functions (`buildSanitizedCsv`, `formatCsvCellValue`, etc.) were intentionally NOT touched — per plan, CSV export is out of scope for this feature.

---

## VirtualizedGrid component update (T3)

### What was done
- Added optional `decimalPlaces?: number` and `percentDecimalPlaces?: number` props to VirtualizedGrid component
- Threaded these props through both `getDisplayValue()` calls in the render paths

### Key findings
- `getDisplayValue` in `dashboard-utils.ts` already accepted `decimalPlaces` and `percentDecimalPlaces` parameters (verified by reading the function)
- Two render paths use `getDisplayValue`:
  1. `wrapCellContent = true` branch (line ~422)
  2. `wrapCellContent = false` branch (line ~504)

### Pattern
- Props are passed as optional to maintain backward compatibility
- When omitted, defaults of 2 apply via the utility function

---

## Config firestore data layer update (T4 — plan-vs-actual-table-config-firestore.ts)

### What was done
- Added `decimalPlaces: number` and `percentDecimalPlaces: number` to `PlanVsActualTableConfig` interface
- Added both with default `2` in `DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG`
- Added `parseDecimalPlaces(raw: unknown, fallback: number): number` helper that:
  - Returns `fallback` when value is not a finite number
  - Truncates to integer
  - Clamps to range 0–6 (safe for Excel-like formatting)
- Wired both fields into `parseConfig` using the helper and the default constant

### Key findings
- Parser pattern mirrors existing helpers (e.g., `parseCutoffDay`) — same structure: check type/finitude, truncate, range clamp, fallback
- `parseDecimalPlaces` is generic (`fallback` param) so it can be reused for both fields with different fallbacks if needed later
- No changes to `savePlanVsActualTableConfig` or `subscribePlanVsActualTableConfig` signatures — config object is just richer
- When Firestore docs lack these fields (old docs), parser falls back to `2` cleanly — full backward compatibility
- The 0–6 clamp range covers the practical Excel decimal range (0 = integer, 6 = maximum precision in Excel)

### Verification performed
- LSP diagnostics: zero errors
- File diff is minimal: 2 interface fields + 2 default values + 1 parser helper + 2 parseConfig entries

---

## Tab wiring (T5 — plan-vs-actual-tab.tsx)

### What was done
1. Added `decimalPlaces` and `percentDecimalPlaces` state near table config state (default 2 each)
2. Added both fields to `persistedTableConfig` useMemo object and its dependency array
3. Added `setDecimalPlaces(nextConfig.decimalPlaces)` and `setPercentDecimalPlaces(nextConfig.percentDecimalPlaces)` to the subscribe `onData` callback
4. Added the same defaults from `DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG` to the subscribe error/fallback callback
5. Passed `decimalPlaces` and `percentDecimalPlaces` as props to all three `VirtualizedGrid` instances:
   - Main PvA grid
   - PvA Cluster grid
   - PvA Gramasi grid

### Key findings
- Config layer already had the fields, dashboard-utils and VirtualizedGrid already accepted the props — only the tab component needed wiring
- No changes needed to export function, toolbar, or CSV paths at this stage
- The `onError` fallback path also needs the setters with defaults so hard-reset also applies correct decimal values
- All three grids share the same `decimalPlaces`/`percentDecimalPlaces` — they are global table config, not per-section

---

## Excel export + toolbar decimal controls (T5 part 2 + T6 — plan-vs-actual-tab.tsx)

### What was done
1. Updated `exportPvaExcelFile` signature to accept `decimalPlaces: number` and `percentDecimalPlaces: number`
2. Replaced hardcoded `numFmt` on line 472 with dynamic logic:
   - Numeric (non-percent): `[$-en-US]#,##0` when 0 decimals, else `[$-en-US]#,##0.${"0".repeat(dp)}`
   - Percent (`% Awal` / `% Update`): `[$-en-US]0%` when 0 decimals, else `[$-en-US]0.${"0".repeat(dp)}%`
3. Updated all 3 Excel export handlers (`handleExportExcel`, `handleExportClusterExcel`, `handleExportGramasiExcel`) to pass `decimalPlaces` and `percentDecimalPlaces` from component state
4. Added decimal controls to all three toolbar sections:
   - Main PvA toolbar: after cutoff-day section
   - Cluster toolbar: after cluster cutoff-day section
   - Gramasi toolbar: after gramasi cutoff-day section
5. Each toolbar control group has two Select dropdowns (0–6) for "Decimal" (angka) and "% Decimal" (persentase), using `Math.max(0, Math.min(6, parseInt(v, 10)))` to clamp on change

### Key findings
- The `numFmt` pattern `"0".repeat(dp)` generates the correct Excel format string for any dp 0–6
- Decimal controls are added as bordered box groups matching the existing `cutoff-day` pattern for visual consistency
- Controls use the same `decimalPlaces`/`percentDecimalPlaces` state that all three grids and all three export handlers already reference — wiring is unified
- No changes to CSV export functions (they use raw values, not formatted display)
- `exportPvaExcelFile` runs entirely client-side (no React render path) — no performance concern from the added params

### Verification performed
- LSP diagnostics: zero errors
- All 3 export handlers verified to pass both decimal params
- All 3 toolbar sections confirmed to have the new control groups

