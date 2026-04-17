# Daily Report N:N:N Mapping Support

## TL;DR

> **Quick Summary**: Update `buildPlanVsActualAoa()` to support N:N:N item mappings by copying proven pattern from `buildPlanVsActualAoaDualPlan()`. Changes: read array fields (`rpItemNos[]`, `lhpItemNos[]`), aggregate multiple rows via SUM, display `(+N)` suffix.
> 
> **Deliverables**:
> - Modified `buildPlanVsActualAoa()` function (lines 38-180) with array field support
> - Aggregation via `getAggregatedSourceValue()` and `getAggregatedSourceSum()` helpers
> - Display suffix `(+N)` via `buildGroupMetaDisplay()` helper
> - Track all used item keys to prevent duplicate unmatched rows
> - Backward compatible: single-value fields auto-converted to arrays
> 
> **Estimated Effort**: Medium (2-3 hours implementation)
> **Parallel Execution**: NO - sequential (single file changes)
> **Critical Path**: Update builder → Add aggregation → Add display logic → Test
> 
> **Key Insight**: `handleLoadProdukFromRekap()` (line 59-84) already aggregates duplicate product names by SUM. Our change ensures N:N:N mappings produce single aggregated row BEFORE reaching this function.

---

## Context

### Original Request
User asked to verify if N:N:N mapping changes (from recent commits 47cca307, cef827cd) impact Daily Report tab. Analysis revealed:
- PVA tab uses `buildPlanVsActualAoaDualPlan()` which supports N:N:N ✅
- Daily Report uses `buildPlanVsActualAoa()` which only reads single-value fields ❌
- Mapping 3:1:1 results in 3 separate rows instead of 1 aggregated row

### Interview Summary
**Key Discussions**:
- User confirmed need for `(+N)` suffix display like PVA tab
- Backward compatibility with 1:1:1 mappings is required
- Data aggregation (SUM) is critical for accurate achievement %

### Deep Code Analysis

**Firestore Mapping Structure** (`item-mapping-by-line-firestore.ts`):
```typescript
interface ItemMappingByLine {
  // Array fields (N:N:N support)
  rpItemNos: string[]      // e.g., ["A", "B", "C"]
  rpItemNames: string[]
  lhpItemNos: string[]     // e.g., ["X"]
  lhpItemNames: string[]
  
  // Single fields (backward compat) - auto-populated from arrays
  rpItemNo: string         // "A" (first of array)
  rpItemName: string       // "Item A"
  lhpItemNo: string        // "X"
  lhpItemName: string      // "Item X"
}
```

**Key Functions to Copy** (from `plan-vs-actual-builder.ts`):
1. `getSourceItemNos()` (line 992-996) - Extract array fields with fallback
2. `collectRowsByLineAndItemNos()` (line 982-990) - Collect multiple rows per itemNo array
3. `buildGroupMetaDisplay()` (line 1004-1018) - Generate "ITEM (+N)" suffix
4. `getAggregatedSourceValue()` (line 944-961) - SUM values from multiple rows
5. `getAggregatedSourceSum()` (line 963-980) - Aggregate period/YTD/GRAND from daily sums

**Daily Report Flow** (`use-daily-report-tab-core.tsx` + `use-daily-report-tab-actions.ts`):
```
1. use-daily-report-tab-core.tsx:608
   mergedAoa = buildPlanVsActualAoa(rp, lhp, mappings)
   
2. use-daily-report-tab-actions.ts:48-114
   handleLoadProdukFromRekap()
   → Loops mergedAoa.slice(3) (line 59)
   → Extracts row[2] (plan name), row[4] (actual name)
   → Extracts row[planCol], row[actualCol] values
   → Aggregates by product name key (line 78-83)
   
3. daily-report-form-content.tsx:390
   Button triggers handleLoadProdukFromRekap()
```

**Current Problem Flow** (3:1:1 mapping):
```
mergedAoa rows:
Row 0-2: Headers
Row 3: "01 | TANGO-001 | Tango | TANGO-ACTUAL-001 | 100 | 90"
Row 4: "01 | TANGO-002 | Var2  | —                | 150 | 0"
Row 5: "01 | TANGO-003 | Var3  | —                | 200 | 0"

handleLoadProdukFromRekap():
→ Sees 3 different product names
→ Creates 3 separate product rows
→ User confused, data fragmented
```

