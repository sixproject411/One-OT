# APAR UI/UX Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make APAR Management field-safe, accessible, responsive, and recoverable without changing feature scope or Firestore contracts.

**Architecture:** Retain existing dashboard, feature data helpers, dialogs, and subscriptions. Add small presentation helpers only where reused; subscription tabs own loading/error/retry state. Preserve existing transaction boundaries and update inspection policy lookup to consume submitted area.

**Tech Stack:** Next.js 16, React 19, TypeScript strict, Tailwind CSS v4, Shadcn new-york, React Hook Form, Zod, Firebase client SDK.

## Global Constraints

- Use `pnpm`; do not add dependencies.
- Do not modify Firebase rules, indexes, migrations, seeds, Storage, scanner, QR payload, routes, or project dispatcher.
- Keep mixed existing Indonesian and English operational labels; every safety state keeps text alongside color.
- All actionable controls must expose a 44px touch target; public route actions remain 56px.
- Keep canonical QR URL, ECC `Q`, four-module margin, active-only bulk print, and one-document 30-label yielding.
- Inspection/report area and location are editable and default from the asset. Inspection interval uses submitted area.
- Status write requires AlertDialog confirmation with `Ya, simpan` and `Batal`.
- Run `pnpm lint`, `npx tsc --noEmit`, `pnpm build`, and APAR tests before each task commit.

---

### Task 1: Responsive Targets And Master Detail Safety

**Files:**
- Modify: `features/apar-management/ui/dashboard.tsx`
- Modify: `features/apar-management/ui/master-apar-tab.tsx`
- Modify: `features/apar-management/ui/asset-detail-sheet.tsx`
- Test: `features/apar-management/ui/apar-public-route.test.ts`

**Interfaces:**
- Consumes `AparAsset`, `AparAssetStatus`, `updateAparAssetStatus(projectId, aparId, status, actor)`.
- Produces 44px controls, mobile-safe table/detail layout, semantic status/compliance display, and status confirmation.

- [ ] **Step 1: Write failing source-contract tests**

Add assertions that dashboard tabs use `min-h-11`, master table wrapper uses `overflow-x-auto`, and detail status write is gated by `AlertDialog` confirmation.

```ts
test("APAR UI keeps field controls touch-safe", () => {
  const source = readFileSync("features/apar-management/ui/dashboard.tsx", "utf8")
  assert.match(source, /TabsTrigger[^>]*min-h-11/)
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm tsx --test features/apar-management/ui/apar-public-route.test.ts`

Expected: FAIL because current tab/action source lacks required target or confirmation contract.

- [ ] **Step 3: Implement responsive and confirmation changes**

- Give dashboard triggers, master bulk/table/card actions, and sheet actions `min-h-11`; keep public route `min-h-14`.
- Wrap desktop table with `overflow-x-auto`; preserve `hidden md:block` and mobile cards.
- Add `aria-label` to search. Preserve selections through search/filter changes; prune only IDs absent from current active assets.
- Use `grid-cols-1 sm:grid-cols-2`, `min-w-0`, and `break-words` in detail sheet.
- Use a text-plus-color compliance badge mapping.
- Stage selected status in AlertDialog. Only call `updateAparAssetStatus` after `Ya, simpan`; `Batal` performs no write.

```tsx
<AlertDialogAction onClick={() => void saveStatus()} disabled={saving}>
  {saving ? "Menyimpan..." : "Ya, simpan"}
</AlertDialogAction>
```

- [ ] **Step 4: Run tests and static checks**

