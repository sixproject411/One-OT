# BS Processing Tab Refactor

## TL;DR
> **Summary**: Refactor `features/production-flow/ui/components/bs-processing-tab.tsx` from a 7073-line monolith into a thin shell plus extracted sibling files, with every resulting code file kept under 1000 lines and with zero change to UI, logic, behavior, data shape, or output.
> **Deliverables**:
> - Refactored `BsProcessingTab` shell
> - Extracted BS processing folder with hooks/helpers/components/dialogs
> - Preserved existing `ui/lib/*` processing layer behavior
> - Verification evidence for lint, typecheck, build, and browser QA
> **Effort**: Large
> **Parallel**: YES - 3 waves
> **Critical Path**: 1 → 2 → 3/4/5/6/7 → 8

## Context
### Original Request
Refactor `features/production-flow/ui/components/bs-processing-tab.tsx` because it is too large, split it into multiple files `< 1000` lines if possible, and do so without changing UI, logic, or behavior.

### Interview Summary
- User confirmed **strict `<1000` lines for every resulting file**.
- User chose **repo-standard verification only**: `pnpm lint`, `npx tsc --noEmit`, `pnpm build`, plus manual QA.
- This is a **pure structural refactor** only. No redesign, no business-logic changes, no data-shape changes, no opportunistic cleanup unless required for extraction.

### Metis Review (gaps addressed)
- Locked file placement to a dedicated sibling folder: `features/production-flow/ui/components/bs-processing-tab/`.
- Locked QA fixture route to `/projects/production-flow` as the canonical browser verification target.
- Locked scope to files directly required for decomposition of `bs-processing-tab.tsx` only.
- Added a line-budget enforcement task so `<1000` is verified during execution rather than discovered late.
- Added explicit guardrails against logic edits, callback dependency changes, or object-shape changes that could break snapshot/save dedupe behavior.

## Work Objectives
### Core Objective
Convert `features/production-flow/ui/components/bs-processing-tab.tsx` into a shell component plus extracted internal files under `features/production-flow/ui/components/bs-processing-tab/`, keeping all resulting code files under 1000 lines while preserving runtime behavior exactly.

### Deliverables
- `features/production-flow/ui/components/bs-processing-tab.tsx` reduced to a thin exported tab shell.
- New folder `features/production-flow/ui/components/bs-processing-tab/` containing extracted files for panels, shared helpers, export utilities, and internal UI sections.
- No change to route wiring from `features/production-flow/ui/dashboard.tsx`.
- No required behavior changes to existing `features/production-flow/ui/lib/*.ts` processing modules unless import relocation absolutely requires a no-op path adjustment.
- Evidence files under `.sisyphus/evidence/` for verification.

### Definition of Done (verifiable conditions with commands)
- `features/production-flow/ui/components/bs-processing-tab.tsx` remains the entry export for `BsProcessingTab`, and its file length is `< 1000` lines.
- Every newly created code file for this refactor is `< 1000` lines.
- `pnpm lint` exits `0`.
- `npx tsc --noEmit` exits `0`.
- `pnpm build` exits `0`.
- Browser QA against `/projects/production-flow` shows the BS Processing tab still renders, switches views, persists config, and preserves table/export behavior with no visible regressions.

### Must Have
- Preserve exact snapshot-key gating behavior.
- Preserve exact debounced save guards and refs.
- Preserve exact `JSON.stringify` config signature comparison behavior.
- Preserve exact row/column positional transform behavior for per-gramasi flows.
- Preserve exact label-based styling, tinting, and export rules.
- Preserve auth-derived save metadata behavior.
- Keep each resulting code file `< 1000` lines.

