# MPP Export Layout Alignment

## TL;DR
> **Summary**: Replace the current flat MPP row-list output with two RP/LHP-style monthly pivot recaps: `MPP Rencana` and `MPP Real`.
> **Deliverables**:
> - MPP pivot builder with `TGL`, `HARI`, `LINE`, `ITEM`, daily columns, `P1..P5`, `YTD P1..P5`, and `GRAND`
> - Preview/save/load wiring updated so MPP uses pivot AOA end-to-end
> - Output/evidence proving the new layout matches RP/LHP structure while keeping `NJP (karton)` scope
> **Effort**: Medium
> **Parallel**: YES - 2 waves
> **Critical Path**: pivot builder → preview/save wiring → recap/load verification

## Context
### Original Request
- User wants MPP style/gaya to match RP and LHP export appearance.
- User wants the layout “ke kanan” with metadata rows on top like tanggal/hari and recap columns like `P` / `YTD`.
- User wants both `MPP Rencana` and `MPP Real` to use the same pivot structure as separate outputs.
- User confirmed left-side row headers must be exactly `LINE` and `ITEM`.

### Interview Summary
- Reference outputs checked in `features/production-flow/output/`:
  - `00_070426 RP Wafer April__RP Apr 26__sanitized.csv`
  - `4. LHP Oracle All - Pandaan April 2026__Input FG__sanitized.csv`
- Both reference exports use 3 header rows with rightward daily pivot layout.
- Current MPP output (`MPP PANDAAN 2026 - TK PRODUKSI WF (April 2026)__April 2026__sanitized.csv`) is still flat row format and does not satisfy the requested style.

### Metis Review (gaps addressed)
- Treat this as an end-to-end output-shape change, not just an export-format tweak.
- Keep MPP source scope unchanged: `NJP (karton)` only, same month detection, same stop/skip section rules.
- Decide explicitly that both preview and persisted recap AOA must switch to the pivot shape, not just downloaded CSV.
- Decide explicitly that MPP uses **2 left meta columns** (`LINE`, `ITEM`) rather than RP/LHP’s 3-column left side.
- Decide explicitly that duplicate source collisions on `LINE + ITEM + DATE + dataset` are **summed**, not overwritten or rejected.

## Work Objectives
### Core Objective
Make MPP exports/recaps look and behave like RP/LHP monthly pivot recaps while preserving existing MPP business scope (`NJP (karton)` only, one preset, two outputs).

### Deliverables
- MPP-specific monthly pivot builder that consumes extracted `MppExtractRow[]` and emits pivot AOA.
- `MPP Rencana` and `MPP Real` preview/save flows updated to use the pivot AOA shape.
- Recap/load rendering verified against RP/LHP-style header expectations.
- Evidence artifacts comparing new MPP output shape against RP/LHP references.

### Definition of Done (verifiable conditions with commands)
- `MPP Rencana` and `MPP Real` no longer persist/export flat 5-column row-list AOA.
- MPP top rows are `TGL`, `HARI`, then `LINE`/`ITEM`.
- MPP includes daily columns plus `P1..P5`, `YTD P1..P5`, and `GRAND` using the same weekly grouping rule as RP.
- `pnpm eslint features/production-flow/model/presets/mpp-preset.ts features/production-flow/ui/components/rencana-produksi-tab.tsx features/production-flow/ui/components/rencana-produksi-preview-pane.tsx features/production-flow/ui/components/rencana-produksi-database-tab.tsx` exits 0.
- Evidence files in `.sisyphus/evidence/` show the pivot output structure and reference comparison.

### Must Have
- One preset only: `mpp`.
- Two separate recap outputs: `MPP Rencana`, `MPP Real`.
- Left header columns exactly `LINE`, `ITEM`.
- Top metadata rows exactly `TGL`, `HARI`.
- Same monthly rightward pivot style family as RP/LHP.
- Only `NJP (karton)` source rows included.

### Must NOT Have
- No expansion to metrics other than `NJP (karton)`.
- No new preset ids.
- No `ITEM NO` column in MPP final layout.
- No flat row-list export as final MPP recap shape.
- No build/typecheck/UI automation in verification unless user later changes policy.