**Desired Flow** (after fix):
```
mergedAoa rows:
Row 0-2: Headers
Row 3: "01 | TANGO-001 (+2) | Tango (+2) | TANGO-ACTUAL-001 | 450 | 90"
                      ↑                              ↑
                  (+2) suffix                  SUM of all 3

handleLoadProdukFromRekap():
→ Sees 1 product name "TANGO (+2)"
→ Creates 1 product row with plan=450, actual=90
→ Achievement = 20% (correct!)
```

### Metis Review
**Identified Gaps** (addressed):
- **Gap**: Daily Report doesn't benefit from N:N:N mapping feature
  - **Resolved**: Update builder to read array fields and aggregate
- **Gap**: User confusion from fragmented rows
  - **Resolved**: Single aggregated row with `(+N)` suffix
- **Gap**: Achievement % calculation wrong for multi-item clusters
  - **Resolved**: SUM all mapped items before calculation
- **Gap**: `handleLoadProdukFromRekap()` aggregates by name, but names differ
  - **Resolved**: Aggregation happens at builder level, before UI sees data

---

## Work Objectives

### Core Objective
Enable Daily Report to properly handle N:N:N item mappings by aggregating data from multiple source rows and displaying grouped items with `(+N)` suffix.

### Concrete Deliverables
- Updated `buildPlanVsActualAoa()` function in `plan-vs-actual-builder.ts`
- Helper functions for array field extraction and aggregation
- `(+N)` suffix display in item name columns
- Test scenarios for 3:1:1, 1:3:1, and 1:1:1 mappings

### Definition of Done
- [ ] `pnpm lint` passes with no errors
- [ ] `npx tsc --noEmit` passes with no type errors
- [ ] `pnpm build` succeeds
- [ ] Manual test: 3:1:1 mapping shows 1 row with `(+2)` suffix
- [ ] Manual test: 1:1:1 mapping shows 1 row without suffix
- [ ] Achievement % calculated from aggregated totals

### Must Have
- Support for `rpItemNos[]`, `rpAwalItemNos[]`, `lhpItemNos[]` array fields
- Aggregation via SUM for all numeric columns
- Display format: `"ITEM-001 (+N)"` when N > 0
- Backward compatible with single-value fields

### Must NOT Have (Guardrails)
- No breaking changes to existing 1:1:1 mappings
- No duplicate rows for same cluster
- No changes to Daily Report UI component (logic-only change)
- No performance degradation for typical dataset (<100 items/day)

---

## Verification Strategy

### Test Decision
- **Infrastructure exists**: NO (no test runner configured per AGENTS.md)
- **Automated tests**: None
- **Verification**: Manual browser validation + typecheck + lint

### QA Policy
Every task MUST include agent-executed QA scenarios.

**Verification Commands**:
```bash
# Typecheck
npx tsc --noEmit

# Lint
pnpm lint

# Build
pnpm build

# Manual test
pnpm dev
# → Open Daily Report tab
# → Load produk from rekap
# → Verify 3:1:1 mapping shows aggregated row
```

---

## Execution Strategy

### Sequential Tasks

```
Task 1: Update buildPlanVsActualAoa() mapping loop
  └─ Read array fields (rpItemNos, lhpItemNos)
  └─ Collect multiple rows per mapping
  └─ Build aggregated row

Task 2: Add aggregation helper functions
  └─ getAggregatedSourceValue() - SUM from multiple rows
  └─ buildGroupMetaDisplay() - Add (+N) suffix
  └─ collectRowsByLineAndItemNos() - Match rows by line + itemNos

Task 3: Update unmatched items logic
  └─ Track all used item keys (not just first)
  └─ Prevent duplicate rows for mapped items

Task 4: Test & verify
  └─ Typecheck + lint
  └─ Manual browser test with 3:1:1 mapping
  └─ Verify backward compatibility with 1:1:1
```

---

## TODOs