### Must NOT Have (guardrails, AI slop patterns, scope boundaries)
- Must NOT redesign tabs, cards, tables, labels, copy, or interaction order.
- Must NOT alter business logic, formulas, exported workbook contents, or output shape.
- Must NOT rewrite heavy processing logic for BP/EEPE/per-gramasi into new abstractions.
- Must NOT “clean up” dead code, rename symbols for style only, or reorder logic blocks unless required for extraction.
- Must NOT change hook dependency arrays, debounce timing semantics, save payload fields, or config object shapes except for import-path updates required by the move.
- Must NOT touch unrelated production-flow files.

## Verification Strategy
> ZERO HUMAN INTERVENTION - all verification is agent-executed.
- Test decision: none + repo-standard verification (`pnpm lint`, `npx tsc --noEmit`, `pnpm build`) because no automated test runner exists.
- QA policy: Every task includes agent-executed checks; browser QA uses `/projects/production-flow` as the fixed fixture route.
- Evidence: `.sisyphus/evidence/task-{N}-{slug}.{ext}`

## Execution Strategy
### Parallel Execution Waves
> Target: 5-8 tasks per wave. <3 per wave (except final) = under-splitting.
> Extract shared dependencies as Wave-1 tasks for max parallelism.

Wave 1: foundation and shell extraction (`1`, `2`)

Wave 2: parallel internal decompositions from frozen shell contract (`3`, `4`, `5`, `6`, `7`)

Wave 3: integration, line-budget enforcement, and repo verification (`8`)

### Dependency Matrix (full, all tasks)
| Task | Depends On | Notes |
|---|---|---|
| 1 | none | Freeze current structure and line-budget map |
| 2 | 1 | Create folder + shell contract |
| 3 | 2 | Extract pure helpers/export utilities |
| 4 | 2 | Extract preview/comparison presentation components |
| 5 | 2 | Extract per-gramasi panel internals |
| 6 | 2 | Extract main BP/EEPE panel internals |
| 7 | 2 | Extract config/state orchestration hooks and shared local types |
| 8 | 3,4,5,6,7 | Final wiring, file-length enforcement, repo verification |
| F1-F4 | 8 | Final review wave only after all implementation tasks finish |

### Agent Dispatch Summary (wave → task count → categories)
- Wave 1 → 2 tasks → `deep`, `quick`
- Wave 2 → 5 tasks → `deep`, `quick`, `visual-engineering`
- Wave 3 → 1 task → `deep`
- Final Verification Wave → 4 tasks → `oracle`, `unspecified-high`, `deep`

## TODOs
> Implementation + Test = ONE task. Never separate.
> EVERY task MUST have: Agent Profile + Parallelization + QA Scenarios.

