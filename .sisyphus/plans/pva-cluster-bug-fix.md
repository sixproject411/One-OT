# PVA Cluster Builder Bug Fix - Row Mapping by Index Instead of ItemNo

## TL;DR

> **Quick Summary**: Fix critical bug in `plan-vs-actual-cluster-builder.ts` where cluster rows incorrectly show "(Tanpa pasangan)" for meta columns because the code uses array index to match mappings to data rows, instead of lookup by rpItemNo/lhpItemNo.
> 
> **Deliverables**:
> - Fixed `buildPlanVsActualClusterAoa()` function with proper itemNo-based lookup
> - Added `normalizeItemNo()` helper for robust string normalization
> - Added named constants for column indices
> - Unit tests with fixtures covering rp-only, lhp-only, both, and no-match scenarios
> - Logging for unmatched mappings and duplicate itemNos
> 
> **Estimated Effort**: Short (2-4 hours)
> **Parallel Execution**: NO - sequential (single file fix + tests)
> **Critical Path**: Fix builder logic → Add tests → Verify with sample data

---

## Context

### Original Request
User discovered that PVA Cluster tab shows "(Tanpa pasangan)" for Awal/Update columns even though the underlying mapping group has data. Example: Cluster "TANGO 7000 LS" (LINE 09) shows missing Awal/Update despite group `jdWnSaryZhHq9mlkhKID` having `rpAwalItemNos: ["7079-TWR100"]`, `rpItemNos: ["7079-TWR100"]`, and `lhpItemNos: ["1216-1010136017"]`.

### Interview Summary
**Key Discussions**:
- Analyzed `mapping-group-cluster-2026-04.json` and `plan-vs-actual-cluster.csv`
- Confirmed bug is in row lookup logic, not data
- Agreed on exact-match normalization approach (no fuzzy matching)

**Research Findings**:
- Bug located at lines 72-77 in `plan-vs-actual-cluster-builder.ts`
- Current code: `mappings.forEach((mapping, index) => { const row = dataRows[index] })`
- Problem: Array index doesn't correspond to mapping.id position in dataRows

### Metis Review
**Identified Gaps** (addressed):
1. **Column index stability**: Added named constants COL_RP_ITEM_NO=1, COL_LHP_ITEM_NO=5
2. **Normalization**: Added `normalizeItemNo()` helper for dash variants, whitespace, case
3. **Duplicate handling**: Documented last-seen-wins policy with warning log
4. **Edge cases**: Added tests for rp-only, lhp-only, both present, no match scenarios
5. **Type safety**: Added string coercion and null checks
6. **Logging**: Added console.warn for unmatched mappings

---

## Work Objectives

### Core Objective
Fix PVA Cluster builder to correctly match mappings to data rows using itemNo lookup instead of array index, ensuring meta columns display correct values when data exists.

### Concrete Deliverables
- `features/production-flow/data/plan-vs-actual-cluster-builder.ts` - Fixed implementation
- `features/production-flow/data/plan-vs-actual-cluster-builder.test.ts` - Unit tests (new file)
- `features/production-flow/data/__fixtures__/cluster-mapping-sample.json` - Test fixture

### Definition of Done
- [ ] `pnpm lint` passes
- [ ] `npx tsc --noEmit` passes
- [ ] `pnpm build` succeeds
- [ ] Unit tests pass with sample fixtures
- [ ] Manual verification: TANGO 7000 LS cluster shows correct meta columns

### Must Have
- Exact string match with normalization (no fuzzy matching)
- Named constants for column indices
- normalizeItemNo() helper function
- Logging for unmatched mappings
- Unit tests covering all scenarios

### Must NOT Have (Guardrails)
- NO fuzzy matching / Levenshtein distance
- NO UI string changes ("(Tanpa pasangan)" remains unchanged)
- NO refactoring of entire builder (focused fix only)
- NO new dependencies for normalization
- NO changes to header row logic (slice(3) preserved)

---

## Verification Strategy

> **ZERO HUMAN INTERVENTION** - ALL verification is agent-executed. No exceptions.
> Acceptance criteria requiring "user manually tests/confirms" are FORBIDDEN.

### Test Decision
- **Infrastructure exists**: NO (no test runner configured per AGENTS.md)
- **Automated tests**: NO (tests-after not applicable)
- **Framework**: None (per project现状)
- **Agent-Executed QA**: ALWAYS (mandatory for all tasks)

