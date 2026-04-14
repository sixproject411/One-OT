# Fix MPP Period Marker Compatibility

## TL;DR
> **Summary**: Adapt MPP extraction to real workbook structure where row2 contains period metadata (`P1..P5`) and row-level source markers in column B (`REAL/RENCANA`) determine dataset membership, while preserving deterministic validation and existing output contracts.
> **Deliverables**:
> - Parser date-span selection uses first contiguous month block only
> - Dataset classification derives from row marker (column B), not row2 date-header marker
> - Actionable validation for malformed source-marker rows and unusable first span
> - Upload error messaging remains clear and aligned with new parser policy
> **Effort**: Medium
> **Parallel**: YES - 2 waves
> **Critical Path**: parser span selection + dataset classification → parser invariants/errors → upload flow message alignment → verification

## Context
### Original Request
- User reported MPP failed to process in upload card with parser validation error.
- User explicitly requested read-only structure study first to understand real header/sheet layout before any fix.

### Interview Summary
- Real workbook (`features/production-flow/input/MPP PANDAAN 2026 - TK PRODUKSI WF (April 2026).xlsx`) structure confirmed:
  - Sheet: `April 2026`
  - Row 2 (human): period metadata over dates (`P1..P5` + blanks)
  - Row 3 (human): date headers
  - Column B row markers: `RENCANA`/`REAL` for source classification
  - Duplicate April spans exist; user selected deterministic policy: **choose first contiguous block**.
- User approved strategy:
  1) dataset classification source = row marker (column B),
  2) duplicate month spans = pick first contiguous block.

### Metis Review (gaps addressed)
- Guard against silent misclassification by enforcing strict normalized row marker set (`REAL`/`RENCANA`).
- Do not expand into generic multi-layout parser redesign.
- Add deterministic first-span policy and explicit failure when first span unusable.
- Ensure acceptance criteria are agent-executable with concrete evidence artifacts.

## Work Objectives
### Core Objective
Make MPP parser compatible with workbook layout that uses period markers (`P1..P5`) above date columns while preserving deterministic extraction into `MPP Rencana` and `MPP Real` via row-level source markers.

### Deliverables
- Update MPP parser (`mpp-preset.ts`) to detect and lock first contiguous month date span.
- Update date-column mapping semantics to stop requiring row2 `REAL/RENCANA` markers.
- Keep dataset split by row marker in column B (`REAL`/`RENCANA`) with strict normalization.
- Preserve existing output shape and save contracts (datasets names, `MppExtractResult`).
- Keep actionable error surfacing in upload flow (`rencana-produksi-tab.tsx`) aligned to new validation semantics.

### Definition of Done (verifiable conditions with commands)
- For `features/production-flow/input/MPP PANDAAN 2026 - TK PRODUKSI WF (April 2026).xlsx`, MPP extraction no longer fails due to row2 `P1..P5` marker values.
- Parser uses first contiguous April span only (expected left block H:AK equivalent), ignoring duplicate right-side span.
- `REAL` and `RENCANA` datasets are extracted based on normalized column B markers.
- Invalid/missing row source markers in otherwise numeric MPP rows trigger actionable deterministic parser error.
- `pnpm lint "features/production-flow/model/presets/mpp-preset.ts" "features/production-flow/ui/components/rencana-produksi-tab.tsx"` exits 0.
- `npx tsc --noEmit` exits 0.

### Must Have
- Keep dataset names exactly: `MPP Rencana`, `MPP Real`.
- Keep save payload contracts for `saveMppRencanaByMonth` and `saveMppRealByMonth` unchanged.
- Deterministic first-span policy (no heuristic switching to later spans).
- Actionable error text referencing source marker/header context when invalid.

### Must NOT Have (guardrails, AI slop patterns, scope boundaries)
- No Firestore schema/data-layer changes.
- No unrelated parser refactors outside MPP extraction path.
- No broad alias system rewrite across all presets.
- No silent fallback that may merge/duplicate month spans.

