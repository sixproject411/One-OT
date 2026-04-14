# Item Tab Loading Stuck Fix

## TL;DR
> **Summary**: Fix the Item tab so an MPP mapping subscription failure no longer keeps the whole tab stuck on `Memuat item database...`, while preserving conservative destructive-action guards.
> **Deliverables**:
> - Explicit MPP mapping load status in `ItemDatabaseTab`
> - Non-blocking Item tab render when only MPP mapping load fails
> - Conservative delete guard when MPP mapping state is unknown/error
> - `pnpm lint` verification for touched files
> **Effort**: Quick
> **Parallel**: NO
> **Critical Path**: load-state fix → guard preservation → lint verification

## Context
### Original Request
- User reported: Item tab stuck on `Memuat item database...`
- User requested a small, fast plan.
- Verification preference: no UI tests; use `pnpm lint` only.

### Interview Summary
- Keep the fix narrowly scoped to the loading regression after MPP addon work.
- Preserve RP/RP Awal/LHP behavior.
- Do not broaden into Firestore schema or general subscription refactors.

### Metis Review (gaps addressed)
- Do not treat MPP mapping subscription error as a true empty mapping set, because that can incorrectly enable destructive actions.
- Capture and surface the subscription failure path explicitly.
- Decouple MPP-addon failure from blocking the entire Item tab.

## Work Objectives
### Core Objective
Stop the Item tab from hanging on its loading state when the MPP mapping subscription fails or never resolves, without weakening safety around delete actions.

### Deliverables
- Explicit MPP mapping load/error state in `features/production-flow/ui/components/item-database-tab.tsx`
- Safe loading computation that allows Item tab to render RP/RP Awal/LHP content even if MPP mapping load fails
- Conservative disable/block behavior for delete actions when MPP mapping state is unknown or errored
- Clear inline or toast-level MPP error feedback

### Definition of Done (verifiable conditions with commands)
- The global Item tab loader is not gated forever by unresolved MPP mapping subscription state.
- MPP mapping subscription errors no longer prevent RP/RP Awal/LHP sections from rendering.
- Delete action remains blocked or disabled while MPP mapping state is unknown/error.
- `pnpm lint "features/production-flow/ui/components/item-database-tab.tsx" "features/production-flow/data/mpp-item-mapping-firestore.ts"` exits 0.

### Must Have
- Fix only the loading regression path.
- Preserve current MPP source-switch semantics.
- Preserve current RP/RP Awal/LHP list, mapping, graph, sync, and delete behavior.
- Keep deletion safeguards conservative.

### Must NOT Have
- No fallback that silently converts MPP mapping load errors into trusted empty mapping data.
- No Firestore schema change.
- No broad loading-state refactor outside the Item tab regression path.
- No UI/browser test requirement.

## Verification Strategy
> ZERO HUMAN INTERVENTION - lint-only by user request.
- Test decision: no UI test; lint only.
- Evidence: code inspection plus `pnpm lint` on touched files.

## Execution Strategy
### Parallel Execution Waves
Wave 1:
- Task 1: isolate MPP mapping load lifecycle
- Task 2: adjust Item tab loading and safety guards
- Task 3: run lint verification

### Dependency Matrix (full, all tasks)
- Task 1 blocks 2–3.
- Task 2 blocks 3.

### Agent Dispatch Summary
- Wave 1 → 3 tasks → unspecified-high / quick

## TODOs

- [x] 1. Add explicit MPP mapping subscription status to `ItemDatabaseTab`

  **What to do**: Introduce explicit state for MPP mapping load lifecycle in `features/production-flow/ui/components/item-database-tab.tsx` so success, loading, and error are distinguishable. Wire the existing `subscribeMppItemMappings(...)` call to set resolution state on both success and error, and capture the error message for downstream UI/guard logic.
  **Must NOT do**: Do not change `productionFlowMppItemMappings` schema or collapse error state into a trusted empty mapping result.

  **Recommended Agent Profile**:
  - Category: `quick` - Reason: one-file state/lifecycle fix with tight scope
  - Skills: `[]`
  - Omitted: `frontend-ui-ux` - Reason: behavior correctness matters more than styling

  **Parallelization**: Can Parallel: NO | Wave 1 | Blocks: 2,3 | Blocked By: none

  **References**:
  - `features/production-flow/ui/components/item-database-tab.tsx:182-207` - current MPP mapping subscription and loading gate
  - `features/production-flow/data/mpp-item-mapping-firestore.ts:179-199` - subscription supports `onError`

  **Acceptance Criteria**:
  - [ ] `ItemDatabaseTab` can distinguish MPP mapping `loading`, `ready`, and `error/unknown` states.
  - [ ] Error callback from `subscribeMppItemMappings(...)` updates local state instead of leaving snapshot state unresolved forever.

  **QA Scenarios**:
  ```
  Scenario: MPP mapping subscription has an explicit error path
    Tool: Read
    Steps: Inspect `item-database-tab.tsx` subscription effect and local state.
    Expected: Both success and error paths update MPP mapping lifecycle state.
    Evidence: .sisyphus/evidence/task-1-item-tab-loading-stuck.txt

  Scenario: Mapping error is not treated as trusted empty data
    Tool: Read
    Steps: Inspect delete guard inputs and MPP mapping fallback logic.
    Expected: Error/unknown state is distinct from an actual empty mapping array.
    Evidence: .sisyphus/evidence/task-1-item-tab-loading-stuck-guard.txt
  ```

  **Commit**: NO | Message: `fix(production-flow): resolve mpp item tab loading state` | Files: `features/production-flow/ui/components/item-database-tab.tsx`

