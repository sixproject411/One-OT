# APAR Event And Finding CRUD Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let logged-in users edit inspection/report history and open findings, delete any finding, and delete inspection/report events with linked finding cleanup.

**Architecture:** Firestore transactions update source event and linked finding together. Asset summary is recomputed from remaining inspection and open-finding documents before each mutation writes. History and findings tabs call typed data helpers and present standard confirmation dialogs.

**Tech Stack:** TypeScript, Firebase Firestore client SDK, React 19, shadcn/ui, node:test.

## Global Constraints

- Any authenticated user may edit/delete; no admin gate.
- Only `inspection` and `report` events are mutable.
- Finding edits are limited to open findings; both open and closed findings may be deleted.
- Event deletion cascades linked finding deletion and updates asset summary.
- No migration, rules, deployment, dependency, or API changes outside APAR feature.

---

### Task 1: Data Contracts And Regression Tests

**Files:**
- Modify: `features/apar-management/model/types.ts`
- Modify: `features/apar-management/data/apar-firestore.test.ts`

- [ ] Add `id: string` to `AparEvent` and tests for event update/delete, linked finding synchronization, and asset summary recomputation.
- [ ] Run `pnpm exec tsx --test features/apar-management/data/apar-firestore.test.ts`; expected RED because helpers do not exist.

### Task 2: Transactional Event And Finding Mutations

**Files:**
- Modify: `features/apar-management/data/events-firestore.ts`
- Modify: `features/apar-management/data/findings-firestore.ts`

- [ ] Add typed update/delete helpers, update subscription event IDs, and read all needed asset/events/findings/config snapshots before transaction writes.
- [ ] Recompute `lastInspectionAt`, `lastResult`, `nextDueAt`, `complianceStatus`, and `openFindingCount` after each event/finding mutation.
- [ ] Run emulator regression test; expected PASS when emulator runs.

### Task 3: History And Finding Actions

**Files:**
- Modify: `features/apar-management/ui/dashboard.tsx`
- Modify: `features/apar-management/ui/inspection-history-tab.tsx`
- Modify: `features/apar-management/ui/findings-tab.tsx`
- Create: `features/apar-management/ui/event-edit-dialog.tsx`
- Create: `features/apar-management/ui/finding-edit-dialog.tsx`

- [ ] Pass authenticated actor to history tab.
- [ ] Render Edit/Hapus only for inspection/report events; render Edit only for open findings and Hapus for all findings.
- [ ] Use alert-dialog Ya/Tidak before destructive calls, disable actions while requests run, and report outcomes through Sonner.

### Task 4: Verify

- [ ] Run focused unit and emulator tests, then `pnpm lint`, `npx tsc --noEmit`, `pnpm build`, and `git diff --check`.
- [ ] Manually verify in authenticated session when available.