## Verification Strategy
> ZERO HUMAN INTERVENTION - all verification is agent-executed.
- Test decision: tests-after (no dedicated test runner currently); static + scripted parser/flow verification.
- QA policy: Every task includes happy + failure scenarios with concrete artifacts.
- Evidence: `.sisyphus/evidence/task-{N}-{slug}.{ext}`

## Execution Strategy
### Parallel Execution Waves
> Target: 5-8 tasks per wave. <3 per wave (except final) = under-splitting.

Wave 1: parser foundation and deterministic selection
- Task 1: isolate first contiguous month-span detection
- Task 2: remap date-column extraction to month-span-only (drop header dataset marker requirement)
- Task 3: enforce strict row-marker normalization/classification for dataset split

Wave 2: validation + flow alignment + verification
- Task 4: add deterministic validation/error branches for unusable first span and invalid row markers
- Task 5: align upload actionable messaging to new parser semantics
- Task 6: run lint + typecheck + scripted extraction verification and capture evidence

### Dependency Matrix (full, all tasks)
- Task 1 blocks Tasks 2,4,6.
- Task 2 blocks Tasks 3,4,5,6.
- Task 3 blocks Tasks 4,6.
- Task 4 blocks Tasks 5,6.
- Task 5 blocks Task 6.

### Agent Dispatch Summary (wave → task count → categories)
- Wave 1 → 3 tasks → `unspecified-high`, `quick`
- Wave 2 → 3 tasks → `quick`, `unspecified-high`

## TODOs
> Implementation + Test = ONE task. Never separate.
> EVERY task MUST have: Agent Profile + Parallelization + QA Scenarios.

- [x] 1. Implement deterministic first contiguous month-span selection in MPP parser

  **What to do**: In `features/production-flow/model/presets/mpp-preset.ts`, introduce logic that identifies contiguous date columns matching `monthKey` and explicitly locks to the first valid contiguous span encountered in date row (row 3 human / `dateHeaderRowIndex`). Export/retain data needed to ignore later duplicate spans.
  **Must NOT do**: Do not infer dataset (`Real/Rencana`) from row2 period markers (`P1..P5`).

  **Recommended Agent Profile**:
  - Category: `unspecified-high` - Reason: parser algorithm branch update with deterministic selection constraints
  - Skills: `[]` - no extra skill required
  - Omitted: `visual-engineering` - not UI styling work

  **Parallelization**: Can Parallel: NO | Wave 1 | Blocks: 2,4,6 | Blocked By: none

  **References** (executor has NO interview context - be exhaustive):
  - Pattern: `features/production-flow/model/presets/mpp-preset.ts:481-527` - sheet selection for month
  - Pattern: `features/production-flow/model/presets/mpp-preset.ts:598-650` - current date-column extraction function
  - Input evidence: `features/production-flow/input/MPP PANDAAN 2026 - TK PRODUKSI WF (April 2026).xlsx` - duplicate April spans
  - Contract: `features/production-flow/model/presets/mpp-preset.ts:38-46` - result datasets shape

  **Acceptance Criteria** (agent-executable only):
  - [ ] Parser exposes deterministic first-span-only date-column set for given `monthKey`.
  - [ ] Later duplicate month spans are excluded by design, not by incidental loop termination.

  **QA Scenarios** (MANDATORY - task incomplete without these):
  ```
  Scenario: First contiguous April span selected
    Tool: Bash
    Steps: Run a read-only script (tsx/node) that calls `extractMppMonthlyRows` on `features/production-flow/input/MPP PANDAAN 2026 - TK PRODUKSI WF (April 2026).xlsx` for `2026-04`; print selected date column indexes/dateKeys.
    Expected: Date keys map to first contiguous block only; no columns from duplicate right-side span included.
    Evidence: .sisyphus/evidence/task-1-mpp-period-marker-first-span.json

  Scenario: Duplicate span ignored deterministically
    Tool: Bash
    Steps: Run same script twice and compare emitted span metadata.
    Expected: Stable identical first-span metadata across runs.
    Evidence: .sisyphus/evidence/task-1-mpp-period-marker-determinism.txt
  ```

  **Commit**: NO | Message: `fix(mpp): lock first month span deterministically` | Files: `features/production-flow/model/presets/mpp-preset.ts`