- [x] 2. Decouple MPP mapping failure from the global Item tab loader

  **What to do**: Update `ItemDatabaseTab` so the global `Memuat item database...` gate only blocks on truly required data, and an MPP mapping error no longer stalls the entire tab. Render RP/RP Awal/LHP content as usual, surface a specific MPP-related error message, and keep destructive controls conservative when MPP mapping status is not trusted.
  **Must NOT do**: Do not remove delete guards for MPP-related unknown state; do not hide the error silently.

  **Recommended Agent Profile**:
  - Category: `unspecified-high` - Reason: bug fix touches loading, rendering, and safety conditions together
  - Skills: `[]`
  - Omitted: `deep` - Reason: scope should remain narrow and local

  **Parallelization**: Can Parallel: NO | Wave 1 | Blocks: 3 | Blocked By: 1

  **References**:
  - `features/production-flow/ui/components/item-database-tab.tsx:201-207` - current loading booleans
  - `features/production-flow/ui/components/item-database-tab.tsx:334-365` - delete behavior and guard
  - `features/production-flow/ui/components/item-database-tab.tsx:367-379` - global loading UI

  **Acceptance Criteria**:
  - [ ] The Item tab no longer stays indefinitely on `Memuat item database...` when only MPP mapping load fails.
  - [ ] RP/RP Awal/LHP content can render even if MPP mapping state is errored.
  - [ ] Delete action remains blocked or disabled while MPP mapping state is unknown/error.
  - [ ] A specific MPP-related error message is rendered or toasted.

  **QA Scenarios**:
  ```
  Scenario: Global loader is not hostage to MPP mapping failure
    Tool: Read
    Steps: Inspect `isLoading` computation and the MPP error-state render path.
    Expected: MPP mapping error no longer keeps the entire tab in global loading state.
    Evidence: .sisyphus/evidence/task-2-item-tab-loading-stuck.txt

  Scenario: Delete safety remains conservative
    Tool: Read
    Steps: Inspect delete-button disable logic and `handleDeleteAllItemsByMonth` guards.
    Expected: Unknown/error MPP mapping state does not enable destructive actions.
    Evidence: .sisyphus/evidence/task-2-item-tab-loading-stuck-guard.txt
  ```

  **Commit**: NO | Message: `fix(production-flow): prevent item tab deadlock on mpp mapping error` | Files: `features/production-flow/ui/components/item-database-tab.tsx`

- [x] 3. Verify the loading fix with targeted lint

  **What to do**: Run lint only on the touched files involved in the loading fix and ensure there are no new lint issues from the added error/lifecycle state.
  **Must NOT do**: Do not run browser automation, `pnpm build`, or `npx tsc --noEmit`.

  **Recommended Agent Profile**:
  - Category: `quick` - Reason: verification-only closeout
  - Skills: `[]`
  - Omitted: `review-work` - Reason: unnecessary for this quick fix plan

  **Parallelization**: Can Parallel: NO | Wave 1 | Blocks: none | Blocked By: 2

  **References**:
  - `features/production-flow/ui/components/item-database-tab.tsx`
  - `features/production-flow/data/mpp-item-mapping-firestore.ts`

  **Acceptance Criteria**:
  - [ ] `pnpm lint "features/production-flow/ui/components/item-database-tab.tsx" "features/production-flow/data/mpp-item-mapping-firestore.ts"` exits 0.

  **QA Scenarios**:
  ```
  Scenario: Lint passes for loading fix
    Tool: Bash
    Steps: Run `pnpm lint "features/production-flow/ui/components/item-database-tab.tsx" "features/production-flow/data/mpp-item-mapping-firestore.ts"`.
    Expected: Exit code 0.
    Evidence: .sisyphus/evidence/task-3-item-tab-loading-stuck-lint.txt

  Scenario: No extra scope introduced
    Tool: Read
    Steps: Reinspect touched files and confirm no unrelated feature changes were added.
    Expected: Changes are limited to loading/error/guard behavior for the MPP mapping path.
    Evidence: .sisyphus/evidence/task-3-item-tab-loading-stuck-guard.txt
  ```

  **Commit**: NO | Message: `chore(production-flow): verify item tab loading fix` | Files: none

## Final Verification Wave (MANDATORY — after ALL implementation tasks)
> 4 review agents run in PARALLEL. ALL must APPROVE. Present consolidated results to user and get explicit "okay" before completing.
> **Do NOT auto-proceed after verification. Wait for user's explicit approval before marking work complete.**
> **Never mark F1-F4 as checked before getting user's okay.** Rejection or user feedback -> fix -> re-run -> present again -> wait for okay.
- [x] F1. Plan Compliance Audit — oracle
- [x] F2. Code Quality Review — unspecified-high
- [x] F3. Static Verification Review — unspecified-high
- [x] F4. Scope Fidelity Check — deep

## Commit Strategy
- Use one bugfix commit after implementation and final verification pass.
- Recommended commit message: `fix(production-flow): unblock item tab loading state`

## Success Criteria
- Item tab no longer hangs forever on `Memuat item database...` because of MPP mapping subscription issues.
- RP/RP Awal/LHP content remains available even when the MPP addon path errors.
- Delete actions remain conservative until MPP mapping state is known.
