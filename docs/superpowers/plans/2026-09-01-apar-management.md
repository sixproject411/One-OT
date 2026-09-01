# APAR Management Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build authenticated APAR asset management with permanent QR identity, inspection, findings, relocation, due monitoring, dashboard, and mobile field route.

**Architecture:** Add a lightweight `features/apar-management` domain with pure model helpers, Firestore data helpers, and focused UI components. Persist mutable APAR summaries under `assets`, append all operational facts under `events`, and use Firestore transactions whenever one operation creates history and changes a summary. Internal dashboard joins existing project dispatcher; mobile field route stays outside dashboard chrome but requires existing authentication.

**Tech Stack:** Next.js 16.1.3 App Router, React 19.2.3, TypeScript strict, Tailwind CSS v4, Shadcn UI, Firebase client SDK Firestore, React Hook Form, Zod, `qrcode.react` after explicit dependency approval.

## Global Constraints

- Use `pnpm` only. Ask for approval before `pnpm add qrcode.react`.
- Use existing `ProtectedRoute`, `ProjectAccessRoute`, `ProjectDashboardHeader`, `cn()`, Shadcn primitives, absolute `@/` imports, and `import type`.
- Use `as const` unions, never TypeScript `enum`.
- Keep event documents append-only. Never update or delete past inspection, report, relocation, or closure events.
- All field users must be signed in. No anonymous auth, storage, photo, video, PWA, scanner, notifications, import, or rules deployment in MVP.
- APAR ID format is `^APAR-\d{3}$`; Firestore asset document ID equals APAR ID.
- Default initial areas are `Produksi`, `QC`, `Teknik`, `PPIC`, `Logistik`; active area interval defaults to 30 days; `due_soon` starts seven days before due.
- `inactive` and `retired` assets never become due or overdue.
- Any inspection checklist `N.OK` derives overall `N.OK` and creates exactly one grouped open finding.
- Report events never modify `lastInspectionAt`, `lastResult`, or `nextDueAt`.
- Run `pnpm lint`, `npx tsc --noEmit`, and `pnpm build` before completion. Manually test desktop and mobile at `pnpm dev` port `3113`.
- Do not edit or deploy Firebase rules/indexes without explicit approval. Let tested Firestore queries reveal exact required indexes.

---

## File Map

| Path | Responsibility |
|------|----------------|
| `features/apar-management/model/constants.ts` | stable areas, statuses, checklist keys, event and finding constants |
| `features/apar-management/model/types.ts` | Firestore and form domain types |
| `features/apar-management/model/schema.ts` | Zod validation for every user input |
| `features/apar-management/model/derived-status.ts` | pure compliance and due-date derivation |
| `features/apar-management/lib/checklist.ts` | derive inspection result and failed categories |
| `features/apar-management/lib/ids.ts` | parse and validate permanent APAR IDs |
| `features/apar-management/data/assets-firestore.ts` | asset CRUD and snapshots |
| `features/apar-management/data/area-config-firestore.ts` | default config read/seed/subscriptions |
| `features/apar-management/data/events-firestore.ts` | append event transaction workflows and history subscriptions |
| `features/apar-management/data/findings-firestore.ts` | finding subscriptions and closure transaction |
| `features/apar-management/data/qr.ts` | canonical APAR URL and print/download helpers |
| `features/apar-management/ui/*.tsx` | dashboard tabs, dialogs, field forms, public client |
| `app/apar/[aparId]/*` | guarded mobile APAR route boundaries |
| `components/dashboard/index.ts` | APAR dashboard export |
| `app/(dashboard)/projects/[id]/page.tsx` | APAR dispatcher branch |
| `features/README.md` and `features/AGENTS.md` | feature registry and subtree guidance |

## Task 1: Domain Model And Pure Rules

**Files:**
- Create: `features/apar-management/model/constants.ts`
- Create: `features/apar-management/model/types.ts`
- Create: `features/apar-management/model/schema.ts`
- Create: `features/apar-management/model/derived-status.ts`
- Create: `features/apar-management/lib/checklist.ts`
- Create: `features/apar-management/lib/ids.ts`
- Create: `features/apar-management/index.ts`

**Interfaces:**
- Produces `AparAsset`, `AparEvent`, `AparFinding`, `AparAreaConfig`, `AparInspectionResult`, `deriveComplianceStatus`, `deriveInspectionResult`, `getFailedChecklistCategories`, `isValidAparId`, and six Zod schemas.
- Consumed by every Firestore helper and UI form.