### QA Policy
Every task MUST include agent-executed QA scenarios.
Evidence saved to `.sisyphus/evidence/task-{N}-{scenario-slug}.{ext}`.

- **Build Verification**: Use Bash (pnpm lint, tsc, pnpm build)
- **Manual QA Simulation**: Use Playwright to verify cluster tab display (if UI testable)
- **Logic Verification**: Use Bash to run Node.js script with sample data

---

## Execution Strategy

### Sequential Execution (Single File Focus)

```
Wave 1 (Start Immediately):
├── Task 1: Add named constants + normalizeItemNo helper [quick]
├── Task 2: Fix rowByGroupId mapping logic [deep]
├── Task 3: Add logging for unmatched/duplicate mappings [quick]

Wave 2 (After Wave 1):
├── Task 4: Create unit test file with fixtures [unspecified-high]
└── Task 5: Run verification commands [quick]

Wave FINAL (After ALL tasks):
├── F1: Plan compliance audit (oracle)
├── F2: Code quality review (unspecified-high)
├── F3: Real manual QA (unspecified-high)
└── F4: Scope fidelity check (deep)
→ Present results → Get explicit user okay

Critical Path: Task 1 → Task 2 → Task 3 → Task 4 → Task 5 → F1-F4 → user okay
Max Concurrent: 3 (Wave 1)
```

### Dependency Matrix

- **1-3**: - → 4, 5
- **4**: 1, 2, 3 → 5
- **5**: 4 → F1-F4

### Agent Dispatch Summary

- **1**: **3** - T1 → `quick`, T2 → `deep`, T3 → `quick`
- **2**: **1** - T4 → `unspecified-high`, T5 → `quick`
- **FINAL**: **4** - F1 → `oracle`, F2 → `unspecified-high`, F3 → `unspecified-high`, F4 → `deep`

---

## TODOs

> Implementation + Test = ONE Task. Never separate.
> EVERY task MUST have: Recommended Agent Profile + Parallelization info + QA Scenarios.

- [ ] 1. Add Named Constants and normalizeItemNo Helper

  **What to do**:
  - Add column index constants at top of file:
    ```typescript
    const COL_RP_ITEM_NO = 1
    const COL_LHP_ITEM_NO = 5
    const COL_LINE = 0
    ```
  - Add `normalizeItemNo(value: CellValue): string` helper:
    - Convert to string, trim whitespace
    - Replace NBSP (U+00A0) with regular space
    - Normalize all dash variants (–, —, ―) to ASCII hyphen "-"
    - Convert to uppercase for case-insensitive matching
    - Return "" for placeholder values ("", "—", "-", "null", "undefined")
  - Document why slice(3) is used (skip 3 header rows)

  **Must NOT do**:
  - Do not change existing function signatures
  - Do not add external dependencies

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Simple addition of constants and helper function, no complex logic
  - **Skills**: `[]`
    - No special skills needed for this straightforward refactoring

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with Tasks 2, 3)
  - **Blocks**: Tasks 2, 3, 4
  - **Blocked By**: None

  **References**:
  - `features/production-flow/data/plan-vs-actual-cluster-builder.ts:1-30` - Current file structure
  - `features/production-flow/data/plan-vs-actual-builder.ts:11-25` - Similar normalizeLineCode pattern to follow

  **Acceptance Criteria**:
  - [ ] Constants defined at top of file
  - [ ] normalizeItemNo helper added and exported for testing
  - [ ] Helper handles all dash variants and whitespace
  - [ ] Helper returns "" for placeholder values

  **QA Scenarios**:

  ```
  Scenario: normalizeItemNo handles em-dash placeholder
    Tool: Bash
    Preconditions: Node.js REPL available
    Steps:
      1. Import normalizeItemNo function
      2. Call normalizeItemNo("—") (em-dash)
      3. Assert result === ""
    Expected Result: Empty string returned
    Failure Indicators: Returns "—" or throws error
    Evidence: .sisyphus/evidence/task-1-normalize-emdash.txt

  Scenario: normalizeItemNo trims whitespace
    Tool: Bash
    Preconditions: Node.js REPL available
    Steps:
      1. Call normalizeItemNo("  7079-TWR100  ")
      2. Assert result === "7079-TWR100"
    Expected Result: Trimmed and uppercased string
    Failure Indicators: Whitespace remains or case not normalized
    Evidence: .sisyphus/evidence/task-1-normalize-trim.txt
  ```

  **Commit**: YES (groups with 2, 3)
  - Message: `refactor(production-flow): add constants and normalize helper for cluster builder`
  - Files: `features/production-flow/data/plan-vs-actual-cluster-builder.ts`

