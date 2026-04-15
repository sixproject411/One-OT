# EEPE Pershift - Display Mode Bug Fix

## TL;DR

> **Quick Summary**: Fix bug where "Persentase saja" mode produces wrong TOTAL calculations by summing percentages instead of calculating from KG/INPUT ratio.
>
> **Root Cause**: KG/INPUT rows are filtered out before pivot processing in "Persentase saja" mode.
>
> **Estimated Effort**: Short (1-2 tasks, focused change)
> **Critical Path**: Identify fix approach → Implement → Verify

---

## Context

### Problem Description
- **"Nilai + Persentase" mode**: TOTAL % calculation is CORRECT ✅
- **"Persentase saja" mode**: TOTAL % calculation is WRONG (sums percentages) ❌

### Example of Bug
- Col 99 = "101.91%" in pershift export
- This is `100% + 0.92% + 0.99%` (sum of percentages - WRONG!)
- Should be: `(Sum KG)/(Sum INPUT) × 100` (correct formula)

### Root Cause Analysis

**Data Flow:**
1. `bs-processing-derived.ts:258-265` calls `filterEepeManualRows()` with `displayMode`
2. `eepe-manual-bs-processing.ts:2083-2087` filters rows:
   ```typescript
   if (displayMode === "percent" && !isPercentRow) return false;
   // ↑ Removes ALL non-percent rows including KG/INPUT!
   ```
3. `bs-processing-tab.tsx:4652-4654` passes filtered data to pivot:
   ```typescript
   const nextAoa = eepeDerived?.filteredAoa ?? [];
   // ↑ filteredAoa already missing KG/INPUT!
   ```
4. `eepe-manual-pershift-bs-processing.ts:144-194` tries to find KG/INPUT:
   - `kgRow = rowsByKey.get(kgKey)` → **undefined**
   - Falls back to summing percentages → **WRONG!**

### Key Files Involved
| File | Lines | Role |
|------|-------|------|
| `bs-processing-derived.ts` | 258-265 | Calls filter with displayMode |
| `eepe-manual-bs-processing.ts` | 2064-2112 | `filterEepeManualRows()` |
| `bs-processing-tab.tsx` | 4647-4656 | Passes data to pivot |
| `eepe-manual-pershift-bs-processing.ts` | 133-208 | `fillDailyTotalColumns()` |

---

## Work Objectives

### Core Objective
Fix TOTAL % calculation to work correctly in "Persentase saja" mode.

### Definition of Done
- [ ] "Persentase saja" mode produces correct TOTAL % (KG/INPUT ratio)
- [ ] "Nilai + Persentase" mode still works correctly
- [ ] Build passes

### Must Have
- Fix TOTAL calculation for "Persentase saja" mode
- No regression in "Nilai + Persentase" mode

### Must NOT Have (Guardrails)
- NO changes to core calculation formula
- NO breaking changes to other display modes

---

## TODOs

- [ ] 1. Fix Display Mode Filtering - Use Original Data for Pivot

  **What to do**:
  - Modify `bs-processing-tab.tsx` lines 4647-4656 to use original data for pershift pivot
  - Instead of using `filteredAoa` (which has KG/INPUT rows removed), use `eepeDerived?.aoaWithTotalGroup` or similar
  - This preserves KG/INPUT rows for TOTAL calculation while display still shows filtered view

  **Option to investigate**:
  - Check if `eepeDerived` has a property with unfiltered data (`aoaWithTotalGroup` or similar)
  - If not, may need to modify `buildEepeProcessingDerivedResult` to expose original data

  **Code change location**: `bs-processing-tab.tsx:4652-4654`
  ```typescript
  // CURRENT (BUG):
  const nextAoa = eepeDerived?.filteredAoa ?? [];
  return source === "eepe-manual-pershift"
    ? pivotEepeManualPershiftDisplayAoa(nextAoa)
    : nextAoa;

  // FIXED (use unfiltered data for pivot):
  const nextAoa = source === "eepe-manual-pershift"
    ? (eepeDerived?.aoaWithTotalGroup ?? eepeDerived?.filteredAoa ?? [])
    : eepeDerived?.filteredAoa ?? [];
  ```

  **Must NOT do**:
  - Do NOT change the calculation formula in `fillDailyTotalColumns()`
  - Do NOT modify `filterEepeManualRows()` filtering logic (will break UI)

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: Need to trace data flow through multiple components
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Blocks**: Task 2 (verification)

  **References**:
  - `bs-processing-tab.tsx:4647-4656` - Where filtered data is passed to pivot
  - `bs-processing-derived.ts:258-265` - Where filtering happens
  - `eepe-manual-pershift-bs-processing.ts:144-194` - `fillDailyTotalColumns()` function

  **Acceptance Criteria**:

  - [ ] Code change made to use unfiltered data for pershift pivot
  - [ ] Build passes
  - [ ] "Persentase saja" mode shows correct TOTAL %

  **QA Scenarios**:

  ```
  Scenario: Verify TOTAL calculation in "Persentase saja" mode
    Tool: Bash (export and check CSV)
    Preconditions: Fix applied, rebuild complete
    Steps:
      1. Export EEPE Pershift with "Persentase saja" mode
      2. Check Line 18 BS LINE 18 TOTAL column
      3. Verify TOTAL is calculated from KG/INPUT ratio, not sum of percentages
    Expected Result: TOTAL % should be (Sum KG)/(Sum INPUT) × 100, not sum of %
    Evidence: .sisyphus/evidence/task-1-fix-verification.md
  ```

  **Evidence to Capture**:
  - [ ] Code diff showing fix
  - [ ] Export verification

  **Commit**: YES - Message: `fix(eepe): use original data for pershift pivot in display mode`

---

## Final Verification

- [ ] V1. **Build Verification** — `bash`
  Run `pnpm build` to verify compilation succeeds.

- [ ] V2. **Export Test** — manual
  Export CSV in "Persentase saja" mode and verify TOTAL values are correct.

---

## Success Criteria

### Verification Commands
```bash
pnpm lint                  # Expected: 0 errors
npx tsc --noEmit          # Expected: 0 errors
pnpm build                 # Expected: build successful
```

### Final Checklist
- [ ] All "Must Have" present
- [ ] All "Must NOT Have" absent
- [ ] All verification commands pass
