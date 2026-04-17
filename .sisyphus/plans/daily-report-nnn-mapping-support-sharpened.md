# Daily Report N:N:N Mapping Support - Sharpened Plan

## TL;DR

> **Quick Summary**: Copy proven N:N:N pattern from `buildPlanVsActualAoaDualPlan()` to `buildPlanVsActualAoa()`. Changes: read array fields via `getSourceItemNos()`, collect multiple rows via `collectRowsByLineAndItemNos()`, aggregate via `getAggregatedSourceValue()`, display `(+N)` suffix via `buildGroupMetaDisplay()`.
> 
> **Deliverables**:
> - Modified `buildPlanVsActualAoa()` (lines 38-180) - replace mapping loop (lines 76-108)
> - Add 4 helper functions: `getAggregatedSourceValue()`, `getAggregatedSourceSum()`, `buildGroupMetaDisplay()`, `buildHorizontalRowWithAggregation()`
> - Update used key tracking: `rpItemNos.forEach()` instead of `if (m.rpItemNo)`
> - Backward compatible: single fields auto-converted to arrays in Firestore layer
> 
> **Estimated Effort**: 2-3 hours
> **Critical Path**: Update mapping loop → Add helpers → Update used tracking → Test
> 
> **Key Insight**: `handleLoadProdukFromRekap()` (use-daily-report-tab-actions.ts:59-84) already aggregates duplicate product names by SUM. Our change ensures N:N:N mappings produce single aggregated row BEFORE reaching this function, preventing fragmentation.

---

## Context

### Problem Statement

**Current Behavior** (3:1:1 mapping):
```
Firestore Mapping:
{
  rpItemNos: ["TANGO-001", "TANGO-002", "TANGO-003"],
  rpItemNo: "TANGO-001",  // ← First item (auto-populated)
  lhpItemNos: ["TANGO-ACTUAL-001"],
  lhpItemNo: "TANGO-ACTUAL-001"
}

buildPlanVsActualAoa() output:
Row 3: "01 | TANGO-001 | Tango | TANGO-ACTUAL-001 | 100 | 90"
Row 4: "01 | TANGO-002 | Var2  | —                | 150 | 0"  ← Unmatched
Row 5: "01 | TANGO-003 | Var3  | —                | 200 | 0"  ← Unmatched

handleLoadProdukFromRekap():
→ Creates 3 separate product rows
→ User confused, data fragmented
→ Achievement % wrong (90/100=90% instead of 90/450=20%)
```

**Desired Behavior** (after fix):
```
buildPlanVsActualAoa() output:
Row 3: "01 | TANGO-001 (+2) | Tango (+2) | TANGO-ACTUAL-001 | 450 | 90"
                                      ↑              ↑
                                  (+2) suffix    SUM of all 3

handleLoadProdukFromRekap():
→ Creates 1 product row: name="TANGO (+2)", plan=450, actual=90
→ Achievement = 20% (correct!)
```

### Code Analysis

**Firestore Layer** (`item-mapping-by-line-firestore.ts:159-190`):
```typescript
// fromFirestore() auto-converts arrays ↔ single fields
const rpItemNos = normalizeStringArray(data.rpAwalItemNos).length > 0
  ? normalizeStringArray(data.rpAwalItemNos)
  : (data.rpAwalItemNo ? [data.rpAwalItemNo] : [])  // Fallback

return {
  rpItemNos,
  rpItemNo: pickFirst(rpItemNos, data.rpAwalItemNo ?? ""),  // First element
  // ... same for lhpItemNos/lhpItemNo
}
```
**Key Point**: Both array and single fields always populated. Safe to read arrays.