## Verification Strategy
> ZERO HUMAN INTERVENTION - all verification is agent-executed.
- Test decision: tests-after, lint-oriented static verification plus artifact comparison.
- QA policy: Every task includes exact static or harness-backed checks.
- Evidence: `.sisyphus/evidence/task-{N}-mpp-layout.{ext}` and task-specific files below.

## Execution Strategy
### Parallel Execution Waves
Wave 1: builder + schema foundation
- Task 1: decide and encode MPP pivot schema contracts
- Task 2: build MPP pivot transformer from extracted rows
- Task 3: align MPP config/schema metadata to 2-column left header

Wave 2: UI/save/load integration and verification
- Task 4: wire preview to pivot AOA
- Task 5: wire save paths and metadata to pivot AOA
- Task 6: verify recap/load rendering with pivot shape
- Task 7: generate output comparison evidence
- Task 8: final lint/static verification

### Dependency Matrix (full, all tasks)
- Task 1 blocks Tasks 2–6.
- Task 2 blocks Tasks 4–7.
- Task 3 blocks Tasks 4–6.
- Task 4 blocks Task 5 and informs Task 7.
- Task 5 blocks Task 6 and Task 8.
- Task 6 blocks Task 8.
- Task 7 can run after Tasks 2, 4, and 5.

### Agent Dispatch Summary
- Wave 1 → 3 tasks → quick / deep
- Wave 2 → 5 tasks → visual-engineering / quick / unspecified-high

## TODOs
- [x] 1. Lock the MPP pivot contract and schema decisions

  **What to do**: Define the exact MPP pivot shape to mirror RP/LHP while honoring the user’s simplification to two left columns. Specify output rows `TGL`, `HARI`, `LINE`, `ITEM`, grouped daily columns, `P1..P5`, `YTD P1..P5`, and `GRAND`. Update any MPP schema/config metadata that currently assumes 3 meta columns so downstream renderers expect `LINE` + `ITEM` only.
  **Must NOT do**: Do not add `ITEM NO`; do not change non-MPP schema behavior.

  **Recommended Agent Profile**:
  - Category: `quick` - Reason: localized contract/config decision work
  - Skills: `[]`
  - Omitted: `frontend-ui-ux` - Reason: this is schema/contract work, not styling implementation

  **Parallelization**: Can Parallel: NO | Wave 1 | Blocks: 2,3,4,5,6 | Blocked By: none

  **References**:
  - Pattern: `features/production-flow/output/00_070426 RP Wafer April__RP Apr 26__sanitized.csv:1-3` - target RP header structure
  - Pattern: `features/production-flow/output/4. LHP Oracle All - Pandaan April 2026__Input FG__sanitized.csv:1-3` - target LHP header structure
  - Current output: `features/production-flow/output/MPP PANDAAN 2026 - TK PRODUKSI WF (April 2026)__April 2026__sanitized.csv:1-20` - current flat shape to replace
  - Config: `features/production-flow/input/config.ts` - MPP pivot schema metadata lives here

  **Acceptance Criteria**:
  - [ ] MPP schema decisions are encoded in code/config with exactly 2 left meta columns.
  - [ ] No non-MPP preset schema changes are introduced.

  **QA Scenarios**:
  ```
  Scenario: MPP schema contract matches requested left headers
    Tool: Read
    Steps: Inspect updated MPP config/schema entries and confirm only `LINE` and `ITEM` are reserved as left meta columns.
    Expected: MPP-specific config reflects 2 meta columns, while RP/LHP remain unchanged.
    Evidence: .sisyphus/evidence/task-1-mpp-layout-contract.txt

  Scenario: Non-MPP schema remains unchanged
    Tool: Grep
    Steps: Search surrounding config/schema entries for RP/LHP and compare untouched meta counts/labels.
    Expected: Only MPP contract changes; RP/LHP contracts stay intact.
    Evidence: .sisyphus/evidence/task-1-mpp-layout-contract-guard.txt
  ```

  **Commit**: NO | Message: `feat(production-flow): define mpp pivot layout contract` | Files: `features/production-flow/input/config.ts`