- [ ] **Step 1: Create constants and types**

```ts
export const APAR_AREAS = ["Produksi", "QC", "Teknik", "PPIC", "Logistik"] as const
export const APAR_CHECKLIST_KEYS = [
  "pressureGauge", "safetyPin", "seal", "hose", "nozzle",
  "cylinderCondition", "bracketPlacement", "signage", "accessibility", "refillCondition",
] as const
export const APAR_RESULTS = ["OK", "N.OK"] as const
export const APAR_ASSET_STATUSES = ["active", "inactive", "retired"] as const
export const APAR_COMPLIANCE_STATUSES = ["unknown", "on_time", "due_soon", "overdue"] as const
export const APAR_EVENT_TYPES = ["asset_created", "asset_updated", "asset_status_changed", "inspection", "report", "relocation", "finding_closure"] as const
export const APAR_FINDING_STATUSES = ["open", "closed"] as const
export const APAR_DEFAULT_INTERVAL_DAYS = 30
export const APAR_DUE_SOON_DAYS = 7
```

Define `AparArea`, `AparChecklistKey`, `AparResult`, `AparAssetStatus`, `AparComplianceStatus`, `AparEventType`, `AparFindingStatus` from these arrays. Define asset/event/finding/config types exactly from design spec.

- [ ] **Step 2: Define validation and pure helpers**

```ts
export const aparIdSchema = z.string().regex(/^APAR-\d{3}$/, "Gunakan format APAR-001")
export const assetFormSchema = z.object({
  aparId: aparIdSchema,
  type: z.string().trim().min(1).max(80),
  capacity: z.string().trim().min(1).max(40),
  brand: z.string().trim().min(1).max(80),
  serialNumber: z.string().trim().min(1).max(100),
  currentArea: z.enum(APAR_AREAS),
  currentLocation: z.string().trim().min(1).max(160),
  assetStatus: z.enum(APAR_ASSET_STATUSES),
  notes: z.string().trim().max(1000),
})
```

Add `inspectionFormSchema` with every checklist key as `z.enum(APAR_RESULTS)`, description required only for `N.OK` after result derivation; `reportFormSchema` requires at least one category and description; `relocationFormSchema` requires area, location, reason; `findingClosureSchema` requires `correctiveAction` and `closureNotes`; `areaConfigSchema` requires positive integer `intervalDays`.

```ts
export function deriveInspectionResult(checklist: AparChecklist): AparResult {
  return Object.values(checklist).some((value) => value === "N.OK") ? "N.OK" : "OK"
}

export function deriveComplianceStatus(input: {
  assetStatus: AparAssetStatus
  nextDueAt: Date | null
  now: Date
}): AparComplianceStatus {
  if (input.assetStatus !== "active" || !input.nextDueAt) return "unknown"
  const days = Math.ceil((input.nextDueAt.getTime() - input.now.getTime()) / 86_400_000)
  if (days < 0) return "overdue"
  return days <= APAR_DUE_SOON_DAYS ? "due_soon" : "on_time"
}
```

Add `getNextDueAt(lastInspectionAt, intervalDays)`, `getFailedChecklistCategories(checklist)`, `normalizeAparId(value)`, and `isValidAparId(value)`.

- [ ] **Step 3: Add pure-rule regression tests**

Create `features/apar-management/model/apar-rules.test.ts` with `node:test` and `node:assert/strict`. Cover: all `OK` is `OK`; any `N.OK` is `N.OK`; inactive asset is `unknown`; seven days from due is `due_soon`; past due is `overdue`; `APAR-001` valid and `APAR-1` invalid.

Run before implementation and expect missing-export failure:

```bash
pnpm tsx --test features/apar-management/model/apar-rules.test.ts
```

After the implementation, run same command and expect all tests pass. `tsx --test` is already installed and executes TypeScript through Node built-in test runner, so no package or global runner configuration is added.

- [ ] **Step 4: Verify**

Run: `pnpm tsx --test features/apar-management/model/apar-rules.test.ts && pnpm lint && npx tsc --noEmit`

Expected: exit code `0`.

- [ ] **Step 5: Commit**

```bash
git add features/apar-management
git commit -m "feat(apar): add domain model and rules"
```