**Daily Report Flow**:
```typescript
// use-daily-report-tab-core.tsx:606-616
const mergedAoa = useMemo(() => {
  const result = buildPlanVsActualAoa(  // ← Uses BASE builder, NOT DualPlan
    rpData.aoa,
    effectiveLhpData.aoa,
    effectiveMappings,
    undefined,
    normalizedReportMonthKey ?? undefined,
  )
  return result.length > 0 ? result : null
}, [effectiveLhpData, effectiveMappings, normalizedReportMonthKey, rpData])

// use-daily-report-tab-actions.ts:48-114
const handleLoadProdukFromRekap = useCallback(async () => {
  const productsByLine = new Map<number, Map<string, { name, plan, actual }>>()
  
  for (const row of mergedAoa.slice(3)) {  // ← Loops data rows
    const lineLabel = String(row[0] ?? "").trim()
    const lineNumber = Number(lineLabel.match(/(\d+)/)[1])
    
    const planName = String(row[2] ?? "").trim()  // ← Plan item name
    const actualName = String(row[4] ?? "").trim() // ← Actual item name
    const name = productNameSource === "lhp" ? actualName || planName : planName || actualName
    
    const plan = toNumeric(row[planCol] ?? null)  // ← Plan value
    const actual = toNumeric(row[actualCol] ?? null)  // ← Actual value
    
    // Aggregates by product name key (handles duplicates)
    const key = name.toLowerCase()
    const existing = lineMap.get(key)
    if (existing) {
      existing.plan += plan  // ← SUM
      existing.actual += actual
    } else {
      lineMap.set(key, { name, plan, actual })
    }
  }
}, [dailyColumnPair, mergedAoa, productNameSource])
```

**Problem**: `handleLoadProdukFromRekap()` aggregates by product name, but if names differ ("TANGO-001", "TANGO-002", "TANGO-003"), creates 3 rows.

**Solution**: Aggregate at builder level, produce single row with `(+N)` suffix.

### Functions to Copy (from DualPlan)

| Function | Location | Purpose | Copy Status |
|----------|----------|---------|-------------|
| `getSourceItemNos()` | 992-996 | Extract array fields with fallback | ✅ Exists, reuse |
| `getSourceItemNames()` | 998-1002 | Extract name arrays | ✅ Exists, reuse |
| `collectRowsByLineAndItemNos()` | 982-990 | Collect multiple rows per itemNo array | ✅ Exists, reuse |
| `buildGroupMetaDisplay()` | 1004-1018 | Generate "ITEM (+N)" suffix | ✅ Exists, reuse |
| `getAggregatedSourceValue()` | 944-961 | SUM values from multiple rows (daily) | ⚠️ Need to add to base builder |
| `getAggregatedSourceSum()` | 963-980 | Aggregate period/YTD/GRAND from daily sums | ⚠️ Need to add to base builder |
| `buildHorizontalRowDualGroup()` | 885-941 | Build row with aggregation | ⚠️ Need variant for base builder |

**Strategy**: 
1. Reuse helpers that already exist in file (992-1018)
2. Add aggregation helpers (944-980) to base builder
3. Create `buildHorizontalRowWithAggregation()` based on `buildHorizontalRow()` (778-822)

---

## Work Objectives

### Core Objective
Enable Daily Report to properly handle N:N:N item mappings by aggregating data from multiple source rows and displaying grouped items with `(+N)` suffix.

### Concrete Deliverables
- Updated `buildPlanVsActualAoa()` function in `plan-vs-actual-builder.ts`
- 2 new helper functions: `getAggregatedSourceValue()`, `getAggregatedSourceSum()`
- Modified `buildHorizontalRow()` → `buildHorizontalRowWithAggregation()`
- Updated used key tracking: `.forEach()` on arrays instead of single-field check
- Test scenarios for 3:1:1, 1:3:1, and 1:1:1 mappings

### Definition of Done
- [ ] `pnpm lint` passes with no errors
- [ ] `npx tsc --noEmit` passes with no type errors
- [ ] `pnpm build` succeeds
- [ ] Manual test: 3:1:1 mapping shows 1 row with `(+2)` suffix
- [ ] Manual test: 1:1:1 mapping shows 1 row without suffix
- [ ] Manual test: 1:3:1 mapping shows 1 row with `(+2)` on LHP side
- [ ] Achievement % calculated from aggregated totals
- [ ] No duplicate rows for mapped items
- [ ] No console errors in browser

