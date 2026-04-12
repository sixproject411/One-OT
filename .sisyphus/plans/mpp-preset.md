# MPP Preset with Dual Monthly Recaps

## TL;DR
> **Summary**: Add one new Production Flow preset `MPP` that parses the monthly MPP workbook sheet pattern (for example `April 2026`), extracts only `NJP (karton)` from the main detail blocks, and persists two monthly recap datasets from one import: `MPP Rencana` and `MPP Real`.
> **Deliverables**:
> - New `MPP` preset registration and upload slot
> - New MPP workbook parser/pivot builder
> - Dual monthly Firestore persistence for `MPP Rencana` and `MPP Real`
> - Recap Data UI support for both new datasets
> - Agent-executed verification for import, storage, and display
> **Effort**: Medium
> **Parallel**: YES - 3 waves
> **Critical Path**: Config/registry → MPP parser/pivot builder → dual persistence wiring → recap UI wiring → verification

## Context
### Original Request
Create a new Production Flow preset for MPP based on the workbook `features/production-flow/input/MPP PANDAAN 2026 - TK PRODUKSI WF (April 2026).xlsx`, focused on the monthly sheet pattern like `April 2026`.

### Interview Summary
- One preset only: `MPP`
- Extract only metric `NJP (karton)`
- Source sheet is the monthly matrix sheet like `April 2026`
- Parse one workbook once, then split the result into two recap datasets
- Final dataset/tab labels are fixed as `MPP Rencana` and `MPP Real`
- Output shape must behave like existing monthly recap datasets/cards/tabs in Production Flow
- Output grain is detail per `LINE + ITEM + tanggal`

### Metis Review (gaps addressed)
- Rencana vs Real split is fixed by the workbook marker in the `Rencana/ Real` column (`RENCANA` vs `REAL`)
- Scope is explicitly limited to the main product detail blocks and excludes downstream `HARIAN`, `BORONGAN`, summary-global, and `SELISIH` sections
- Re-import behavior defaults to month-scoped overwrite per dataset (`MPP Rencana` and `MPP Real` each replace the previous saved month snapshot atomically)
- Month identity defaults to normalized `YYYY-MM` derived from the detected monthly sheet date headers, not the literal sheet title
- Rows missing any of `line`, `item`, `source type`, or valid date headers are skipped and surfaced in import diagnostics; malformed sheet anchors fail import with actionable error

## Work Objectives
### Core Objective
Introduce a new `MPP` preset in Production Flow that can import a monthly MPP workbook and create two monthly recap datasets—`MPP Rencana` and `MPP Real`—from a single parse of the workbook.

### Deliverables
- `MPP` preset key, upload policy, pivot schema, display info, and bundle slot config
- MPP preset parser/extractor for matrix-style monthly sheets
- Shared MPP pivot-building logic that normalizes `LINE + ITEM + tanggal + njpKarton`
- Two Firestore monthly persistence modules for `MPP Rencana` and `MPP Real`
- Save/load/delete/subscribe wiring in Recap Data UI and import orchestration
- Evidence artifacts proving import, persistence, overwrite behavior, and UI rendering

### Definition of Done (verifiable conditions with commands)
- `pnpm lint` passes after the MPP preset integration
- One import of the provided MPP workbook produces both `MPP Rencana` and `MPP Real`
- Both recap datasets are visible in Recap Data and are month-scoped to `2026-04`
- Persisted MPP data contains only `NJP (karton)` detail rows from the main product blocks
- `HARIAN`, `BORONGAN`, global summary rows, and `SELISIH` are absent from persisted MPP data

### Must Have
- Single preset path from upload to save
- One parse pass fans out to two derived recap outputs
- Date handling derived from the monthly sheet horizontal date headers
- Dataset labels exactly `MPP Rencana` and `MPP Real`
- Deterministic month overwrite behavior on re-import

### Must NOT Have (guardrails, AI slop patterns, scope boundaries)
- Do not parse metrics other than `NJP (karton)`
- Do not parse `SELISIH` as a primary output
- Do not include `HARIAN`, `BORONGAN`, or other trailing non-product sections in first iteration
- Do not introduce generic preset abstraction/refactors outside what existing patterns already require
- Do not rebuild or emulate Excel formulas; consume workbook final values only
- Do not split `MPP` into two separate presets

