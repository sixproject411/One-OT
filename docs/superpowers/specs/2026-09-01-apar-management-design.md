# APAR Management MVP Design

**Status:** Proposed and reviewed in discussion — implementation complete to Tasks 1–6; Task 7 is docs-only readiness (no rule/index deploys, no Storage/migration changes). This spec remains the approved design; the snapshot below documents the built routes and deferred hardening without claiming deployed verification.

**Feature ID:** `apar-management`

**Purpose:** Replace paper inspection checklists, handwritten findings, and unstable location records with a single digital record for each APAR cylinder. QR code identifies cylinder, never location.

## Scope

MVP supports approximately 150 APAR assets. Every person using a field workflow must sign in with an existing OT-UPA-Insight account. The feature does not use anonymous authentication, Firebase Storage, photo/video evidence, or camera scanning in its first release.

MVP delivers:

- APAR master CRUD and permanent QR identity.
- Scheduled inspection with a ten-item `OK` / `N.OK` checklist.
- Spontaneous finding reports without full inspection.
- Relocation history and current location tracking.
- Finding lifecycle from open to closed.
- Due-date and compliance tracking.
- Internal overview, master, history, and findings tabs.
- Authenticated mobile route at `/apar/[aparId]` for a QR-scanned asset.
- Per-asset QR download and printable bulk labels.

MVP excludes:

- Anonymous users, offline/PWA, NFC, GPS validation, notifications, assignment/SLA, vendor portal, CMMS/SAP integration, photos, videos, and Excel master migration.

## Users And Access

All field and portal users authenticate through current Firebase Auth. A QR code opens canonical `/apar/APAR-001`; an unauthenticated visitor is redirected to `/auth/login?from=/apar/APAR-001`, then returns to asset page after login.

For MVP, every authenticated user may create inspection, report, relocation, and finding-closure records. Existing dashboard `ProtectedRoute` protects internal dashboard. Public-looking APAR route has no dashboard shell but uses a route-local authenticated guard. Admin-only restrictions are deferred until ownership process is defined.

## Asset Identity

APAR ID follows physical cylinder. `APAR-021` remains `APAR-021` after moving from Produksi to Teknik. QR contains only canonical public URL and never encodes area, location, interval, result, or any changing data.

APAR asset fields:

```ts
type AparAsset = {
  aparId: string // ^APAR-\d{3}$, Firestore document ID
  assetStatus: "active" | "inactive" | "retired"
  type: string
  capacity: string
  brand: string
  serialNumber: string
  currentArea: AparArea
  currentLocation: string
  notes: string
  lastActivityAt: Timestamp | null
  lastInspectionAt: Timestamp | null
  lastResult: "OK" | "N.OK" | null
  nextDueAt: Timestamp | null
  complianceStatus: "unknown" | "on_time" | "due_soon" | "overdue"
  openFindingCount: number
  createdAt: Timestamp
  createdBy: string
  updatedAt: Timestamp
  updatedBy: string
}
```

Initial controlled areas: `Produksi`, `QC`, `Teknik`, `PPIC`, `Logistik`. Location remains free text.

`inactive` and `retired` assets never count as due or overdue. Asset status changes create append-only events.

## Firestore Model

All data stays under one existing project document:

```text
projects/apar-management/
  assets/{APAR-001}
  events/{eventId}
  findings/{findingId}
  areaConfigs/{area}
```

`assets/{aparId}` is current summary and mutable master state. `events/{eventId}` is append-only audit history. `findings/{findingId}` is mutable only for closure fields while original source event stays unchanged. `areaConfigs/{area}` holds active area interval policy.

All events store actor, area, and location snapshots so later relocation cannot rewrite past facts.

```ts
type AparEventType =
  | "asset_created"
  | "asset_updated"
  | "asset_status_changed"
  | "inspection"
  | "report"
  | "relocation"
  | "finding_closure"

type AparEvent = {
  aparId: string
  type: AparEventType
  actor: { uid: string; name: string; email: string }
  area: AparArea
  location: string
  checklist?: Record<AparChecklistKey, "OK" | "N.OK">
  result?: "OK" | "N.OK"
  categories?: AparFindingCategory[]
  description?: string
  temporaryAction?: string
  findingId?: string
  relocation?: { previousArea: AparArea; previousLocation: string; reason: string }
  createdAt: Timestamp
}

type AparFinding = {
  findingNumber: string
  aparId: string
  sourceEventId: string
  sourceType: "inspection" | "report"
  area: AparArea
  location: string
  categories: AparFindingCategory[]
  description: string
  temporaryAction: string
  status: "open" | "closed"
  correctiveAction: string
  closureNotes: string
  openedAt: Timestamp
  openedBy: string
  closedAt: Timestamp | null
  closedBy: string | null
  createdAt: Timestamp
  updatedAt: Timestamp
}

type AparAreaConfig = {
  area: AparArea
  intervalDays: number
  effectiveFrom: Timestamp
  active: boolean
  notes: string
  createdAt: Timestamp
  updatedAt: Timestamp
}
```

