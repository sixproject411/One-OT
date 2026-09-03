# APAR Management Feature

Digital APAR master, inspection, spontaneous report, relocation, finding closure, compliance tracking, QR label printing, and in-web QR scanning for `projects/apar-management`. Single project holds ~150 cylinders. Every field action requires authenticated OT-UPA-Insight account; no anonymous auth, no Storage photos. Scanning uses `html5-qrcode 2.3.8` with camera and upload fallbacks.

`AparManagementDashboard` runs at `/projects/apar-management` via `app/(dashboard)/projects/[id]/page.tsx:40` (branch `apar-management`). Field action route `/apar/[aparId]` lives outside `(dashboard)` at `app/apar/[aparId]/page.tsx:1` but is still gated by `components/auth/protected-route.tsx:1` (`ProtectedRoute`): unauthenticated visit redirects to `/auth/login?from=/apar/APAR-001` and returns after login. Invalid ID (`!isValidAparId`) renders `notFound()`.

---

## Firestore Paths

All docs under one existing project doc `projects/apar-management`:

| Collection | Doc ID | Writer | Description |
|---|---|---|---|
| `projects/apar-management/assets/{APAR-001}` | `^APAR-\d{3}$` (`aparIdSchema`) | `data/assets-firestore.ts` | Current master + rolled summary `lastActivityAt` `lastInspectionAt` `lastResult` `nextDueAt` `complianceStatus` `openFindingCount` `legacyId` |
| `projects/apar-management/events/{eventId}` | auto | `data/events-firestore.ts` + `assets-firestore.ts` | Append-only audit: `asset_created` `asset_updated` `asset_status_changed` `inspection` `report` `relocation` `finding_closure` with actor/area/location snapshots |
| `projects/apar-management/findings/{findingId}` | auto | `data/events-firestore.ts` `data/findings-firestore.ts` | Open/closed corrective queue `sourceEventId` `sourceType` `categories` `description` `status` `correctiveAction` `closureNotes` |
| `projects/apar-management/areaConfigs/{area}` | area name | `data/area-config-firestore.ts` | Interval policy per controlled area `intervalDays` `effectiveFrom` `active` — typed helper exists; dashboard UI deferred |

`assets` is mutable summary; `events` is immutable; `findings` mutable only for closure fields; `areaConfigs` privileged. Past events store actor/area/location so later relocation never rewrites history.

---

## Checklist — 10 Items (derived result)

Defined in `model/constants.ts:3` `APAR_CHECKLIST_KEYS` + `APAR_CHECKLIST_LABELS`, validated in `model/schema.ts:26` `checklistSchema`, rendered in `ui/inspection-form.tsx:65`:

| # | Key | Label | Values |
|---|---|---|---|
| 1 | `pressureGauge` | Manometer tekanan | `OK` / `N.OK` |
| 2 | `safetyPin` | Pin pengaman | `OK` / `N.OK` |
| 3 | `seal` | Segel pengaman | `OK` / `N.OK` |
| 4 | `hose` | Selang | `OK` / `N.OK` |
| 5 | `nozzle` | Nozel | `OK` / `N.OK` |
| 6 | `cylinderCondition` | Kondisi tabung | `OK` / `N.OK` |
| 7 | `bracketPlacement` | Braket dan penempatan | `OK` / `N.OK` |
| 8 | `signage` | Tanda lokasi APAR | `OK` / `N.OK` |
| 9 | `accessibility` | Aksesibilitas | `OK` / `N.OK` |
| 10 | `refillCondition` | Kondisi isi ulang | `OK` / `N.OK` |

Result is derived (`lib/checklist.ts:9` `deriveInspectionResult` / `getFailedChecklistCategories` / `getInspectionResult`): any `N.OK` → `N.OK`, else `OK`. SuperRefine in `inspectionFormSchema:47` requires non-empty `description` when result `N.OK`. `temporaryAction` optional.