## Task 2: Asset, Config, Event, And Finding Data Layer

**Files:**
- Create: `features/apar-management/data/assets-firestore.ts`
- Create: `features/apar-management/data/area-config-firestore.ts`
- Create: `features/apar-management/data/events-firestore.ts`
- Create: `features/apar-management/data/findings-firestore.ts`

**Interfaces:**
- Consumes Task 1 types and pure helpers plus `db` from `lib/firebase/config.ts`.
- Produces CRUD/subscription APIs and atomic workflow APIs consumed by forms.

- [ ] **Step 1: Implement assets and config subscriptions**

```ts
export function subscribeAparAssets(
  projectId: string,
  onData: (assets: AparAsset[]) => void,
  onError: (error: Error) => void,
): Unsubscribe

export async function createAparAsset(
  projectId: string,
  values: AparAssetFormValues,
  actor: AparActor,
): Promise<void>

export async function updateAparAsset(
  projectId: string,
  aparId: string,
  values: AparAssetFormValues,
  actor: AparActor,
): Promise<void>

export async function updateAparAssetStatus(
  projectId: string,
  aparId: string,
  assetStatus: AparAssetStatus,
  actor: AparActor,
): Promise<void>
```

Use `projects/{projectId}/assets/{aparId}`. Validate values through `assetFormSchema`, check `getDoc()` for duplicate before create, use `serverTimestamp()`, and create append-only `asset_created`, `asset_updated`, or `asset_status_changed` event in same `runTransaction`.

Expose `subscribeAparAreaConfigs(projectId, onData, onError)`. Add `ensureDefaultAparAreaConfigs(projectId, actor)` using a transaction per area, only creating missing active 30-day configs. Do not overwrite existing config.

- [ ] **Step 2: Implement append-only operational transactions**

```ts
export async function submitAparInspection(input: {
  projectId: string
  aparId: string
  values: AparInspectionFormValues
  actor: AparActor
}): Promise<{ eventId: string; findingId?: string }>

export async function submitAparReport(input: {
  projectId: string
  aparId: string
  values: AparReportFormValues
  actor: AparActor
}): Promise<{ eventId: string; findingId: string }>

export async function relocateApar(input: {
  projectId: string
  aparId: string
  values: AparRelocationFormValues
  actor: AparActor
}): Promise<string>

export async function closeAparFinding(input: {
  projectId: string
  findingId: string
  values: AparFindingClosureValues
  actor: AparActor
}): Promise<void>
```

Inside every transaction read asset first and reject absent/inactive asset. Inspection reads active current-area config. It derives result and next due, writes event, creates grouped finding only for `N.OK`, and updates summary. Report creates report event and finding, but leaves inspection fields untouched. Relocation event stores previous area/location and updates current area/location plus calculated due. Closure rejects closed finding, updates closure fields, writes closure event with asset snapshot, and writes `openFindingCount: Math.max(0, asset.openFindingCount - 1)`.

Use `doc(collection(db, "projects", projectId, "events"))` and `doc(collection(db, "projects", projectId, "findings"))` for collision-safe IDs. Use finding display ID from event ID prefix initially, e.g. `FND-${new Date().getFullYear()}-${eventRef.id.slice(0, 8).toUpperCase()}`; never query collection size.

- [ ] **Step 3: Implement history/finding subscriptions**

```ts
export function subscribeAparEvents(
  projectId: string,
  filters: AparEventFilters,
  onData: (events: AparEvent[]) => void,
  onError: (error: Error) => void,
): Unsubscribe

export function subscribeAparFindings(
  projectId: string,
  status: "open" | "closed" | "all",
  onData: (findings: AparFinding[]) => void,
  onError: (error: Error) => void,
): Unsubscribe
```

Start MVP with `orderBy("createdAt", "desc")` and client-side APAR ID, area, result, and type filtering. This avoids speculative composite index changes. Limit live lists to 300 events and 300 findings; add Firestore composite constraints only after tested volume requires server filtering.

- [ ] **Step 4: Verify transaction contracts**

Add transaction integration tests against Firebase Local Emulator Suite: inspection N.OK yields one event and one finding; report does not recalculate due; relocation preserves ID; repeated closure rejects. Tests use isolated `apar-management-test` project data and delete test documents after each case.

