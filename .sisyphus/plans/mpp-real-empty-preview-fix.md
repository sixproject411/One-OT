# Fix MPP Real Empty in Preview/Output

## TL;DR
> **Summary**: Harden MPP parser classification so REAL columns are not silently routed to Rencana, and fail fast with actionable errors when REAL structure is invalid.
> **Deliverables**:
> - Strict marker classification in MPP parser (no silent fallback)
> - Deterministic validation error for invalid/unknown REAL marker structure
> - Preview/save path surfaces parser error clearly
> - Lint verification for touched files
> **Effort**: Short
> **Parallel**: NO
> **Critical Path**: parser classification fix → validation/error propagation → lint verification

## Context
### Original Request
- User reported: MPP Rencana has data, MPP Real empty (preview and export/output).
- User asked directly: "perbaiki".

### Interview Summary
- Root cause confirmed in parser flow: date-column marker defaults to Rencana unless marker is exactly `REAL`.
- Preview and save both consume extraction result directly; when extractor returns empty Real dataset, UI/output reflects empty Real.

### Metis Review (gaps addressed)
- Avoid fail-open behavior that silently coerces unknown marker to Rencana.
- Keep scope narrow to parser + error surfacing path.
- Use explicit actionable errors rather than silent fallback.

## Work Objectives
### Core Objective
Ensure MPP Real is correctly extracted (or explicitly rejected with clear error) so preview/output no longer silently shows empty Real due to marker misclassification.

### Deliverables
- Strict marker classification in `features/production-flow/model/presets/mpp-preset.ts` around date-column dataset assignment.
- Validation rule: if REAL-like source rows exist but REAL date columns are not detected/valid, throw deterministic parser error.
- Error propagation remains visible in MPP preview/upload flows (`rencana-produksi-tab.tsx` and/or `rencana-produksi-preview-pane.tsx`).
- Evidence notes in `.sisyphus/notepads/mpp-real-empty-preview-fix/learnings.md`.

### Definition of Done (verifiable conditions with commands)
- Unknown/invalid date-column marker no longer defaults to `MPP Rencana`.
- Extraction fails fast with clear message for malformed REAL marker structure.
- For valid file, `MPP Real` dataset is populated when REAL structure exists.
- `pnpm lint "features/production-flow/model/presets/mpp-preset.ts" "features/production-flow/ui/components/rencana-produksi-tab.tsx" "features/production-flow/ui/components/rencana-produksi-preview-pane.tsx"` exits 0.

### Must Have
- Preserve existing dataset names: `MPP Rencana`, `MPP Real`.
- Preserve preview/save data contracts and Firestore schema.
- Make error messages actionable (mention marker/header issue context).

### Must NOT Have
- No silent fallback from unknown marker to Rencana.
- No schema/data-layer changes in `mpp-rencana-firestore.ts` / `mpp-real-firestore.ts`.
- No unrelated refactor in Item tab or MPP addon tabs.

## Verification Strategy
> Agent-executed static verification only.
- Test decision: lint-only for this fix.
- Evidence: parser/code inspection + targeted lint command.

## Execution Strategy
### Parallel Execution Waves
Wave 1:
- Task 1: strict marker classification in parser
- Task 2: add fail-fast validation for REAL dataset structure
- Task 3: ensure preview/save error surfacing remains explicit
- Task 4: run targeted lint + record evidence

### Dependency Matrix (full, all tasks)
- Task 1 blocks 2–4.
- Task 2 blocks 3–4.
- Task 3 blocks 4.

### Agent Dispatch Summary
- Wave 1 → 4 tasks → quick / unspecified-high

## TODOs

