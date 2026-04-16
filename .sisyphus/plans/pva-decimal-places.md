# PVA Decimal Places Feature Implementation

## TL;DR

Add decimal places input controls (like Excel's increase/decrease decimal) to PVA tab — separate inputs for numeric values and percentage values. Affects UI preview and Excel export only. Stored values in Firestore remain unchanged.

**Deliverables**:
- 2 decimal place inputs in toolbar (numeric + percentage)
- Dynamic formatting in UI preview (VirtualizedGrid)
- Dynamic formatting in Excel export
- Persisted per-project per-month via existing `PlanVsActualTableConfig`

**Estimated Effort**: Short
**Parallel Execution**: YES — 2 waves
**Critical Path**: Config → Tab (state/wiring)

---

## Context

### Original Request
Add "Increase/Decrease Decimal" like Excel feature to PVA tab with:
- 2 sections: decimal untuk angka (RP Awal/Update/LHP) dan decimal untuk persentase
- Like Excel: stored value unchanged, only display/export affected
- Apply to: UI Preview + Excel export only (NOT CSV)

### Research Findings
- Excel Increase/Decrease Decimal only changes FORMAT, never stored value (confirmed via librarian)
- `formatPercentDisplay()` in dashboard-utils.ts hardcodes `toFixed(2)`
- `formatDisplayCellValue()` uses `Intl.NumberFormat` with hardcoded `minimumFractionDigits: 2, maximumFractionDigits: 2`
- Excel export `numFmt` hardcoded as `"[$-en-US]0.00%"` and `"[$-en-US]#,##0.00"`
- Existing config: `PlanVsActualTableConfig` in Firestore — ideal place to persist decimal settings

---

## Work Objectives

### Core Objective
Allow users to control how many decimal places are shown in PVA numeric/percentage cells — for UI preview and Excel export — without changing the underlying stored values.

### Concrete Deliverables
- Toolbar inputs for decimal places (numeric + percentage)
- Dynamic number formatting in VirtualizedGrid
- Dynamic `numFmt` in Excel export
- Config persisted to Firestore

### Must Have
- [ ] Separate decimal inputs for "Angka" and "Persentase"
- [ ] Range: 0-6 decimal places
- [ ] UI Preview reflects new decimal places immediately
- [ ] Excel export uses decimal places for `numFmt`
- [ ] Default: 2 decimals for both (backward compatible)
- [ ] Persisted per project per month

### Must NOT Have
- [ ] CSV export modified (out of scope)
- [ ] Values in Firestore changed
- [ ] `mergedAoa` calculations changed
- [ ] Test coverage (user explicitly excluded testing)

---

## Verification Strategy

- **Lint**: `pnpm lint` on modified files
- **Typecheck**: `npx tsc --noEmit`
- **No UI testing** (per user request)
- **No Playwright/browser testing**

---

## Execution Strategy

### Parallel Waves

```
Wave 1 (Foundation — config + formatting):
├── T1: Add decimalPlaces fields to PlanVsActualTableConfig (config layer)
├── T2: Update dashboard-utils.ts formatting functions (accept decimal params)
└── T3: Update virtualized-grid.tsx (add props, pass through)

Wave 2 (Wiring — tab component + export):
├── T4: Add state, persist config, wire to VirtualizedGrid instances (3 grids)
├── T5: Update Excel export numFmt to use dynamic decimal places
└── T6: Add toolbar UI inputs for decimal place controls

Final:
└── T7: Run pnpm lint + npx tsc --noEmit
```

---

## TODOs

---

- [ ] 1. **Add decimal places fields to PlanVsActualTableConfig**

  **What to do**:
  - Add `decimalPlaces: number` and `percentDecimalPlaces: number` to `PlanVsActualTableConfig` interface in `features/production-flow/data/plan-vs-actual-table-config-firestore.ts`
  - Add to `DEFAULT_PLAN_VS_ACTUAL_TABLE_CONFIG` with value `2` for both
  - Add parsing/normalization in `parsePlanVsActualTableConfig` if needed
  - Add `decimalPlaces` and `percentDecimalPlaces` to the `config` object shape

  **Must NOT do**:
  - Do not change existing config fields
  - Do not modify save/subscribe function signatures

  **Recommended Agent Profile**:
  - **Category**: `quick`
  - **Reason**: Small config-only changes, isolated file

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with T2, T3)
  - **Blocks**: T4 (tab wiring depends on config fields)
  - **Blocked By**: None (can start immediately)

  **References**:
  - `features/production-flow/data/plan-vs-actual-table-config-firestore.ts` lines 23-39 — `PlanVsActualTableConfig` interface
  - `features/production-flow/data/plan-vs-actual-table-config-firestore.ts` lines 58-74 — default config

  **Acceptance Criteria**:
  - [ ] Interface has `decimalPlaces: number` and `percentDecimalPlaces: number`
  - [ ] Default values set to `2`
  - [ ] `npx tsc --noEmit` passes

  **QA Scenarios**: N/A (config-only, lint + typecheck only)

  **Evidence to Capture**: N/A

  **Commit**: YES
  - Message: `feat(production-flow): add decimalPlaces fields to PlanVsActualTableConfig`
  - Files: `features/production-flow/data/plan-vs-actual-table-config-firestore.ts`