Finding display number uses a transaction-managed counter or Firestore-generated ID plus a separate non-sequential display format. It never derives from collection size.

## Inspection And Compliance

Scheduled inspection checklist:

1. Pressure Gauge
2. Safety Pin
3. Seal
4. Hose
5. Nozzle
6. Kondisi Fisik Tabung
7. Bracket / Penempatan
8. Signage / Penanda APAR
9. Aksesibilitas APAR
10. Kondisi / Masa Refill

Each item is `OK` or `N.OK`. Overall result is derived, never selected: any `N.OK` makes full inspection `N.OK`.

On an `OK` inspection, transaction creates event and updates asset `lastActivityAt`, `lastInspectionAt`, `lastResult`, `nextDueAt`, and compliance status.

On an `N.OK` inspection, same transaction creates one inspection event, one open finding containing every failed category, and updates asset summary including `openFindingCount + 1`. One inspection can fail many checklist items but creates one grouped finding. This keeps corrective queue manageable while retaining item-level evidence in source event.

Each active area begins at `intervalDays: 30`. `due_soon` begins seven calendar days before `nextDueAt`. Admin-managed area configuration is deferred from main dashboard UI, but typed data layer supports it from beginning. A future implementation can expose interval editing without changing inspection records.

`nextDueAt = lastInspectionAt + active current-area interval`. A report never changes this. Relocation recalculates it from same last inspection and new area interval.

## Report, Relocation, And Closure

**Spontaneous report** is separate short form. User selects category or categories, enters description and optional temporary action. Transaction creates `report` event and one open finding. It updates `lastActivityAt` and `openFindingCount`, but never `lastInspectionAt`, `lastResult`, or `nextDueAt`.

**Relocation** allows all authenticated users. User chooses new controlled area, free-text location, and required reason. Transaction records old and new location in immutable event, updates asset current location, then recalculates due state. QR never changes.

**Closure** allows all authenticated users in MVP. Closure requires corrective action and closure notes. Transaction sets finding `closed`, timestamps actor, creates `finding_closure` event, decrements asset `openFindingCount` without allowing negative value. No original inspection or report event changes.

## Routes

Internal dashboard remains in dispatcher:

```text
/projects/apar-management
```

Register `AparManagementDashboard` in `components/dashboard/index.ts`, then add `apar-management` branch in `app/(dashboard)/projects/[id]/page.tsx`. Project metadata:

```text
id          apar-management
name        UPA APAR Management
description Digital APAR inspection, findings, relocation, and asset tracking.
category    maintenance
iconName    ShieldCheck
accentColor rose
status      active
```

Authenticated field route is outside dashboard group:

```text
/apar/[aparId]
```

It renders no sidebar or dashboard chrome. It validates ID, loads asset, shows friendly not-found state for nonexistent APAR, and presents three large mobile actions: `Inspection Berkala`, `Report Temuan`, `Update Lokasi`.

## Interface Design

Visual system follows existing neutral Shadcn dashboard, then adds safety-specific status language rather than a new global theme.

- `rose` identifies APAR assets and primary actions.
- `emerald` means compliant or `OK`; `amber` means due soon; `red` means overdue or `N.OK`.
- `Geist_Mono` existing system face makes APAR ID and due date legible at distance.
- Dashboard uses existing `ProjectDashboardHeader`, then four tabs: `Overview`, `Master APAR`, `History`, `Findings`.
- Overview shows six compact KPI cards: active, on-time, due soon, overdue, open findings, current `N.OK`; then priority lists for overdue and recent `N.OK`.
- Master uses search, area/status filters, dense desktop table, compact mobile cards, and create/edit/detail actions.
- History is append-only timeline/table with filters: date range, APAR ID, area, result, event type.
- Findings shows Open, Closed, All views and closure dialog.
- QR label uses black QR on white background, error correction `Q`, quiet zone four modules, large `APAR-001` mono label, and concise instruction `Scan untuk inspeksi / report APAR`.
- First release uses native phone camera scanning canonical QR URL. In-web scanner is deferred. If added, it uses `html5-qrcode` in client-only dynamically loaded component, starts rear camera, stops and clears on success/unmount, and never owns a conditionally unmounted DOM node.