- [x] 1. Replace silent marker fallback with strict dataset classification

  **What to do**: In `mpp-preset.ts`, update date-column classification so marker resolution is explicit (`REAL`, `RENCANA`, or unknown), and remove the current implicit fallback to Rencana for non-REAL markers.
  **Must NOT do**: Do not alter extraction output shape or dataset labels.

  **Recommended Agent Profile**:
  - Category: `quick` - Reason: targeted parser branch update
  - Skills: `[]`
  - Omitted: `deep` - Reason: logic is localized

  **Parallelization**: Can Parallel: NO | Wave 1 | Blocks: 2,3,4 | Blocked By: none

  **References**:
  - `features/production-flow/model/presets/mpp-preset.ts:592-597` - current marker-to-dataset fallback
  - `features/production-flow/model/presets/mpp-preset.ts:170-175` - row dataset classification (`RENCANA`/`REAL`)

  **Acceptance Criteria**:
  - [ ] Non-REAL marker is no longer auto-routed to `MPP Rencana`.
  - [ ] Classification path preserves exact existing labels for valid markers.

  **QA Scenarios**:
  ```
  Scenario: Marker classification is strict
    Tool: Read
    Steps: Inspect marker-to-dataset branch in `mpp-preset.ts`.
    Expected: Unknown marker path is explicit and does not fallback to Rencana.
    Evidence: .sisyphus/evidence/task-1-mpp-real-empty-preview-fix.txt

  Scenario: Valid marker behavior unchanged
    Tool: Read
    Steps: Inspect branches for `REAL` and `RENCANA` marker handling.
    Expected: `REAL -> MPP Real`, `RENCANA -> MPP Rencana` remains intact.
    Evidence: .sisyphus/evidence/task-1-mpp-real-empty-preview-fix-valid.txt
  ```

  **Commit**: NO | Message: `fix(mpp): remove implicit real-column fallback` | Files: `features/production-flow/model/presets/mpp-preset.ts`

- [x] 2. Add fail-fast validation for malformed REAL structure

  **What to do**: Add validation in extraction flow to throw deterministic error when REAL source rows exist but REAL date columns are not detected/valid for target month.
  **Must NOT do**: Do not weaken existing month/date validation.

  **Recommended Agent Profile**:
  - Category: `unspecified-high` - Reason: validation logic touches extraction control flow
  - Skills: `[]`
  - Omitted: `visual-engineering` - Reason: parser logic, not UI styling

  **Parallelization**: Can Parallel: NO | Wave 1 | Blocks: 3,4 | Blocked By: 1

  **References**:
  - `features/production-flow/model/presets/mpp-preset.ts:132-199` - extraction loop and empty-data error path
  - `features/production-flow/model/presets/mpp-preset.ts:572-612` - date-column extraction

  **Acceptance Criteria**:
  - [ ] Extraction throws clear error for REAL structural mismatch (not silent success with empty Real).
  - [ ] Error text identifies marker/header issue context.

  **QA Scenarios**:
  ```
  Scenario: REAL structural mismatch fails fast
    Tool: Read
    Steps: Inspect extraction validation after row/date-column mapping.
    Expected: Explicit throw path exists for REAL mismatch.
    Evidence: .sisyphus/evidence/task-2-mpp-real-empty-preview-fix.txt

  Scenario: No silent empty-Real success
    Tool: Read
    Steps: Inspect post-extraction dataset checks.
    Expected: Empty Real due to marker mismatch is rejected, not accepted.
    Evidence: .sisyphus/evidence/task-2-mpp-real-empty-preview-fix-guard.txt
  ```

  **Commit**: NO | Message: `fix(mpp): fail fast on invalid real marker layout` | Files: `features/production-flow/model/presets/mpp-preset.ts`