- [ ] 1. Freeze the monolith contract and create the extraction map

  **What to do**: Read `features/production-flow/ui/components/bs-processing-tab.tsx` and produce a move-only extraction map inside the implementation branch notes before touching code. Record exact symbol groups to move together: pure helpers, export helpers, internal presentation components, per-gramasi panel internals, main panel internals, and state/config hooks. Record a per-target file line budget so every destination file is planned below 900 lines, leaving headroom for imports/types. Use this task to lock the invariant checklist that must survive every later move.
  **Must NOT do**: Must NOT edit runtime logic in this task. Must NOT invent new abstractions or rename behavior-bearing symbols.

  **Recommended Agent Profile**:
  - Category: `deep` - Reason: requires careful invariant mapping before edits.
  - Skills: `[]` - no special skill required.
  - Omitted: `['/refactor']` - not needed because plan already defines exact structure.

  **Parallelization**: Can Parallel: NO | Wave 1 | Blocks: 2,3,4,5,6,7,8 | Blocked By: none

  **References** (executor has NO interview context - be exhaustive):
  - Pattern: `features/production-flow/ui/components/bs-processing-tab.tsx` - source file to decompose.
  - Pattern: `features/production-flow/ui/components/master-mesin-tab.tsx` - sibling tab split precedent.
  - Pattern: `features/production-flow/ui/components/master-mesin-tab-helpers.tsx` - helper extraction naming precedent.
  - Pattern: `features/production-flow/ui/components/master-mesin-tab-dialogs.tsx` - dialog extraction naming precedent.
  - Pattern: `features/production-flow/daily-report/ui/daily-report-tab.tsx` - thin tab shell precedent.
  - Pattern: `features/production-flow/daily-report/ui/hooks/use-daily-report-tab-core.tsx` - core-hook orchestration precedent.
  - Pattern: `features/production-flow/ui/components/item-database/` - folderized complex-feature precedent.
  - API/Type: `features/production-flow/ui/dashboard.tsx` - current consumer of `BsProcessingTab`.
  - External: `features/production-flow/AGENTS.md` - no behavior changes, compare outputs before/after.

  **Acceptance Criteria** (agent-executable only):
  - [ ] A written extraction map exists in agent notes with all destination files named before code edits begin.
  - [ ] Each planned destination file has a target budget `< 900` lines.
  - [ ] Invariant checklist explicitly includes snapshot-key gating, save debounce refs, JSON-signature dedupe, positional transforms, label rules, and auth metadata.

  **QA Scenarios** (MANDATORY - task incomplete without these):
  ```
  Scenario: Extraction map covers all major symbol groups
    Tool: Bash
    Steps: Count current source lines and enumerate planned destination files in working notes; verify no source section is left unassigned.
    Expected: Every major section of `bs-processing-tab.tsx` is assigned to exactly one destination or intentionally retained in shell.
    Evidence: .sisyphus/evidence/task-1-extraction-map.txt

  Scenario: Line budgets are safe before implementation starts
    Tool: Bash
    Steps: Sum rough source section ranges per destination file from the extraction map.
    Expected: No planned destination exceeds 900 estimated lines.
    Evidence: .sisyphus/evidence/task-1-line-budget.txt
  ```

  **Commit**: NO | Message: `refactor(production-flow): map bs processing extraction` | Files: `features/production-flow/ui/components/bs-processing-tab.tsx` (read-only in this task)

- [ ] 2. Create the folderized shell structure and keep `BsProcessingTab` as the public entrypoint

  **What to do**: Create `features/production-flow/ui/components/bs-processing-tab/` and move internal implementation behind it while keeping `features/production-flow/ui/components/bs-processing-tab.tsx` as the public export consumed by `features/production-flow/ui/dashboard.tsx`. The shell file must only own the top-level subscription/orchestration contract that truly needs to remain at the entrypoint; move all non-essential internals out. If a local `index.ts` inside the new folder helps internal wiring, it may be added, but the public import path from `dashboard.tsx` must remain unchanged.
  **Must NOT do**: Must NOT change `dashboard.tsx` behavior or route wiring. Must NOT inline new logic into the shell.

  **Recommended Agent Profile**:
  - Category: `quick` - Reason: structural setup with minimal behavioral risk if done after Task 1.
  - Skills: `[]` - no special skill required.
  - Omitted: `['/frontend-ui-ux']` - no UI design work is required.

  **Parallelization**: Can Parallel: NO | Wave 1 | Blocks: 3,4,5,6,7,8 | Blocked By: 1

  **References**:
  - Pattern: `features/production-flow/ui/components/bs-processing-tab.tsx` - current public entrypoint.
  - Pattern: `features/production-flow/ui/dashboard.tsx` - consumer that must remain compatible.
  - Pattern: `features/production-flow/ui/components/item-database/` - folder placement precedent for complex feature internals.
  - Pattern: `features/production-flow/daily-report/ui/daily-report-tab.tsx` - thin-shell precedent.

  **Acceptance Criteria**:
  - [ ] `features/production-flow/ui/components/bs-processing-tab.tsx` still exports `BsProcessingTab`.
  - [ ] A new folder `features/production-flow/ui/components/bs-processing-tab/` exists and is used for extracted internals.
  - [ ] `features/production-flow/ui/dashboard.tsx` continues to import/use the same public component path, or a no-op path update is applied with no API change.
  - [ ] The shell file is `< 1000` lines.

  **QA Scenarios**:
  ```
  Scenario: Public entrypoint remains stable
    Tool: Bash
    Steps: Run a symbol/reference check for `BsProcessingTab` import usage from `features/production-flow/ui/dashboard.tsx` after restructuring.
    Expected: Dashboard still resolves the exported `BsProcessingTab` without import errors.
    Evidence: .sisyphus/evidence/task-2-entrypoint.txt

  Scenario: Shell stays below the hard limit
    Tool: Bash
    Steps: Count lines in `features/production-flow/ui/components/bs-processing-tab.tsx` after extraction.
    Expected: Reported line count is `< 1000`.
    Evidence: .sisyphus/evidence/task-2-shell-lines.txt
  ```

  **Commit**: NO | Message: `refactor(production-flow): create bs processing shell structure` | Files: `features/production-flow/ui/components/bs-processing-tab.tsx`, `features/production-flow/ui/components/bs-processing-tab/**`