## Verification Strategy
> ZERO HUMAN INTERVENTION - all verification is agent-executed.
- Test decision: lint-only by explicit user instruction; do not run `npx tsc --noEmit`, `pnpm build`, Playwright UI testing, or broader code/UI verification unless the user later re-enables them
- QA policy: Every task still includes agent-executed verification, but all verification is constrained to lint plus static/output-shape inspection through Bash and file-level assertions
- Evidence: `.sisyphus/evidence/task-{N}-{slug}.{ext}`

## Execution Strategy
### Parallel Execution Waves
> Target: 5-8 tasks per wave. <3 per wave (except final) = under-splitting.
> Extract shared dependencies as Wave-1 tasks for max parallelism.

Wave 1: foundation and parser contracts (config/registry, workbook parsing rules, shared pivot builder)

Wave 2: persistence and orchestration (dual Firestore modules, save/load wiring, preview/save branching)

Wave 3: recap UI integration and verification hardening (database tab/cards, deletion/subscription paths, full import verification)

### Dependency Matrix (full, all tasks)
- 1 blocks 2, 3, 4, 5, 6
- 2 blocks 3, 4, 6, 7
- 3 blocks 4, 6, 7
- 4 blocks 6, 7
- 5 blocks 6, 7
- 6 blocks 7, 8
- 7 blocks 8
- 8 blocks Final Verification Wave

### Agent Dispatch Summary (wave → task count → categories)
- Wave 1 → 3 tasks → quick, deep
- Wave 2 → 3 tasks → quick, unspecified-high
- Wave 3 → 2 tasks → unspecified-high, visual-engineering

## TODOs
> Implementation + Test = ONE task. Never separate.
> EVERY task MUST have: Agent Profile + Parallelization + QA Scenarios.

- [x] 1. Register the `MPP` preset and upload slot

  **What to do**: Extend `features/production-flow/input/config.ts` to register the new preset key `mpp`, upload policy, pivot schema, preset display text, and one bundle/upload slot for the MPP workbook. The slot label should present a single import path while its save target description explains that the import will generate `MPP Rencana` and `MPP Real`. Ensure the preset is discoverable through the same configuration plumbing used by existing monthly presets.
  **Must NOT do**: Do not create separate presets for rencana and real. Do not add more than one MPP upload slot. Do not alter unrelated preset labels or slot order unless required by existing rendering logic.

  **Recommended Agent Profile**:
  - Category: `quick` - Reason: localized config registration with low algorithmic complexity
  - Skills: `[]` - no extra skills needed
  - Omitted: `['/frontend-ui-ux']` - not a design task

  **Parallelization**: Can Parallel: NO | Wave 1 | Blocks: [2, 3, 4, 5, 6] | Blocked By: []

  **References** (executor has NO interview context - be exhaustive):
  - Pattern: `features/production-flow/input/config.ts` - canonical preset keys, upload policies, pivot schemas, bundle slots, display labels
  - Pattern: `features/production-flow/input/README.md` - config rules and helper expectations
  - Pattern: `features/production-flow/input/config.ts` (`rp-wafer-awal`, `rp-wafer-update`, `lhp-oracle`) - examples of one upload slot producing named recap targets

  **Acceptance Criteria** (agent-executable only):
  - [ ] `features/production-flow/input/config.ts` includes a new `mpp` preset key, matching upload policy, pivot schema, display info, and one bundle slot referencing the new preset
  - [ ] The new bundle slot label/description references one upload that generates `MPP Rencana` and `MPP Real`
  - [ ] `pnpm lint` passes for the updated config file set

  **QA Scenarios** (MANDATORY - task incomplete without these):
  ```
  Scenario: Config registration compiles cleanly
    Tool: Bash
    Steps: Run `pnpm eslint features/production-flow/input/config.ts`
    Expected: The command succeeds with no errors related to preset keys or slot config
    Evidence: .sisyphus/evidence/task-1-mpp-config.txt

  Scenario: Invalid duplicate preset path avoided
    Tool: Bash
    Steps: Search the diff and resulting config for multiple MPP slot ids or multiple `mpp` preset registrations
    Expected: Exactly one preset key and one upload slot exist for MPP
    Evidence: .sisyphus/evidence/task-1-mpp-config-check.txt
  ```

  **Commit**: NO | Message: `feat(production-flow): register mpp preset config` | Files: [`features/production-flow/input/config.ts`]