- [x] 3. Keep preview/save error surfacing explicit and actionable

  **What to do**: Verify and minimally adjust MPP preview/save flows so parser validation errors are shown clearly in user-facing error messages, without changing existing save contract.
  **Must NOT do**: Do not add new persistence behavior.

  **Recommended Agent Profile**:
  - Category: `quick` - Reason: small guard/message alignment
  - Skills: `[]`
  - Omitted: `deep` - Reason: no architecture change needed

  **Parallelization**: Can Parallel: NO | Wave 1 | Blocks: 4 | Blocked By: 2

  **References**:
  - `features/production-flow/ui/components/rencana-produksi-tab.tsx:2421-2445` - extraction-to-preview flow
  - `features/production-flow/ui/components/rencana-produksi-preview-pane.tsx:1016-1104` - preview save action and error toasts

  **Acceptance Criteria**:
  - [ ] Parser errors bubble to visible error/toast path with actionable wording.
  - [ ] Save flow stays unchanged for valid extraction.

  **QA Scenarios**:
  ```
  Scenario: Parser error is surfaced
    Tool: Read
    Steps: Inspect catch/error handling in MPP run and save handlers.
    Expected: Error path includes parser message context.
    Evidence: .sisyphus/evidence/task-3-mpp-real-empty-preview-fix.txt

  Scenario: Save contract remains unchanged
    Tool: Read
    Steps: Inspect save payload shape for `saveMppRencanaByMonth` and `saveMppRealByMonth` calls.
    Expected: No schema/payload contract drift.
    Evidence: .sisyphus/evidence/task-3-mpp-real-empty-preview-fix-contract.txt
  ```

  **Commit**: NO | Message: `fix(mpp): surface real marker validation errors` | Files: `features/production-flow/ui/components/rencana-produksi-tab.tsx`, `features/production-flow/ui/components/rencana-produksi-preview-pane.tsx`

- [x] 4. Run targeted lint and record verification evidence

  **What to do**: Run targeted lint for touched parser/UI files and ensure no new lint issues.
  **Must NOT do**: Do not run build/typecheck/ui tests.

  **Recommended Agent Profile**:
  - Category: `quick` - Reason: verification-only closeout
  - Skills: `[]`
  - Omitted: `review-work` - Reason: unnecessary for this small fix

  **Parallelization**: Can Parallel: NO | Wave 1 | Blocks: none | Blocked By: 3

  **References**:
  - `features/production-flow/model/presets/mpp-preset.ts`
  - `features/production-flow/ui/components/rencana-produksi-tab.tsx`
  - `features/production-flow/ui/components/rencana-produksi-preview-pane.tsx`

  **Acceptance Criteria**:
  - [ ] `pnpm lint "features/production-flow/model/presets/mpp-preset.ts" "features/production-flow/ui/components/rencana-produksi-tab.tsx" "features/production-flow/ui/components/rencana-produksi-preview-pane.tsx"` exits 0.

  **QA Scenarios**:
  ```
  Scenario: Targeted lint passes
    Tool: Bash
    Steps: Run the exact lint command above.
    Expected: Exit code 0.
    Evidence: .sisyphus/evidence/task-4-mpp-real-empty-preview-fix-lint.txt

  Scenario: Scope remains parser+error path
    Tool: Read
    Steps: Inspect changed files list and diff summary.
    Expected: No unrelated module changes outside parser/preview flow.
    Evidence: .sisyphus/evidence/task-4-mpp-real-empty-preview-fix-scope.txt
  ```

  **Commit**: NO | Message: `chore(mpp): verify real-preview fix` | Files: none

## Final Verification Wave (MANDATORY — after ALL implementation tasks)
> 4 review agents run in PARALLEL. ALL must APPROVE. Present consolidated results to user and get explicit "okay" before completing.
> **Do NOT auto-proceed after verification. Wait for user's explicit approval before marking work complete.**
> **Never mark F1-F4 as checked before getting user's okay.** Rejection or user feedback -> fix -> re-run -> present again -> wait for okay.
- [x] F1. Plan Compliance Audit — oracle
- [x] F2. Code Quality Review — unspecified-high
- [x] F3. Static Verification Review — unspecified-high
- [x] F4. Scope Fidelity Check — deep

## Commit Strategy
- One focused bugfix commit after final-wave approvals.
- Suggested message: `fix(mpp): prevent empty real dataset from marker fallback`

## Success Criteria
- Preview no longer silently shows empty MPP Real due to marker fallback behavior.
- Export/save path no longer persists empty Real caused by misclassified columns.
- Invalid REAL marker structure fails with clear actionable error.