Compliance: `model/derived-status.ts:11` `deriveComplianceStatus` with `APAR_DUE_SOON_DAYS=7` (`constants.ts:43`). `inactive`/`retired` → `unknown`. Otherwise `nextDueAt` vs `now`: `<0 overdue`, `<=7 due_soon`, else `on_time`. `nextDueAt = lastInspectionAt + active area interval` via `getNextDueAt`; report never recalculates it, relocation recalculates from same `lastInspectionAt` + new area interval.

---

## Routes

| Route | File | Guard | UI |
|---|---|---|---|
| `/projects/apar-management` | `features/apar-management/ui/dashboard.tsx:24` | `(dashboard)` `ProtectedRoute` + `ProjectAccessRoute` | `AparManagementDashboard` (`ProjectDashboardHeader` rose) with 4 tabs: `Overview` `Master APAR` `Riwayat` `Temuan` (`Tabs` default `master`) |
| `/apar/[aparId]` | `app/apar/[aparId]/page.tsx:9` + `features/apar-management/ui/apar-public-client.tsx:27` | `ProtectedRoute` (outside dashboard, no sidebar) | Mobile card + 3 large 56px actions `Inspection Berkala` `Report Temuan` `Update Lokasi`; inactive asset shows amber banner and disabled actions; throw → `error.tsx` card; missing → `notFound()` |

Dispatcher: `app/(dashboard)/projects/[id]/page.tsx:137` imports `AparManagementDashboard` from `components/dashboard/index.ts`.

---

## Transaction Flows (runTransaction)

All multi-doc writes are atomic via `runTransaction` (reads current asset/config then creates events/findings + updates summary). `writeBatch` reserved for future bulk import (500 max).

| Flow | Entry | Transaction reads | Writes | Asset summary update |
|---|---|---|---|---|
| **Asset create** | `createAparAsset` `assets-firestore.ts:54` | `getDoc` + `transaction.get(ref)` dedupe | `set assets/{id}` (status/title/location/notes + `last*` null `complianceStatus unknown` `openFindingCount 0`) + `set events asset_created` | `lastActivityAt` |
| **Asset edit** | `updateAparAsset` `assets-firestore.ts:96` | `transaction.get(ref)` exists | `update assets` (type/capacity/brand/serial/area/location/notes) + `set events asset_updated` | `lastActivityAt` |
| **Status change** | `updateAparAssetStatus` `assets-firestore.ts:126` | `transaction.get(ref)` | `update assets assetStatus` + `set events asset_status_changed` with current area/location + description | `lastActivityAt` |
| **Inspection** | `submitAparInspection` `events-firestore.ts:69` | `assertActiveAsset` + `assertActiveConfig(currentArea)` + `getInspectionResult` | `set events inspection` (checklist/result/categories/description/temporaryAction + `findingId` if N.OK) + `update assets` + conditional `set findings` | `lastActivityAt` `lastInspectionAt=now` `lastResult` `nextDueAt=now+intervalDays` `openFindingCount +1 if N.OK` `complianceStatus` derived |
| **Report** | `submitAparReport` `events-firestore.ts:140` | `assertActiveAsset` | `set events report` + `set findings` (one grouped finding) + `update assets` | `lastActivityAt` `openFindingCount+1`; does NOT touch `lastInspectionAt/lastResult/nextDueAt` |
| **Relocation** | `relocateApar` `events-firestore.ts:195` | `assertActiveAsset` + `assertActiveConfig(newArea)` + `getNextDueAt(lastInspectionAt, newInterval)` | `set events relocation` with `relocation.{previousArea,previousLocation,reason}` + `update assets currentArea/currentLocation` | `lastActivityAt` `nextDueAt` recomputed `complianceStatus` recomputed; QR unchanged |
| **Closure** | `closeAparFinding` `findings-firestore.ts:20` | `transaction.get(findingRef)` `status!=closed` + `transaction.get(assetRef)` `assetStatus==active` | `update findings` `status closed` + `correctiveAction/closureNotes/closedAt/closedBy` + `update assets openFindingCount=Math.max(0,-1)` + `set events finding_closure` with `assetSnapshot` | `lastActivityAt` |

Validation rejects: missing/inactive asset, invalid controlled area, malformed `^APAR-\d{3}$`, empty N.OK description, closure against already-closed finding, negative openFindingCount. Client surfaces via `sonner toast`; dev via `console.error` + `ErrorStateCard` boundaries. Finding number `FND-YYYY-xxxx` derived from `event.id` prefix (`events-firestore.ts:65`).