- [x] 2. Remove header-based dataset marker requirement for date columns

  **What to do**: Update `getDateColumns`/related structures in `mpp-preset.ts` so date columns are selected by month-span position only; row2 values (`P1..P5`, blank, etc.) should be treated as metadata and not used for dataset assignment.
  **Must NOT do**: Do not drop invalid-date-header checks unrelated to dataset mapping.

  **Recommended Agent Profile**:
  - Category: `quick` - Reason: focused function-level behavior shift
  - Skills: `[]`
  - Omitted: `deep` - no architecture redesign needed

  **Parallelization**: Can Parallel: NO | Wave 1 | Blocks: 3,4,5,6 | Blocked By: 1

  **References** (executor has NO interview context - be exhaustive):
  - Pattern: `features/production-flow/model/presets/mpp-preset.ts:616-631` - current marker-to-dataset mapping to remove
  - Pattern: `features/production-flow/model/presets/mpp-preset.ts:124-141` - unknown-marker early-fail branch to revise
  - Input structure: row2 period metadata `P1..P5`, row3 dates from explored workbook

  **Acceptance Criteria** (agent-executable only):
  - [ ] `P1..P5` and blank row2 markers above valid date cells no longer trigger unknown-marker parser failure.
  - [ ] Date-column selection still respects target `monthKey` and invalid date-header checks.

  **QA Scenarios** (MANDATORY - task incomplete without these):
  ```
  Scenario: Header P1..P5 accepted as metadata
    Tool: Bash
    Steps: Execute parser extraction script for workbook/month and capture exceptions.
    Expected: No `marker ... harus REAL/RENCANA` failure when month/date span is valid.
    Evidence: .sisyphus/evidence/task-2-mpp-period-marker-header-metadata.txt

  Scenario: Invalid date token still rejected
    Tool: Bash
    Steps: Run extraction against `features/production-flow/input/fixtures/mpp-broken-date-headers.xlsx`.
    Expected: Parser fails with date-header validation error.
    Evidence: .sisyphus/evidence/task-2-mpp-period-marker-invalid-date.txt
  ```

  **Commit**: NO | Message: `fix(mpp): decouple date selection from header dataset marker` | Files: `features/production-flow/model/presets/mpp-preset.ts`

- [x] 3. Enforce row-marker-based dataset classification with strict normalization

  **What to do**: In extraction loop, classify dataset strictly from normalized row source marker in column B (`REAL`/`RENCANA`) and preserve existing dataset output names. Normalize trim/case; reject/track invalid markers on rows that otherwise contain candidate MPP values.
  **Must NOT do**: Do not silently coerce unknown row markers to any dataset.

  **Recommended Agent Profile**:
  - Category: `unspecified-high` - Reason: affects classification correctness and failure semantics
  - Skills: `[]`
  - Omitted: `visual-engineering`

  **Parallelization**: Can Parallel: NO | Wave 1 | Blocks: 4,6 | Blocked By: 2

  **References** (executor has NO interview context - be exhaustive):
  - Pattern: `features/production-flow/model/presets/mpp-preset.ts:161-169` - current row marker gate
  - Pattern: `features/production-flow/model/presets/mpp-preset.ts:183-189` - row dataset assignment
  - Contract: `features/production-flow/model/presets/mpp-preset.ts:27-36` - row output schema

  **Acceptance Criteria** (agent-executable only):
  - [ ] Rows with `REAL`/`RENCANA` (any trim/case variation) map correctly to `MPP Real`/`MPP Rencana`.
  - [ ] Unknown row markers on candidate numeric rows do not get silently accepted.

  **QA Scenarios** (MANDATORY - task incomplete without these):
  ```
  Scenario: Row marker normalization works
    Tool: Bash
    Steps: Run parser on fixture/workbook variant with marker casing/spacing variations (`REAL`, ` real `, `Rencana`).
    Expected: Correct dataset routing after normalization.
    Evidence: .sisyphus/evidence/task-3-mpp-period-marker-row-normalization.txt

  Scenario: Unknown row marker rejected
    Tool: Bash
    Steps: Run parser on synthetic workbook row containing numeric values with marker `ACTUAL` in source column.
    Expected: Deterministic actionable error for invalid source marker.
    Evidence: .sisyphus/evidence/task-3-mpp-period-marker-row-invalid.txt
  ```

  **Commit**: NO | Message: `fix(mpp): classify datasets from source row markers` | Files: `features/production-flow/model/presets/mpp-preset.ts`