- [x] 2. Add MPP preset detection and workbook validation

  **What to do**: Add a new MPP preset implementation under `features/production-flow/model/presets/` and register it in `features/production-flow/model/presets/preset-registry.ts`. The preset must detect monthly MPP sheets by workbook structure, not a hardcoded month name: require a sheet title matching a month-year pattern (such as `April 2026`), row-3 date headers starting in the horizontal day columns, and the expected left-side metadata pattern that includes the `Rencana/ Real` and `Jenis` semantics. Fail import with an actionable error if those anchors are absent.
  As part of this task, add a runnable detection harness script at `scripts/production-flow/verify-mpp-detection.ts` and create two explicit fixture workbooks for negative checks at `features/production-flow/input/fixtures/mpp-missing-month-sheet.xlsx` and `features/production-flow/input/fixtures/mpp-broken-date-headers.xlsx`.
  **Must NOT do**: Do not key detection solely on the literal sheet name `April 2026`. Do not silently fall back to `MAPPING`, `Fin Sum`, `PYTD`, `CODING`, or other helper sheets. Do not parse workbook formulas directly.

  **Recommended Agent Profile**:
  - Category: `deep` - Reason: workbook anchor detection and guardrail logic are critical
  - Skills: `[]` - no extra skills needed
  - Omitted: `['/frontend-ui-ux']` - logic-only task

  **Parallelization**: Can Parallel: NO | Wave 1 | Blocks: [3, 4, 6, 7] | Blocked By: [1]

  **References** (executor has NO interview context - be exhaustive):
  - Pattern: `features/production-flow/model/presets/preset-registry.ts` - preset registration and dispatch
  - Pattern: `features/production-flow/model/presets/bp-rekap-bs-preset.ts` - matrix-style workbook parsing entry point
  - Pattern: `features/production-flow/model/presets/rp-wafer-filter.ts` - header/date validation and defensive fallback pattern
  - Pattern: `features/production-flow/model/presets/attendance-manual-preset.ts` - month-key extraction and month-structured workbook normalization
  - External/Input sample: `features/production-flow/input/MPP PANDAAN 2026 - TK PRODUKSI WF (April 2026).xlsx` - source workbook with monthly matrix layout

  **Acceptance Criteria** (agent-executable only):
  - [ ] `preset-registry.ts` can route an MPP workbook to the new preset
  - [ ] The preset rejects workbooks lacking a valid monthly sheet or missing structural anchors with actionable error text
  - [ ] The preset ignores helper sheets such as `MAPPING April 2026`, `April 2026 (Fin Sum)`, `April 2026 PYTD`, `CODING`, and `Motion Outline`

  **QA Scenarios** (MANDATORY - task incomplete without these):
  ```
  Scenario: Valid MPP workbook is detected
    Tool: Bash
    Steps: Run `pnpm tsx scripts/production-flow/verify-mpp-detection.ts --input "features/production-flow/input/MPP PANDAAN 2026 - TK PRODUKSI WF (April 2026).xlsx"`
    Expected: The workbook resolves to preset `mpp` and selects the monthly sheet instead of helper sheets
    Evidence: .sisyphus/evidence/task-2-mpp-detect.txt

  Scenario: Missing monthly anchor fails loudly
    Tool: Bash
    Steps: Run `pnpm tsx scripts/production-flow/verify-mpp-detection.ts --input "features/production-flow/input/fixtures/mpp-missing-month-sheet.xlsx"` and `pnpm tsx scripts/production-flow/verify-mpp-detection.ts --input "features/production-flow/input/fixtures/mpp-broken-date-headers.xlsx"`
    Expected: Import fails with an actionable message indicating missing monthly sheet or missing MPP anchors
    Evidence: .sisyphus/evidence/task-2-mpp-detect-error.txt
  ```

  **Commit**: NO | Message: `feat(production-flow): add mpp preset detection` | Files: [`features/production-flow/model/presets/preset-registry.ts`, `features/production-flow/model/presets/*mpp*`]