Run: `pnpm tsx --test features/apar-management/data/*.test.ts && pnpm lint && npx tsc --noEmit`

Expected: exit code `0`.

- [ ] **Step 5: Commit**

```bash
git add features/apar-management/data features/apar-management/model/apar-rules.test.ts
git commit -m "feat(apar): add transactional firestore workflows"
```

## Task 3: Register Feature And Build Master APAR

**Files:**
- Create: `features/apar-management/ui/dashboard.tsx`
- Create: `features/apar-management/ui/master-apar-tab.tsx`
- Create: `features/apar-management/ui/asset-form-dialog.tsx`
- Create: `features/apar-management/ui/asset-detail-sheet.tsx`
- Modify: `features/apar-management/index.ts`
- Modify: `components/dashboard/index.ts`
- Modify: `app/(dashboard)/projects/[id]/page.tsx`
- Modify: `features/README.md`
- Modify: `features/AGENTS.md`

**Interfaces:**
- Consumes Task 2 asset APIs and `assetFormSchema`.
- Produces `AparManagementDashboard` registered at `/projects/apar-management`.

- [ ] **Step 1: Register dashboard**

Export only `AparManagementDashboard` from `features/apar-management/index.ts` and re-export it from `components/dashboard/index.ts`. Import it in dispatcher and add this branch before fallback:

```tsx
} else if (project.id === "apar-management") {
  dashboard = (
    <AparManagementDashboard
      projectId={project.id}
      projectName={project.name}
      projectDescription={project.description}
      iconName={project.iconName}
      accentColor={project.accentColor}
    />
  )
}
```

Add APAR row in `features/README.md` registry and feature map/when-to-read row in `features/AGENTS.md`.

- [ ] **Step 2: Build shell and master tab**

Use exact dashboard props contract:

```ts
type AparManagementDashboardProps = {
  projectId: string
  projectName: string
  projectDescription: string
  iconName: string
  accentColor: AccentColor
}
```

Render `ProjectDashboardHeader` with eyebrow `APAR Management`, icon via `getIconComponent(iconName)`, and accent classes via `getAccentClasses(accentColor)`. Render tabs `overview`, `master`, `history`, `findings`; non-master tabs use focused empty-state cards until Tasks 5 and 6 add content.

Master tab has search, area filter, asset-status filter, desktop `Table`, mobile cards, and `Tambah APAR` dialog. Use React Hook Form with `zodResolver(assetFormSchema)`. Disable APAR ID edit after creation. Detail sheet exposes edit and asset status change. Use `toast.success("APAR disimpan")` and exact failures from caught errors.

- [ ] **Step 3: Verify browser path**

Run `pnpm dev`, create `apar-management` project through existing Admin Projects UI with metadata from spec, then open `/projects/apar-management`. Create one asset `APAR-001`; edit its location; mark inactive; confirm event history documents appear in Firestore console.

- [ ] **Step 4: Verify static checks**

Run: `pnpm lint && npx tsc --noEmit && pnpm build`

Expected: all exit code `0`.

- [ ] **Step 5: Commit**

```bash
git add features/apar-management components/dashboard/index.ts "app/(dashboard)/projects/[id]/page.tsx" features/README.md features/AGENTS.md
git commit -m "feat(apar): add master dashboard"
```

## Task 4: Inspection, Report, Relocation, And Findings UI

**Files:**
- Create: `features/apar-management/ui/inspection-form.tsx`
- Create: `features/apar-management/ui/report-form.tsx`
- Create: `features/apar-management/ui/relocation-form.tsx`
- Create: `features/apar-management/ui/findings-tab.tsx`
- Create: `features/apar-management/ui/finding-closure-dialog.tsx`
- Modify: `features/apar-management/ui/asset-detail-sheet.tsx`
- Modify: `features/apar-management/ui/dashboard.tsx`

**Interfaces:**
- Consumes Task 2 transaction functions and Zod schemas.
- Produces field workflows and open/closed finding queue.

- [ ] **Step 1: Build inspection form**

Render ten checklist controls labeled from constants. Form keeps result derived and read-only:

```ts
const checklist = form.watch("checklist")
const result = deriveInspectionResult(checklist)
const failedCategories = getFailedChecklistCategories(checklist)
```