- [x] 2. Build an MPP monthly pivot transformer from extracted rows

  **What to do**: Implement an MPP-specific builder that converts extracted `MppExtractRow[]` into RP-style monthly pivot AOA for one dataset at a time. Reuse RP weekly grouping behavior for period boundaries. Sum duplicates on `LINE + ITEM + DATE + dataset`. Exclude dates outside the selected `monthKey` even if source extraction previously emitted them. Emit blank cells, not zeroes, for missing daily values.
  **Must NOT do**: Do not re-expand extraction scope beyond `NJP (karton)`; do not overwrite duplicates arbitrarily.

  **Recommended Agent Profile**:
  - Category: `deep` - Reason: logic-heavy pivot transformation and weekly subtotal behavior
  - Skills: `[]`
  - Omitted: `frontend-ui-ux` - Reason: transformation logic only

  **Parallelization**: Can Parallel: NO | Wave 1 | Blocks: 4,5,6,7 | Blocked By: 1

  **References**:
  - Pattern: `features/production-flow/model/presets/rp-wafer-preset.ts:137-260` - weekly period column definitions and `P/YTD` generation
  - Pattern: `features/production-flow/model/presets/lhp-input-fg-extractor.ts` - input-fg pivot family reference
  - Source: `features/production-flow/model/presets/mpp-preset.ts` - extracted row source and month/filter guards
  - Output reference: `features/production-flow/output/00_070426 RP Wafer April__RP Apr 26__sanitized.csv:1-18`

  **Acceptance Criteria**:
  - [ ] Builder outputs 3 header rows: `TGL`, `HARI`, then `LINE`/`ITEM`.
  - [ ] Builder includes daily columns, `P1..P5`, `YTD P1..P5`, and `GRAND`.
  - [ ] Duplicate rows for the same `LINE + ITEM + DATE + dataset` are summed.
  - [ ] Out-of-month dates are excluded from pivot output.

  **QA Scenarios**:
  ```
  Scenario: MPP rows pivot into RP-style recap shape
    Tool: Bash
    Steps: Run the existing MPP extraction harness or a new layout harness against the April workbook and inspect emitted AOA/header rows.
    Expected: Header rows begin with `TGL`, `HARI`, `LINE`, `ITEM`; recap columns include `P1`, `YTD P1`, and `GRAND`.
    Evidence: .sisyphus/evidence/task-2-mpp-layout-pivot.json

  Scenario: Cross-month rows are filtered from pivot
    Tool: Bash
    Steps: Run the same harness on the April workbook and inspect whether `31/03/2026` appears in output columns/cells.
    Expected: No March date column or persisted daily value remains in April pivot output.
    Evidence: .sisyphus/evidence/task-2-mpp-layout-cross-month.txt
  ```

  **Commit**: NO | Message: `feat(production-flow): build mpp monthly pivot recap` | Files: `features/production-flow/model/presets/mpp-preset.ts` (or extracted helper alongside it)

- [x] 3. Align MPP config and rendering assumptions to the pivot output shape

  **What to do**: Update MPP-specific config/registry assumptions so downstream preview/database renderers treat MPP as a pivoted monthly table instead of a flat 5-column list. If `metaColCount` or display metadata currently assume 3 columns or flat rows, change only the MPP-specific entries.
  **Must NOT do**: Do not touch RP/LHP render assumptions.

  **Recommended Agent Profile**:
  - Category: `quick` - Reason: config alignment with limited blast radius
  - Skills: `[]`
  - Omitted: `deep` - Reason: depends on Task 1 contract rather than novel reasoning

  **Parallelization**: Can Parallel: YES | Wave 1 | Blocks: 4,6 | Blocked By: 1

  **References**:
  - Config: `features/production-flow/input/config.ts`
  - Registry: `features/production-flow/model/presets/preset-registry.ts`
  - Existing recap UI: `features/production-flow/ui/components/rencana-produksi-database-tab.tsx`

  **Acceptance Criteria**:
  - [ ] MPP-specific config no longer assumes the old flat row-list view.
  - [ ] RP/LHP and other presets remain unchanged.

  **QA Scenarios**:
  ```
  Scenario: MPP-specific config reflects pivot rendering assumptions
    Tool: Read
    Steps: Inspect updated MPP config entries and confirm they describe/render a 2-meta-column pivot output.
    Expected: MPP display/schema config matches the new layout contract.
    Evidence: .sisyphus/evidence/task-3-mpp-layout-config.txt

  Scenario: Registry behavior for non-MPP presets is unchanged
    Tool: Grep
    Steps: Compare touched config/registry sections around MPP and neighboring presets.
    Expected: Only MPP-specific assumptions changed.
    Evidence: .sisyphus/evidence/task-3-mpp-layout-config-guard.txt
  ```

  **Commit**: NO | Message: `chore(production-flow): align mpp pivot config metadata` | Files: `features/production-flow/input/config.ts`, `features/production-flow/model/presets/preset-registry.ts`