- [x] 3. Build the MPP extractor and monthly pivot fan-out

  **What to do**: Implement shared MPP extraction logic that scans only the main product detail blocks of the detected monthly sheet, filters rows where `Jenis = NJP (karton)`, maps the workbook `Rencana/ Real` marker into two source groups, expands horizontal date columns into normalized day records, and builds two monthly recap AoA outputs: one for `MPP Rencana`, one for `MPP Real`. The main-block stop rule must exclude later sections beginning with `HARIAN`/`BORONGAN` semantics. Persist only final numeric cell values; skip malformed records and collect diagnostics.
  As part of this task, add a runnable extraction harness script at `scripts/production-flow/verify-mpp-extract.ts` that prints dataset metadata and scope flags for automated evidence capture.
  **Must NOT do**: Do not include metrics other than `NJP (karton)`. Do not include summary-global rows, `SELISIH`, `HARIAN`, or `BORONGAN`. Do not require exact row numbers such as “starts at 40” if anchors can derive the same result safely.

  **Recommended Agent Profile**:
  - Category: `deep` - Reason: this is the core parsing and transformation logic
  - Skills: `[]` - no extra skills needed
  - Omitted: `['/frontend-ui-ux']` - non-UI logic task

  **Parallelization**: Can Parallel: NO | Wave 1 | Blocks: [4, 6, 7] | Blocked By: [1, 2]

  **References** (executor has NO interview context - be exhaustive):
  - Pattern: `features/production-flow/model/presets/bp-rekap-bs-preset.ts` - repeated line-block parsing with horizontal date columns
  - Pattern: `features/production-flow/model/presets/bp-rekap-bs-helpers.ts` - block detection and output shaping helpers
  - Pattern: `features/production-flow/model/presets/eepe-monthly-pivot.ts` - monthly pivot building from day-level records
  - Pattern: `features/production-flow/model/presets/eepe-manual-b-pershift-extractor.ts` - one extraction context feeding multiple outputs
  - Pattern: `features/production-flow/model/presets/lhp-input-fg-extractor.ts` - normalized record grouping into monthly recap preview
  - Input fact: `April 2026` sheet uses row 1 weekday labels, row 2 period labels, row 3 horizontal date headers, left-side metadata with `RENCANA`/`REAL`, `LINE`, item, and metric

  **Acceptance Criteria** (agent-executable only):
  - [ ] One extractor pass produces exactly two in-memory recap outputs: `MPP Rencana` and `MPP Real`
  - [ ] Persistable rows are normalized to `line`, `item`, `date`, and `njpKarton`-equivalent recap cells
  - [ ] Only rows with `Jenis = NJP (karton)` from main product blocks are included
  - [ ] `HARIAN`, `BORONGAN`, summary-global, and `SELISIH` data are excluded from both outputs

  **QA Scenarios** (MANDATORY - task incomplete without these):
  ```
  Scenario: One parse yields two recap outputs
    Tool: Bash
    Steps: Run `pnpm tsx scripts/production-flow/verify-mpp-extract.ts --input "features/production-flow/input/MPP PANDAAN 2026 - TK PRODUKSI WF (April 2026).xlsx" --month 2026-04`
    Expected: Output includes exactly `MPP Rencana` and `MPP Real`, each with non-zero monthly rows
    Evidence: .sisyphus/evidence/task-3-mpp-extract.json

  Scenario: Out-of-scope sections are excluded
    Tool: Bash
    Steps: Run `pnpm tsx scripts/production-flow/verify-mpp-extract.ts --input "features/production-flow/input/MPP PANDAAN 2026 - TK PRODUKSI WF (April 2026).xlsx" --month 2026-04 --assert-scope`
    Expected: No such rows appear in either recap dataset
    Evidence: .sisyphus/evidence/task-3-mpp-extract-scope.txt
  ```

  **Commit**: NO | Message: `feat(production-flow): extract mpp monthly njp recaps` | Files: [`features/production-flow/model/presets/*mpp*`]