> Implementation + Test = ONE Task. Never separate.
> EVERY task MUST have: Recommended Agent Profile + Parallelization info + QA Scenarios.

- [ ] 1. **Update `buildPlanVsActualAoa()` mapping loop to support array fields**

  **What to do**:
  - Replace single-field reads (`m.rpItemNo`, `m.lhpItemNo`) with array-aware helpers
  - Use `getSourceItemNos()` pattern from `buildPlanVsActualAoaDualPlan()` (line 992-997)
  - Collect multiple source rows using `collectRowsByLineAndItemNos()` (line 982-990)
  - Build aggregated row with `buildHorizontalRowDualGroup()` pattern
  
  **Must NOT do**:
  - Break backward compatibility with single-value fields
  - Change function signature (keep same parameters)
  - Modify Daily Report UI components

  **Recommended Agent Profile**:
  - **Category**: `quick` - Focused changes to single file, pattern already exists
  - **Skills**: `[]` - No specialized skills needed, follow existing DualPlan pattern
  
  **Parallelization**:
  - **Can Run In Parallel**: NO - sequential dependency
  - **Parallel Group**: Sequential (Task 1)
  - **Blocks**: Task 2, Task 3
  - **Blocked By**: None (can start immediately)

  **References**:
  - `plan-vs-actual-builder.ts:232-287` - DualPlan mapping loop with array support (COPY THIS PATTERN)
  - `plan-vs-actual-builder.ts:992-997` - `getSourceItemNos()` helper
  - `plan-vs-actual-builder.ts:982-990` - `collectRowsByLineAndItemNos()` helper
  - `plan-vs-actual-builder.ts:885-941` - `buildHorizontalRowDualGroup()` for aggregation logic

  **Acceptance Criteria**:
  - [ ] Function reads `rpItemNos[]`, `rpAwalItemNos[]`, `lhpItemNos[]` arrays
  - [ ] Falls back to single fields for backward compatibility
  - [ ] Collects all matching rows for each array
  - [ ] No TypeScript errors

  **QA Scenarios**:

  ```
  Scenario: 3:1:1 mapping loads without errors
    Tool: Bash (typecheck)
    Preconditions: Mapping with rpItemNos=["A","B","C"], lhpItemNos=["X"]
    Steps:
      1. Run: npx tsc --noEmit
      2. Check exit code: 0
    Expected Result: No type errors
    Evidence: .sisyphus/evidence/task-1-typecheck.txt

  Scenario: 1:1:1 mapping still works (backward compat)
    Tool: Bash (lint)
    Preconditions: Existing single-field mappings
    Steps:
      1. Run: pnpm lint
      2. Check exit code: 0
    Expected Result: No lint errors
    Evidence: .sisyphus/evidence/task-1-lint.txt
  ```

  **Commit**: YES
  - Message: `feat(daily-report): add N:N:N mapping support to buildPlanVsActualAoa`
  - Files: `features/production-flow/data/plan-vs-actual-builder.ts`
  - Pre-commit: `npx tsc --noEmit && pnpm lint`