Subscriptions (300 cap, client-side filtered to avoid composite indexes): `subscribeAparAssets` `orderBy aparId` (`assets-firestore.ts:35`), `subscribeAparAreaConfigs` `orderBy area`, `subscribeAparEvents` `orderBy createdAt desc` then filter `aparId/area/result/type`, `subscribeAparFindings` `orderBy createdAt desc` then filter `status`.

---

## QR

Canonical URL `features/apar-management/data/qr.ts:3` `buildAparQrUrl(aparId, origin) => new URL(`/apar/${encodeURIComponent(normalizeAparId(aparId))}`, origin).toString()`; aliases `getAparPublicUrl` `getAparQrValue`; helper `getAparPublicPath`. Normalizes via `lib/ids.ts:3` `normalizeAparId=trim+toUpperCase`, validates `isValidAparId` (`^APAR-\d{3}$`).

**Content rule:** QR encodes only canonical public URL; never area/location/interval/result/changing data. Relocation preserves APAR ID so same QR stays valid.

**Rendering:** `ui/qr-label-dialog.tsx:56` previews with `qrcode.react` `QRCodeSVG` `level="Q"` `marginSize={4}` `bgColor="#FFFFFF"` `fgColor="#000000"` `title="QR APAR-001"` `size={220}`. `data/qr.ts:588` also ships local `qrcodegen` SVG (`generateQrSvgString`) for print windows (no third-party fetch). `generatePath` quiet zone 4 modules, black on white, `role="img"`.

- Single label: `downloadQrSvg(svg, aparId)` Blob `image/svg+xml` `${aparId}-qr.svg`; `buildQrPrintHtml` (`data/qr.ts:621`) single-doc HTML with label `62mm` `APAR-001` mono bold + `Scan untuk inspeksi / report APAR`, `page-break-after:always`, `window.onload→window.print()` after 200ms.
- Bulk: `ui/master-apar-tab.tsx:126` `buildQrPrintHtmlChunked` async 30 per chunk yielding to main thread (`chunkArray` size 30), single `window.open` doc, active-only filter (`assetStatus==="active"`), toast on empty/blocked popup. Bulk sheet also via `openBulkQrPrint`.

Scan: Native phone camera opening canonical URL remains supported. In-web scanning via `html5-qrcode 2.3.8` (`features/apar-management/ui/apar-scanner.tsx:4` `Html5Qrcode.start({facingMode:"environment"}, {fps:10, qrbox:250})` + `html5-qrcode:scanFile` fallback) is exposed through `ui/apar-scanner-dialog.tsx:28` (dynamic `false`, `retryCameraStart`, pre-prompt `getCameraPermissionState`). Field route `app/apar/[aparId]/page.tsx:9` and Master tab both offer `Scan QR` that parses `parseScannedAparId` `/apar/APAR-001` and navigates; container `#apar-scanner` stays mounted (`block`/`hidden`), stops on dialog close/unmount.

---

## Scanner & Camera Policy

In-web scanner `features/apar-management/ui/apar-scanner.tsx:4` `Html5Qrcode 2.3.8` via `AparScanner` + `ui/apar-scanner-dialog.tsx:28` `AparScannerDialog` (dynamic `false`, `retryCameraStart`, `getCameraPermissionState`). Camera modes: `Html5Qrcode.start({facingMode:"environment"}, {fps:10, qrbox:250})` with hidden `#apar-scanner-hidden` `scanFile(file, true)` fallback + `Upload gambar` `accept="image/*"`. Parsing via `lib/parse-scanned.ts` `parseScannedAparId` `/apar/APAR-001` only (trim + upperCase + `^APAR-\d{3}$`).

