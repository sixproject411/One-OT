# MPP Item Tab Addon Integration

## TL;DR
> **Summary**: Add an optional MPP-only addon area inside the existing Item tab so users can browse MPP-derived items, map them to Master Item, and view an MPP-specific visualization without changing the current RP/RP Awal/LHP item model.
> **Deliverables**:
> - MPP item derivation + storage for `MPP Rencana` and `MPP Real`
> - Separate optional MPP Item section with source switch, item list, mapping, and visualization
> - New MPP-to-MasterItem mapping persistence and UI
> - Lint/static verification and evidence for visibility, switching, and non-regression
> **Effort**: Large
> **Parallel**: YES - 2 waves
> **Critical Path**: MPP item contract → derivation/storage → Item tab addon wiring → MPP mapping UI → visualization → final verification

## Context
### Original Request
- Integrate MPP into the existing **Item** tab in production-flow.
- Add **daftar item**, **mapping item**, and **visualisasi** for MPP too.
- Treat it as **addons / optional**: absence of MPP data is acceptable.

### Interview Summary
- Optional behavior: **auto-show only when MPP data exists/relevant**.
- Integration model: **separate optional MPP section/subtab** inside Item, not an expansion of the existing RP/RP Awal/LHP mapping schema.
- Source model: **`MPP Rencana` and `MPP Real` are switchable** inside the MPP section.
- Mapping target: **map MPP items to `MasterItem`** instead of to existing RP/RP Awal/LHP mappings.

### Metis Review (gaps addressed)
- Define “MPP data exists” explicitly: the MPP section becomes visible only when the active month has at least one non-empty persisted MPP item document for either `MPP Rencana` or `MPP Real`.
- Keep source switching local to the MPP section state; do not persist the toggle initially.
- Do not widen the current `ItemMapping` / `ItemMappingByLine` RP/LHP contracts.
- Add a separate MPP mapping collection/schema and a separate MPP visualization path or adapter.
- Avoid deriving heavy MPP item data in render; preprocess/sync once and subscribe like current Item flows.

## Work Objectives
### Core Objective
Add a low-risk MPP addon inside the Item tab that exposes MPP item list, MPP-to-Master mapping, and MPP visualization while preserving all current RP/RP Awal/LHP item and mapping behavior.

### Deliverables
- MPP item document contract and derivation helper(s) for `MPP Rencana` and `MPP Real`.
- Firestore persistence + subscriptions for MPP item docs.
- MPP section inside `ItemDatabaseTab` with auto-visibility and source switch.
- MPP mapping storage to `MasterItem`.
- MPP visualization component/path that reflects the active MPP source.
- Static evidence and lint proof.

### Definition of Done (verifiable conditions with commands)
- The Item tab shows an MPP addon area only when MPP item docs exist for the active month.
- The MPP addon supports switching between `MPP Rencana` and `MPP Real` and updates list, mapping, and visualization consistently.
- Existing RP/RP Awal/LHP list/mapping/graph behavior remains unchanged.
- A new MPP mapping surface maps MPP items to `MasterItem`, not to RP/LHP item mappings.
- `pnpm eslint features/production-flow/ui/components/item-database-tab.tsx features/production-flow/ui/components/item-database/mapping-editor.tsx features/production-flow/ui/components/item-database/item-graph-tab.tsx features/production-flow/data/production-items-firestore.ts features/production-flow/data/master-item-firestore.ts features/production-flow/data/item-mapping-by-line-firestore.ts features/production-flow/model/presets/mpp-preset.ts` and any new MPP item/mapping addon files exit 0.

### Must Have
- Keep Item dashboard entry point under the current Item tab.
- MPP integration is optional and auto-visible only when MPP data exists for the active month.
- Source switch supports `MPP Rencana` and `MPP Real`.
- MPP mapping target is `MasterItem`.
- Existing RP/RP Awal/LHP collections, schemas, sync flows, and visual graph remain backward-compatible.

### Must NOT Have
- No expansion of `productionFlowItemMappings` or `productionFlowItemMappingsByLine` to carry MPP fields.
- No replacement of the current Item tab with an MPP-only flow.
- No heavy MPP derivation inside render loops.
- No always-visible empty MPP section when the active month has no MPP data.
- No build/typecheck/UI automation unless the user later changes verification policy.