- [ ] 3. Extract pure helpers and export utilities into dedicated modules

  **What to do**: Move stateless helpers out of the monolith into dedicated modules inside `features/production-flow/ui/components/bs-processing-tab/`. Create one helper-focused file for generic pure helpers/formatters/selectors and one export-focused file for workbook/file-name/color/export preparation helpers. Keep function bodies byte-equivalent wherever possible. Preserve object literal key order, label matching logic, and all array positional assumptions exactly. Update imports only as needed.
  **Must NOT do**: Must NOT rewrite algorithms, combine helpers for style reasons, or change return shapes.

  **Recommended Agent Profile**:
  - Category: `quick` - Reason: move-only extraction of pure functions.
  - Skills: `[]` - no special skill required.
  - Omitted: `['/ai-slop-remover']` - stylistic cleanup is explicitly out of scope.

  **Parallelization**: Can Parallel: YES | Wave 2 | Blocks: 8 | Blocked By: 2

  **References**:
  - Pattern: `features/production-flow/ui/components/bs-processing-tab.tsx` - source of pure helpers and export helpers.
  - Pattern: `features/production-flow/ui/lib/bs-processing-derived.ts` - existing derived-data helper naming precedent.
  - Pattern: `features/production-flow/ui/lib/bp-bs-processing.ts` - processing helper naming precedent.
  - Pattern: `features/production-flow/ui/lib/eepe-manual-bs-processing.ts` - existing heavy logic module that must remain behaviorally unchanged.
  - Pattern: `features/production-flow/ui/lib/eepe-manual-pershift-bs-processing.ts` - focused helper precedent.
  - Pattern: `features/production-flow/ui/lib/monthly-cutoff.ts` - small utility naming precedent.

  **Acceptance Criteria**:
  - [ ] Extracted helper file(s) are each `< 1000` lines.
  - [ ] Moved helper bodies preserve existing output for identical inputs.
  - [ ] Export utility behavior for filenames, workbook styling, numeric conversion, and sheet preparation is unchanged.
  - [ ] The shell/panel files compile against the new imports.

  **QA Scenarios**:
  ```
  Scenario: Pure-helper extraction compiles without behavior edits
    Tool: Bash
    Steps: Run targeted TypeScript diagnostics on the shell and extracted helper files after import rewiring.
    Expected: No unresolved imports or type errors in BS processing files.
    Evidence: .sisyphus/evidence/task-3-helper-diagnostics.txt

  Scenario: Export helper invariants remain intact
    Tool: Bash
    Steps: Diff moved helper function bodies against the pre-extraction source segments, allowing import-path changes only.
    Expected: Function bodies remain semantically identical; any non-import diff is justified in task notes.
    Evidence: .sisyphus/evidence/task-3-helper-diff.txt
  ```

  **Commit**: NO | Message: `refactor(production-flow): extract bs helper utilities` | Files: `features/production-flow/ui/components/bs-processing-tab/**`