---

- [ ] 2. **Update dashboard-utils.ts formatting functions**

  **What to do**:
  - In `features/production-flow/ui/lib/dashboard-utils.ts`:
    - `formatPercentDisplay(value, decimalPlaces?)` — add optional second param, change `toFixed(2)` to `toFixed(decimalPlaces ?? 2)`
    - `formatDisplayCellValue(value, decimalPlaces?)` — add optional second param, change `minimumFractionDigits: 2, maximumFractionDigits: 2` to use param
    - `getDisplayValue(cell, dateDisplayMode, decimalPlaces?, percentDecimalPlaces?)` — add 2 optional params, pass through to formatter functions
    - `formatPreviewDisplayValue(cell, dateDisplayMode, decimalPlaces?, percentDecimalPlaces?)` — same
    - Update `computeAutoFitColumnWidths` calls to `getDisplayValue` to pass decimal places if available
  - Keep ALL existing behavior when params are not provided (backward compatible)

  **Must NOT do**:
  - Do not change function signatures in a breaking way — params must be optional
  - Do not touch CSV-related functions
  - Do not change `buildSanitizedCsv` or `formatCsvCellValue`

  **Recommended Agent Profile**:
  - **Category**: `quick`
  - **Reason**: Isolated utility file, clear changes, no business logic

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with T1, T3)
  - **Blocks**: T4 (tab wiring passes these params)
  - **Blocked By**: None (can start immediately)

  **References**:
  - `features/production-flow/ui/lib/dashboard-utils.ts` line 714 — `formatPercentDisplay` currently: `return \`${value.toFixed(2)}%\``
  - `features/production-flow/ui/lib/dashboard-utils.ts` line 1247 — `formatDisplayCellValue` uses `Intl.NumberFormat` with hardcoded 2
  - `features/production-flow/ui/lib/dashboard-utils.ts` line 648 — `getDisplayValue` signature
  - `features/production-flow/ui/lib/dashboard-utils.ts` line 674 — `formatPreviewDisplayValue` signature

  **Acceptance Criteria**:
  - [ ] `formatPercentDisplay` accepts optional `decimalPlaces` param, defaults to 2
  - [ ] `formatDisplayCellValue` accepts optional `decimalPlaces` param, defaults to 2
  - [ ] `getDisplayValue` accepts 2 new optional params and passes through
  - [ ] `formatPreviewDisplayValue` accepts 2 new optional params and passes through
  - [ ] `npx tsc --noEmit` passes

  **QA Scenarios**: N/A (utility-only, lint + typecheck only)

  **Evidence to Capture**: N/A

  **Commit**: YES
  - Message: `feat(production-flow): add optional decimal params to formatting functions`
  - Files: `features/production-flow/ui/lib/dashboard-utils.ts`

---