- [ ] 2. **Add aggregation logic for multiple source rows**

  **What to do**:
  - Implement `getAggregatedSourceValue()` to SUM values from multiple rows (copy from line 944-961)
  - Implement `getAggregatedSourceSum()` for period/YTD/GRAND aggregation (copy from line 963-980)
  - Update `buildHorizontalRow()` to call aggregation helpers when multiple rows present
  
  **Must NOT do**:
  - Change aggregation formula (must be SUM, not AVG or other)
  - Aggregate across different lines (keep line-scoped)

  **Recommended Agent Profile**:
  - **Category**: `quick` - Copy-paste pattern from DualPlan, minimal modification
  - **Skills**: `[]`
  
  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Parallel Group**: Sequential (Task 2)
  - **Blocks**: Task 3
  - **Blocked By**: Task 1

  **References**:
  - `plan-vs-actual-builder.ts:944-961` - `getAggregatedSourceValue()` (exact copy)
  - `plan-vs-actual-builder.ts:963-980` - `getAggregatedSourceSum()` (exact copy)
  - `plan-vs-actual-builder.ts:778-822` - Original `buildHorizontalRow()` to modify

  **Acceptance Criteria**:
  - [ ] `getAggregatedSourceValue()` returns SUM of all matching rows
  - [ ] `getAggregatedSourceSum()` aggregates period/YTD/GRAND from daily sums
  - [ ] Handles empty arrays gracefully (returns null)
  - [ ] No TypeScript errors

  **QA Scenarios**:

  ```
  Scenario: Aggregation SUMs multiple rows correctly
    Tool: Bash (build)
    Preconditions: 3 RP items with values [100, 150, 200]
    Steps:
      1. Run: pnpm build
      2. Check build output: "Compiled successfully"
    Expected Result: Build succeeds (aggregation logic type-safe)
    Evidence: .sisyphus/evidence/task-2-build.txt

  Scenario: Empty array returns null (no crash)
    Tool: Bash (typecheck)
    Preconditions: Mapping with empty rpItemNos array
    Steps:
      1. Run: npx tsc --noEmit
      2. Verify no runtime type errors
    Expected Result: Type-safe null handling
    Evidence: .sisyphus/evidence/task-2-typecheck.txt
  ```

  **Commit**: YES (group with Task 1)
  - Message: `feat(daily-report): add row aggregation for N:N:N mappings`
  - Files: `features/production-flow/data/plan-vs-actual-builder.ts`
  - Pre-commit: `pnpm build`

- [ ] 3. **Add `(+N)` suffix display for grouped items**

  **What to do**:
  - Implement `buildGroupMetaDisplay()` helper (copy from line 1004-1013)
  - Apply suffix to item name columns when array length > 1
  - Format: `"ITEM-001 (+2)"` for 3 items
  
  **Must NOT do**:
  - Change suffix format (must be `(+N)` not other formats)
  - Apply suffix to single-item mappings

  **Recommended Agent Profile**:
  - **Category**: `quick` - Simple display logic, pattern exists
  - **Skills**: `[]`
  
  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Parallel Group**: Sequential (Task 3)
  - **Blocks**: Task 4
  - **Blocked By**: Task 2

  **References**:
  - `plan-vs-actual-builder.ts:1004-1013` - `buildGroupMetaDisplay()` (exact copy)
  - `plan-vs-actual-builder.ts:252-267` - Usage example in DualPlan builder

  **Acceptance Criteria**:
  - [ ] Single item: displays `"ITEM-001"` (no suffix)
  - [ ] Multiple items: displays `"ITEM-001 (+N)"` where N = count - 1
  - [ ] Handles empty arrays: displays `"—"`
  - [ ] No TypeScript errors

  **QA Scenarios**:

  ```
  Scenario: Display suffix for 3:1:1 mapping
    Tool: Bash (build)
    Preconditions: Mapping with 3 RP items
    Steps:
      1. Run: pnpm build
      2. Check build succeeds
    Expected Result: Build passes with display logic
    Evidence: .sisyphus/evidence/task-3-build.txt

  Scenario: No suffix for 1:1:1 mapping
    Tool: Bash (lint)
    Preconditions: Standard single-item mapping
    Steps:
      1. Run: pnpm lint
      2. Verify no errors
    Expected Result: Lint passes
    Evidence: .sisyphus/evidence/task-3-lint.txt
  ```

  **Commit**: YES (group with Task 1-2)
  - Message: `feat(daily-report): add (+N) suffix for grouped items`
  - Files: `features/production-flow/data/plan-vs-actual-builder.ts`
  - Pre-commit: `pnpm lint && pnpm build`