- [x] 4. Add month-scoped Firestore persistence for `MPP Rencana` and `MPP Real`

  **What to do**: Create two monthly Firestore modules under `features/production-flow/data/` for `MPP Rencana` and `MPP Real`, following the repo’s month-scoped snapshot conventions (`latest`, per-month snapshot, month-key subscriptions, delete/load helpers). Storage must preserve source filename, saved metadata, normalized month key, and recap AoA. Re-importing the same month must atomically overwrite the existing month snapshot for each corresponding dataset.
  As part of this task, add a dedicated Firestore harness at `scripts/production-flow/verify-mpp-firestore.ts` that can run against emulator mode only.
  **Must NOT do**: Do not merge month rows across imports. Do not save `MPP Rencana` and `MPP Real` into one collection/document shape unless existing recap UI explicitly requires it.

  **Recommended Agent Profile**:
  - Category: `unspecified-high` - Reason: dual persistence with repo-specific Firestore conventions
  - Skills: `[]` - no extra skills needed
  - Omitted: `['/frontend-ui-ux']` - data layer task

  **Parallelization**: Can Parallel: YES | Wave 2 | Blocks: [6, 7] | Blocked By: [2, 3]

  **References** (executor has NO interview context - be exhaustive):
  - Pattern: `features/production-flow/data/rp-wafer-firestore.ts` - monthly snapshot save/load/delete conventions
  - Pattern: `features/production-flow/data/rp-wafer-awal-firestore.ts` - sibling storage target pattern for second recap dataset
  - Pattern: `features/production-flow/data/eepe-manual-monthly-firestore.ts` - monthly dataset persistence from derived recap output
  - Pattern: `features/production-flow/data/eepe-manual-ppic-pershift-monthly-firestore.ts` - multi-output sibling persistence pattern
  - Pattern: `features/production-flow/data/bp-rekap-bs-firestore.ts` - preview-derived monthly recap persistence

  **Acceptance Criteria** (agent-executable only):
  - [ ] Dedicated save/load/delete/subscribe helpers exist for both `MPP Rencana` and `MPP Real`
  - [ ] Saving the same month twice overwrites the prior snapshot instead of duplicating month entries
  - [ ] Both modules serialize and deserialize recap AoA plus metadata consistently with existing monthly recap datasets

  **QA Scenarios** (MANDATORY - task incomplete without these):
  ```
  Scenario: Month-scoped save and reload succeed for both datasets
    Tool: Bash
    Steps: Run `pnpm tsx scripts/production-flow/verify-mpp-firestore.ts --mode emulator --month 2026-04 --action save-load`
    Expected: Both loads return the saved month snapshot with matching metadata and recap dimensions
    Evidence: .sisyphus/evidence/task-4-mpp-firestore.json

  Scenario: Re-import overwrites prior month snapshot
    Tool: Bash
    Steps: Run `pnpm tsx scripts/production-flow/verify-mpp-firestore.ts --mode emulator --month 2026-04 --action overwrite-check`
    Expected: Only one `2026-04` month entry exists per dataset and the latest save is returned
    Evidence: .sisyphus/evidence/task-4-mpp-firestore-overwrite.txt
  ```

  **Commit**: NO | Message: `feat(production-flow): persist mpp monthly recaps` | Files: [`features/production-flow/data/*mpp*`]