- [ ] 3. **Update VirtualizedGrid to accept and pass decimal props**

  **What to do**:
  - In `features/production-flow/ui/components/virtualized-grid.tsx`:
    - Add `decimalPlaces?: number` and `percentDecimalPlaces?: number` props to `VirtualizedGridProps` interface
    - At lines 418 and 498 (where `getDisplayValue` is called): pass the decimal props
    - The `getDisplayValue` calls are: `getDisplayValue(cell, dateDisplayMode, decimalPlaces, percentDecimalPlaces)`
  - Do NOT change any rendering logic — only pass props through

  **Must NOT do**:
  - Do not change how cells are rendered or styled
  - Do not add new rendering paths
  - Do not modify column width calculation logic

  **Recommended Agent Profile**:
  - **Category**: `quick`
  - **Reason**: Simple prop passing, isolated component

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with T1, T2)
  - **Blocks**: T4 (tab passes these props)
  - **Blocked By**: None (can start immediately)

  **References**:
  - `features/production-flow/ui/components/virtualized-grid.tsx` lines 418, 498 — `getDisplayValue` calls
  - `features/production-flow/ui/components/virtualized-grid.tsx` — `VirtualizedGridProps` interface (find it in the file)

  **Acceptance Criteria**:
  - [ ] `VirtualizedGridProps` has `decimalPlaces?: number` and `percentDecimalPlaces?: number`
  - [ ] Both `getDisplayValue` calls pass the new params
  - [ ] `npx tsc --noEmit` passes

  **QA Scenarios**: N/A (component prop-only, lint + typecheck only)

  **Evidence to Capture**: N/A

  **Commit**: YES
  - Message: `feat(production-flow): add decimal place props to VirtualizedGrid`
  - Files: `features/production-flow/ui/components/virtualized-grid.tsx`

---

- [ ] 4. **Wire decimal places in plan-vs-actual-tab.tsx (state, config, VirtualizedGrid)**

  **What to do**:
  - In `features/production-flow/ui/components/plan-vs-actual-tab.tsx`:
    - Add state: `const [decimalPlaces, setDecimalPlaces] = useState(2)` and `const [percentDecimalPlaces, setPercentDecimalPlaces] = useState(2)` (around line 601, near other table config state)
    - Add `decimalPlaces` and `percentDecimalPlaces` to `persistedTableConfig` handling (around lines 688-720) — include in the config object and signature comparison
    - Add `decimalPlaces` and `percentDecimalPlaces` to config subscription handler (around lines 815-875) — restore from Firestore config
    - Pass to all 3 VirtualizedGrid instances:
      - Main PVA grid (around line 1960-1972): add `decimalPlaces={decimalPlaces} percentDecimalPlaces={percentDecimalPlaces}`
      - PvA Cluster grid (around line 2296-2308): same props
      - PvA per Gramasi grid (around line 2541-2553): same props
    - Default from config should be used if available, otherwise fall back to 2

  **Must NOT do**:
  - Do not add new debounce logic — reuse existing autosave pattern for decimal changes
  - Do not modify the data calculation logic
  - Do not touch CSV export

  **Recommended Agent Profile**:
  - **Category**: `quick`
  - **Reason**: Wiring existing state to existing components, predictable changes

  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Parallel Group**: Wave 2 (with T5, T6)
  - **Blocks**: None (final wiring)
  - **Blocked By**: T1 (config fields needed), T2 (formatting functions), T3 (grid props needed)

  **References**:
  - `features/production-flow/ui/components/plan-vs-actual-tab.tsx` around line 601 — existing useState hooks for table config
  - `features/production-flow/ui/components/plan-vs-actual-tab.tsx` around lines 688-720 — persistedTableConfig handling
  - `features/production-flow/ui/components/plan-vs-actual-tab.tsx` around lines 815-875 — config subscription
  - `features/production-flow/ui/components/plan-vs-actual-tab.tsx` line 1960-1972 — main PVA VirtualizedGrid
  - `features/production-flow/ui/components/plan-vs-actual-tab.tsx` line 2296-2308 — Cluster VirtualizedGrid
  - `features/production-flow/ui/components/plan-vs-actual-tab.tsx` line 2541-2553 — Gramasi VirtualizedGrid

  **Acceptance Criteria**:
  - [ ] State `decimalPlaces` initialized from config (or default 2)
  - [ ] State `percentDecimalPlaces` initialized from config (or default 2)
  - [ ] All 3 VirtualizedGrid instances receive both props
  - [ ] Autosave triggers when decimal values change (reuse existing debounce pattern)
  - [ ] `npx tsc --noEmit` passes

  **QA Scenarios**: N/A (lint + typecheck only per user request)

  **Evidence to Capture**: N/A

  **Commit**: YES
  - Message: `feat(production-flow): wire decimal places state to VirtualizedGrid instances`
  - Files: `features/production-flow/ui/components/plan-vs-actual-tab.tsx`