## Verification Strategy
> ZERO HUMAN INTERVENTION - all verification is agent-executed.
- Test decision: tests-after, lint-oriented static verification plus data-shape/visibility inspection.
- QA policy: Every task includes exact static/data checks; no `pnpm build` or browser automation by default.
- Evidence: `.sisyphus/evidence/task-{N}-mpp-item-addon.{ext}`

## Execution Strategy
### Parallel Execution Waves
Wave 1: contract + data layer foundation
- Task 1: define MPP addon contract and visibility rules
- Task 2: implement MPP item derivation/storage
- Task 3: implement MPP-to-Master mapping storage/schema

Wave 2: Item tab integration + verification
- Task 4: wire Item tab MPP section and source switching
- Task 5: add MPP item list UI
- Task 6: add MPP mapping UI
- Task 7: add MPP visualization path
- Task 8: final lint/static verification + evidence

### Dependency Matrix (full, all tasks)
- Task 1 blocks 2–8.
- Task 2 blocks 4–8.
- Task 3 blocks 6–8.
- Task 4 blocks 5–8.
- Task 5 and Task 6 inform Task 7.
- Task 7 blocks Task 8.

### Agent Dispatch Summary
- Wave 1 → 3 tasks → quick / deep
- Wave 2 → 5 tasks → visual-engineering / unspecified-high / deep

## TODOs

- [ ] 1. Lock the MPP Item addon contract and visibility rules

  **What to do**: Define the exact contract for the new MPP addon inside Item. Decide and encode: auto-visible trigger, active-source default, fallback behavior when only one MPP dataset exists, MPP item identity, and the split between existing Item tabs versus the new MPP subsection/subtab. Centralize any new labels/config in the right production-flow config area instead of hardcoding strings repeatedly.
  **Must NOT do**: Do not change the current RP/RP Awal/LHP mapping schema or existing Item tab semantics.

  **Recommended Agent Profile**:
  - Category: `quick` - Reason: contract/config work with limited blast radius
  - Skills: `[]`
  - Omitted: `frontend-ui-ux` - Reason: this task decides structure, not styling polish

  **Parallelization**: Can Parallel: NO | Wave 1 | Blocks: 2,3,4,5,6,7,8 | Blocked By: none

  **References**:
  - Route wiring: `app/(dashboard)/projects/[id]/page.tsx:62-70` - production-flow dispatch point
  - Dashboard mount pattern: `features/production-flow/ui/dashboard.tsx:438-446` - lazy mounting for Item tab
  - Current Item tabs: `features/production-flow/ui/components/item-database-tab.tsx:275-293` - existing `Daftar Item`, `Mapping`, `Visualisasi`
  - Production-flow guardrails: `features/production-flow/AGENTS.md:13-19` and `:23-29`

  **Acceptance Criteria**:
  - [ ] Auto-visible trigger is explicitly defined as persisted non-empty MPP item docs for the active month.
  - [ ] Active source default/fallback is explicitly defined (`MPP Rencana` first, fallback to `MPP Real` if only that exists).
  - [ ] Existing RP/RP Awal/LHP tabs remain contractually unchanged.

  **QA Scenarios**:
  ```
  Scenario: MPP addon contract is decision-complete
    Tool: Read
    Steps: Inspect the new/updated config or constants and confirm visibility, source-switch default, and optional behavior are encoded in one place.
    Expected: There is one authoritative contract for MPP addon behavior.
    Evidence: .sisyphus/evidence/task-1-mpp-item-addon-contract.txt

  Scenario: Existing Item tab contract remains intact
    Tool: Read
    Steps: Inspect `item-database-tab.tsx` around the current RP/RP Awal/LHP tab registrations.
    Expected: Existing Item tabs still exist and are not repurposed into MPP-specific tabs.
    Evidence: .sisyphus/evidence/task-1-mpp-item-addon-guard.txt
  ```

  **Commit**: NO | Message: `chore(production-flow): define mpp item addon contract` | Files: `features/production-flow/input/config.ts`, optional local constants/helpers