- [x] 5. Wire MPP import orchestration and save branching

  **What to do**: Extend the Production Flow import flow so selecting the MPP upload path routes through the new preset, shows preview metadata that communicates the dual-output behavior, and saves both recap datasets from one import action. The orchestration should derive the normalized month key once, then call both persistence modules in a controlled order and surface one consolidated success/failure state to the user.
  **Must NOT do**: Do not require two separate uploads or two separate save clicks. Do not create a save branch that can persist only one dataset without explicit error handling. Do not fork unrelated preset flows.

  **Recommended Agent Profile**:
  - Category: `unspecified-high` - Reason: orchestration touches preview/save logic and multiple persistence paths
  - Skills: `[]` - no extra skills needed
  - Omitted: `['/frontend-ui-ux']` - UI tweaks are secondary to orchestration logic

  **Parallelization**: Can Parallel: YES | Wave 2 | Blocks: [6, 7] | Blocked By: [1, 2, 3]

  **References** (executor has NO interview context - be exhaustive):
  - Pattern: `features/production-flow/ui/components/rencana-produksi-tab.tsx` - upload, preview, month-resolution, and save orchestration
  - Pattern: `features/production-flow/ui/components/rencana-produksi-preview-pane.tsx` - save branching and recap-oriented preview messaging
  - Pattern: `features/production-flow/model/presets/eepe-manual-b-pershift-extractor.ts` - one parse feeding more than one persisted output
  - Pattern: `features/production-flow/data/rp-wafer-firestore.ts` + `features/production-flow/data/rp-wafer-awal-firestore.ts` - sibling saves from one product family

  **Acceptance Criteria** (agent-executable only):
  - [ ] One MPP import action yields a preview/save path that persists both `MPP Rencana` and `MPP Real`
  - [ ] The UI save flow communicates one source workbook producing two recap outputs
  - [ ] If one dataset save fails, the import surfaces actionable failure instead of silent partial success

  **QA Scenarios** (MANDATORY - task incomplete without these):
  ```
  Scenario: Single save action persists both MPP outputs
    Tool: Bash
    Steps: Run lint, then inspect the save orchestration path and static branching so one MPP save handler calls both persistence targets from one import path
    Expected: The code path shows one import/save flow that invokes both `MPP Rencana` and `MPP Real` persistence without requiring duplicate upload branches
    Evidence: .sisyphus/evidence/task-5-mpp-save.txt

  Scenario: Partial persistence failure is surfaced
    Tool: Bash
    Steps: Simulate or stub one MPP persistence path failing during save
    Expected: The UI/backend path returns an actionable error and does not misleadingly report complete success
    Evidence: .sisyphus/evidence/task-5-mpp-save-error.txt
  ```

  **Commit**: NO | Message: `feat(production-flow): wire mpp import save flow` | Files: [`features/production-flow/ui/components/rencana-produksi-tab.tsx`, `features/production-flow/ui/components/rencana-produksi-preview-pane.tsx`]

- [x] 6. Register `MPP Rencana` and `MPP Real` in Recap Data UI

  **What to do**: Extend Recap Data browsing so month-scoped subscriptions, card rendering, and load/delete actions include both `MPP Rencana` and `MPP Real`. Their cards must behave like existing recap entries such as RP Awal/RP Update/LHP Input FG, showing source filename, saved timestamp, and saved-by metadata. The two datasets should appear as separate recap entries/tabs/cards under the same overall Production Flow recap area.
  **Must NOT do**: Do not create a brand-new recap screen. Do not collapse both datasets into a single card. Do not rename existing recap entities.

  **Recommended Agent Profile**:
  - Category: `visual-engineering` - Reason: recap card/tab presentation and display wiring are visible UI work
  - Skills: `[]` - no extra skills needed
  - Omitted: `['/frontend-ui-ux']` - not necessary unless styling drift appears

  **Parallelization**: Can Parallel: NO | Wave 3 | Blocks: [8] | Blocked By: [4, 5]

  **References** (executor has NO interview context - be exhaustive):
  - Pattern: `features/production-flow/ui/components/rencana-produksi-database-tab.tsx` - recap subscriptions, cards, month browsing, load/delete actions
  - Pattern: `features/production-flow/data/rp-wafer-firestore.ts` and `features/production-flow/data/rp-wafer-awal-firestore.ts` - dual recap datasets displayed independently
  - Pattern: `features/production-flow/ui/dashboard.tsx` - top-level production-flow tab mounting
  - Existing UX target: cards analogous to `Rencana Produksi (RP Awal)`, `Rencana Produksi (RP Update)`, and `LHP Input FG`

  **Acceptance Criteria** (agent-executable only):
  - [ ] Recap Data shows separate entries/cards for `MPP Rencana` and `MPP Real`
  - [ ] Each card displays filename, saved timestamp, and saved-by metadata
  - [ ] Month browsing, load, and delete flows work for both new recap datasets

  **QA Scenarios** (MANDATORY - task incomplete without these):
  ```
  Scenario: Both MPP recap cards render in Recap Data
    Tool: Bash
    Steps: Run lint, then inspect recap registration code paths in `rencana-produksi-database-tab.tsx` to confirm separate entries/cards are wired for `MPP Rencana` and `MPP Real`
    Expected: Static code inspection confirms distinct recap entries with metadata mapping for both datasets
    Evidence: .sisyphus/evidence/task-6-mpp-recap-cards.txt

  Scenario: Delete one MPP recap dataset works without affecting the other
    Tool: Bash
    Steps: Inspect delete/load wiring for both recap datasets and confirm each dataset uses independent collection/helper paths
    Expected: Static wiring shows deleting `MPP Real` cannot delete `MPP Rencana` because both use separate persistence helpers
    Evidence: .sisyphus/evidence/task-6-mpp-recap-delete.txt
  ```

  **Commit**: NO | Message: `feat(production-flow): show mpp recap entries` | Files: [`features/production-flow/ui/components/rencana-produksi-database-tab.tsx`, `features/production-flow/ui/dashboard.tsx`]