Show `Hasil: OK` in emerald when all pass. If `N.OK`, show failed labels, require description and optional temporary action. Submit calls `submitAparInspection`; close dialog only after successful transaction; toast uses `Inspeksi tersimpan` or `Inspeksi N.OK dan temuan dibuka`.

- [ ] **Step 2: Build report and relocation forms**

Report form contains multi-select finding categories, description, temporary action, and explicit helper `Laporan ini tidak mengubah jadwal inspeksi berkala.` Submit calls `submitAparReport`.

Relocation form uses controlled area `Select`, free-text location, required reason. Submit calls `relocateApar` and renders prior/current location after success. Every authenticated user receives these actions.

- [ ] **Step 3: Build findings queue and closure**

Findings tab has `Open`, `Closed`, `All` filters, asset ID, source type, area/location snapshot, categories, opened date, and status. Closure dialog requires corrective action plus notes, calls `closeAparFinding`, and does not expose editing of original finding source facts. Display empty state `Tidak ada temuan terbuka` with no generic illustration.

- [ ] **Step 4: Verify workflows**

Manual test with `APAR-001`:

1. Submit all-OK inspection, confirm `lastInspectionAt`, result, next due are written and finding count stays zero.
2. Submit inspection with hose and seal `N.OK`, confirm one event, one finding with two categories, count one.
3. Submit report, confirm it creates one finding and leaves `lastInspectionAt` unchanged.
4. Relocate to QC, confirm QR ID stays APAR-001 and event stores old/new locations.
5. Close one finding, confirm one closure event and count decrements once.

Run: `pnpm lint && npx tsc --noEmit`

Expected: exit code `0`.

- [ ] **Step 5: Commit**

```bash
git add features/apar-management/ui
git commit -m "feat(apar): add field workflows and findings"
```

## Task 5: Mobile APAR Route, Overview, And History

**Files:**
- Create: `app/apar/[aparId]/page.tsx`
- Create: `app/apar/[aparId]/loading.tsx`
- Create: `app/apar/[aparId]/error.tsx`
- Create: `app/apar/[aparId]/not-found.tsx`
- Create: `features/apar-management/ui/apar-public-client.tsx`
- Create: `features/apar-management/ui/overview-tab.tsx`
- Create: `features/apar-management/ui/inspection-history-tab.tsx`
- Modify: `features/apar-management/ui/dashboard.tsx`
- Modify: `features/apar-management/data/assets-firestore.ts`

**Interfaces:**
- Consumes `getAparAsset(projectId, aparId)` and Task 4 forms.
- Produces protected `/apar/[aparId]`, overview metrics, and append-only history browser.

- [ ] **Step 1: Add single asset lookup and mobile route boundaries**

```ts
export async function getAparAsset(
  projectId: string,
  aparId: string,
): Promise<{ data: AparAsset | null; error: Error | null }>
```

`page.tsx` validates normalized ID. Missing asset calls `notFound()`. Render `AparPublicClient` inside `<ProtectedRoute>`. `loading.tsx` shows mobile card skeleton. `error.tsx` is client component with `ErrorStateCard backHref="/projects/apar-management"`. `not-found.tsx` offers `Kembali ke proyek APAR`.

- [ ] **Step 2: Build mobile field card**

Show large mono APAR ID, type/capacity, current area/location, asset status, last inspection, current result, and compliance badge. Use three full-width buttons with `min-h-14`: `Inspection Berkala`, `Report Temuan`, `Update Lokasi`. Reuse Task 4 dialogs/forms with selected asset. No sidebar, no camera, no upload UI, no horizontal scrolling at 320px viewport.

- [ ] **Step 3: Build overview and history**

Overview derives six counts from subscribed assets/findings: Total Active, On Time, Due Soon, Overdue, Open Findings, Current N.OK. Show overdue assets sorted earliest due first and recent N.OK event list.

History uses `subscribeAparEvents`; filters local event data by date range, APAR ID, area, result, and type. Show actor, timestamp, snapshot area/location, and immutable payload summary. Do not provide edit/delete action.

- [ ] **Step 4: Verify route and responsive behavior**

At desktop and 320px/390px viewport:

1. Navigate `/apar/APAR-001` signed in and verify no sidebar.
2. Navigate `/apar/APAR-999` and verify friendly 404.
3. Sign out, open `/apar/APAR-001`, log in, verify return path.
4. Open inspection/report/relocation forms on mobile and verify no horizontal overflow.
5. Confirm history source events cannot be edited in UI.