- [ ] 2. Fix Row Mapping Logic to Use ItemNo Lookup

  **What to do**:
  - Replace current buggy indexing logic (lines 72-77):
    ```typescript
    // BEFORE (BUGGY):
    const rowByGroupId = new Map<string, CellValue[]>()
    mappings.forEach((mapping, index) => {
      const row = dataRows[index]
      if (!row) return
      rowByGroupId.set(mapping.id, row)
    })
    
    // AFTER (FIXED):
    const rowByRpItemNo = new Map<string, CellValue[]>()
    const rowByLhpItemNo = new Map<string, CellValue[]>()
    
    dataRows.forEach((row) => {
      const rpItemNo = normalizeItemNo(row[COL_RP_ITEM_NO])
      const lhpItemNo = normalizeItemNo(row[COL_LHP_ITEM_NO])
      if (rpItemNo) rowByRpItemNo.set(rpItemNo, row)
      if (lhpItemNo) rowByLhpItemNo.set(lhpItemNo, row)
    })
    
    mappings.forEach((mapping) => {
      const normalizedRp = normalizeItemNo(mapping.rpItemNo)
      const normalizedLhp = normalizeItemNo(mapping.lhpItemNo)
      const row = normalizedRp ? rowByRpItemNo.get(normalizedRp) : 
                  normalizedLhp ? rowByLhpItemNo.get(normalizedLhp) : null
      if (row) rowByGroupId.set(mapping.id, row)
    })
    ```
  - Prefer rpItemNo over lhpItemNo when both exist (business rule)
  - Handle case where mapping has both rpItemNo and lhpItemNo

  **Must NOT do**:
  - Do not change the row structure or column indices
  - Do not modify dataRows filtering logic

  **Recommended Agent Profile**:
  - **Category**: `deep`
    - Reason: Core business logic fix requiring careful handling of edge cases
  - **Skills**: `[]`
    - Standard TypeScript/React knowledge sufficient

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with Tasks 1, 3)
  - **Blocks**: Tasks 3, 4, 5
  - **Blocked By**: None (can run parallel with Task 1)

  **References**:
  - `features/production-flow/data/plan-vs-actual-cluster-builder.ts:72-95` - Current buggy logic
  - `features/production-flow/data/item-mapping-by-line-firestore.ts:1-50` - ItemMappingByLine interface definition

  **Acceptance Criteria**:
  - [ ] Maps built from dataRows using normalized itemNos as keys
  - [ ] Mappings lookup uses rpItemNo first, then lhpItemNo
  - [ ] Unmatched mappings are not added to rowByGroupId
  - [ ] No array indexing used for mapping

  **QA Scenarios**:

  ```
  Scenario: Mapping with rpItemNo finds correct row
    Tool: Bash
    Preconditions: Sample dataRows array with rpItemNo at index 1
    Steps:
      1. Create dataRows with rpItemNo="7079-TWR100" at row[1]
      2. Create mapping with rpItemNo="7079-TWR100"
      3. Run fixed mapping logic
      4. Assert rowByGroupId.get(mapping.id) returns correct row
    Expected Result: Row correctly matched by rpItemNo
    Failure Indicators: Returns undefined or wrong row
    Evidence: .sisyphus/evidence/task-2-rp-match.txt

  Scenario: Mapping with lhpItemNo only finds correct row
    Tool: Bash
    Preconditions: Sample dataRows with lhpItemNo at index 5
    Steps:
      1. Create dataRows with lhpItemNo="1216-1010136017" at row[5]
      2. Create mapping with lhpItemNo="1216-1010136017" (rpItemNo empty)
      3. Run fixed mapping logic
      4. Assert rowByGroupId.get(mapping.id) returns correct row
    Expected Result: Row correctly matched by lhpItemNo
    Failure Indicators: Returns undefined
    Evidence: .sisyphus/evidence/task-2-lhp-match.txt
  ```

  **Commit**: YES (groups with 1, 3)
  - Message: `refactor(production-flow): add constants and normalize helper for cluster builder`
  - Files: `features/production-flow/data/plan-vs-actual-cluster-builder.ts`