### Must Have
- Support for `rpItemNos[]`, `rpAwalItemNos[]`, `lhpItemNos[]` array fields
- Aggregation via SUM for all numeric columns (daily + period/YTD/GRAND)
- Display format: `"ITEM-001 (+N)"` when N > 0
- Backward compatible with single-value fields
- Used key tracking for all array items (prevent duplicates)

### Must NOT Have (Guardrails)
- No breaking changes to existing 1:1:1 mappings
- No duplicate rows for same cluster
- No changes to Daily Report UI component (logic-only change in builder)
- No performance degradation for typical dataset (<100 items/day)
- No changes to function signature (keep same 5 parameters)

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
Task 1: Add aggregation helpers (getAggregatedSourceValue, getAggregatedSourceSum)
  └─ Copy from DualPlan (lines 944-980)
  └─ Place after existing helpers in file

Task 2: Update buildPlanVsActualAoa() mapping loop (lines 76-108)
  └─ Replace single-field reads with getSourceItemNos()
  └─ Collect multiple rows with collectRowsByLineAndItemNos()
  └─ Build aggregated row with new helper
  └─ Mark all used keys with .forEach() on arrays

Task 3: Create buildHorizontalRowWithAggregation()
  └─ Based on buildHorizontalRow() (lines 778-822)
  └─ Accept arrays of rows instead of single rows
  └─ Call getAggregatedSourceValue() for daily cols
  └─ Call getAggregatedSourceSum() for period/YTD/GRAND cols
  └─ Apply buildGroupMetaDisplay() for (+N) suffix

Task 4: Test & verify
  └─ Typecheck + lint + build
  └─ Manual browser test with 3:1:1, 1:3:1, 1:1:1 mappings
  └─ Verify no duplicate rows
  └─ Verify achievement % correct