- [ ] 2. Build MPP item derivation and persistence for `MPP Rencana` and `MPP Real`

  **What to do**: Add a new MPP item derivation helper and persistence layer that turns persisted MPP recaps into reusable MPP item docs for the Item tab. Store `MPP Rencana` and `MPP Real` independently per month. Use a stable MPP item identity based on normalized `line + item` semantics, and preserve source dataset in metadata. Keep heavy derivation out of render by following the current sync/store/subscribe pattern.
  **Must NOT do**: Do not reuse `extractUniqueItems(aoa)` as-is if it depends on `ITEM NO`; do not merge Rencana and Real into one document.

  **Recommended Agent Profile**:
  - Category: `deep` - Reason: new data contract + derivation logic from MPP recap shape
  - Skills: `[]`
  - Omitted: `frontend-ui-ux` - Reason: data/model task

  **Parallelization**: Can Parallel: YES | Wave 1 | Blocks: 4,5,6,7,8 | Blocked By: 1

  **References**:
  - Current item storage pattern: `features/production-flow/data/production-items-firestore.ts:21-59` and `:164-214`
  - Existing extractor limitation: `features/production-flow/data/production-items-firestore.ts:65-105` - expects `LINE | ITEM NO | ITEM`
  - MPP recap source: `features/production-flow/model/presets/mpp-preset.ts:152-210` - extracted rows and datasets
  - Existing MPP persistence: `features/production-flow/data/mpp-rencana-firestore.ts`, `features/production-flow/data/mpp-real-firestore.ts`

  **Acceptance Criteria**:
  - [ ] There is a reusable MPP item derivation helper for one active source (`MPP Rencana` or `MPP Real`).
  - [ ] `MPP Rencana` and `MPP Real` item docs persist independently by month.
  - [ ] The new MPP item document schema carries enough metadata to support visibility checks and source switching.

  **QA Scenarios**:
  ```
  Scenario: MPP item docs are derivable from persisted MPP recap data
    Tool: Read
    Steps: Inspect the new MPP item helper and storage module(s).
    Expected: MPP item derivation no longer depends on `ITEM NO` and persists source-aware item docs.
    Evidence: .sisyphus/evidence/task-2-mpp-item-addon-storage.txt

  Scenario: Rencana and Real remain separate item sources
    Tool: Grep
    Steps: Search the new MPP item storage module(s) for dataset-specific collections/doc ids and metadata.
    Expected: `MPP Rencana` and `MPP Real` are stored independently and are not collapsed into one shared document.
    Evidence: .sisyphus/evidence/task-2-mpp-item-addon-storage-guard.txt
  ```

  **Commit**: NO | Message: `feat(production-flow): persist mpp item sources for item tab` | Files: new MPP item storage/helper files under `features/production-flow/data/` and/or `features/production-flow/ui/components/item-database/`

- [ ] 3. Create separate MPP-to-MasterItem mapping storage and schema

  **What to do**: Introduce a new mapping persistence layer dedicated to MPP item → MasterItem mappings. The schema must be month-scoped and source-aware (`MPP Rencana` vs `MPP Real`) so the UI can switch cleanly. Include line code, MPP item label, target master item id/no/name, and timestamps. Follow the same Firestore ergonomics as the existing line-scoped mapping layer without mutating it.
  **Must NOT do**: Do not add MPP fields into `ItemMapping` or `ItemMappingByLine`.

  **Recommended Agent Profile**:
  - Category: `quick` - Reason: isolated Firestore schema/module creation
  - Skills: `[]`
  - Omitted: `deep` - Reason: schema is straightforward once decisions are set

  **Parallelization**: Can Parallel: YES | Wave 1 | Blocks: 6,7,8 | Blocked By: 1

  **References**:
  - Current RP/LHP line mapping schema: `features/production-flow/data/item-mapping-by-line-firestore.ts:20-55` and `:87-184`
  - Current generic mapping schema: `features/production-flow/data/item-mapping-firestore.ts:16-45`
  - Master item contract: `features/production-flow/data/master-item-firestore.ts:20-41`

  **Acceptance Criteria**:
  - [ ] New MPP mapping docs are stored in a separate collection/module.
  - [ ] The schema is source-aware and month-scoped.
  - [ ] Existing RP/LHP mapping modules remain unchanged.

  **QA Scenarios**:
  ```
  Scenario: MPP mapping schema targets MasterItem
    Tool: Read
    Steps: Inspect the new MPP mapping module types and save payloads.
    Expected: Stored mappings include MPP source/item identity plus MasterItem target fields.
    Evidence: .sisyphus/evidence/task-3-mpp-item-addon-mapping-schema.txt

  Scenario: Existing RP/LHP mapping schema is untouched
    Tool: Read
    Steps: Compare `item-mapping-by-line-firestore.ts` and `item-mapping-firestore.ts` before/after the change.
    Expected: No MPP fields are added to the existing RP/LHP mapping schema.
    Evidence: .sisyphus/evidence/task-3-mpp-item-addon-mapping-guard.txt
  ```

  **Commit**: NO | Message: `feat(production-flow): add mpp item-to-master mapping storage` | Files: new `features/production-flow/data/*mpp*mapping*.ts`