- [ ] 4. Extract presentation-only preview and comparison components

  **What to do**: Move internal render-heavy but logic-light components such as the BS reject comparison virtual table, preview grid wrappers, metric settings panel, and any dialog-like sections into focused component files under `features/production-flow/ui/components/bs-processing-tab/`. Keep props shapes explicit and move related local event handlers with the section they serve, but do not move state ownership that belongs to orchestration hooks/panels.
  **Must NOT do**: Must NOT change JSX structure, class names, labels, render ordering, or virtualization behavior.

  **Recommended Agent Profile**:
  - Category: `visual-engineering` - Reason: render-structure extraction with strict UI preservation.
  - Skills: `[]` - no special skill required.
  - Omitted: `['/frontend-ui-ux']` - redesign is forbidden.

  **Parallelization**: Can Parallel: YES | Wave 2 | Blocks: 8 | Blocked By: 2

  **References**:
  - Pattern: `features/production-flow/ui/components/virtualized-grid.tsx` - reused preview primitive.
  - Pattern: `features/production-flow/ui/components/plan-vs-actual-charts.tsx` - extracted visualization precedent.
  - Pattern: `features/production-flow/ui/components/plan-vs-actual-pareto.tsx` - extracted visualization precedent.
  - Pattern: `features/production-flow/ui/components/master-mesin-tab-dialogs.tsx` - focused UI extraction precedent.
  - Pattern: `features/production-flow/ui/components/bs-processing-tab.tsx` - current internal component source.

  **Acceptance Criteria**:
  - [ ] Every extracted presentation component file is `< 1000` lines.
  - [ ] Prop contracts are explicit and preserve all prior render inputs.
  - [ ] JSX output and class names remain unchanged except for import-path adjustments.
  - [ ] Virtualized rendering still uses the same underlying primitives and keys.

  **QA Scenarios**:
  ```
  Scenario: Presentation extraction preserves rendered structure
    Tool: Bash
    Steps: Build a JSX/className diff for extracted sections before vs after move.
    Expected: No semantic JSX/className change beyond component boundary relocation.
    Evidence: .sisyphus/evidence/task-4-jsx-diff.txt

  Scenario: Virtualized preview component still resolves correctly
    Tool: Bash
    Steps: Run targeted diagnostics on extracted preview/comparison components and their `VirtualizedGrid` integration.
    Expected: No broken props, imports, or generic type regressions.
    Evidence: .sisyphus/evidence/task-4-virtualized-diagnostics.txt
  ```

  **Commit**: NO | Message: `refactor(production-flow): extract bs presentation components` | Files: `features/production-flow/ui/components/bs-processing-tab/**`