- [x] 4. Replace MPP preview output from flat rows to pivot recap tables

  **What to do**: Update MPP preview flow so the user sees RP/LHP-style pivot tables for both `MPP Rencana` and `MPP Real` before save/export. Ensure preview uses the new pivot builder output and not the old flat extracted rows. Keep month mismatch and empty-data guards intact.
  **Must NOT do**: Do not regress existing preview guards; do not build pivot work inside render loops if it can be derived once during import/save prep.

  **Recommended Agent Profile**:
  - Category: `visual-engineering` - Reason: preview behavior and layout rendering alignment
  - Skills: [`frontend-ui-ux`] - needed for recap-oriented UI alignment
  - Omitted: `review-work` - Reason: not a verification task

  **Parallelization**: Can Parallel: NO | Wave 2 | Blocks: 5,7,8 | Blocked By: 2,3

  **References**:
  - Current preview save branch: `features/production-flow/ui/components/rencana-produksi-preview-pane.tsx`
  - Import flow: `features/production-flow/ui/components/rencana-produksi-tab.tsx`
  - RP/LHP output examples: `features/production-flow/output/00_070426 RP Wafer April__RP Apr 26__sanitized.csv`, `features/production-flow/output/4. LHP Oracle All - Pandaan April 2026__Input FG__sanitized.csv`

  **Acceptance Criteria**:
  - [ ] MPP preview no longer shows flat row-list output.
  - [ ] Preview displays pivoted recap shape for both datasets.
  - [ ] Existing MPP month/empty-data validation still blocks invalid preview/save attempts.

  **QA Scenarios**:
  ```
  Scenario: Preview uses pivot recap shape
    Tool: Read
    Steps: Inspect preview-pane and tab wiring to confirm MPP preview consumes pivot AOA or pivot preview model rather than flat extracted rows.
    Expected: MPP preview path references the pivot builder output for both datasets.
    Evidence: .sisyphus/evidence/task-4-mpp-layout-preview.txt

  Scenario: Existing MPP guards remain active
    Tool: Grep
    Steps: Search preview MPP path for month mismatch and empty-result checks.
    Expected: Errors still block save when month is invalid or no valid NJP data exists.
    Evidence: .sisyphus/evidence/task-4-mpp-layout-preview-guard.txt
  ```

  **Commit**: NO | Message: `feat(production-flow): preview mpp as pivot recap` | Files: `features/production-flow/ui/components/rencana-produksi-preview-pane.tsx`, `features/production-flow/ui/components/rencana-produksi-tab.tsx`

- [x] 5. Persist and reload MPP recaps using the pivot AOA shape

  **What to do**: Change MPP save paths so `MPP Rencana` and `MPP Real` persist the pivot AOA shape instead of the flat 5-column row-list shape. Update metadata to include weekly grouping context if needed (`weekMode`, `customEndDays`) so persisted output remains traceable like RP/LHP recaps. Keep collection split intact.
  **Must NOT do**: Do not merge `MPP Rencana` and `MPP Real` into one collection or one recap doc.

  **Recommended Agent Profile**:
  - Category: `quick` - Reason: save/load wiring around existing generic AOA persistence
  - Skills: `[]`
  - Omitted: `deep` - Reason: transformation logic already decided in Task 2

  **Parallelization**: Can Parallel: NO | Wave 2 | Blocks: 6,7,8 | Blocked By: 2,4

  **References**:
  - Data modules: `features/production-flow/data/mpp-rencana-firestore.ts`, `features/production-flow/data/mpp-real-firestore.ts`
  - Save path: `features/production-flow/ui/components/rencana-produksi-preview-pane.tsx`
  - Bundle save path: `features/production-flow/ui/components/rencana-produksi-tab.tsx`

  **Acceptance Criteria**:
  - [ ] Saved MPP docs contain pivot AOA, not flat row-list AOA.
  - [ ] Metadata remains sufficient to identify source file, month, and save context.
  - [ ] Both datasets continue to save independently under their existing labels/collections.

  **QA Scenarios**:
  ```
  Scenario: Save paths serialize pivot AOA
    Tool: Read
    Steps: Inspect both MPP save branches and confirm they write pivot AOA output rather than `[line,item,metric,date,value]` row arrays.
    Expected: Persisted AOA shape matches the recap pivot contract.
    Evidence: .sisyphus/evidence/task-5-mpp-layout-save.txt

  Scenario: MPP dataset split remains intact
    Tool: Grep
    Steps: Search save logic and firestore modules for `MPP Rencana` / `MPP Real` handling.
    Expected: Two separate save targets remain in place while sharing the same pivot structure.
    Evidence: .sisyphus/evidence/task-5-mpp-layout-save-guard.txt
  ```

  **Commit**: NO | Message: `feat(production-flow): persist mpp pivot recap outputs` | Files: `features/production-flow/ui/components/rencana-produksi-preview-pane.tsx`, `features/production-flow/ui/components/rencana-produksi-tab.tsx`, optional MPP data helpers if strictly needed