- [ ] 4. Wire the Item tab to expose an optional MPP section with source switching

  **What to do**: Update `ItemDatabaseTab` so it can subscribe to the new MPP item docs, compute whether the MPP section should be shown, and expose a local source switch between `MPP Rencana` and `MPP Real`. The MPP area must be additive and must not disturb the current `Daftar Item`, `Mapping`, and `Visualisasi` flows for RP/RP Awal/LHP. If only one source exists for the month, the switch should collapse gracefully to that source.
  **Must NOT do**: Do not make the MPP area permanently visible; do not subscribe to MPP sources when the active month is empty/invalid.

  **Recommended Agent Profile**:
  - Category: `visual-engineering` - Reason: Item tab state orchestration + conditional UI exposure
  - Skills: `[]`
  - Omitted: `deep` - Reason: behavior follows the already-decided contract

  **Parallelization**: Can Parallel: NO | Wave 2 | Blocks: 5,6,7,8 | Blocked By: 2

  **References**:
  - Current Item tab shell: `features/production-flow/ui/components/item-database-tab.tsx:51-125` and `:275-397`
  - Dashboard lazy-mount pattern: `features/production-flow/ui/dashboard.tsx:438-446`
  - Production-flow mount/subscription guidance: `features/production-flow/AGENTS.md:15-18` and `:23-29`

  **Acceptance Criteria**:
  - [ ] MPP section is hidden when the active month has no MPP item docs.
  - [ ] MPP section appears automatically when at least one MPP item doc exists.
  - [ ] Source switching updates the active MPP list/mapping/visualization state consistently.

  **QA Scenarios**:
  ```
  Scenario: MPP section is truly optional
    Tool: Read
    Steps: Inspect `ItemDatabaseTab` MPP visibility guards and subscriptions.
    Expected: MPP UI is conditionally rendered only when source docs exist for the active month.
    Evidence: .sisyphus/evidence/task-4-mpp-item-addon-visibility.txt

  Scenario: Rencana/Real switch is local and consistent
    Tool: Read
    Steps: Inspect the MPP source state wiring in `ItemDatabaseTab`.
    Expected: One local source selector drives all MPP child views and falls back correctly when only one source exists.
    Evidence: .sisyphus/evidence/task-4-mpp-item-addon-switch.txt
  ```

  **Commit**: NO | Message: `feat(production-flow): add optional mpp section to item tab` | Files: `features/production-flow/ui/components/item-database-tab.tsx`, optional MPP section components

- [ ] 5. Add the MPP item list UI inside the Item tab addon

  **What to do**: Build the MPP item list surface for the active source. Reuse Item-tab presentation patterns where practical, but adapt them for MPP item shape (no `ITEM NO`). Show item label, related lines, source label, saved metadata, and empty states. If useful, create an MPP-specific preset card rather than overloading `ItemPresetCard` with incompatible assumptions.
  **Must NOT do**: Do not coerce MPP items into the RP/LHP `ITEM NO` display contract.

  **Recommended Agent Profile**:
  - Category: `visual-engineering` - Reason: additive list UI aligned to existing Item tab conventions
  - Skills: `[]`
  - Omitted: `deep` - Reason: data contract already decided

  **Parallelization**: Can Parallel: YES | Wave 2 | Blocks: 7,8 | Blocked By: 2,4

  **References**:
  - Current item list cards: `features/production-flow/ui/components/item-database-tab.tsx:337-372`
  - Existing card usage: `features/production-flow/ui/components/item-database/item-preset-card.tsx`
  - Master item shape for downstream mapping context: `features/production-flow/data/master-item-firestore.ts:20-29`

  **Acceptance Criteria**:
  - [ ] MPP item list renders the active source only.
  - [ ] MPP item list does not require or display `ITEM NO`.
  - [ ] Empty-state copy is specific to MPP availability and source selection.

  **QA Scenarios**:
  ```
  Scenario: MPP item list uses MPP-native fields
    Tool: Read
    Steps: Inspect the MPP list component/card props and rendered columns.
    Expected: The UI uses item label + lines + source metadata, not RP/LHP `ITEM NO` assumptions.
    Evidence: .sisyphus/evidence/task-5-mpp-item-addon-list.txt

  Scenario: Existing RP/LHP item cards remain unchanged
    Tool: Read
    Steps: Reinspect current `ItemPresetCard` usage in `item-database-tab.tsx`.
    Expected: Current RP/RP Awal/LHP item list rendering remains intact.
    Evidence: .sisyphus/evidence/task-5-mpp-item-addon-list-guard.txt
  ```

  **Commit**: NO | Message: `feat(production-flow): show mpp items in item addon` | Files: MPP item list component(s), `item-database-tab.tsx`