**Permissions-Policy header:** `next.config.ts:23` must stay `Permissions-Policy: camera=(self), geolocation=(), microphone=(), payment=(), usb=()` for `/(.*)`. `camera=()` blocks `getUserMedia` before the browser can prompt, producing `NotAllowedError` without popup/gembok (MDN `Permissions-Policy/camera` default `self`). Verify after build: `curl -I http://localhost:3113/apar/APAR-001 | grep Permissions-Policy` → `camera=(self)`. Client check: `curl -I` + DevTools `isSecureContext` must be `true` (`localhost` or `https`). Keep `X-Frame-Options DENY` + `HSTS` unchanged.

**Prompt flow:** `navigator.permissions.query({name:"camera"})` is display-only; only `Html5Qrcode.start` can trigger the permission prompt. `Coba lagi` uses `retryCameraStart` direct `start` without gating on `denied`; `getScannerErrorMessage` maps `NotAllowedError` to `Izin kamera ditolak atau diblokir · NotAllowedError` so `apar-scanner-dialog.tsx:55` `handleError` (`diblokir` keyword) retains the lock-icon guide. Lifecycle: `#apar-scanner` stays mounted (`block`/`hidden`), `scannerStopRef` stops on dialog close/unmount + cleanup effect, `getCameras` last-device fallback only for `Overconstrained`/`NotFound` with `__retried` flag.

---

## Constraints — No Photos In MVP

Spec scope `docs/superpowers/specs/2026-09-01-apar-management-design.md:10` excludes photos/videos/Storage, `firebase/storage.rules` unchanged. Forms carry only `description` + `temporaryAction`/`correctiveAction` text; no `image` fields, no `storage` paths. Adding evidence later requires new `storage.rules` path, schema, and data helpers — not just UI. Scanner helpers are `lib/` + `ui/` only; do not add Storage for scans.

---

## Security — Open Development Rules

Firestore and RTDB currently run open development rules (`firebase/firestore.rules:6` `allow read, write: if true`, `firebase/database.rules.json:2` `.read/.write: true`). Storage stays strict (`firebase/storage.rules:21`). See full inventory and hardening plan in `firebase/README.md` and `firebase/AGENTS.md` plus `docs/superpowers/plans/2026-08-25-rtdb-rules.md`.

**MVP relies on open rules and must not ship as production security.** Before production, rules must require `request.auth != null`, limit asset master mutations to approved project users, permit only valid append-only event creation, prevent event delete/update, restrict finding closure fields, and keep `areaConfigs` privileged. Do not edit or deploy `firebase/*.rules` without explicit user approval; deploy verification needs `pnpm deploy:firebase:dry` then approved `pnpm deploy:firebase`.

---

## Index Findings

Current APAR subscriptions avoid composite indexes by querying with single `orderBy` + `limit(300)` then filtering client-side in `subscribeAparEvents`/`subscribeAparFindings`. During manual QA no Firestore console `FAILED_PRECONDITION` index prompt was observed, so no new APAR composite entries are required in `firebase/firestore.indexes.json`.

**Policy:** follow `firebase/AGENTS.md`: use only concrete Firestore console error links. If a future query asks for an index, record exact `collectionGroup`, `fieldPath`, `order`/`arrayConfig`, `queryScope`/`density`, and full console URL in this section, then add the JSON only after user approval. Likely future candidates per spec are `events (aparId ASC, createdAt DESC)` / `events (type ASC, createdAt DESC)` / `findings (status ASC, openedAt DESC)`, but they remain speculative until a real error appears — do not pre-add.

---

## Quick Start