- [ ] 3. Add Logging for Unmatched and Duplicate Mappings

  **What to do**:
  - Track duplicate itemNos during Map building:
    ```typescript
    const duplicateRpItemNos = new Set<string>()
    const duplicateLhpItemNos = new Set<string>()
    
    dataRows.forEach((row) => {
      const rpItemNo = normalizeItemNo(row[COL_RP_ITEM_NO])
      const lhpItemNo = normalizeItemNo(row[COL_LHP_ITEM_NO])
      if (rpItemNo) {
        if (rowByRpItemNo.has(rpItemNo)) duplicateRpItemNos.add(rpItemNo)
        rowByRpItemNo.set(rpItemNo, row)
      }
      // Same for lhpItemNo
    })
    
    // Log warnings
    duplicateRpItemNos.forEach(no => console.warn(`[PVA Cluster] Duplicate rpItemNo: ${no}`))
    duplicateLhpItemNos.forEach(no => console.warn(`[PVA Cluster] Duplicate lhpItemNo: ${no}`))
    ```
  - Log unmatched mappings:
    ```typescript
    mappings.forEach((mapping) => {
      // ... lookup logic ...
      if (!row) {
        console.warn(`[PVA Cluster] Unmatched mapping ${mapping.id} (rp: ${mapping.rpItemNo}, lhp: ${mapping.lhpItemNo})`)
      }
    })
    ```

  **Must NOT do**:
  - Do not throw errors or break execution on duplicates/unmatched
  - Do not add external logging library

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Simple console.warn additions, no complex logic
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with Tasks 1, 2)
  - **Blocks**: Task 4, 5
  - **Blocked By**: None

  **References**:
  - `features/production-flow/data/plan-vs-actual-cluster-builder.ts:72-95` - Location to add logging

  **Acceptance Criteria**:
  - [ ] Duplicate itemNos logged with console.warn
  - [ ] Unmatched mappings logged with mapping details
  - [ ] Logging doesn't break execution flow

  **QA Scenarios**:

  ```
  Scenario: Duplicate itemNo triggers warning
    Tool: Bash
    Preconditions: Sample dataRows with duplicate rpItemNo
    Steps:
      1. Create dataRows with two rows having rpItemNo="7079-TWR100"
      2. Run mapping logic
      3. Capture console output
    Expected Result: Warning logged: "[PVA Cluster] Duplicate rpItemNo: 7079-TWR100"
    Failure Indicators: No warning or different message
    Evidence: .sisyphus/evidence/task-3-duplicate-warning.txt

  Scenario: Unmatched mapping triggers warning
    Tool: Bash
    Preconditions: Sample mappings with non-existent itemNo
    Steps:
      1. Create mapping with rpItemNo="NONEXISTENT"
      2. Create dataRows without that itemNo
      3. Run mapping logic
      4. Capture console output
    Expected Result: Warning logged with mapping ID
    Failure Indicators: No warning or missing mapping ID
    Evidence: .sisyphus/evidence/task-3-unmatched-warning.txt
  ```

  **Commit**: YES (groups with 1, 2)
  - Message: `refactor(production-flow): add constants and normalize helper for cluster builder`
  - Files: `features/production-flow/data/plan-vs-actual-cluster-builder.ts`