- [x] 4. Add deterministic validation branches for unusable first span and invalid source-marker rows

  **What to do**: Add explicit parser errors for:
  1) first month span found but unusable for extraction,
  2) candidate MPP rows with numeric date values but invalid/missing source marker.
  Keep Indonesian actionable wording consistent with existing messages.
  **Must NOT do**: Do not add generic ambiguous errors like “gagal memproses file” without context.

  **Recommended Agent Profile**:
  - Category: `quick` - Reason: focused validation/error message additions
  - Skills: `[]`
  - Omitted: `deep`

  **Parallelization**: Can Parallel: NO | Wave 2 | Blocks: 5,6 | Blocked By: 1,2,3

  **References** (executor has NO interview context - be exhaustive):
  - Pattern: `features/production-flow/model/presets/mpp-preset.ts:130-132` - existing invalid-header error style
  - Pattern: `features/production-flow/model/presets/mpp-preset.ts:208-218` - existing REAL mismatch error style
  - Pattern: `features/production-flow/model/presets/mpp-preset.ts:221-224` - no-data error style

  **Acceptance Criteria** (agent-executable only):
  - [ ] Unusable first span produces deterministic error with span/header context.
  - [ ] Invalid row source marker on candidate rows produces deterministic actionable error.

  **QA Scenarios** (MANDATORY - task incomplete without these):
  ```
  Scenario: Unusable first span fails explicitly
    Tool: Bash
    Steps: Parse workbook variant where first month span is present but non-usable; capture thrown error.
    Expected: Error explains first-span issue and next action.
    Evidence: .sisyphus/evidence/task-4-mpp-period-marker-first-span-error.txt

  Scenario: Invalid source marker row fails explicitly
    Tool: Bash
    Steps: Parse workbook variant with numeric values and missing/invalid column-B marker.
    Expected: Error points to source marker column requirement (`REAL/RENCANA`).
    Evidence: .sisyphus/evidence/task-4-mpp-period-marker-source-marker-error.txt
  ```

  **Commit**: NO | Message: `fix(mpp): add deterministic validation for span and source marker` | Files: `features/production-flow/model/presets/mpp-preset.ts`

- [x] 5. Align upload actionable messaging with updated parser semantics

  **What to do**: Update `buildMppActionableError` usage/message in `rencana-produksi-tab.tsx` so guidance no longer wrongly implies row2 header must be REAL/RENCANA; clarify source marker (column B) + date row/span expectations.
  **Must NOT do**: Do not remove original parser message details; only refine helper guidance prefix/suffix.

  **Recommended Agent Profile**:
  - Category: `quick` - Reason: targeted user-facing messaging adjustment
  - Skills: `[]`
  - Omitted: `visual-engineering`

  **Parallelization**: Can Parallel: NO | Wave 2 | Blocks: 6 | Blocked By: 2,4

  **References** (executor has NO interview context - be exhaustive):
  - Pattern: `features/production-flow/ui/components/rencana-produksi-tab.tsx` - `buildMppActionableError` and extraction call catch blocks
  - Pattern: `features/production-flow/ui/components/rencana-produksi-upload-pane.tsx` - error card rendering

  **Acceptance Criteria** (agent-executable only):
  - [ ] Upload error guidance references correct semantic expectations (row source marker + date span), not obsolete row2 REAL/RENCANA requirement.
  - [ ] Existing error card/toast flow remains unchanged functionally.

  **QA Scenarios** (MANDATORY - task incomplete without these):
  ```
  Scenario: Guidance text matches new parser policy
    Tool: Read
    Steps: Inspect `buildMppActionableError` string and parser catch blocks in `rencana-produksi-tab.tsx`.
    Expected: Message directs user to check source marker and date header/span placement.
    Evidence: .sisyphus/evidence/task-5-mpp-period-marker-message.txt

  Scenario: Error flow still reaches upload card
    Tool: Read
    Steps: Inspect upload pane error rendering conditions.
    Expected: `status === "error" && error` path still shows parser-wrapped message.
    Evidence: .sisyphus/evidence/task-5-mpp-period-marker-ui-path.txt
  ```

  **Commit**: NO | Message: `chore(mpp): align upload guidance with parser marker policy` | Files: `features/production-flow/ui/components/rencana-produksi-tab.tsx`