All interactive field controls have minimum 44px target, keyboard focus, no horizontal scroll, and reduced-motion-safe behavior.

## Feature Structure

```text
features/apar-management/
  index.ts
  model/
    constants.ts
    types.ts
    schema.ts
    derived-status.ts
  data/
    assets-firestore.ts
    events-firestore.ts
    findings-firestore.ts
    area-config-firestore.ts
    qr.ts
  lib/
    checklist.ts
    due-date.ts
    ids.ts
  ui/
    dashboard.tsx
    overview-tab.tsx
    master-apar-tab.tsx
    inspection-history-tab.tsx
    findings-tab.tsx
    asset-form-dialog.tsx
    inspection-form.tsx
    report-form.tsx
    relocation-form.tsx
    finding-closure-dialog.tsx
app/apar/[aparId]/
  page.tsx
  loading.tsx
  error.tsx
  not-found.tsx
  apar-public-client.tsx
```

Use `as const` unions, `Zod`, React Hook Form, `cn()`, absolute imports, type-only imports, and existing Shadcn components. Do not use TypeScript `enum`. Keep data helpers direct imports rather than barrel exports.

## Validation And Atomicity

Zod schemas validate asset create/edit, inspection, report, relocation, closure, and future import row. APAR ID pattern is `^APAR-\d{3}$`.

Use Firestore `runTransaction` for multi-document workflows because it atomically reads current asset/config then creates events/findings and updates summary. Use `writeBatch` only for future bulk master import, split at 500 writes maximum.

Transactions must reject:

- missing or inactive asset;
- invalid controlled area;
- malformed ID;
- empty required N.OK description;
- closure against already-closed finding;
- summary finding count below zero.

Client errors render actionable messages through `sonner toast`; unexpected errors call `console.error` and surface scoped `ErrorStateCard` route boundaries.

## Query And Security Plan

MVP code relies on current open development rules but must not ship as production security. Do not edit or deploy Firebase rules without explicit approval.

Before production, rules must require authentication, limit asset master mutations to approved project users, permit only valid append-only event creation, prevent event delete/update, restrict finding closure fields, and keep area config privileged. New composite indexes must be added only after concrete query shape is final, then verified with `pnpm deploy:firebase:dry` before any approved deployment.

Likely first indexes:

- `events`: `aparId ASC, createdAt DESC`
- `events`: `type ASC, createdAt DESC` if type filter is combined with order
- `findings`: `status ASC, openedAt DESC`

Exact index requirements follow Firestore error links from tested queries; avoid speculative index additions.

### Implementation note (built, not deployed hardening)

Built code (see `features/apar-management/README.md` Security + Index Findings) still runs on `firebase/firestore.rules:6` `allow read, write: if true` and `firebase/database.rules.json:2` `.read/.write: true` per `firebase/AGENTS.md` open-dev posture. No `firebase/firestore.rules` or `firebase/firestore.indexes.json` change ships in Tasks 1–7; Storage is not used. Subscriptions use single-field `orderBy` (`assets` by `aparId`, `events/findings` by `createdAt desc` limited 300) with client-side filtering, so no composite index prompt was observed during local QA — future indexes remain on-demand via console error links only. Full hardening (auth + role + append-only + privileged `areaConfigs`) and any `pnpm deploy:firebase:dry` check remain deferred until explicit approval; this spec does not claim they were verified on a deployed project.

## Delivery Order

1. Feature skeleton, dashboard dispatcher registration, documentation registry.
2. Typed constants, types, Zod schemas, pure checklist/due/ID helpers.
3. Typed Firestore asset, event, finding, and area-config helpers with transaction workflows.
4. Master APAR CRUD and QR preview/download.
5. Scheduled inspection and automatic finding creation.
6. Findings list and closure.
7. Spontaneous report and relocation.
8. Authenticated mobile `/apar/[aparId]` route.
9. Overview and history filters.
10. Printable bulk QR labels.
11. Future: configurable Area Config UI, photos, scanner, import dry-run, rules hardening, pilot.

## Verification

After TypeScript changes:

```bash
pnpm lint
npx tsc --noEmit
pnpm build
```

Manual QA on `pnpm dev` port `3113` covers:

- create, edit, inactive, and retired asset;
- QR URL valid and invalid asset;
- unauthenticated redirect and return URL;
- inspection all `OK`;
- inspection multiple `N.OK` creates one grouped finding;
- report creates finding without affecting inspection due date;
- relocation changes current location while preserving APAR ID;
- closure decrements open count once and preserves original event;
- mobile viewport no horizontal scroll;
- overview and history filters;
- bulk QR output readability after print test.