Run: `pnpm tsx --test features/apar-management/ui/apar-public-route.test.ts && pnpm lint && npx tsc --noEmit && pnpm build`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add features/apar-management/ui/dashboard.tsx features/apar-management/ui/master-apar-tab.tsx features/apar-management/ui/asset-detail-sheet.tsx features/apar-management/ui/apar-public-route.test.ts
git commit -m "fix(apar): improve responsive touch controls"
```

### Task 2: Observable Subscription States And Activity UX

**Files:**
- Modify: `features/apar-management/ui/overview-tab.tsx`
- Modify: `features/apar-management/ui/inspection-history-tab.tsx`
- Modify: `features/apar-management/ui/findings-tab.tsx`
- Test: `features/apar-management/model/overview.test.ts`

**Interfaces:**
- Consumes `subscribeAparAssets`, `subscribeAparEvents`, `subscribeAparFindings`, `deriveAparOverview`.
- Produces retryable loading/error panels, accessible wrapping text, result count/reset filters, and stable finding IDs.

- [ ] **Step 1: Write failing tests**

Add a test for a retry-state pure reducer/helper if introduced. It must distinguish `loading`, `error`, and loaded empty state.

```ts
test("overview derives an error state separately from empty data", () => {
  assert.deepEqual(getAparAsyncState(true, null), "loading")
  assert.deepEqual(getAparAsyncState(false, "permission-denied"), "error")
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm tsx --test features/apar-management/model/overview.test.ts`

Expected: FAIL because helper/state branch does not exist.

- [ ] **Step 3: Implement loading, error, and filters**

- Track completion/error for all overview subscriptions. Render six KPI skeletons plus list-row skeletons until all complete.
- Replace user-invisible `console.error` branches with inline retry controls; retain `console.error` diagnostics.
- Apply same loading/error/retry model to history.
- Add `Hapus filter` only when a history filter differs from default and show filtered-result count.
- Add `aria-label="Filter ID APAR"`, `break-words`, and `min-w-0` to activity/findings text.
- Use `finding.id` as React key; add document ID mapping only in data layer if current type lacks it.

- [ ] **Step 4: Run tests and static checks**

Run: `pnpm tsx --test features/apar-management/model/overview.test.ts features/apar-management/model/apar-rules.test.ts && pnpm lint && npx tsc --noEmit && pnpm build`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add features/apar-management/ui/overview-tab.tsx features/apar-management/ui/inspection-history-tab.tsx features/apar-management/ui/findings-tab.tsx features/apar-management/model/overview.test.ts
git commit -m "fix(apar): expose loading and activity recovery"
```

### Task 3: Field Form Location Integrity

**Files:**
- Modify: `features/apar-management/ui/inspection-form.tsx`
- Modify: `features/apar-management/ui/report-form.tsx`
- Modify: `features/apar-management/ui/relocation-form.tsx`
- Modify: `features/apar-management/data/events-firestore.ts`
- Test: `features/apar-management/data/apar-firestore.test.ts`

**Interfaces:**
- Consumes `inspectionFormSchema`, `reportFormSchema`, `APAR_AREAS`, `submitAparInspection`, `submitAparReport`.
- Produces inspection/report event snapshots that match submitted area/location and inspection due date from submitted area config.

- [ ] **Step 1: Write failing emulator integration test**

Add test creating active configs with distinct intervals, submit inspection with `values.area` different from asset current area, then assert `nextDueAt` matches submitted-area interval and event area/location equal form values.

```ts
assert.equal(event.area, "QC")
assert.equal(event.location, "Lab-2")
assert.equal(asset.nextDueAt?.toDate().getTime(), inspectedAt + 45 * DAY_MS)
```

- [ ] **Step 2: Run test to verify it fails**

Run configured Firestore emulator test command from `features/apar-management/data/apar-firestore.test.ts`.

Expected: FAIL because inspection config currently reads `asset.currentArea`.

- [ ] **Step 3: Implement form and transaction changes**

- Add `area` Select and `location` Input to both forms, seeded from asset values on open.
- Use `useId()` prefixes for checklist radio/checkbox ids.
- Expand radio/checkbox labels into 44px labelled rows.
- Show 1000-character counters for descriptions and temporary action.
- Prevent outside interaction while submitting; retain Escape/cancel before submit.
- Lookup inspection config with `values.area`, preserving all existing transaction writes.
- Make relocation context text wrap and close after successful relocation.

- [ ] **Step 4: Run tests and static checks**

Run: `pnpm tsx --test features/apar-management/data/apar-firestore.test.ts features/apar-management/model/apar-rules.test.ts && pnpm lint && npx tsc --noEmit && pnpm build`

Expected: PASS. If emulator is unavailable, report exact port error and run remaining checks; do not change emulator configuration in this task.

- [ ] **Step 5: Commit**

```bash
git add features/apar-management/ui/inspection-form.tsx features/apar-management/ui/report-form.tsx features/apar-management/ui/relocation-form.tsx features/apar-management/data/events-firestore.ts features/apar-management/data/apar-firestore.test.ts
git commit -m "fix(apar): make field location explicit"
```

### Task 4: QR Feedback, Template DRY, And Final QA

**Files:**
- Modify: `features/apar-management/ui/qr-label-dialog.tsx`
- Modify: `features/apar-management/data/qr.ts`
- Test: `features/apar-management/model/apar-rules.test.ts`

**Interfaces:**
- Consumes `downloadQrSvg`, `buildQrPrintHtml`, `buildQrPrintHtmlChunked`, `QRCodeSVG`.
- Produces responsive QR preview, toast feedback, and identical print template for single/chunked rendering.

- [ ] **Step 1: Write failing QR template tests**

```ts
test("single and chunked QR documents share required print labels", async () => {
  const single = buildQrPrintHtml([{ aparId: "APAR-001" }], "https://host")
  const chunked = await buildQrPrintHtmlChunked([{ aparId: "APAR-001" }], "https://host")
  assert.match(single, /62mm/)
  assert.match(chunked, /Scan untuk inspeksi \/ report APAR/)
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm tsx --test features/apar-management/model/apar-rules.test.ts`

Expected: FAIL because shared template/test coverage does not exist.

- [ ] **Step 3: Implement QR polish**

- Extract shared document shell and label renderer; preserve 30-item async yields.
- Keep SVG QR max 220px and make preview shrink within dialog width.
- Toast success after SVG download and an actionable `Popup diblokir` error for single and bulk print.
- Keep `level="Q"`, `marginSize={4}`, black/white colors, title, and canonical URL untouched.

- [ ] **Step 4: Run complete verification**

Run: `pnpm tsx --test features/apar-management/model/apar-rules.test.ts features/apar-management/model/overview.test.ts features/apar-management/ui/apar-public-route.test.ts && pnpm lint && npx tsc --noEmit && pnpm build`

Expected: PASS.

- [ ] **Step 5: Manual QA and commit**

Verify 320px/375px no horizontal scroll, keyboard focus, touch targets, status cancel, changed inspection area, QR download, and popup-block message. Then:

```bash
git add features/apar-management/ui/qr-label-dialog.tsx features/apar-management/data/qr.ts features/apar-management/model/apar-rules.test.ts
git commit -m "fix(apar): polish QR feedback and print output"
```

## Plan Self-Review

- Spec coverage: Tasks 1-4 cover touch/responsive, subscription recovery, field location integrity, status confirmation, text wrap, accessibility, QR feedback, and print-template deduplication.
- Completeness scan: every task names files, interfaces, test command, expected result, and commit command.
- Type consistency: uses existing `AparAsset`, `AparActor`, form schemas, and transaction functions. New helper is optional; Task 2 allows inline state rather than mandating a cross-file API.