- [x] 6. Execute static and scripted verification with evidence capture

  **What to do**: Run required checks and scripted parser verification for the target workbook + fixtures; store outputs in `.sisyphus/evidence/`.
  **Must NOT do**: Do not skip typecheck; do not replace evidence with narrative-only claims.

  **Recommended Agent Profile**:
  - Category: `unspecified-high` - Reason: multi-command verification and evidence capture
  - Skills: `[]`
  - Omitted: `review-work` - final wave handles review layer

  **Parallelization**: Can Parallel: NO | Wave 2 | Blocks: none | Blocked By: 1,2,3,4,5

  **References** (executor has NO interview context - be exhaustive):
  - File: `features/production-flow/model/presets/mpp-preset.ts`
  - File: `features/production-flow/ui/components/rencana-produksi-tab.tsx`
  - Fixture: `features/production-flow/input/MPP PANDAAN 2026 - TK PRODUKSI WF (April 2026).xlsx`
  - Fixtures: `features/production-flow/input/fixtures/mpp-broken-date-headers.xlsx`, `.../mpp-missing-month-sheet.xlsx`

  **Acceptance Criteria** (agent-executable only):
  - [ ] `pnpm lint "features/production-flow/model/presets/mpp-preset.ts" "features/production-flow/ui/components/rencana-produksi-tab.tsx"` exits 0.
  - [ ] `npx tsc --noEmit` exits 0.
  - [ ] Scripted extraction for April workbook succeeds and returns non-empty `MPP Rencana` + `MPP Real` rows.
  - [ ] Broken fixture produces deterministic failure with actionable message.

  **QA Scenarios** (MANDATORY - task incomplete without these):
  ```
  Scenario: Static checks pass
    Tool: Bash
    Steps: Run lint + typecheck commands exactly as listed.
    Expected: Both commands exit 0.
    Evidence: .sisyphus/evidence/task-6-mpp-period-marker-static.txt

  Scenario: Parser compatibility and guardrails validated
    Tool: Bash
    Steps: Run scripted extraction on target workbook and negative fixtures; capture dataset counts and error outputs.
    Expected: Target workbook parses both datasets; malformed fixture fails deterministically.
    Evidence: .sisyphus/evidence/task-6-mpp-period-marker-parser-check.json
  ```

  **Commit**: NO | Message: `chore(mpp): verify period-marker compatibility` | Files: `.sisyphus/evidence/*`

## Final Verification Wave (MANDATORY — after ALL implementation tasks)
> 4 review agents run in PARALLEL. ALL must APPROVE. Present consolidated results to user and get explicit "okay" before completing.
> **Do NOT auto-proceed after verification. Wait for user's explicit approval before marking work complete.**
> **Never mark F1-F4 as checked before getting user's okay.** Rejection or user feedback -> fix -> re-run -> present again -> wait for okay.
- [x] F1. Plan Compliance Audit — oracle
- [x] F2. Code Quality Review — unspecified-high
- [x] F3. Real Manual QA — unspecified-high (+ playwright if UI)
- [x] F4. Scope Fidelity Check — deep

## Commit Strategy
- Use one focused bugfix commit after final-wave approval.
- Suggested message: `fix(mpp): support period-header layout for monthly extraction`

## Success Criteria
- Workbook with row2 `P1..P5` + row3 dates + column B source markers parses successfully for target month.
- Duplicate month spans no longer create ambiguity; parser uses first contiguous block deterministically.
- `MPP Rencana` and `MPP Real` dataset extraction remains correct and contract-compatible.
- Upload errors are actionable and semantically aligned with parser policy.