1. **Create project:** admin login → `/admin/projects` (wrapped by `AdminRoute` `app/(dashboard)/admin/layout.tsx:1`) → create `id=apar-management` `name=UPA APAR Management` `description=Digital APAR inspection, findings, relocation, and asset tracking.` `category=maintenance` `iconName=ShieldCheck` `accentColor=rose` `status=active`. Appears at `/projects` via `lib/firebase/projects.ts`.
2. **Create APAR:** open `/projects/apar-management` → `Master APAR` tab (`master-apar-tab.tsx`) → `Tambah APAR` (`asset-form-dialog.tsx` `assetFormSchema` `^APAR-\d{3}$`) fill `type/capacity/brand/serialNumber` + `currentArea` (Produksi/QC/Teknik/PPIC/Logistik) + `currentLocation` free text + `assetStatus` + `notes` → Save validates uniqueness (`createAparAsset` dedupes via `getDoc` + transaction) and writes `assets/{id}` + `events asset_created`. Optionally `ensureDefaultAparAreaConfigs` seeds `intervalDays=30` `active=true` per area.
3. **Field scan:** on device camera scan printed QR (`/apar/APAR-001`) or open `/apar/APAR-001` directly. While unauthenticated, `ProtectedRoute` redirects to `/auth/login?from=/apar/APAR-001` then returns. Invalid raw ID → `notFound()` (`app/apar/[aparId]/not-found.tsx`). Valid page loads via `getAparAsset` (`apar-public-client.tsx:37`) shows `currentArea·location` `lastInspectionAt` `lastResult` `complianceStatus`; if `inactive/retired` banner and disabled buttons.
4. **Inspection / Report / Relocation:**
   - `Inspection Berkala` (`inspection-form.tsx`): pick area/location (defaults to current), set 10-item `OK/N.OK` radios, derived result badge, required `description` when `N.OK`, optional `temporaryAction`. Submit → `submitAparInspection` transaction; `OK` updates `lastInspectionAt/nextDueAt/complianceStatus` only, `N.OK` also creates one grouped `findings` doc with all `failedCategories`.
   - `Report Temuan` (`report-form.tsx`): choose `categories` (multi from 10 keys), `description` required, `temporaryAction` optional → `submitAparReport` creates `report` event + open finding without touching due date.
   - `Update Lokasi` (`relocation-form.tsx`): new `area/location` + required `reason` → `relocateApar` event with `relocation.previous*` and recomputes `nextDueAt`; QR unchanged.
5. **Finding closure:** internal `Temuan` tab (`findings-tab.tsx` `finding-closure-dialog.tsx`) or `Riwayat` (`inspection-history-tab.tsx`) lists findings/events; opening requires `correctiveAction`+`closureNotes` → `closeAparFinding` closes once, decrements `openFindingCount` (floor 0), emits `finding_closure` event; original inspection/report event never mutated.
6. **Verify:** `Master APAR` search (ID/type/brand/location) + `area/status` filters + dense table (desktop) / cards (mobile) + detail sheet (`asset-detail-sheet.tsx`) with inline actions + status editor. `Overview` (`overview-tab.tsx` `deriveAparOverview` `overview.ts`) 6 KPIs (active/on_time/due_soon/overdue/openFindings/current N.OK) plus priority lists overdue + recent N.OK (8). `Riwayat` append-only filtered timeline. `Master` QR per row (`qr-label-dialog.tsx`) Download SVG / Cetak single, and bulk `Cetak Label (n)` (`master-apar-tab.tsx:126` chunked print, active-only). 320px layout has no horizontal scroll; all interactive targets meet 44px focus.

---

## Manual QA Matrix

Run on `pnpm dev` port `3113` after `pnpm lint` `npx tsc --noEmit` `pnpm build`. Where a row creates data, inspect `projects/apar-management/{assets,events,findings}` in Firestore console to confirm append-only and summary correctness.