- [x] 7. Harden preview/load behavior and month-key consistency

  **What to do**: Ensure the MPP preview, save payloads, and loaded recap payloads all use the same month-key and pivot-schema expectations. Add guardrails so malformed date headers, empty `NJP (karton)` outputs, or rows missing `line`/`item` are either skipped with diagnostics or fail import when the resulting dataset becomes structurally invalid. Any helper utilities required for recap validation should follow existing `hasMonthlyDataRows`/schema conventions.
  **Must NOT do**: Do not allow month labels to drift between preview and saved documents. Do not silently save empty recap datasets. Do not weaken existing preview validation behavior for other presets.

  **Recommended Agent Profile**:
  - Category: `quick` - Reason: focused validation and consistency hardening
  - Skills: `[]` - no extra skills needed
  - Omitted: `['/frontend-ui-ux']` - logic task

  **Parallelization**: Can Parallel: YES | Wave 2 | Blocks: [8] | Blocked By: [3, 4, 5]

  **References** (executor has NO interview context - be exhaustive):
  - Pattern: `features/production-flow/input/config.ts` - `pivotSchemas` and `hasMonthlyDataRows` conventions
  - Pattern: `features/production-flow/model/presets/rp-wafer-filter.ts` - date/header validation behavior
  - Pattern: `features/production-flow/model/presets/eepe-monthly-pivot.ts` - month/date group shaping expectations
  - Pattern: `features/production-flow/ui/components/rencana-produksi-preview-pane.tsx` - preview/save validation handoff

  **Acceptance Criteria** (agent-executable only):
  - [ ] MPP preview, save helpers, and load helpers use the same `YYYY-MM` month key
  - [ ] Structurally invalid MPP imports fail with actionable errors instead of saving empty recaps
  - [ ] Valid MPP imports retain monthly pivot shape compatible with Recap Data rendering

  **QA Scenarios** (MANDATORY - task incomplete without these):
  ```
  Scenario: Month key remains consistent through preview, save, and load
    Tool: Bash
    Steps: Trace one MPP import for the sample workbook and inspect preview metadata plus saved document metadata
    Expected: Preview and saved data both use month key `2026-04`
    Evidence: .sisyphus/evidence/task-7-mpp-month-key.txt

  Scenario: Malformed date headers are rejected
    Tool: Bash
    Steps: Run `pnpm tsx scripts/production-flow/verify-mpp-detection.ts --input "features/production-flow/input/fixtures/mpp-broken-date-headers.xlsx"`
    Expected: Import fails before persistence with a clear message about invalid date headers or invalid monthly structure
    Evidence: .sisyphus/evidence/task-7-mpp-month-key-error.txt
  ```

  **Commit**: NO | Message: `feat(production-flow): harden mpp preview validation` | Files: [`features/production-flow/model/presets/*mpp*`, `features/production-flow/ui/components/rencana-produksi-preview-pane.tsx`, `features/production-flow/input/config.ts`]