- [x] 6. Verify Recap Data browsing still renders both MPP pivot outputs correctly

  **What to do**: Confirm `rencana-produksi-database-tab.tsx` can browse, load, and show latest metadata for the new pivot-shaped MPP recaps without flattening assumptions. Adjust only MPP-specific rendering logic if current recap cards/loaders assume the old 5-column list.
  **Must NOT do**: Do not redesign recap UI beyond what is needed for MPP pivot compatibility.

  **Recommended Agent Profile**:
  - Category: `visual-engineering` - Reason: recap UI/render compatibility check
  - Skills: [`frontend-ui-ux`] - needed for recap/table alignment
  - Omitted: `deep` - Reason: should follow existing recap patterns

  **Parallelization**: Can Parallel: YES | Wave 2 | Blocks: 8 | Blocked By: 3,5

  **References**:
  - UI: `features/production-flow/ui/components/rencana-produksi-database-tab.tsx`
  - Firestore: `features/production-flow/data/mpp-rencana-firestore.ts`, `features/production-flow/data/mpp-real-firestore.ts`
  - RP/LHP recap behavior in same UI file

  **Acceptance Criteria**:
  - [ ] Recap cards remain separate for `MPP Rencana` and `MPP Real`.
  - [ ] Loading one MPP recap yields the new pivot-shaped AOA without compatibility errors.
  - [ ] Delete/load wiring remains independent for the two datasets.

  **QA Scenarios**:
  ```
  Scenario: Recap load path accepts pivot-shaped MPP AOA
    Tool: Read
    Steps: Inspect database-tab MPP load/render paths after save-shape updates.
    Expected: No MPP-specific flat-row assumptions remain in recap load logic.
    Evidence: .sisyphus/evidence/task-6-mpp-layout-recap.txt

  Scenario: Separate MPP recap cards remain intact
    Tool: Grep
    Steps: Confirm `MPP Rencana` and `MPP Real` still have distinct visible sections and delete handlers.
    Expected: Dual-card behavior remains unchanged apart from table shape.
    Evidence: .sisyphus/evidence/task-6-mpp-layout-recap-guard.txt
  ```

  **Commit**: NO | Message: `fix(production-flow): keep mpp recap browser compatible with pivot output` | Files: `features/production-flow/ui/components/rencana-produksi-database-tab.tsx`