| # | Scenario | Steps | Expected |
|---|---|---|---|
| 1 | Asset CRUD | Create `APAR-001` Produksi/Lab-1 active; edit type/location; change status `active→inactive→retired` via detail sheet | Each step creates `asset_created`/`asset_updated`/`asset_status_changed` events; `lastActivityAt` bumps; inactive/retired excluded from due/overdue counts |
| 2 | All-OK inspection | For active `APAR-001`, Inspection Berkala all 10 `OK`, empty description | New `inspection` event `result OK` `categories []`, asset `lastInspectionAt` now `lastResult OK` `nextDueAt = +30d` `complianceStatus on_time`, no finding, `openFindingCount` unchanged |
| 3 | Multi-fail grouped finding | Same asset, inspection with ≥2 `N.OK` (e.g. hose + seal) + description + temporaryAction | Single `inspection` event `result N.OK` `categories=[hose,seal]` + single open finding with same categories/description; `openFindingCount +1`; UI toast `Inspeksi N.OK dan temuan dibuka` |
| 4 | Report non-compliance | Report Temuan with ≥1 category + description; unrelated future `lastInspectionAt` | New `report` event + open finding; `openFindingCount +1` but `lastInspectionAt/lastResult/nextDueAt` unchanged — due date not moved |
| 5 | Relocation | Update Lokasi to QC/Lab-2 with reason | `relocation` event stores `previousArea/previousLocation/reason`; asset `currentArea/Location` updated; `nextDueAt` recomputed from `lastInspectionAt` + new area interval; QR URL still `/apar/APAR-001` |
| 6 | Closure | Temuan tab Open → Tutup Temuan with correctiveAction+closureNotes | Finding `open→closed` once, `closedAt/closedBy` set, `openFindingCount Math.max(0,-1)` decremented once, new `finding_closure` event with `assetSnapshot`; second close rejected `Finding already closed` |
| 7 | Authenticated field route | In incognito, open `http://localhost:3113/apar/APAR-001` | Redirect `/auth/login?from=/apar/APAR-001`; login returns to asset page; asset card + 3 large buttons visible |
| 8 | Invalid route | Open `/apar/bad-id` and `/apar/APAR-999` (missing) | `bad-id` → friendly `notFound()` before fetch (regex `^APAR-\d{3}$`); missing valid ID → `notFound()` after `getAparAsset` null |
| 9 | 320px UI | Mobile widths 320px + 375px: internal tabs (Overview/Master/Riwayat/Temuan) + public `/apar/[id]` card + inspection radio groups | No horizontal scroll; wrapping `TabsList`, stacked filters, cards vs table breakpoints, 44px touch targets, keyboard focus, reduced-motion safe |
| 10 | QR print/scan | Single QR Download/Cetak from detail sheet + master row; bulk select ≥1 active then `Cetak Label (n)`; scan printed label with phone camera | Single SVG `${aparId}-qr.svg` black #000000 on white #FFFFFF `level Q` margin 4 `<title>`; each print label shows only QR + mono `APAR-001` + hint `Scan untuk inspeksi / report APAR` (no location/due), `page-break-after:always`; scan opens canonical `/apar/APAR-001`; relocated asset still same QR; bulk active-only |

All 10 map directly to spec `Verification` section `docs/superpowers/specs/2026-09-01-apar-management-design.md:309`. No additional indexes or Storage paths are expected to be required during this pass.

---

## Known Gaps / Follow-Ups

**Explicitly out of MVP (see spec:8):** anonymous users, offline/PWA, NFC, GPS validation, notifications, assignment/SLA, vendor portal, CMMS/SAP integration, photos/videos/Storage + `storage.rules` paths, Excel master migration, bulk import dry-run, printable assignment sheets beyond QR labels. In-web scanner is now included (`html5-qrcode`); do not treat its absence as a gap. Do not treat remaining gaps as bugs.

Deferred prod-hardening (requires explicit approval before deploy): tighten `firebase/firestore.rules` + `firebase/database.rules.json` from open `allow read, write: if true` to `request.auth != null` + role checks, enforce append-only `events` (allow create, deny update/delete), restrict `findings` closure fields, and keep `areaConfigs` privileged; validate via `pnpm deploy:firebase:dry` then approved deploy. See `firebase/AGENTS.md` + hardening plan `docs/superpowers/plans/2026-08-25-rtdb-rules.md`. Index additions stay on-demand via console error links only (see Index Findings).

UX gaps tracked as non-blocking: no Area-Config dashboard editor (data helper exists; UI deferred), no photo evidence, no assignment/SLA queue, no Excel import, no offline queue/Bulk import helpers, no dedicated mobile header offline banner customization. Bulk print is single doc (async chunked 30 yielding to main thread) — splitting into multiple `window.open` docs (30 per window) was considered but would trigger popup blockers; keep single doc unless reviewer requests split.

Files untracked in repo (`docs/UPA_APAR_Management_*` local plan doc, `firestore-debug.log`) are intentionally preserved and not staged.

---

## File Map