- [ ] 4. **Update unmatched items logic to prevent duplicates**

  **What to do**:
  - Track ALL used item keys from arrays (not just first)
  - Update `usedRpNos` and `usedLhpNos` Sets with all mapped items
  - Prevent unmatched loop from adding duplicate rows
  
  **Must NOT do**:
  - Change unmatched item logic for non-mapped items
  - Break existing orphan item detection

  **Recommended Agent Profile**:
  - **Category**: `quick` - Simple Set operations
  - **Skills**: `[]`
  
  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Parallel Group**: Sequential (Task 4)
  - **Blocks**: Task 5
  - **Blocked By**: Task 3

  **References**:
  - `plan-vs-actual-builder.ts:281-283` - DualPlan example of marking all used keys
  - `plan-vs-actual-builder.ts:106-107` - Current single-key marking (to replace)

  **Acceptance Criteria**:
  - [ ] All items in `rpItemNos[]` marked as used
  - [ ] All items in `lhpItemNos[]` marked as used
  - [ ] No duplicate rows for mapped items
  - [ ] Unmatched items still detected correctly

  **QA Scenarios**:

  ```
  Scenario: No duplicate rows for 3:1:1 mapping
    Tool: Bash (build)
    Preconditions: Mapping with 3 RP items
    Steps:
      1. Run: pnpm build
      2. Verify build succeeds
    Expected Result: No duplicate-detection logic errors
    Evidence: .sisyphus/evidence/task-4-build.txt

  Scenario: Unmatched items still detected
    Tool: Bash (typecheck)
    Preconditions: RP item with no mapping
    Steps:
      1. Run: npx tsc --noEmit
      2. Verify type-safe orphan detection
    Expected Result: Type errors if orphan logic broken
    Evidence: .sisyphus/evidence/task-4-typecheck.txt
  ```

  **Commit**: YES (group with Tasks 1-3)
  - Message: `feat(daily-report): prevent duplicate rows for N:N:N mappings`
  - Files: `features/production-flow/data/plan-vs-actual-builder.ts`
  - Pre-commit: `npx tsc --noEmit`