- [ ] 5. Extract the per-gramasi panel into a shell plus focused internals

  **What to do**: Move `BsProcessingPerGramasiPanel` out of the monolith into its own panel shell file inside `features/production-flow/ui/components/bs-processing-tab/`, then split it into focused internal files for config sync/state, filters/toolbar UI, and preview/export sections as needed to keep each file `< 1000` lines. Preserve current ownership of per-gramasi local state and keep all first-6-header-row and positional grouping assumptions exactly intact. If a dedicated hook is introduced, it must be move-only orchestration of the existing state/effects, not new business logic.
  **Must NOT do**: Must NOT alter filter semantics, cutoff handling, hide-empty behavior, date formatting, jump input behavior, or per-gramasi derivation logic.

  **Recommended Agent Profile**:
  - Category: `deep` - Reason: stateful extraction with brittle positional invariants.
  - Skills: `[]` - no special skill required.
  - Omitted: `['/refactor']` - plan already fixes the desired split style.

  **Parallelization**: Can Parallel: YES | Wave 2 | Blocks: 8 | Blocked By: 2

  **References**:
  - Pattern: `features/production-flow/ui/components/bs-processing-tab.tsx` - current per-gramasi panel source.
  - Pattern: `features/production-flow/ui/lib/eepe-manual-per-gramasi-bs-processing.ts` - core per-gramasi logic dependency that must stay behaviorally identical.
  - Pattern: `features/production-flow/data/bs-eepe-per-gramasi-table-config-firestore.ts` - persisted config dependency.
  - Pattern: `features/production-flow/daily-report/ui/hooks/use-daily-report-tab-core.tsx` - hook orchestration precedent.

  **Acceptance Criteria**:
  - [ ] Per-gramasi panel internals are split into files each `< 1000` lines.
  - [ ] Header-row slicing and positional grouping logic remain unchanged.
  - [ ] Persisted config load/apply/save behavior remains unchanged.
  - [ ] Export and preview outputs remain unchanged for the same underlying data.

  **QA Scenarios**:
  ```
  Scenario: Per-gramasi state and config sync remain stable
    Tool: Bash
    Steps: Run targeted diagnostics and inspect diff of config sync effect bodies after extraction.
    Expected: Snapshot guards, save refs, and dependency arrays are preserved or explicitly justified as identical in effect.
    Evidence: .sisyphus/evidence/task-5-config-sync.txt

  Scenario: Positional transform assumptions are preserved
    Tool: Bash
    Steps: Diff extracted per-gramasi transform call sites and helper invocations against the original source.
    Expected: Calls still use the same row/column assumptions and argument order.
    Evidence: .sisyphus/evidence/task-5-transform-diff.txt
  ```

  **Commit**: NO | Message: `refactor(production-flow): extract bs per gramasi panel` | Files: `features/production-flow/ui/components/bs-processing-tab/**`

- [ ] 6. Extract the main BP/EEPE processing panel into focused subfiles

  **What to do**: Move `BsProcessingPanel` into the new folder and split it by coherent internal sections: panel shell, style-editor-related UI, estimation-related UI, comparison-related UI, and any source-specific subpanels needed to keep every file `< 1000` lines. Maintain the current state/data flow: persisted table config, style draft state, BP metric visibility state, estimation state, comparison state, and derived table/export wiring. Move event handlers together with their render sections where possible.
  **Must NOT do**: Must NOT alter source-specific rendering behavior for `bp`, `eepe-manual`, or `eepe-manual-pershift`. Must NOT change label matching, styling conditions, export parameters, or derived result plumbing.

  **Recommended Agent Profile**:
  - Category: `deep` - Reason: this is the largest and riskiest behavior-preserving extraction.
  - Skills: `[]` - no special skill required.
  - Omitted: `['/frontend-ui-ux']` - no UI changes allowed.

  **Parallelization**: Can Parallel: YES | Wave 2 | Blocks: 8 | Blocked By: 2

  **References**:
  - Pattern: `features/production-flow/ui/components/bs-processing-tab.tsx` - current main panel source.
  - Pattern: `features/production-flow/data/bs-bp-table-config-firestore.ts` - BP config persistence.
  - Pattern: `features/production-flow/data/bs-eepe-table-config-firestore.ts` - EEPE config persistence.
  - Pattern: `features/production-flow/data/bs-processing-style-firestore.ts` - style config persistence.
  - Pattern: `features/production-flow/ui/lib/bp-bs-processing.ts` - BP processing contract.
  - Pattern: `features/production-flow/ui/lib/eepe-manual-bs-processing.ts` - EEPE processing contract.
  - Pattern: `features/production-flow/ui/lib/eepe-manual-pershift-bs-processing.ts` - pershift processing contract.

  **Acceptance Criteria**:
  - [ ] Main-panel extraction results in files each `< 1000` lines.
  - [ ] Source-specific props and rendering paths remain explicit and behaviorally unchanged.
  - [ ] Save/persist/style/config behavior remains unchanged.
  - [ ] Derived table, comparison, and export plumbing remain unchanged.

  **QA Scenarios**:
  ```
  Scenario: Main panel save guards remain identical
    Tool: Bash
    Steps: Inspect and diff the refs/effects controlling config apply/save skip logic after extraction.
    Expected: `tableConfigSkipSaveRef`, last-applied/last-saved signatures, and save timer semantics are preserved.
    Evidence: .sisyphus/evidence/task-6-save-guards.txt

  Scenario: Source-specific render paths remain wired correctly
    Tool: Bash
    Steps: Run targeted diagnostics plus reference checks for `bp`, `eepe-manual`, and `eepe-manual-pershift` rendering branches.
    Expected: All branches compile and still receive the same data contracts and helper calls.
    Evidence: .sisyphus/evidence/task-6-source-branches.txt
  ```

  **Commit**: NO | Message: `refactor(production-flow): extract bs main processing panel` | Files: `features/production-flow/ui/components/bs-processing-tab/**`