### Implementation Snapshot (Tasks 1–7 built, Task 7 docs-only)

Implemented and documented in `features/apar-management/README.md` (full routing/paths/transactions/QR/no-photo/manual QA matrix):

- **Routes:** internal `AparManagementDashboard` at `/projects/apar-management` via `app/(dashboard)/projects/[id]/page.tsx:137` dispatcher (4 tabs `Overview`/`Master APAR`/`Riwayat`/`Temuan`); field `/apar/[aparId]` at `app/apar/[aparId]/page.tsx:9` outside `(dashboard)` but wrapped in `ProtectedRoute` (`?from=` redirect) + `notFound()` for malformed `^APAR-\d{3}$` or missing doc; see `features/apar-management/ui/apar-public-client.tsx:27` 3×56px actions + `app/README.md` route table.
- **Data paths:** `projects/apar-management/assets/{APAR-001}` (summary `last*`/`complianceStatus`/`openFindingCount`/`legacyId`), `events/{eventId}` append-only 7 types, `findings/{findingId}` mutable only for closure, `areaConfigs/{area}` typed helper `area-config-firestore.ts` (UI deferred). All under single project doc per spec.
- **Checklist:** 10 keys `pressureGauge` `safetyPin` `seal` `hose` `nozzle` `cylinderCondition` `bracketPlacement` `signage` `accessibility` `refillCondition` (`constants.ts:3`), rendered in `ui/inspection-form.tsx:65`, derived result `any N.OK → N.OK` (`lib/checklist.ts:9`), `description` required when `N.OK` (`schema.ts:47`).
- **Transactions (runTransaction):** `createAparAsset`/`updateAparAsset`/`updateAparAssetStatus` (`assets-firestore.ts`), `submitAparInspection` (creates grouped finding on N.OK, bumps `lastInspectionAt`/`nextDueAt=+30d`/`openFindingCount`), `submitAparReport` (+1 finding without touching `nextDueAt`), `relocateApar` (records `previousArea/Location/reason`, recomputes `nextDueAt` from same `lastInspectionAt`, QR unchanged), `closeAparFinding` (one-time `Math.max(0,-1)` + `finding_closure` event with `assetSnapshot`). See `features/apar-management/README.md` Transaction Flows for exact read/write sets; `writeBatch` reserved for future bulk import.
- **QR:** canonical `buildAparQrUrl(aparId, origin) => /apar/${encodeURIComponent(normalizeAparId)}` (`data/qr.ts:3` + `lib/ids.ts:3`), encodes only URL never location/interval/result; labels black `#000000` on white `#FFFFFF` level `Q` margin 4 `generateQrSvgString` (`data/qr.ts:588`) + `qrcode.react` preview (`qr-label-dialog.tsx:56`), single Download `${aparId}-qr.svg` + `buildQrPrintHtml` and bulk chunked `buildQrPrintHtmlChunked` 30 yielding to thread — single doc `page-break-after:always` + `window.print()`; bulk active-only; scan deferred to native camera (`html5-qrcode` deferred).
- **No-photo constraint:** MVP has no Storage paths, no `storage.rules` change, only text `description`/`temporaryAction`/`correctiveAction` (see `features/apar-management/README.md` Constraints).
- **Follow-up / Known gaps:** offline/PWA, NFC/GPS, notifications/SLA/vendor/CMMS, photos/videos/Storage, Excel migration, in-web scanner, bulk import/area-config UI — all out-of-scope per spec §Scope; plus deferred hardening (see Query And Security Plan) and single-doc bulk print (popup-blocker tradeoff). Details in `features/apar-management/README.md` Known Gaps.

This snapshot is docs-only readiness for Task 7; it preserves the approved spec above and does not claim that Firestore rules were hardened or indexes deployed in production, nor that QR readability was physically verified at label size.

## Research Basis

Repository patterns: `app/(dashboard)/projects/[id]/page.tsx`, `components/dashboard/index.ts`, `features/quick-attendance`, `features/shift-report-builder`, `features/technical-warehouse`, `lib/firebase/projects.ts`, `firebase/firestore.indexes.json`.

Context7: Next.js App Router route groups and `notFound()`, Firebase JavaScript SDK `runTransaction` and `writeBatch` atomic behavior.

Exa: NFPA-oriented fire-extinguisher inspection sources and facilities workflows support scheduled inspection plus separate spontaneous report, failed item to corrective finding, append-only audit history, QR asset identity, and closure evidence. `qrcode.react` supports printable SVG/canvas QR; `html5-qrcode` supports future browser scanning with explicit lifecycle cleanup.