---

- [ ] 5. **Update Excel export numFmt to use dynamic decimal places**

  **What to do**:
  - In `features/production-flow/ui/components/plan-vs-actual-tab.tsx`:
    - Modify `exportPvaExcelFile` function signature (around line 381) to accept `decimalPlaces` and `percentDecimalPlaces` params
    - At line 472, change:
      ```typescript
      // Before:
      cell.numFmt = headerLabel === "% Awal" || headerLabel === "% Update"
        ? "[$-en-US]0.00%"
        : "[$-en-US]#,##0.00"
      // After:
      cell.numFmt = headerLabel === "% Awal" || headerLabel === "% Update"
        ? `[$-en-US]0.${"0".repeat(percentDecimalPlaces ?? 2)}%`
        : `[$-en-US]#,##0.${"0".repeat(decimalPlaces ?? 2)}`
      ```
    - Update ALL callers of `exportPvaExcelFile` to pass the decimal params:
      - `handleExportExcel` (around line 1410)
      - `handleExportClusterExcel` (around line 1437)
      - `handleExportGramasiExcel` (around line 1464)

  **Must NOT do**:
  - Do not change any other formatting (colors, borders, merge logic)
  - Do not modify the data flow

  **Recommended Agent Profile**:
  - **Category**: `quick`
  - **Reason**: Simple string interpolation, predictable

  **Parallelization**:
  - **Can Run In Parallel**: YES (same file, different sections)
  - **Parallel Group**: Wave 2 (with T4, T6)
  - **Blocks**: None
  - **Blocked By**: T1 (config fields needed)

  **References**:
  - `features/production-flow/ui/components/plan-vs-actual-tab.tsx` line 381 — `exportPvaExcelFile` signature
  - `features/production-flow/ui/components/plan-vs-actual-tab.tsx` line 472 — `numFmt` assignment
  - `features/production-flow/ui/components/plan-vs-actual-tab.tsx` lines 1410, 1437, 1464 — callers

  **Acceptance Criteria**:
  - [ ] `exportPvaExcelFile` accepts `decimalPlaces` and `percentDecimalPlaces` params
  - [ ] `numFmt` uses dynamic decimal places
  - [ ] All 3 callers pass the params from state
  - [ ] `npx tsc --noEmit` passes

  **QA Scenarios**: N/A (lint + typecheck only per user request)

  **Evidence to Capture**: N/A

  **Commit**: YES
  - Message: `feat(production-flow): make Excel export numFmt respect decimal place settings`
  - Files: `features/production-flow/ui/components/plan-vs-actual-tab.tsx`

---

- [ ] 6. **Add toolbar UI inputs for decimal place controls**

  **What to do**:
  - In `features/production-flow/ui/components/plan-vs-actual-tab.tsx`:
    - Add toolbar inputs for decimal places in the main PVA toolbar section (around line 1637, after Date Format Select and before Auto-Fit button)
    - Use Shadcn `Select` component for cleaner UX:
      ```tsx
      <div className="flex items-center gap-1.5">
        <Label className="text-[10px] whitespace-nowrap">Decimal</Label>
        <Select value={String(decimalPlaces)} onValueChange={(v) => setDecimalPlaces(Number(v))}>
          <SelectTrigger className="h-7 w-16">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="0">0</SelectItem>
            <SelectItem value="1">1</SelectItem>
            <SelectItem value="2">2</SelectItem>
            <SelectItem value="3">3</SelectItem>
            <SelectItem value="4">4</SelectItem>
            <SelectItem value="5">5</SelectItem>
            <SelectItem value="6">6</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="flex items-center gap-1.5">
        <Label className="text-[10px] whitespace-nowrap">% Decimal</Label>
        <Select value={String(percentDecimalPlaces)} onValueChange={(v) => setPercentDecimalPlaces(Number(v))}>
          <SelectTrigger className="h-7 w-16">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="0">0</SelectItem>
            <SelectItem value="1">1</SelectItem>
            <SelectItem value="2">2</SelectItem>
            <SelectItem value="3">3</SelectItem>
            <SelectItem value="4">4</SelectItem>
            <SelectItem value="5">5</SelectItem>
            <SelectItem value="6">6</SelectItem>
          </SelectContent>
        </Select>
      </div>
      ```
    - Import `Select`, `SelectContent`, `SelectItem`, `SelectTrigger`, `SelectValue` from `@/components/ui/select`
    - Import `Label` from `@/components/ui/label`
    - The same inputs should be added to the toolbar of each section if they have their own toolbar. Check if Cluster and Gramasi sections have separate toolbar areas — if yes, add same controls there following the same pattern.

  **Must NOT do**:
  - Do not add separate state for Cluster/Gramasi — they share the same decimal settings
  - Do not create new debounce logic
  - Do not change existing toolbar controls

  **Recommended Agent Profile**:
  - **Category**: `quick`
  - **Reason**: Standard UI component placement, follow existing patterns

  **Parallelization**:
  - **Can Run In Parallel**: YES (same file, different sections)
  - **Parallel Group**: Wave 2 (with T4, T5)
  - **Blocks**: None
  - **Blocked By**: T1 (config fields needed)

  **References**:
  - `features/production-flow/ui/components/plan-vs-actual-tab.tsx` around line 1637 — main toolbar area
  - Existing toolbar controls in same area use Shadcn components
  - `features/production-flow/ui/components/plan-vs-actual-tab.tsx` around line 2016 — Cluster toolbar (check if separate)
  - `features/production-flow/ui/components/plan-vs-actual-tab.tsx` around line 2346 — Gramasi toolbar (check if separate)

  **Acceptance Criteria**:
  - [ ] Two Select inputs in toolbar for decimal places
  - [ ] Values range 0-6
  - [ ] Changing value updates UI preview immediately
  - [ ] `npx tsc --noEmit` passes

  **QA Scenarios**: N/A (lint + typecheck only per user request)

  **Evidence to Capture**: N/A

  **Commit**: YES
  - Message: `feat(production-flow): add decimal place selector inputs to PVA toolbar`
  - Files: `features/production-flow/ui/components/plan-vs-actual-tab.tsx`

---

- [ ] 7. **Final Verification — lint + typecheck**

  **What to do**:
  - Run `pnpm lint` on the repository
  - Run `npx tsc --noEmit` to verify no type errors
  - If errors found, fix and re-run

  **Must NOT do**:
  - Do not run UI tests
  - Do not run browser/Playwright tests
  - Do not modify test files

  **Recommended Agent Profile**:
  - **Category**: `quick`
  - **Reason**: Simple verification commands

  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Parallel Group**: Final
  - **Blocks**: None
  - **Blocked By**: T1, T2, T3, T4, T5, T6

  **References**: N/A

  **Acceptance Criteria**:
  - [ ] `pnpm lint` exits 0
  - [ ] `npx tsc --noEmit` exits 0

  **QA Scenarios**: N/A

  **Evidence to Capture**: N/A

  **Commit**: NO

---

## Final Verification Wave

> Skip all review agents (oracle, unspecified-high, etc.) per user request. Only lint + typecheck.

---

## Commit Strategy

Group commits per logical change:
- **Commit 1**: Config layer — `features/production-flow/data/plan-vs-actual-table-config-firestore.ts`
- **Commit 2**: Utils — `features/production-flow/ui/lib/dashboard-utils.ts`
- **Commit 3**: Grid — `features/production-flow/ui/components/virtualized-grid.tsx`
- **Commit 4**: Tab + Export + Toolbar — `features/production-flow/ui/components/plan-vs-actual-tab.tsx`

---

## Success Criteria

### Verification Commands
```bash
pnpm lint        # Expected: 0 errors
npx tsc --noEmit # Expected: 0 errors
```

### Final Checklist
- [ ] All 6 tasks completed
- [ ] Lint passes
- [ ] Typecheck passes
- [ ] No test files modified
- [ ] No UI/browser testing performed