- [ ] 7. Extract shared local hooks and types without changing ownership semantics

  **What to do**: Create local hook/type files inside `features/production-flow/ui/components/bs-processing-tab/` only where they reduce file size without changing ownership semantics. Good candidates are config-sync hooks and local prop/type definitions shared across extracted components. Preserve hook call order, effect dependencies, default state values, and auth metadata usage exactly. Keep hooks narrowly scoped to orchestration already present in the monolith.
  **Must NOT do**: Must NOT centralize unrelated concerns into a new mega-hook. Must NOT move domain processing into hooks. Must NOT change default state initialization values.

  **Recommended Agent Profile**:
  - Category: `quick` - Reason: constrained extraction of shared local plumbing.
  - Skills: `[]` - no special skill required.
  - Omitted: `['/ai-slop-remover']` - stylistic cleanup is forbidden.

  **Parallelization**: Can Parallel: YES | Wave 2 | Blocks: 8 | Blocked By: 2

  **References**:
  - Pattern: `features/production-flow/daily-report/ui/hooks/use-daily-report-tab-core.tsx` - hook extraction precedent.
  - Pattern: `features/production-flow/ui/components/item-database/types.ts` - colocated type-file precedent.
  - Pattern: `features/production-flow/ui/components/item-database/shared.tsx` - shared local helper precedent.
  - Pattern: `features/production-flow/ui/components/bs-processing-tab.tsx` - source of local hook/type candidates.

  **Acceptance Criteria**:
  - [ ] All new hook/type files are `< 1000` lines.
  - [ ] Hook call order and default state values are preserved.
  - [ ] No business logic is moved into hooks beyond orchestration already present in the monolith.
  - [ ] Shared local types match prior prop/data shapes exactly.

  **QA Scenarios**:
  ```
  Scenario: Extracted hooks preserve state ownership semantics
    Tool: Bash
    Steps: Compare pre/post state initialization and effect dependency arrays for extracted orchestration hooks.
    Expected: Default values, dependency arrays, and state ownership boundaries remain unchanged.
    Evidence: .sisyphus/evidence/task-7-hook-parity.txt

  Scenario: Shared local types remain shape-compatible
    Tool: Bash
    Steps: Run TypeScript diagnostics on all extracted hook/type consumers.
    Expected: No widened `any`, no shape mismatches, and no changed consumer props.
    Evidence: .sisyphus/evidence/task-7-type-diagnostics.txt
  ```

  **Commit**: NO | Message: `refactor(production-flow): extract bs local hooks and types` | Files: `features/production-flow/ui/components/bs-processing-tab/**`