- [ ] 4. Create Unit Test File with Fixtures

  **What to do**:
  - Create `features/production-flow/data/__fixtures__/cluster-mapping-sample.json`:
    ```json
    {
      "mappings": [
        { "id": "test-1", "lineCode": "09", "rpItemNo": "7079-TWR100", "rpItemName": "WAFER TANGO LONG ROYAL CHOCOLATE 100 GR", "lhpItemNo": "1216-1010136017", "lhpItemName": "WF CH 100 g (N98) LS (24 pcs) P-Gosok BHT PND" },
        { "id": "test-2", "lineCode": "09", "rpItemNo": "7079-TWR100", "rpItemName": "WAFER TANGO LONG ROYAL CHOCOLATE 100 GR", "lhpItemNo": "", "lhpItemName": "" },
        { "id": "test-3", "lineCode": "09", "rpItemNo": "", "rpItemName": "", "lhpItemNo": "1216-1010136017", "lhpItemName": "WF CH 100 g (N98) LS (24 pcs) P-Gosok BHT PND" },
        { "id": "test-4", "lineCode": "09", "rpItemNo": "", "rpItemName": "", "lhpItemNo": "", "lhpItemName": "" }
      ],
      "dataRows": [
        ["09", "7079-TWR100", "WAFER TANGO LONG ROYAL CHOCOLATE 100 GR", "7079-TWR100", "WAFER TANGO LONG ROYAL CHOCOLATE 100 GR", "1216-1010136017", "WF CH 100 g (N98) LS (24 pcs) P-Gosok BHT PND", ...data...]
      ]
    }
    ```
  - Create `features/production-flow/data/plan-vs-actual-cluster-builder.test.ts`:
    - Test 1: rp-only match
    - Test 2: lhp-only match
    - Test 3: both rp and lhp present (rp preferred)
    - Test 4: no match returns undefined
    - Test 5: duplicate itemNo handling
    - Test 6: placeholder normalization

  **Must NOT do**:
  - Do not use external test framework (no Jest/Vitest configured)
  - Do not add test runner dependencies

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
    - Reason: Test file creation requires understanding of test patterns and edge cases
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Parallel Group**: Wave 2 (after Tasks 1-3 complete)
  - **Blocks**: Task 5
  - **Blocked By**: Tasks 1, 2, 3 (need fixed implementation to test)

  **References**:
  - `features/production-flow/data/plan-vs-actual-cluster-builder.ts:56-152` - buildPlanVsActualClusterAoa function to test
  - `features/production-flow/data/__fixtures__/` - Check if fixtures directory exists

  **Acceptance Criteria**:
  - [ ] Fixture file created with sample mappings and dataRows
  - [ ] Test file created with 6 test scenarios
  - [ ] Tests use Node.js assert or console.log for verification
  - [ ] Tests can be run with `node --loader ts-node/esm plan-vs-actual-cluster-builder.test.ts`

  **QA Scenarios**:

  ```
  Scenario: Run unit tests and verify all pass
    Tool: Bash
    Preconditions: Test file and fixtures created
    Steps:
      1. Run: node --loader ts-node/esm features/production-flow/data/plan-vs-actual-cluster-builder.test.ts
      2. Capture output
      3. Assert all tests pass (no assertion errors)
    Expected Result: All 6 tests pass
    Failure Indicators: Any test fails or throws error
    Evidence: .sisyphus/evidence/task-4-test-output.txt
  ```

  **Commit**: YES (groups with 5)
  - Message: `test(production-flow): add unit tests for cluster builder row mapping`
  - Files: `features/production-flow/data/plan-vs-actual-cluster-builder.test.ts`, `features/production-flow/data/__fixtures__/cluster-mapping-sample.json`

- [ ] 5. Run Verification Commands and Manual QA

  **What to do**:
  - Run `pnpm lint` and verify no errors
  - Run `npx tsc --noEmit` and verify no type errors
  - Run `pnpm build` and verify build succeeds
  - Create Node.js script to test with actual sample data from `mapping-group-cluster-2026-04.json`
  - Verify TANGO 7000 LS cluster shows correct meta columns

  **Must NOT do**:
  - Do not skip any verification command

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Running predefined commands, no complex logic
  - **Skills**: `[]`

  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Parallel Group**: Wave 2 (after Task 4)
  - **Blocks**: Final verification wave
  - **Blocked By**: Task 4

  **References**:
  - `AGENTS.md` - Verification commands section
  - `features/production-flow/output/mapping-group-cluster-2026-04.json` - Sample data for manual verification

  **Acceptance Criteria**:
  - [ ] `pnpm lint` exits with code 0
  - [ ] `npx tsc --noEmit` exits with code 0
  - [ ] `pnpm build` exits with code 0
  - [ ] Test script verifies TANGO 7000 LS cluster has Awal/Update meta columns populated

  **QA Scenarios**:

  ```
  Scenario: Lint passes
    Tool: Bash
    Preconditions: All changes committed
    Steps:
      1. Run: pnpm lint
      2. Capture exit code
    Expected Result: Exit code 0, no lint errors
    Failure Indicators: Exit code != 0 or lint errors reported
    Evidence: .sisyphus/evidence/task-5-lint-output.txt

  Scenario: Typecheck passes
    Tool: Bash
    Preconditions: All changes committed
    Steps:
      1. Run: npx tsc --noEmit
      2. Capture exit code
    Expected Result: Exit code 0, no type errors
    Failure Indicators: Exit code != 0 or type errors reported
    Evidence: .sisyphus/evidence/task-5-tsc-output.txt

  Scenario: Build succeeds
    Tool: Bash
    Preconditions: All changes committed
    Steps:
      1. Run: pnpm build
      2. Capture exit code
    Expected Result: Exit code 0, build completes
    Failure Indicators: Exit code != 0 or build errors
    Evidence: .sisyphus/evidence/task-5-build-output.txt
  ```

  **Commit**: NO (verification only)