Run: `pnpm lint && npx tsc --noEmit && pnpm build`

Expected: all exit code `0`.

- [ ] **Step 5: Commit**

```bash
git add app/apar features/apar-management
git commit -m "feat(apar): add mobile field route and monitoring"
```

## Task 6: QR Generation And Print Output

**Files:**
- Create: `features/apar-management/ui/qr-label-dialog.tsx`
- Modify: `features/apar-management/data/qr.ts`
- Modify: `features/apar-management/ui/master-apar-tab.tsx`
- Modify: `features/apar-management/ui/asset-detail-sheet.tsx`
- Modify: `package.json`
- Modify: `pnpm-lock.yaml`

**Interfaces:**
- Consumes `buildAparQrUrl(aparId, origin): string`.
- Produces single QR SVG download and print-ready bulk label page.

- [ ] **Step 1: Obtain explicit approval and install QR dependency**

Ask user for approval to add production dependency `qrcode.react`. After approval:

```bash
pnpm add qrcode.react
```

Expected: `package.json` and `pnpm-lock.yaml` update only.

- [ ] **Step 2: Implement canonical URL and label**

```ts
export function buildAparQrUrl(aparId: string, origin: string): string {
  return new URL(`/apar/${encodeURIComponent(normalizeAparId(aparId))}`, origin).toString()
}
```

Use `QRCodeSVG` with `level="Q"`, `marginSize={4}`, black foreground, white background, title `QR APAR-001`. Label contains QR, APAR ID, and `Scan untuk inspeksi / report APAR`. Do not put location or due status in QR or label data.

Single download serializes SVG to Blob and downloads `${aparId}-qr.svg`. Bulk print opens print-only HTML generated from selected active assets with one label per page block and calls `window.print()` after document load. It must not send data to any third-party QR service.

- [ ] **Step 3: Verify physical readability**

Download one SVG, print at planned physical label size, scan using native Android/iOS camera, and verify it opens exact `/apar/APAR-001` route. Test relocated APAR opens same ID. Test 150 selected labels do not block browser main thread for more than one render cycle; paginate labels in chunks of 30 per print document if needed.

- [ ] **Step 4: Verify and commit**

Run: `pnpm lint && npx tsc --noEmit && pnpm build`

Expected: all exit code `0`.

```bash
git add package.json pnpm-lock.yaml features/apar-management
git commit -m "feat(apar): add printable QR labels"
```

## Task 7: Production Readiness Review Without Rule Deployment

**Files:**
- Modify: `features/apar-management/README.md`
- Modify: `features/README.md`
- Modify: `docs/superpowers/specs/2026-09-01-apar-management-design.md`

**Interfaces:**
- Documents implemented routes, data paths, flow guarantees, and deferred production security work.

- [ ] **Step 1: Write feature README**

Document routes, asset/event/finding/config paths, all ten checklist items, transaction flows, no-photo MVP constraint, QR content rule, and manual QA matrix. Link root `firebase/AGENTS.md`; state Firestore rules are open development rules and must be hardened before production.

- [ ] **Step 2: Record actual index findings**

Use Firestore console query errors during manual QA. If a query asks for an index, record exact collection, fields, direction, and console URL in README. Do not modify `firebase/firestore.indexes.json` without explicit user approval.

- [ ] **Step 3: Full verification**

Run:

```bash
pnpm lint
npx tsc --noEmit
pnpm build
```

Run manual UAT for asset CRUD, all-OK inspection, multi-fail grouped finding, report non-compliance behavior, relocation, closure, authenticated public route, invalid route, 320px UI, QR print/scan.

- [ ] **Step 4: Commit**

```bash
git add features/apar-management/README.md features/README.md docs/superpowers/specs/2026-09-01-apar-management-design.md
git commit -m "docs(apar): add implementation guide"
```

## Plan Self-Review

- Spec coverage: Tasks 1-6 cover all MVP scope. Task 7 records security/index constraints without unauthorized rule deployment. Deferred scope remains explicitly excluded.
- Placeholder scan: no incomplete implementation instructions; all operations list source files, exact APIs, constraints, and commands.
- Type consistency: all form names come from Task 1 schemas; transaction functions originate in Task 2; dashboard/public UI consume those interfaces in Tasks 3-5; QR canonical URL originates in Task 6.