- [ ] 8. Integrate everything, enforce the `<1000` rule, and run repo-standard verification

  **What to do**: Complete import rewiring, remove moved code from the monolith, and verify every resulting code file in this refactor is `< 1000` lines. If any file exceeds the limit, split again before running repo checks. Then run `pnpm lint`, `npx tsc --noEmit`, and `pnpm build`. After command verification, run browser QA against `/projects/production-flow` in an authenticated dev session and validate the BS Processing tab behavior remains unchanged across the extracted sections. Save all command output and browser evidence under `.sisyphus/evidence/`.
  **Must NOT do**: Must NOT waive the line limit. Must NOT ship with “temporary” behavior changes, disabled lint rules, or skipped QA.

  **Recommended Agent Profile**:
  - Category: `deep` - Reason: final integration plus verification across all extracted pieces.
  - Skills: `[]` - no special skill required.
  - Omitted: `['/review-work']` - final review wave below already defines stricter review agents.

  **Parallelization**: Can Parallel: NO | Wave 3 | Blocks: F1,F2,F3,F4 | Blocked By: 3,4,5,6,7

  **References**:
  - Pattern: `AGENTS.md` - repo-standard verification order.
  - Pattern: `features/production-flow/AGENTS.md` - compare table/chart/pareto output before/after; use audit checklist.
  - Pattern: `features/production-flow/PERFORMANCE-BEST-PRACTICE-AUDIT.md` - production-flow audit guidance.
  - API/Type: `app/(dashboard)/projects/[id]/page.tsx` - route entrypoint.
  - API/Type: `features/production-flow/ui/dashboard.tsx` - dashboard consumer.
  - API/Type: `features/production-flow/ui/components/bs-processing-tab.tsx` - final public shell.

  **Acceptance Criteria**:
  - [ ] Every touched/new code file for this refactor reports `< 1000` lines.
  - [ ] `pnpm lint` exits `0`.
  - [ ] `npx tsc --noEmit` exits `0`.
  - [ ] `pnpm build` exits `0`.
  - [ ] Browser QA confirms unchanged BS Processing tab rendering and interactions on `/projects/production-flow`.

  **QA Scenarios**:
  ```
  Scenario: Repo-standard verification passes
    Tool: Bash
    Steps: Run `pnpm lint && npx tsc --noEmit && pnpm build` from repo root and save logs.
    Expected: All three commands exit `0` with no errors.
    Evidence: .sisyphus/evidence/task-8-repo-verification.txt

  Scenario: BS Processing browser behavior is unchanged
    Tool: Playwright
    Steps: Open `/projects/production-flow` in an authenticated local dev session, navigate to the BS Processing tab, switch across BP / EEPE Manual / EEPE Manual Pershift / Per Gramasi views, interact with representative controls, verify tables/previews still render, and confirm no console/runtime errors appear.
    Expected: Tab loads successfully, view switching works, controls respond, preview/comparison sections render, and no visible behavior regressions occur.
    Evidence: .sisyphus/evidence/task-8-browser-qa.png
  ```

  **Commit**: YES | Message: `refactor(production-flow): split bs processing tab into focused files` | Files: `features/production-flow/ui/components/bs-processing-tab.tsx`, `features/production-flow/ui/components/bs-processing-tab/**`

## Final Verification Wave (MANDATORY — after ALL implementation tasks)
> 4 review agents run in PARALLEL. ALL must APPROVE. Present consolidated results to user and get explicit "okay" before completing.
> **Do NOT auto-proceed after verification. Wait for user's explicit approval before marking work complete.**
> **Never mark F1-F4 as checked before getting user's okay.** Rejection or user feedback -> fix -> re-run -> present again -> wait for okay.
- [ ] F1. Plan Compliance Audit — oracle
- [ ] F2. Code Quality Review — unspecified-high
- [ ] F3. Real Manual QA — unspecified-high (+ playwright if UI)
- [ ] F4. Scope Fidelity Check — deep

## Commit Strategy
- Create no commits during intermediate extraction tasks.
- Create exactly one implementation commit after Task 8 if repo verification passes.
- Commit message: `refactor(production-flow): split bs processing tab into focused files`

## Success Criteria
- The former 7073-line monolith is decomposed into multiple focused files under `features/production-flow/ui/components/bs-processing-tab/`.
- `features/production-flow/ui/components/bs-processing-tab.tsx` remains the stable public entrypoint and is `< 1000` lines.
- Every resulting code file for this refactor is `< 1000` lines.
- UI, logic, behavior, output shape, save semantics, and export behavior remain unchanged.
- Repo-standard verification and browser QA both pass with evidence captured.