- [x] 7. Generate concrete output comparison evidence against RP/LHP references

  **What to do**: Produce evidence files that compare the new MPP exported/sanitized shape against RP/LHP references, proving header-row alignment and recap-column presence. If a dedicated script is easier, add or extend an MPP verification script under `scripts/production-flow/` to dump a sample pivot output for April 2026.
  **Must NOT do**: Do not fabricate output samples; if a script cannot run, record blocked evidence with exact reason.

  **Recommended Agent Profile**:
  - Category: `quick` - Reason: evidence and harness work
  - Skills: `[]`
  - Omitted: `frontend-ui-ux` - Reason: verification artifact generation only

  **Parallelization**: Can Parallel: YES | Wave 2 | Blocks: 8 | Blocked By: 2,4,5

  **References**:
  - Reference outputs under `features/production-flow/output/`
  - Existing harnesses: `scripts/production-flow/verify-mpp-detection.ts`, `scripts/production-flow/verify-mpp-extract.ts`

  **Acceptance Criteria**:
  - [ ] Evidence demonstrates MPP now begins with `TGL`, `HARI`, then `LINE`, `ITEM`.
  - [ ] Evidence demonstrates `P`, `YTD`, and `GRAND` columns are present.
  - [ ] Evidence notes any intentional difference from RP/LHP (2 left columns instead of 3).

  **QA Scenarios**:
  ```
  Scenario: New MPP sample output matches RP/LHP-style structure
    Tool: Bash
    Steps: Run the MPP verification/export harness and capture the first rows/headers of the generated output.
    Expected: Header rows structurally align to RP/LHP style with the approved `LINE` + `ITEM` variant.
    Evidence: .sisyphus/evidence/task-7-mpp-layout-output.txt

  Scenario: Intentional header difference is documented
    Tool: Read
    Steps: Compare MPP evidence output with RP/LHP reference snippets.
    Expected: Only approved difference is absence of `ITEM NO`.
    Evidence: .sisyphus/evidence/task-7-mpp-layout-diff.txt
  ```

  **Commit**: NO | Message: `test(production-flow): add mpp layout comparison evidence` | Files: `scripts/production-flow/*` if needed, `.sisyphus/evidence/*`

- [x] 8. Run final lint/static verification for the MPP layout change

  **What to do**: Execute lint on all touched MPP layout files and verify static references still point to one preset, two outputs, NJP-only extraction, and pivot recap shape. Record evidence with explicit file references.
  **Must NOT do**: Do not run `pnpm build` or `npx tsc --noEmit` unless the user later changes policy.

  **Recommended Agent Profile**:
  - Category: `unspecified-high` - Reason: broad final static review
  - Skills: `[]`
  - Omitted: `review-work` - Reason: final wave below handles review separation

  **Parallelization**: Can Parallel: NO | Wave 2 | Blocks: F1-F4 | Blocked By: 4,5,6,7

  **References**:
  - MPP implementation files touched in Tasks 1–7
  - Output references under `features/production-flow/output/`

  **Acceptance Criteria**:
  - [ ] Targeted eslint exits 0.
  - [ ] Static inspection confirms no flat MPP output path remains in preview/save/export flow.
  - [ ] Static inspection confirms MPP still filters `NJP (karton)` only.

  **QA Scenarios**:
  ```
  Scenario: Targeted lint passes
    Tool: Bash
    Steps: Run eslint on all MPP layout-touched files.
    Expected: Exit code 0 with no lint errors.
    Evidence: .sisyphus/evidence/task-8-mpp-layout-lint.txt

  Scenario: Flat-output path is removed from active MPP recap flow
    Tool: Grep
    Steps: Search MPP preview/save code for the old 5-column serialization pattern `[line,item,metric,date,value]`.
    Expected: Old flat serialization is absent from active MPP recap paths.
    Evidence: .sisyphus/evidence/task-8-mpp-layout-flat-guard.txt
  ```

  **Commit**: NO | Message: `chore(production-flow): verify mpp layout alignment` | Files: none

## Final Verification Wave (MANDATORY — after ALL implementation tasks)
> 4 review agents run in PARALLEL. ALL must APPROVE. Present consolidated results to user and get explicit "okay" before completing.
> **Do NOT auto-proceed after verification. Wait for user's explicit approval before marking work complete.**
> **Never mark F1-F4 as checked before getting user's okay.** Rejection or user feedback -> fix -> re-run -> present again -> wait for okay.
- [x] F1. Plan Compliance Audit — oracle
- [x] F2. Code Quality Review — unspecified-high
- [x] F3. Static Verification Review — unspecified-high
- [x] F4. Scope Fidelity Check — deep

## Commit Strategy
- Use one feature commit after implementation and final verification pass.
- Recommended commit message: `feat(production-flow): align mpp output layout with rp and lhp`

## Success Criteria
- MPP exports/recaps visually follow the RP/LHP pivot family.
- The only intentional structure difference is left headers `LINE` + `ITEM` instead of `LINE` + `ITEM NO` + `ITEM`.
- Both `MPP Rencana` and `MPP Real` remain separate outputs backed by the same pivot contract.
- `NJP (karton)` scope and one-preset design are preserved.