- [ ] 6. Build the MPP-to-Master mapping UI

  **What to do**: Add an MPP mapping UI that lets users map MPP items from the active source to `MasterItem`. Reuse mapping-editor interaction patterns when practical, but keep the MPP mapping logic/data separate. The view must support line-aware filtering, show mapped/unmapped state, and use the active source switch from Task 4. If reusing existing editor shells, do so via a new adapter instead of mutating RP/LHP-specific assumptions in place.
  **Must NOT do**: Do not overload the existing `MappingEditor` props contract with MPP fields unless the change is strictly backward-compatible and adapter-based.

  **Recommended Agent Profile**:
  - Category: `unspecified-high` - Reason: non-trivial UI + new persistence path with backward-compat constraints
  - Skills: `[]`
  - Omitted: `deep` - Reason: should follow established editor patterns

  **Parallelization**: Can Parallel: YES | Wave 2 | Blocks: 7,8 | Blocked By: 3,4

  **References**:
  - Existing mapping editor contract: `features/production-flow/ui/components/item-database/mapping-editor.tsx:53-67` and `:91-178`
  - Existing line mapping schema: `features/production-flow/data/item-mapping-by-line-firestore.ts:20-55`
  - Master item source: `features/production-flow/data/master-item-firestore.ts:137-164`

  **Acceptance Criteria**:
  - [ ] Users can map MPP items to `MasterItem` for the active month and active source.
  - [ ] Mapped/unmapped state updates the MPP section without affecting RP/LHP mappings.
  - [ ] Existing RP/RP Awal/LHP mapping UI remains functional and unchanged in behavior.

  **QA Scenarios**:
  ```
  Scenario: MPP mapping UI is source-aware and master-targeted
    Tool: Read
    Steps: Inspect the new MPP mapping UI props and save handlers.
    Expected: The active MPP source and MasterItem target are both first-class inputs in the UI/data flow.
    Evidence: .sisyphus/evidence/task-6-mpp-item-addon-mapping-ui.txt

  Scenario: Existing mapping editor contract is preserved
    Tool: Read
    Steps: Reinspect `mapping-editor.tsx` public props and core source assumptions.
    Expected: Existing RP/RP Awal/LHP editor remains backward-compatible.
    Evidence: .sisyphus/evidence/task-6-mpp-item-addon-mapping-ui-guard.txt
  ```

  **Commit**: NO | Message: `feat(production-flow): add mpp item-to-master mapping ui` | Files: new MPP mapping component(s), mapping storage modules, `item-database-tab.tsx`

- [ ] 7. Add MPP visualization for the active MPP source

  **What to do**: Introduce an MPP visualization path for the Item addon. The graph should visualize MPP items from the active source and their mapping status against `MasterItem`. Use a dedicated MPP graph component or a backward-compatible shared adapter, whichever keeps the current RP/LHP graph stable. It must honor the same active source switch and line filtering conventions.
  **Must NOT do**: Do not mutate `ItemGraphTab` source enums directly in a way that breaks current RP/RP Awal/LHP graph behavior.

  **Recommended Agent Profile**:
  - Category: `deep` - Reason: graph/data-model adaptation with compatibility constraints
  - Skills: `[]`
  - Omitted: `frontend-ui-ux` - Reason: primary difficulty is graph/data-model adaptation

  **Parallelization**: Can Parallel: NO | Wave 2 | Blocks: 8 | Blocked By: 4,5,6

  **References**:
  - Current graph source assumptions: `features/production-flow/ui/components/item-database/item-graph-tab.tsx:59-90` and `:193-220`
  - Current Item tab graph mount: `features/production-flow/ui/components/item-database-tab.tsx:387-393`
  - Shared helpers: `features/production-flow/ui/components/item-database/shared.tsx`

  **Acceptance Criteria**:
  - [ ] Visualization reflects the active MPP source and its mapping status to MasterItem.
  - [ ] Visualization supports line-aware filtering/search consistent with the active source.
  - [ ] Existing RP/RP Awal/LHP graph remains stable.

  **QA Scenarios**:
  ```
  Scenario: MPP visualization is source-switched and mapping-aware
    Tool: Read
    Steps: Inspect the MPP graph component or adapter wiring.
    Expected: Nodes/edges are built from active MPP source data and MasterItem mappings, not RP/LHP mapping docs.
    Evidence: .sisyphus/evidence/task-7-mpp-item-addon-graph.txt

  Scenario: Existing graph source model remains backward-compatible
    Tool: Read
    Steps: Reinspect `item-graph-tab.tsx` after the change.
    Expected: RP/RP Awal/LHP graph still works with its existing source model, either untouched or via backward-compatible adaptering.
    Evidence: .sisyphus/evidence/task-7-mpp-item-addon-graph-guard.txt
  ```

  **Commit**: NO | Message: `feat(production-flow): visualize mpp item mappings` | Files: new MPP graph component or compatible graph adapter, `item-database-tab.tsx`