```

---

## TODOs

> Implementation + Test = ONE Task. Never separate.
> EVERY task MUST have: Recommended Agent Profile + Parallelization info + QA Scenarios.

- [ ] 1. **Add aggregation helper functions (copy from DualPlan)**

  **What to do**:
  Add these 2 helper functions after line 1061 (end of file, before exports):
  
  ```typescript
  // 1. getAggregatedSourceValue() - COPY from lines 944-961
  //    Purpose: SUM values from multiple source rows for daily columns
  //    Signature: (sourceRows: CellValue[][], desc: ColDescriptor, resolver: SourceRowResolver) => CellValue
  
  // 2. getAggregatedSourceSum() - COPY from lines 963-980
  //    Purpose: Aggregate period/YTD/GRAND from daily sums
  //    Signature: (sourceRows: CellValue[][], dailyIndices: number[], resolver: SourceRowResolver) => CellValue
  ```
  
  **Implementation Notes**:
  - Copy exact code from DualPlan (no modifications needed)
  - These functions are generic and work with any builder
  - No dependencies on DualPlan-specific logic
  
  **Must NOT do**:
  - Change aggregation formula (must be SUM, not AVG)
  - Aggregate across different lines (keep line-scoped)
  - Modify function signatures

  **Recommended Agent Profile**:
  - **Category**: `quick` - Pure copy-paste, no modification
  - **Skills**: `[]`
  
  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Parallel Group**: Sequential (Task 1)
  - **Blocks**: Task 2, 3
  - **Blocked By**: None (can start immediately)

  **References**:
  - `plan-vs-actual-builder.ts:944-961` - `getAggregatedSourceValue()` (copy exact)
  - `plan-vs-actual-builder.ts:963-980` - `getAggregatedSourceSum()` (copy exact)

  **Acceptance Criteria**:
  - [ ] `getAggregatedSourceValue()` returns SUM of all matching rows
  - [ ] `getAggregatedSourceSum()` aggregates from daily indices
  - [ ] Both functions handle empty arrays gracefully (return null)
  - [ ] No TypeScript errors
  - [ ] No lint warnings

  **QA Scenarios**:

  ```
  Scenario: Typecheck passes with aggregation helpers
    Tool: Bash (typecheck)
    Preconditions: Both helper functions added to file
    Steps:
      1. Run: npx tsc --noEmit
      2. Verify exit code 0
    Expected Result: No type errors
    Evidence: .sisyphus/evidence/task-1-typecheck.txt

  Scenario: Build succeeds with aggregation helpers
    Tool: Bash (build)
    Preconditions: Both helper functions added
    Steps:
      1. Run: pnpm build
      2. Check "Compiled successfully"
    Expected Result: Build passes
    Evidence: .sisyphus/evidence/task-1-build.txt
  ```

  **Commit**: NO (part of larger refactoring, commit all at end)

- [ ] 2. **Update `buildPlanVsActualAoa()` mapping loop (lines 76-108)**

  **What to do**:
  Replace the entire mapping loop (lines 76-108) with array-aware logic:
  
  ```typescript
  // OLD CODE (lines 77-108) - DELETE THIS:
  for (const m of mappings) {
    const line = normalizeLineCode(m.lineCode || resolveGroupLine(m))
    const rpDataRow = m.rpItemNo
      ? (rpRowMap.get(m.rpItemNo) ?? []).find((row) => normalizeLineCode(String(row[0] ?? '')) === line)
      : undefined
    const lhpDataRow = m.lhpItemNo
      ? (lhpRowMap.get(m.lhpItemNo) ?? []).find((row) => normalizeLineCode(String(row[0] ?? '')) === line)
      : undefined
    // ... (delete all of this)
  }
  
  // NEW CODE - INSERT THIS:
  for (const m of mappings) {
    const line = normalizeLineCode(m.lineCode || resolveGroupLine(m))
    
    // Use array helpers (already exist in file)
    const rpItemNos = getSourceItemNos(m, "rpUpdate")  // returns string[]
    const lhpItemNos = getSourceItemNos(m, "lhp")      // returns string[]
    
    // Collect ALL matching rows (not just first)
    const rpRows = collectRowsByLineAndItemNos(rpRowMap, rpItemNos, line)
    const lhpRows = collectRowsByLineAndItemNos(lhpRowMap, lhpItemNos, line)
    
    const hasRp = rpRows.length > 0
    const hasLhp = lhpRows.length > 0
    const rank = hasRp && hasLhp ? 0 : hasRp ? 1 : 2
    
    // Build display names with (+N) suffix
    const [rpDisplayNo, rpDisplayName] = buildGroupMetaDisplay(
      rpItemNos,
      getSourceItemNames(m, "rpUpdate"),
      "—",
      "(Tanpa pasangan)",
    )
    const [lhpDisplayNo, lhpDisplayName] = buildGroupMetaDisplay(
      lhpItemNos,
      getSourceItemNames(m, "lhp"),
      "—",
      "(Tanpa pasangan)",
    )
    
    // Build aggregated row (new helper from Task 3)
    const row = buildHorizontalRowWithAggregation(
      line,
      rpDisplayNo, rpDisplayName,
      lhpDisplayNo, lhpDisplayName,
      rpRows, lhpRows,
      descriptors,
      rpResolver, lhpResolver,
    )
    
    groups.push({
      line,
      rank,
      sortCode: m.groupName || rpItemNos[0] || lhpItemNos[0] || "",
      actualItemName: lhpDisplayName || "",
      row,
    })
    
    // Mark ALL as used (not just first) - CRITICAL for duplicate prevention
    rpItemNos.forEach((itemNo) => usedRpNos.add(makeLineItemKey(line, itemNo)))
    lhpItemNos.forEach((itemNo) => usedLhpNos.add(makeLineItemKey(line, itemNo)))
  }
  ```
  
  **Must NOT do**:
  - Change function signature (keep same 5 parameters)
  - Modify Daily Report UI components
  - Break existing single-field mappings
  
  **Recommended Agent Profile**:
  - **Category**: `quick` - Pattern exists, follow DualPlan example
  - **Skills**: `[]`
  
  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Parallel Group**: Sequential (Task 2)
  - **Blocks**: Task 3
  - **Blocked By**: Task 1

  **References**:
  - `plan-vs-actual-builder.ts:232-291` - DualPlan mapping loop (EXACT PATTERN)
  - `plan-vs-actual-builder.ts:76-108` - Current loop to REPLACE
  - `plan-vs-actual-builder.ts:992-996` - `getSourceItemNos()` helper
  - `plan-vs-actual-builder.ts:982-990` - `collectRowsByLineAndItemNos()` helper
  - `plan-vs-actual-builder.ts:1004-1018` - `buildGroupMetaDisplay()` helper

  **Acceptance Criteria**:
  - [ ] Mapping loop reads array fields via `getSourceItemNos()`
  - [ ] Collects multiple rows via `collectRowsByLineAndItemNos()`
  - [ ] Builds display names with `buildGroupMetaDisplay()`
  - [ ] Calls `buildHorizontalRowWithAggregation()` (from Task 3)
  - [ ] Marks all used keys via `.forEach()` on arrays
  - [ ] Falls back to single fields if arrays empty
  - [ ] No TypeScript errors
  - [ ] No lint warnings

  **QA Scenarios**:

  ```
  Scenario: Typecheck passes with updated mapping loop
    Tool: Bash (typecheck)
    Preconditions: Mapping loop updated with array support
    Steps:
      1. Run: npx tsc --noEmit
      2. Verify exit code 0
    Expected Result: No type errors
    Evidence: .sisyphus/evidence/task-2-typecheck.txt
  ```

  **Commit**: NO (part of larger refactoring)

- [ ] 3. **Create `buildHorizontalRowWithAggregation()` helper**

  **What to do**:
  Create new helper function based on `buildHorizontalRow()` (lines 778-822):
  
  ```typescript
  function buildHorizontalRowWithAggregation(
    line: string,
    rpItemNo: string,      // Changed: can include "(+N)" suffix
    rpItemName: string,
    lhpItemNo: string,
    lhpItemName: string,
    rpSourceRows: CellValue[][],  // Changed: array of rows
    lhpSourceRows: CellValue[][],
    descriptors: ColDescriptor[],
    rpResolver: SourceRowResolver,
    lhpResolver: SourceRowResolver,
  ): CellValue[] {
    const row: CellValue[] = [line, rpItemNo, rpItemName, lhpItemNo, lhpItemName]
  
    for (const desc of descriptors) {
      if (!desc.include) continue
  
      let rpVal: CellValue
      let lhpVal: CellValue
  
      if (desc.type === 'daily') {
        // Use aggregation helper for daily columns
        rpVal = getAggregatedSourceValue(rpSourceRows, desc, rpResolver)
        lhpVal = getAggregatedSourceValue(lhpSourceRows, desc, lhpResolver)
      } else if (desc.recalcDailyIndices.length > 0) {
        // Use aggregation helper for period/YTD/GRAND
        rpVal = getAggregatedSourceSum(rpSourceRows, desc.recalcDailyIndices, rpResolver)
        lhpVal = getAggregatedSourceSum(lhpSourceRows, desc.recalcDailyIndices, lhpResolver)
      } else {
        // Fallback to single-row logic (backward compat)
        rpVal = rpResolver.getValue(rpSourceRows[0], desc)
        lhpVal = lhpResolver.getValue(lhpSourceRows[0], desc)
      }
  
      row.push(rpVal, lhpVal)
  
      if (desc.type !== 'daily') {
        row.push(calcPercentage(rpVal, lhpVal))
      }
    }
  
    return row
  }
  ```
  
  **Must NOT do**:
  - Change column order or structure
  - Break percentage calculation
  - Aggregate across different lines

  **Recommended Agent Profile**:
  - **Category**: `quick` - Modify existing pattern
  - **Skills**: `[]`
  
  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Parallel Group**: Sequential (Task 3)
  - **Blocks**: Task 4
  - **Blocked By**: Task 2

  **References**:
  - `plan-vs-actual-builder.ts:778-822` - `buildHorizontalRow()` (base to modify)
  - `plan-vs-actual-builder.ts:885-941` - `buildHorizontalRowDualGroup()` (advanced example)

  **Acceptance Criteria**:
  - [ ] Function accepts arrays of source rows
  - [ ] Calls `getAggregatedSourceValue()` for daily columns
  - [ ] Calls `getAggregatedSourceSum()` for period/YTD/GRAND
  - [ ] Handles empty arrays gracefully (returns null values)
  - [ ] Preserves column order and structure
  - [ ] No TypeScript errors
  - [ ] No lint warnings

  **QA Scenarios**:

  ```
  Scenario: Build succeeds with new helper function
    Tool: Bash (build)
    Preconditions: buildHorizontalRowWithAggregation() added
    Steps:
      1. Run: pnpm build
      2. Check "Compiled successfully"
    Expected Result: Build passes
    Evidence: .sisyphus/evidence/task-3-build.txt
  ```

  **Commit**: NO (group with Tasks 1-2-4)

- [ ] 4. **Manual browser testing with real mapping scenarios**

  **What to do**:
  - Start dev server: `pnpm dev`
  - Open browser to `http://localhost:3113`
  - Navigate to Daily Report tab
  - Test 3 scenarios:
    1. **3:1:1 mapping**: Verify 1 row with `(+2)` suffix, aggregated totals
    2. **1:1:1 mapping**: Verify 1 row without suffix, correct values
    3. **1:3:1 mapping**: Verify 1 row with `(+2)` on LHP side
  - For each scenario:
    - Click "Load Produk dari Rekap"
    - Verify product list shows aggregated data
    - Verify achievement % calculated correctly
    - Check browser console for errors
  
  **Must NOT do**:
  - Skip any test scenario
  - Modify test data in Firestore manually
  - Test without typecheck + lint + build passing

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high` - Manual QA requires browser interaction
  - **Skills**: [`/playwright`] - For browser automation if needed
  
  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Parallel Group**: Sequential (Task 4)
  - **Blocks**: None (final task)
  - **Blocked By**: Task 3

  **References**:
  - `features/production-flow/daily-report/ui/daily-report-tab.tsx` - Daily Report UI
  - `features/production-flow/daily-report/ui/hooks/use-daily-report-tab-actions.ts:48-114` - `handleLoadProdukFromRekap()`
  - `features/production-flow/daily-report/ui/components/daily-report-form-content.tsx:390` - Load button

  **Acceptance Criteria**:
  - [ ] 3:1:1 mapping shows 1 row with `(+2)` suffix
  - [ ] Aggregated Plan = SUM of all 3 RP items
  - [ ] Aggregated Actual = SUM of all matched LHP items
  - [ ] Achievement % = (Total Actual / Total Plan) * 100
  - [ ] 1:1:1 mapping shows 1 row without suffix
  - [ ] 1:3:1 mapping shows 1 row with `(+2)` on LHP side
  - [ ] "Load Produk dari Rekap" shows aggregated product list
  - [ ] No console errors in browser
  - [ ] No TypeScript errors
  - [ ] No lint errors
  - [ ] Build succeeds

  **QA Scenarios**:

  ```
  Scenario: 3:1:1 mapping displays correctly in browser
    Tool: Playwright
    Preconditions: 
      - Dev server running on port 3113
      - Test mapping exists in Firestore: rpItemNos=["A","B","C"], lhpItemNos=["X"]
    Steps:
      1. Navigate to /projects/{projectId}/production-flow
      2. Click "Daily Report" tab
      3. Select date with 3:1:1 mapping
      4. Click "Load Produk dari Rekap" button
      5. Wait for table to populate
      6. Take screenshot of product list
    Expected Result: 
      - 1 row showing "TANGO-001 (+2)" in Plan ITEM NO column
      - Plan value = SUM of all 3 items (e.g., 450)
      - Actual value populated from LHP
      - Achievement badge shows correct %
    Failure Indicators: 
      - 3 separate rows (fragmentation bug)
      - No (+2) suffix
      - Wrong totals
    Evidence: .sisyphus/evidence/task-4-3to1-mapping.png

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
    Evidence: .sisyphus/evidence/task-4-1to1-mapping.png

  Scenario: Achievement % calculated from aggregated totals
    Tool: Playwright
    Preconditions: 3:1:1 mapping with known values (e.g., 100+150+200=450 plan, 90 actual)
    Steps:
      1. Load produk from rekap
      2. Read Plan total from badge
      3. Read Actual total from badge
      4. Read Achievement % from badge
      5. Calculate expected: (90 / 450) * 100 = 20%
    Expected Result: Displayed % matches calculation (±0.01% rounding)
    Evidence: .sisyphus/evidence/task-4-achievement.png

  Scenario: 1:3:1 mapping (LHP aggregation)
    Tool: Playwright
    Preconditions: Mapping with 1 RP item, 3 LHP items
    Steps:
      1. Load produk from rekap
      2. Verify row shows "LHP-ITEM (+2)" on Actual side
      3. Verify Actual value = SUM of all 3 LHP items
    Expected Result: 
      - 1 row with `(+2)` suffix on LHP side
      - Actual = aggregated total
    Evidence: .sisyphus/evidence/task-4-1to3-mapping.png
  ```

  **Commit**: YES (final commit with all changes)
  - Message: `feat(daily-report): add N:N:N mapping support with aggregation`
  - Files: `features/production-flow/data/plan-vs-actual-builder.ts`
  - Pre-commit: `npx tsc --noEmit && pnpm lint && pnpm build`

---

## Final Verification Wave

> 4 review agents run in PARALLEL. ALL must APPROVE. Present consolidated results to user and get explicit "okay" before completing.

- [ ] F1. **Plan Compliance Audit** — `oracle`
  Verify all "Must Have" features implemented: array field support, aggregation logic, (+N) suffix, backward compatibility. Check "Must NOT Have" compliance: no breaking changes, no duplicates, no UI changes. Verify evidence files exist.
  Output: `Must Have [5/5] | Must NOT Have [5/5] | Tasks [4/4] | VERDICT: APPROVE/REJECT`

- [ ] F2. **Code Quality Review** — `unspecified-high`
  Run `npx tsc --noEmit` + `pnpm lint` + `pnpm build`. Check for: `as any`, `@ts-ignore`, empty catches, console.log, unused imports. Verify no AI slop patterns.
  Output: `Build [PASS/FAIL] | Lint [PASS/FAIL] | Typecheck [PASS/FAIL] | VERDICT`

- [ ] F3. **Real Manual QA** — `unspecified-high` (+ `playwright` skill)
  Execute all QA scenarios from Task 4. Test 3:1:1, 1:3:1, 1:1:1 mappings. Verify aggregation, display, and achievement %. Save screenshots to `.sisyphus/evidence/final-qa/`.
  Output: `Scenarios [4/4 pass] | Aggregation [CORRECT] | Display [CORRECT] | VERDICT`

- [ ] F4. **Scope Fidelity Check** — `deep`
  Verify each task's "What to do" matches actual diff. Check no cross-task contamination. Detect unaccounted changes. Ensure only `plan-vs-actual-builder.ts` modified.
  Output: `Tasks [4/4 compliant] | Files [1 modified] | Unaccounted [CLEAN] | VERDICT`

---

## Commit Strategy

**Single atomic commit** (all changes in one file):
```
feat(daily-report): add N:N:N mapping support with aggregation

- Update buildPlanVsActualAoa() mapping loop to read array fields
- Add getAggregatedSourceValue() and getAggregatedSourceSum() helpers
- Create buildHorizontalRowWithAggregation() for multi-row aggregation
- Apply buildGroupMetaDisplay() for (+N) suffix on grouped items
- Track all used item keys to prevent duplicate unmatched rows
- Backward compatible with existing 1:1:1 mappings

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
- 1:3:1 mappings show `(+2)` on LHP side

**Monitoring:**
- Check for user reports of "missing data" (could indicate aggregation bug)
- Monitor Daily Report load time (should not degrade noticeably)
- Verify achievement % accuracy matches PVA tab

**Troubleshooting:**
- If fragmentation persists: check if mapping arrays populated in Firestore
- If (+N) suffix missing: verify buildGroupMetaDisplay() called with correct arrays
- If aggregation wrong: check getAggregatedSourceValue() SUM logic