```text
features/apar-management/
├── AGENTS.md                              # this subtree guide (scope, scanner policy, shadcn)
├── README.md                              # this file (Firestore, checklist, transactions, QR + scanner)
├── index.ts                               # barrel: AparManagementDashboard only
├── model/
│   ├── constants.ts                       # 5 areas, 10 checklist keys/labels, statuses, intervals
│   ├── types.ts                           # AparAsset/Event/Finding/AreaConfig unions
│   ├── schema.ts                          # Zod: aparId ^APAR-\d{3}$, assetForm/inspection/report/relocation/closure/areaConfig
│   ├── derived-status.ts                  # deriveComplianceStatus / getNextDueAt
│   └── overview.ts                        # deriveAparOverview 6 KPIs
├── lib/
│   ├── ids.ts                             # normalizeAparId / isValidAparId
│   ├── checklist.ts                       # deriveInspectionResult / getFailedChecklistCategories
│   └── parse-scanned.ts                   # parseScannedAparId /apar/APAR-001 canonical parser
├── data/
│   ├── assets-firestore.ts                # subscribeAparAssets, getAparAsset, create/update/status
│   ├── events-firestore.ts                # submitAparInspection/Report/relocateApar, subscribeAparEvents
│   ├── findings-firestore.ts              # closeAparFinding, subscribeAparFindings
│   ├── area-config-firestore.ts           # subscribeAparAreaConfigs, ensureDefaultAparAreaConfigs
│   └── qr.ts                              # buildAparQrUrl (+aliases), generateQrSvgString, downloadQrSvg, buildQrPrintHtml(+Chunked), openBulkQrPrint
├── ui/
│   ├── dashboard.tsx                      # 5-tab shell ProjectDashboardHeader rose (Overview/Master/Riwayat/Temuan + Konfigurasi)
│   ├── overview-tab.tsx                   # KPIs + overdue + recent N.OK
│   ├── master-apar-tab.tsx                # search/filters, table+cards, bulk select/print, per-row QR + Scan QR trigger
│   ├── inspection-history-tab.tsx         # filtered events timeline/table
│   ├── findings-tab.tsx                   # Open/Closed/All + closure dialog
│   ├── area-config-tab.tsx                # areaConfigs table (intervalDays, active, effectiveFrom)
│   ├── asset-form-dialog.tsx              # Zod RHF create/edit (shadcn Form + Dialog + Input/Select/Textarea)
│   ├── asset-detail-sheet.tsx             # detail + inline inspection/report/relocation/QR/status (Sheet + AlertDialog + Select)
│   ├── inspection-form.tsx                # 10 radios + derived result badge + conditional description (Form + RadioGroup)
│   ├── report-form.tsx                    # categories + description (Form + Checkbox)
│   ├── relocation-form.tsx                # area/location + reason (Form + Select)
│   ├── finding-closure-dialog.tsx         # correctiveAction + closureNotes (Dialog + Textarea)
│   ├── qr-label-dialog.tsx                # QRCodeSVG Q/4 black/white + Download/Print single + Bulk chunked
│   ├── apar-public-client.tsx             # /apar/[aparId] client: card + 3 large actions + Scan QR
│   ├── apar-scanner.tsx                   # Html5Qrcode 2.3.8 start({facingMode}) + scanFile fallback + retryCameraStart
│   └── apar-scanner-dialog.tsx            # Dialog + Card + Button, pre-prompt + denied guide + Coba lagi retry
 app/apar/[aparId]/
├── page.tsx                               # normalize + isValid → notFound, ProtectedRoute wrapper
├── loading.tsx / error.tsx / not-found.tsx
└── (field chrome-free shell)
 next.config.ts:23                          # Permissions-Policy camera=(self) required for html5-qrcode
 next-config.test.ts                        # regression: camera=(self) not camera=()
```

Related: `features/README.md` registry + `features/AGENTS.md` boundaries + `AGENTS.md` in this folder (scanner policy, shadcn) + `docs/superpowers/specs/2026-09-01-apar-management-design.md` spec + `firebase/README.md` `firebase/AGENTS.md` `firebase/firestore.rules:6` + `next.config.ts:23` `next-config.test.ts`.

Not covered here: `firmware/` never imported; `production-flow/` month-key sharing not reused; `Storage` not touched.