- [ ] 5. **Manual browser testing with real mapping scenarios**

  **What to do**:
  - Start dev server
  - Open Daily Report tab
  - Test with 3:1:1 mapping: verify 1 row with `(+2)` suffix
  - Test with 1:1:1 mapping: verify 1 row without suffix
  - Verify achievement % calculated from aggregated totals
  - Check "Load Produk dari Rekap" button behavior
  
  **Must NOT do**:
  - Skip any test scenario
  - Modify test data in Firestore manually

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high` - Manual QA requires browser interaction
  - **Skills**: [`/playwright`] - For browser automation if needed
  
  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Parallel Group**: Sequential (Task 5)
  - **Blocks**: None (final task)
  - **Blocked By**: Task 4

  **References**:
  - `features/production-flow/daily-report/ui/daily-report-tab.tsx` - Daily Report UI
  - `features/production-flow/daily-report/ui/hooks/use-daily-report-tab-core.tsx:606-616` - mergedAoa creation

  **Acceptance Criteria**:
  - [ ] 3:1:1 mapping shows 1 row with `(+2)` suffix
  - [ ] Aggregated Plan = SUM of all 3 RP items
  - [ ] Aggregated Actual = SUM of all matched LHP items
  - [ ] Achievement % = (Total Actual / Total Plan) * 100
  - [ ] 1:1:1 mapping shows 1 row without suffix
  - [ ] No console errors in browser

  **QA Scenarios**:

  ```
  Scenario: 3:1:1 mapping displays correctly in browser
    Tool: Playwright
    Preconditions: Dev server running, test mapping exists
    Steps:
      1. Navigate to /projects/{projectId}/production-flow
      2. Click "Daily Report" tab
      3. Select date with 3:1:1 mapping
      4. Click "Load Produk dari Rekap"
      5. Wait for table to populate
      6. Take screenshot of product list
    Expected Result: 
      - 1 row showing "TANGO-001 (+2)" in Plan ITEM NO column
      - Plan value = SUM of all 3 items
      - Actual value populated from LHP
    Failure Indicators: 
      - 3 separate rows (fragmentation)
      - No (+2) suffix
      - Wrong totals
    Evidence: .sisyphus/evidence/task-5-3to1-mapping.png

  Scenario: 1:1:1 mapping backward compatibility
    Tool: Playwright
    Preconditions: Standard single-item mapping
    Steps:
      1. Navigate to Daily Report tab
      2. Select date with 1:1:1 mapping
      3. Load produk from rekap
      4. Verify row display
    Expected Result: 
      - 1 row showing "ITEM-001" (no suffix)
      - Plan/Actual values correct
    Evidence: .sisyphus/evidence/task-5-1to1-mapping.png

  Scenario: Achievement % calculated from aggregated totals
    Tool: Playwright
    Preconditions: 3:1:1 mapping with known values
    Steps:
      1. Load produk from rekap
      2. Read Plan total from badge
      3. Read Actual total from badge
      4. Read Achievement % from badge
      5. Calculate expected: (Actual / Plan) * 100
    Expected Result: Displayed % matches calculation (±0.01% rounding)
    Evidence: .sisyphus/evidence/task-5-achievement.png
  ```

  **Commit**: NO (test only, no code changes)

---

## Final Verification Wave

> 4 review agents run in PARALLEL. ALL must APPROVE. Present consolidated results to user and get explicit "okay" before completing.

- [ ] F1. **Plan Compliance Audit** — `oracle`
  Verify all "Must Have" features implemented: array field support, aggregation logic, (+N) suffix, backward compatibility. Check "Must NOT Have" compliance: no breaking changes, no duplicates, no UI changes. Verify evidence files exist.
  Output: `Must Have [4/4] | Must NOT Have [4/4] | Tasks [5/5] | VERDICT: APPROVE/REJECT`

- [ ] F2. **Code Quality Review** — `unspecified-high`
  Run `npx tsc --noEmit` + `pnpm lint` + `pnpm build`. Check for: `as any`, `@ts-ignore`, empty catches, console.log, unused imports. Verify no AI slop patterns.
  Output: `Build [PASS/FAIL] | Lint [PASS/FAIL] | Typecheck [PASS/FAIL] | VERDICT`

- [ ] F3. **Real Manual QA** — `unspecified-high` (+ `playwright` skill)
  Execute all QA scenarios from Task 5. Test 3:1:1, 1:3:1, 1:1:1 mappings. Verify aggregation, display, and achievement %. Save screenshots to `.sisyphus/evidence/final-qa/`.
  Output: `Scenarios [3/3 pass] | Aggregation [CORRECT] | Display [CORRECT] | VERDICT`

- [ ] F4. **Scope Fidelity Check** — `deep`
  Verify each task's "What to do" matches actual diff. Check no cross-task contamination. Detect unaccounted changes. Ensure only `plan-vs-actual-builder.ts` modified.
  Output: `Tasks [5/5 compliant] | Files [1 modified] | Unaccounted [CLEAN] | VERDICT`

---

## Commit Strategy

**Single atomic commit** (all changes in one file):
```
feat(daily-report): add N:N:N mapping support with aggregation

- Update buildPlanVsActualAoa() to read array fields (rpItemNos, lhpItemNos)
- Add aggregation logic: getAggregatedSourceValue(), getAggregatedSourceSum()
- Add (+N) suffix display for grouped items via buildGroupMetaDisplay()
- Prevent duplicate rows by tracking all used item keys
- Backward compatible with 1:1:1 mappings

Files: features/production-flow/data/plan-vs-actual-builder.ts
Pre-commit: npx tsc --noEmit && pnpm lint && pnpm build
```

---

## Success Criteria

### Verification Commands
```bash
npx tsc --noEmit  # Expected: No type errors
pnpm lint         # Expected: No lint errors
pnpm build        # Expected: Compiled successfully
```

### Final Checklist
- [ ] All "Must Have" features implemented
- [ ] All "Must NOT Have" guardrails respected
- [ ] All tasks completed and verified
- [ ] Evidence files captured for all QA scenarios
- [ ] Final verification wave passed (F1-F4 APPROVE)
- [ ] User explicitly approved after viewing results

---

## Post-Implementation Notes

**After deployment, users should observe:**
- 3:1:1 mappings show 1 aggregated row with `(+2)` suffix
- Achievement % calculated from total (not single item)
- No duplicate rows for same cluster
- 1:1:1 mappings behave exactly as before (backward compatible)

**Monitoring:**
- Check for user reports of "missing data" (could indicate aggregation bug)
- Monitor Daily Report load time (should not degrade noticeably)
- Verify achievement % accuracy matches PVA tab