- [x] 8. Execute end-to-end verification for MPP import, storage, and recap rendering

  **What to do**: Run the lint-only verification flow plus static inspection for the new MPP implementation. Verify that the final code path shows one import creating both recap datasets, that both are registered in Recap Data wiring, and that re-importing the same month overwrites the existing month snapshot without duplicates. Capture evidence artifacts for lint results and the inspected persistence/UI wiring.
  **Must NOT do**: Do not run `npx tsc --noEmit`, `pnpm build`, Playwright, or broader UI/code verification unless the user later requests it. Do not mark the feature complete without evidence for both datasets and overwrite behavior.

  **Recommended Agent Profile**:
  - Category: `unspecified-high` - Reason: cross-cutting lint and static verification
  - Skills: [] - no extra skills needed
  - Omitted: `['/frontend-ui-ux']` - verification task

  **Parallelization**: Can Parallel: NO | Wave 3 | Blocks: [Final Verification Wave] | Blocked By: [6, 7]

  **References** (executor has NO interview context - be exhaustive):
  - Verification order: `AGENTS.md` at repo root and `features/production-flow/AGENTS.md`
  - Sample input: `features/production-flow/input/MPP PANDAAN 2026 - TK PRODUKSI WF (April 2026).xlsx`
  - UI targets: `features/production-flow/ui/components/rencana-produksi-tab.tsx`, `rencana-produksi-preview-pane.tsx`, `rencana-produksi-database-tab.tsx`

  **Acceptance Criteria** (agent-executable only):
  - [ ] `pnpm lint` passes
  - [ ] Static import/save wiring confirms one MPP flow saves both recap datasets
  - [ ] Static recap registration confirms both `MPP Rencana` and `MPP Real` are represented in Recap Data wiring
  - [ ] Re-importing the same month does not create duplicate month entries by code-path inspection

  **QA Scenarios** (MANDATORY - task incomplete without these):
  ```
  Scenario: Full happy-path import and recap verification
    Tool: Bash
    Steps: Run `pnpm lint`, then inspect the final code paths to confirm one MPP import flow can produce and persist both month-scoped recap datasets for `2026-04`
    Expected: Lint passes and static code inspection confirms both recap datasets are wired end-to-end from import to persistence to recap registration
    Evidence: .sisyphus/evidence/task-8-mpp-e2e.txt

  Scenario: Re-import same month remains idempotent
    Tool: Bash
    Steps: Inspect the final save helpers and month-key logic for overwrite semantics on repeated `2026-04` saves
    Expected: Static code inspection confirms each dataset overwrites the same month key rather than appending duplicate snapshots
    Evidence: .sisyphus/evidence/task-8-mpp-e2e-overwrite.txt
  ```

  **Commit**: YES | Message: `feat(production-flow): add mpp rencana and real recaps` | Files: [`features/production-flow/input/config.ts`, `features/production-flow/model/presets/*mpp*`, `features/production-flow/data/*mpp*`, `features/production-flow/ui/components/rencana-produksi-*.tsx`, `features/production-flow/ui/dashboard.tsx`]

## Final Verification Wave (MANDATORY — after ALL implementation tasks)
> 4 review agents run in PARALLEL. ALL must APPROVE. Present consolidated results to user and get explicit "okay" before completing.
> **Do NOT auto-proceed after verification. Wait for user's explicit approval before marking work complete.**
> **Never mark F1-F4 as checked before getting user's okay.** Rejection or user feedback -> fix -> re-run -> present again -> wait for okay.
- [x] F1. Plan Compliance Audit — oracle
- [x] F2. Code Quality Review — unspecified-high
- [x] F3. Static Verification Review — unspecified-high
- [x] F4. Scope Fidelity Check — deep

## Commit Strategy
- Use one feature commit after implementation and verification pass
- Recommended commit message: `feat(production-flow): add mpp preset with rencana and real recaps`

## Success Criteria
- `MPP` appears as one upload preset path in Production Flow
- Importing the sample workbook once produces exactly two month-scoped recap datasets
- `MPP Rencana` and `MPP Real` behave like existing recap entries in storage and UI
- Persisted rows are limited to valid `NJP (karton)` detail records derived from the main product blocks
- Re-importing the same month overwrites the prior month snapshot without duplicate month entries