- [ ] 8. Run final lint/static verification and produce addon evidence

  **What to do**: Run targeted lint on all touched MPP Item addon files and produce evidence showing the MPP section is optional, source-switchable, MasterItem-targeted, and non-destructive to existing Item flows.
  **Must NOT do**: Do not run `pnpm build` or `npx tsc --noEmit` unless the user later changes policy.

  **Recommended Agent Profile**:
  - Category: `unspecified-high` - Reason: broad static verification and evidence pass
  - Skills: `[]`
  - Omitted: `review-work` - Reason: final wave below handles review separation

  **Parallelization**: Can Parallel: NO | Wave 2 | Blocks: F1-F4 | Blocked By: 4,5,6,7

  **References**:
  - Item tab shell: `features/production-flow/ui/components/item-database-tab.tsx`
  - Mapping/editor/graph files touched in Tasks 5–7
  - New MPP item/mapping modules from Tasks 2–3

  **Acceptance Criteria**:
  - [ ] Targeted eslint exits 0 on all touched MPP Item addon files.
  - [ ] Static inspection confirms the MPP section is hidden when no MPP item docs exist.
  - [ ] Static inspection confirms MPP mapping targets MasterItem and does not mutate RP/LHP mapping schemas.

  **QA Scenarios**:
  ```
  Scenario: Targeted lint passes for MPP Item addon work
    Tool: Bash
    Steps: Run eslint on all touched Item addon / MPP storage / MPP mapping / graph files.
    Expected: Exit code 0 with no lint errors.
    Evidence: .sisyphus/evidence/task-8-mpp-item-addon-lint.txt

  Scenario: Optional + switchable + non-regressing behavior is provable from code
    Tool: Read
    Steps: Inspect final wiring across `item-database-tab.tsx`, MPP storage, MPP mapping, and MPP graph modules.
    Expected: MPP is additive, source-aware, MasterItem-targeted, and existing RP/RP Awal/LHP flows remain intact.
    Evidence: .sisyphus/evidence/task-8-mpp-item-addon-static.txt
  ```

  **Commit**: NO | Message: `chore(production-flow): verify mpp item addon integration` | Files: none

## Final Verification Wave (MANDATORY — after ALL implementation tasks)
> 4 review agents run in PARALLEL. ALL must APPROVE. Present consolidated results to user and get explicit "okay" before completing.
> **Do NOT auto-proceed after verification. Wait for user's explicit approval before marking work complete.**
> **Never mark F1-F4 as checked before getting user's okay.** Rejection or user feedback -> fix -> re-run -> present again -> wait for okay.
- [ ] F1. Plan Compliance Audit — oracle
- [ ] F2. Code Quality Review — unspecified-high
- [ ] F3. Static Verification Review — unspecified-high
- [ ] F4. Scope Fidelity Check — deep

## Commit Strategy
- Use one feature commit after implementation and final verification pass.
- Recommended commit message: `feat(production-flow): add optional mpp item addon section`

## Success Criteria
- MPP appears inside Item as an additive optional section, not a schema rewrite of existing Item flows.
- The MPP section can switch between `MPP Rencana` and `MPP Real` and updates list/mapping/visualization consistently.
- MPP item mappings target `MasterItem` cleanly and remain separated from RP/RP Awal/LHP mappings.
- Existing RP/RP Awal/LHP item list, mapping, and graph behavior remain unchanged.