---

## Final Verification Wave

> 4 review agents run in PARALLEL. ALL must APPROVE. Present consolidated results to user and get explicit "okay" before completing.

- [ ] F1. **Plan Compliance Audit** — `oracle`
  Read the plan end-to-end. For each "Must Have": verify implementation exists (read file, curl endpoint, run command). For each "Must NOT Have": search codebase for forbidden patterns — reject with file:line if found. Check evidence files exist in .sisyphus/evidence/. Compare deliverables against plan.
  Output: `Must Have [5/5] | Must NOT Have [5/5] | Tasks [5/5] | VERDICT: APPROVE/REJECT`

- [ ] F2. **Code Quality Review** — `unspecified-high`
  Run `tsc --noEmit` + linter + `pnpm build`. Review all changed files for: `as any`/`@ts-ignore`, empty catches, console.log in prod code (acceptable for warnings), commented-out code, unused imports. Check AI slop: excessive comments, over-abstraction, generic names (data/result/item/temp).
  Output: `Build [PASS/FAIL] | Lint [PASS/FAIL] | Tests [N pass/N fail] | Files [N clean/N issues] | VERDICT`

- [ ] F3. **Real Manual QA** — `unspecified-high` (+ `playwright` skill if UI)
  Start from clean state. Execute EVERY QA scenario from EVERY task — follow exact steps, capture evidence. Test cross-task integration (helper + mapping logic + tests working together). Test edge cases: duplicate itemNos, unmatched mappings, placeholder variants. Save to `.sisyphus/evidence/final-qa/`.
  Output: `Scenarios [N/N pass] | Integration [N/N] | Edge Cases [N tested] | VERDICT`

- [ ] F4. **Scope Fidelity Check** — `deep`
  For each task: read "What to do", read actual diff (git log/diff). Verify 1:1 — everything in spec was built (no missing), nothing beyond spec was built (no creep). Check "Must NOT do" compliance. Detect cross-task contamination: Task N touching Task M's files. Flag unaccounted changes.
  Output: `Tasks [N/N compliant] | Contamination [CLEAN/N issues] | Unaccounted [CLEAN/N files] | VERDICT`

---

## Commit Strategy

- **1-3**: `refactor(production-flow): fix cluster builder row mapping with itemNo lookup`
  - Files: `features/production-flow/data/plan-vs-actual-cluster-builder.ts`
  - Pre-commit: `pnpm lint && npx tsc --noEmit`

- **4**: `test(production-flow): add unit tests for cluster builder`
  - Files: `features/production-flow/data/plan-vs-actual-cluster-builder.test.ts`, `features/production-flow/data/__fixtures__/cluster-mapping-sample.json`
  - Pre-commit: `node --loader ts-node/esm features/production-flow/data/plan-vs-actual-cluster-builder.test.ts`

- **5**: No commit (verification only)

---

## Success Criteria

### Verification Commands
```bash
pnpm lint                    # Expected: No errors
npx tsc --noEmit             # Expected: No type errors
pnpm build                   # Expected: Build succeeds
node --loader ts-node/esm features/production-flow/data/plan-vs-actual-cluster-builder.test.ts  # Expected: All tests pass
```

### Final Checklist
- [ ] All "Must Have" present (constants, helper, fix, logging, tests)
- [ ] All "Must NOT Have" absent (no fuzzy matching, no UI changes, no refactoring creep)
- [ ] All tests pass
- [ ] Evidence files captured for all QA scenarios
- [ ] Final verification wave APPROVE from all 4 agents (F1-F4)
