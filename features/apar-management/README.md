# APAR Management Feature

Digital APAR master, inspection (weight + cylinder pressure + expiry gating), spontaneous report, relocation, finding closure, admin hard delete, compliance tracking, QR label printing, and in-web QR scanning for `projects/apar-management`. Single project holds the APAR fleet (90 cylinders from the August seed). Every field action requires authenticated OT-UPA-Insight account; no anonymous auth, no Storage photos. Scanning uses `html5-qrcode 2.3.8` with camera and upload fallbacks.

`AparManagementDashboard` runs at `/projects/apar-management` via `app/(dashboard)/projects/[id]/page.tsx` (branch `apar-management`). Field action route `/apar/[serialNumber]` lives outside `(dashboard)` at `app/apar/[serialNumber]/page.tsx:9` but is still gated by `ProtectedRoute`: unauthenticated visit redirects to `/auth/login?from=/apar/WFPDN-CO-001` and returns after login. Invalid serial (`!serialNumberSchema`, `model/schema.ts:12`) renders `notFound()`.

APAR identity is the serial `WFPDN-(CO|PW|FB)-NNN` 001–999 (`serialNumberSchema`, `model/schema.ts:12`; e.g. `WFPDN-CO-001`) — permanent asset doc ID and QR payload. Dotted `01.01.01` is now mutable `locationId` (`locationIdSchema`, `model/schema.ts:13`); `normalizeAparId` trims only (`lib/ids.ts:9`). Weights are numeric kg with 2 decimals (`weightKg` in `model/schema.ts:15`); `capacity`/`emptyWeightKg` live on the asset, per-inspection `gross`/`net` on events.

---

## Firestore Paths

All docs under one existing project doc `projects/apar-management`:

| Collection | Doc ID | Writer | Description |
|---|---|---|---|
| `projects/apar-management/assets/{WFPDN-CO-001}` | `serialNumberSchema` (`model/schema.ts:12`) | `data/assets-firestore.ts` | Current master + rolled summary `lastActivityAt` `lastInspectionAt` `lastResult` `nextDueAt` `complianceStatus` `openFindingCount` `legacyId` + mutable `locationId` (dotted) + `capacity` (number kg) + `emptyWeightKg` (number kg \| null) + `expiryDate` (Timestamp \| null, required on write) |
| `projects/apar-management/events/{eventId}` | auto | `data/events-firestore.ts` + `assets-firestore.ts` | Append-only audit: `asset_created` `asset_updated` `asset_status_changed` `asset_deleted` `inspection` `report` `relocation` `finding_closure` with actor/area/location/`locationId` snapshots keyed by `serialNumber`; inspections also carry `netWeightKg`/`grossWeightKg`/`emptyWeightKg`/`pressurePsi` |
| `projects/apar-management/findings/{findingId}` | auto | `data/events-firestore.ts` `data/findings-firestore.ts` | Open/closed corrective queue `serialNumber` `locationId` `sourceEventId` `sourceType` `categories` `description` `status` `correctiveAction` `closureNotes` |
| `projects/apar-management/areaConfigs/{area}` | area name | `data/area-config-firestore.ts` | Dynamic area master: interval policy `intervalDays` `effectiveFrom` `active`; `Konfigurasi` can add, activate, or deactivate an area. No rename or delete. |
| `projects/apar-management/serialMaximums/{CO,PW,FB}` | category | `data/assets-firestore.ts` | Per-category serial counters (`maximum`); read by `getNextAparSerialNumber` (`data/assets-firestore.ts:53`) and bumped in the create transaction. |

`assets` is mutable summary; `events` is immutable; `findings` mutable only for closure fields; `areaConfigs` privileged. Past events store actor/area/location/`locationId` so later relocation never rewrites history.

One-time dotted→serial migration lives in `scripts/migrate-apar-serials.ts`: copies `assets/{dotted}` → `assets/{WFPDN-…}`, retargets `events`/`findings` to `serialNumber` + `locationId`, and seeds `serialMaximums`.

---

## Checklist — 5 Items (derived result)

Defined in `model/constants.ts` `APAR_CHECKLIST_KEYS` + `APAR_CHECKLIST_LABELS`, validated in `model/schema.ts` `checklistSchema`, rendered in `ui/inspection-form.tsx`:

| # | Key | Label | Values |
|---|---|---|---|
| 1 | `cylinder` | Tabung | `OK` / `N.OK` |
| 2 | `lever` | Tuas | `OK` / `N.OK` |
| 3 | `hose` | Selang | `OK` / `N.OK` |
| 4 | `safetyLock` | Kunci Pengaman | `OK` / `N.OK` |
| 5 | `nozzle` | Corong | `OK` / `N.OK` |

Result is derived (`lib/checklist.ts:9` `deriveInspectionResult` / `getFailedChecklistCategories` / `getInspectionResult`): any `N.OK` → `N.OK`, else `OK`. SuperRefine in `inspectionFormSchema:47` requires non-empty `description` when result `N.OK`. `temporaryAction` optional.

Report/finding categories reuse the 5 checklist keys plus `other` ("Lain-lain", `APAR_FINDING_CATEGORIES` / `APAR_FINDING_CATEGORY_LABELS`): report-only, never an inspection radio, never a recap column. HRGA column (T) in the monthly recap auto-fills from the latest N.OK inspection description + latest report description of the month, joined by comma. Monthly recap `Kode APAR` column renders `locationId` (`data/rekap-excel.ts:96`); serials list on the `nomor apar` sheet.

Compliance: `model/derived-status.ts` `deriveComplianceStatus` with `APAR_DUE_SOON_DAYS=7` (`constants.ts`). `inactive`/`retired` → `unknown`. Otherwise `nextDueAt` vs `now`: `<0 overdue`, `<=7 due_soon`, else `on_time`. `nextDueAt = lastInspectionAt + active area interval` via `getNextDueAt`; report never recalculates it, relocation recalculates from same `lastInspectionAt` + new area interval.

---

## Weight — empty / brutto input / netto derived

Weighing flow follows the scale reading, not manual subtraction (`ui/inspection-form.tsx` + `data/events-firestore.ts` expiry/brutto guards):

- Asset stores `emptyWeightKg` (berat kosong, set once in `asset-form-dialog.tsx`, numeric kg 2 decimals, `weightKg(100)`).
- Inspection inputs `grossWeightKg` (berat brutto from the scale, `weightKg(150)`) and derives `net = round((gross - empty) * 100) / 100` live via `useWatch`; netto field is read-only.
- Guards: brutto must exceed empty (`Brutto (X kg) harus lebih besar dari kosong (Y kg)`), netto minimum `0.01 kg`. Missing empty shows amber `Berat kosong belum diisi` banner.
- Event stores all three (`netWeightKg`/`grossWeightKg`/`emptyWeightKg`); history renders `Kosong X · Netto Y · Brutto Z kg` (`ui/inspection-history-tab.tsx:17`).

---

## Tgl Exp — required expiry gating

- `expiryDate: Timestamp | null` on `AparAsset` (`model/types.ts`), required input in asset form (`model/schema.ts` `z.coerce.date`, past dates allowed).
- `submitAparInspection` and `submitAparReport` throw `Tgl Exp belum diisi. Lengkapi di Detail APAR.` when the asset has no expiry (`data/events-firestore.ts` expiry gate); UI also disables public Inspection/Report buttons without expiry.
- Display via `model/expiry.ts` `getExpiryRemaining`: `expired` (`Expired X tahun Y bulan Z hari lalu`), `expiring_soon`/`on_time` (`Kurang X ...`), threshold `APAR_EXPIRY_WARNING_DAYS=30` (`constants.ts`).

---

## Tekanan Tabung — optional PSI note

- `pressurePsi?: number | null` on inspection events only (`model/types.ts`); schema is optional integer 1–1000 PSI (`model/schema.ts`, no `z.preprocess` — preprocess breaks `z.infer` for `zodResolver` with TS2719, so empty input maps to `undefined` in the UI `onChange`).
- Independent of checklist result: no green-range validation, no auto-derive of `OK/N.OK`, empty allowed for CO2 (weighed, no gauge). History appends `· 150 PSI` when present.

---

## Hapus Aset — admin hard delete

- `deleteAparAsset` (`data/assets-firestore.ts`) runs a transaction: `delete assets/{id}` + `set events asset_deleted` audit (actor/area/location). No soft-delete, no bulk delete. Delete is rejected while open findings remain.
- UI in `asset-detail-sheet.tsx` renders `Hapus APAR` disabled with lock tooltip for non-admin (handler re-checks `isAdmin`); `AlertDialog` requires typing the exact serial number before `Ya, hapus` enables.

## Peran — user vs admin (UI gate)

- User: lihat dashboard, scan QR, inspeksi, lapor temuan, ubah laporan sendiri.
- Admin: tambah/ubah/hapus APAR, ubah status, konfigurasi area, relokasi, tutup/hapus temuan, edit/hapus aktivitas, cetak label QR, download rekap.
- Tombol admin tetap tampil untuk user tapi disabled + tooltip gembok `Khusus admin` (`ui/admin-button.tsx`, span wrapper karena `disabled:pointer-events-none` matikan hover). Tiap submit tolak non-admin via toast. UI-only: bypass via console masih bisa; penegakan penuh butuh Firestore rules (tahap berikut).

---

## Routes

| Route | File | Guard | UI |
|---|---|---|---|
| `/projects/apar-management` | `features/apar-management/ui/dashboard.tsx` | `(dashboard)` `ProtectedRoute` + `ProjectAccessRoute` | `AparManagementDashboard` (`ProjectDashboardHeader` rose) with 5 tabs: `Overview` `Master APAR` `Riwayat` `Temuan` `Konfigurasi` (`Tabs` default `master`) |
| `/apar/[serialNumber]` | `app/apar/[serialNumber]/page.tsx:9` + `features/apar-management/ui/apar-public-client.tsx` | `ProtectedRoute` (outside dashboard, no sidebar) | Ghost back button `Kembali ke UPA APAR Management` → `/projects/apar-management`; mobile card + 3 large 56px actions `Inspection Berkala` `Report Temuan` `Update Lokasi`; inactive asset shows amber banner and disabled actions; missing expiry disables Inspection/Report; throw → `error.tsx` card; missing → `notFound()` |

Dispatcher: `app/(dashboard)/projects/[id]/page.tsx:137` imports `AparManagementDashboard` from `components/dashboard/index.ts`.

---

## Transaction Flows (runTransaction)

All multi-doc writes are atomic via `runTransaction` (reads current asset/config then creates events/findings + updates summary). `writeBatch` reserved for future bulk import (500 max).

| Flow | Entry | Transaction reads | Writes | Asset summary update |
|---|---|---|---|---|
| **Asset create** | `createAparAsset` `assets-firestore.ts` | `getDoc` + `transaction.get(ref)` dedupe + category-vs-type guard + `serialMaximums` counter | `set assets/{serialNumber}` (status/title/locationId/location/notes + `last*` null `complianceStatus unknown` `openFindingCount 0`) + `set events asset_created` | `lastActivityAt` |
| **Asset edit** | `updateAparAsset` `assets-firestore.ts` | `transaction.get(ref)` exists; `serialNumber` immutable (excluded from updates) | `update assets` (type/capacity/brand/area/locationId/location/notes) + `set events asset_updated` | `lastActivityAt` |
| **Status change** | `updateAparAssetStatus` `assets-firestore.ts` | `transaction.get(ref)` | `update assets assetStatus` + `set events asset_status_changed` with current area/location + description | `lastActivityAt` |
| **Inspection** | `submitAparInspection` `events-firestore.ts` | `assertActiveAsset` (+ expiry gate) + `assertActiveConfig(currentArea)` + `getInspectionResult` | `set events inspection` (checklist/result/categories/description/temporaryAction + `net/gross/emptyWeightKg` + `pressurePsi` + `findingId` if N.OK) + `update assets` + conditional `set findings` | `lastActivityAt` `lastInspectionAt=now` `lastResult` `nextDueAt=now+intervalDays` `openFindingCount +1 if N.OK` `complianceStatus` derived |
| **Delete** | `deleteAparAsset` `assets-firestore.ts` | `transaction.get(ref)` exists + reject when `openFindingCount > 0` | `delete assets/{id}` + `set events asset_deleted` (actor/area/location) | asset gone; audit event remains |
| **Report** | `submitAparReport` `events-firestore.ts` | `assertActiveAsset` + `assertActiveConfig(area)` | `set events report` + `set findings` (one grouped finding) + `update assets` | `lastActivityAt` `openFindingCount+1`; does NOT touch `lastInspectionAt/lastResult/nextDueAt` |
| **Relocation** | `relocateApar` `events-firestore.ts` | `assertActiveAsset` + `assertActiveConfig(newArea)` + `getNextDueAt(lastInspectionAt, newInterval)` | `set events relocation` with `relocation.{previousArea,previousLocation,reason}` + `update assets currentArea/currentLocation` | `lastActivityAt` `nextDueAt` recomputed `complianceStatus` recomputed; serial/QR unchanged |
| **Closure** | `closeAparFinding` `findings-firestore.ts` | `transaction.get(findingRef)` `status!=closed` + `transaction.get(assetRef)` `assetStatus==active` | `update findings` `status closed` + `correctiveAction/closureNotes/closedAt/closedBy` + `update assets openFindingCount=Math.max(0,-1)` + `set events finding_closure` with `assetSnapshot` | `lastActivityAt` |
| **Event edit** | `updateAparEvent` `events-firestore.ts` | `transaction.get(eventRef)` + reject when linked finding `closed` | `update events` + recomputed asset summary + linked finding fields | summary recomputed (single-reader snapshot) |
| **Event delete** | `deleteAparEvent` `events-firestore.ts` | `assertEventDeletable` (inspection/report only, linked finding not `closed`) | `delete events/{id}` + recomputed asset summary; linked finding deleted only while still `open` | summary recomputed (single-reader snapshot) |
| **Finding edit** | `updateAparFinding` `findings-firestore.ts` | open-only + active asset + active config checks | `update findings` area/location/categories/description | `lastActivityAt` |
| **Finding delete** | `deleteAparFinding` `findings-firestore.ts` | reject when `closed` | `delete findings/{id}` + recomputed asset summary | summary recomputed (single-reader snapshot) |

Validation rejects: missing/inactive asset, missing expiry on inspection/report, brutto ≤ empty weight, netto < 0.01 kg, invalid controlled area, malformed serial (`serialNumberSchema`) or `locationId` (`locationIdSchema`), duplicate serial number, serial category-vs-type mismatch, empty N.OK description, closure against already-closed finding, negative openFindingCount. Client surfaces via `sonner toast`; dev via `console.error` + `ErrorStateCard` boundaries. Finding number `FND-YYYY-xxxx` derived from `event.id` prefix (`events-firestore.ts` `getFindingNumber`).

Subscriptions (`limitCount` default `APAR_PAGE_SIZE=30`, `Muat lagi` +50; active filters and recap export use one-shot `fetchAll*`): `subscribeAparAssets` `orderBy locationId` (`data/assets-firestore.ts:82`), `subscribeAparAreaConfigs` `orderBy area`, `subscribeAparEvents` `orderBy createdAt desc` then filter `serialNumber/area/result/type`, `subscribeAparFindings` `orderBy createdAt desc` then filter `status`.

---

## QR

Canonical URL `features/apar-management/data/qr.ts:13` `buildAparQrUrl(serialNumber, origin)` → `/apar/{serialNumber}` (trim + uppercase, e.g. `/apar/WFPDN-CO-001`); aliases `getAparPublicUrl` `getAparQrValue`; helper `getAparPublicPath`. Validates `serialNumberSchema` (`model/schema.ts:12`).

**Content rule:** QR encodes only canonical public URL; never area/location/locationId/interval/result/changing data. Relocation preserves serialNumber (only `locationId`/area change) so same QR stays valid.

**Rendering:** `ui/qr-label-dialog.tsx` previews with `qrcode.react` `QRCodeSVG` `level="Q"` `marginSize={4}` `bgColor="#FFFFFF"` `fgColor="#000000"` `title="QR WFPDN-CO-001"` `size={220}`. `data/qr.ts` also ships local `qrcodegen` SVG (`generateQrSvgString`) for print windows (no third-party fetch). `generatePath` quiet zone 4 modules, black on white, `role="img"`.

- Single label: `downloadQrSvg(svg, serialNumber)` (`data/qr.ts:610`) Blob `image/svg+xml` `${serialNumber}-qr.svg`; hidden `QRCodeCanvas` exports print-ready 2048px `${serialNumber}-qr.png`; `buildQrPrintHtml` creates a 3×5 Letter grid (15 labels per page) with QR, serial (mono), `ID Lokasi: {locationId}`, and scan instruction. Scale settings persist per browser under `apar-qr-print-settings-v2`; `page-break-after:always` per sheet, `window.onload→window.print()` after 200ms.
- Bulk: `ui/master-apar-tab.tsx` `buildQrPrintHtmlChunked` async 30 per chunk yielding to main thread (`chunkArray` size 30), single `window.open` doc opened synchronously with loading placeholder, active-only filter (`assetStatus==="active"`), toast on empty/blocked popup. Select-all picks visible rows; with an active filter use `Pilih semua N hasil` for the full match set.

Scan: Native phone camera opening canonical URL remains supported. In-web scanning via `html5-qrcode 2.3.8` (`features/apar-management/ui/apar-scanner.tsx` `Html5Qrcode.start({facingMode:"environment"}, {fps:10, qrbox:250})` + `html5-qrcode:scanFile` fallback) is exposed through `ui/apar-scanner-dialog.tsx` (dynamic `false`, `retryCameraStart`, pre-prompt `getCameraPermissionState`). Field route `app/apar/[serialNumber]/page.tsx:9` and Master tab both offer `Scan QR` that parses `parseScannedSerialNumber` (`lib/parse-scanned.ts:14`) `/apar/WFPDN-CO-001` and navigates; container `#apar-scanner` stays mounted (`block`/`hidden`), stops on dialog close/unmount.

---

## Scanner & Camera Policy

In-web scanner `features/apar-management/ui/apar-scanner.tsx` `Html5Qrcode 2.3.8` via `AparScanner` + `ui/apar-scanner-dialog.tsx` `AparScannerDialog` (dynamic `false`, `retryCameraStart`, `getCameraPermissionState`). Camera modes: `Html5Qrcode.start({facingMode:"environment"}, {fps:10, qrbox:250})` with hidden `#apar-scanner-hidden` `scanFile(file, true)` fallback + `Upload gambar` `accept="image/*"`. Parsing via `lib/parse-scanned.ts:14` `parseScannedSerialNumber` `/apar/WFPDN-CO-001` serials only (trim + uppercase + `serialNumberSchema`).

**Permissions-Policy header:** `next.config.ts` must stay `Permissions-Policy: camera=(self), geolocation=(), microphone=(), payment=(), usb=()` for `/(.*)`. `camera=()` blocks `getUserMedia` before the browser can prompt, producing `NotAllowedError` without popup/gembok (MDN `Permissions-Policy/camera` default `self`). Verify after build: `curl -I http://localhost:3113/apar/WFPDN-CO-001 | grep Permissions-Policy` → `camera=(self)`. Client check: `curl -I` + DevTools `isSecureContext` must be `true` (`localhost` or `https`). Keep `X-Frame-Options DENY` + `HSTS` unchanged.

**Prompt flow:** `navigator.permissions.query({name:"camera"})` is display-only; only `Html5Qrcode.start` can trigger the permission prompt. `Coba lagi` uses `retryCameraStart` direct `start` without gating on `denied`; `getScannerErrorMessage` maps `NotAllowedError` to `Izin kamera ditolak atau diblokir · NotAllowedError` so `apar-scanner-dialog.tsx` `handleError` (`diblokir` keyword) retains the lock-icon guide. Parsing via `lib/parse-scanned.ts:14` `parseScannedSerialNumber` accepts `/apar/WFPDN-CO-001` serials only. Lifecycle: `#apar-scanner` stays mounted (`block`/`hidden`), `scannerStopRef` stops on dialog close/unmount + cleanup effect, `getCameras` last-device fallback only for `Overconstrained`/`NotFound` with `__retried` flag.

---

## Constraints — No Photos In MVP

Spec scope `docs/superpowers/specs/2026-09-01-apar-management-design.md:10` excludes photos/videos/Storage, `firebase/storage.rules` unchanged. Forms carry only `description` + `temporaryAction`/`correctiveAction` text; no `image` fields, no `storage` paths. Adding evidence later requires new `storage.rules` path, schema, and data helpers — not just UI. Scanner helpers are `lib/` + `ui/` only; do not add Storage for scans.

---

## Security — Open Development Rules

Firestore and RTDB currently run open development rules (`firebase/firestore.rules:6` `allow read, write: if true`, `firebase/database.rules.json:2` `.read/.write: true`). Storage stays strict (`firebase/storage.rules:21`). See full inventory and hardening plan in `firebase/README.md` and `firebase/AGENTS.md` plus `docs/superpowers/plans/2026-08-25-rtdb-rules.md`.

**MVP relies on open rules and must not ship as production security.** Before production, rules must require `request.auth != null`, limit asset master mutations to approved project users, permit only valid append-only event creation, prevent event delete/update, restrict finding closure fields, and keep `areaConfigs` privileged. Do not edit or deploy `firebase/*.rules` without explicit user approval; deploy verification needs `pnpm deploy:firebase:dry` then approved `pnpm deploy:firebase`.

---

## Index Findings

Current APAR subscriptions avoid composite indexes by querying with single `orderBy` + `limit(limitCount)` (default `APAR_PAGE_SIZE=30`) then filtering client-side in `subscribeAparEvents`/`subscribeAparFindings`. During manual QA no Firestore console `FAILED_PRECONDITION` index prompt was observed, so no new APAR composite entries are required in `firebase/firestore.indexes.json`.

**Policy:** follow `firebase/AGENTS.md`: use only concrete Firestore console error links. If a future query asks for an index, record exact `collectionGroup`, `fieldPath`, `order`/`arrayConfig`, `queryScope`/`density`, and full console URL in this section, then add the JSON only after user approval. Likely future candidates per spec are `events (serialNumber ASC, createdAt DESC)` / `events (type ASC, createdAt DESC)` / `findings (status ASC, openedAt DESC)`, but they remain speculative until a real error appears — do not pre-add.

---

## Quick Start

1. **Create project:** admin login → `/admin/projects` (wrapped by `AdminRoute` `app/(dashboard)/admin/layout.tsx:1`) → create `id=apar-management` `name=UPA APAR Management` `description=Digital APAR inspection, findings, relocation, and asset tracking.` `category=maintenance` `iconName=ShieldCheck` `accentColor=rose` `status=active`. Appears at `/projects` via `lib/firebase/projects.ts`.
2. **Configure areas:** `Konfigurasi` starts empty. Add each required area, then set its inspection interval and active status. An area with active APAR cannot be deactivated; use a new name rather than rename an existing area.
3. **Create APAR:** open `Master APAR` → `Tambah APAR` (`asset-form-dialog.tsx` `assetFormSchema`) fill `serialNumber` (e.g. `WFPDN-CO-001`, next per type via `serialMaximums` counters) + `locationId` (e.g. `01.01.01`) + type/capacity/brand + active `currentArea` + location/empty weight/expiry/status/notes. Save validates serial category-vs-type and active area configuration, then writes `assets/{serialNumber}` + `events asset_created`.
3. **Field scan:** on device camera scan printed QR (`/apar/WFPDN-CO-001`) or open `/apar/WFPDN-CO-001` directly. While unauthenticated, `ProtectedRoute` redirects to `/auth/login?from=/apar/WFPDN-CO-001` then returns. Invalid raw serial → `notFound()` (`app/apar/[serialNumber]/not-found.tsx`). Valid page loads via `getAparAsset` shows `currentArea·location` `lastInspectionAt` `lastResult` `complianceStatus` + `Tgl Exp` + weight card; if `inactive/retired` banner and disabled buttons; ghost back button returns to `/projects/apar-management`.
4. **Inspection / Report / Relocation:**
   - `Inspection Berkala` (`inspection-form.tsx`): pick area/location (defaults to current), set 5-item `OK/N.OK` radios, derived result badge, required `description` when `N.OK`, optional `temporaryAction`, input brutto from scale (netto auto-derived), optional PSI. Requires asset expiry. Submit → `submitAparInspection` transaction; `OK` updates `lastInspectionAt/nextDueAt/complianceStatus` only, `N.OK` also creates one grouped `findings` doc with all `failedCategories`.
   - `Report Temuan` (`report-form.tsx`): choose `categories` (multi from 6 finding keys incl. `Lain-lain`), `description` required, `temporaryAction` optional → `submitAparReport` creates `report` event + open finding without touching due date. Requires asset expiry.
   - `Update Lokasi` (`relocation-form.tsx`): new `area/location` + required `reason` → `relocateApar` event with `relocation.previous*` and recomputes `nextDueAt`; QR unchanged.
5. **Finding closure:** internal `Temuan` tab (`findings-tab.tsx` `finding-closure-dialog.tsx`) or `Riwayat` (`inspection-history-tab.tsx`) lists findings/events; opening requires `correctiveAction`+`closureNotes` → `closeAparFinding` closes once, decrements `openFindingCount` (floor 0), emits `finding_closure` event; original inspection/report event never mutated.
6. **Delete (admin):** detail sheet `Hapus APAR` (visible only for `isAdmin`) → type exact serial number → `deleteAparAsset` removes asset + writes `asset_deleted` audit event.
7. **Verify:** `Master APAR` search (ID/type/brand/location) + `area/status` filters + dense table (desktop) / cards (mobile) + detail sheet (`asset-detail-sheet.tsx`) with inline actions + status editor. `Overview` (`overview-tab.tsx` `deriveAparOverview` `overview.ts`) 6 KPIs (active/on_time/due_soon/overdue/openFindings/current N.OK) plus priority lists overdue + recent N.OK (8). `Riwayat` append-only filtered timeline (weights + PSI shown). `Master` QR per row (`qr-label-dialog.tsx`) Download SVG / Cetak single, and bulk `Cetak Label (n)` (`master-apar-tab.tsx:126` chunked print, active-only). `Konfigurasi` tab edits per-area `intervalDays`/`active`. 320px layout has no horizontal scroll; all interactive targets meet 44px focus.

---

## Manual QA Matrix

Run on `pnpm dev` port `3113` after `pnpm lint` `npx tsc --noEmit` `pnpm build`. Where a row creates data, inspect `projects/apar-management/{assets,events,findings}` in Firestore console to confirm append-only and summary correctness.

| # | Scenario | Steps | Expected |
|---|---|---|---|
| 1 | Asset CRUD | Create `WFPDN-CO-001` (`locationId 01.01.01`) Produksi/Lab-1 active with capacity 6 kg, empty 12.55 kg, expiry future; edit type/location; change status `active→inactive→retired` via detail sheet | Each step creates `asset_created`/`asset_updated`/`asset_status_changed` events; `lastActivityAt` bumps; inactive/retired excluded from due/overdue counts |
| 2 | All-OK inspection | For active `WFPDN-CO-001`, Inspection Berkala all 5 `OK`, empty description, brutto 15.77, PSI 150 | New `inspection` event `result OK` `categories []` + `gross 15.77` `net 3.22` `empty 12.55` `pressurePsi 150`, asset `lastInspectionAt` now `lastResult OK` `nextDueAt = +30d` `complianceStatus on_time`, no finding, `openFindingCount` unchanged |
| 3 | Multi-fail grouped finding | Same asset, inspection with ≥2 `N.OK` (e.g. hose + lever) + description + temporaryAction | Single `inspection` event `result N.OK` `categories=[hose,lever]` + single open finding with same categories/description; `openFindingCount +1`; UI toast `Inspeksi N.OK dan temuan dibuka` |
| 4 | Report non-compliance | Report Temuan with ≥1 category + description; unrelated future `lastInspectionAt` | New `report` event + open finding; `openFindingCount +1` but `lastInspectionAt/lastResult/nextDueAt` unchanged — due date not moved |
| 5 | Relocation | Update Lokasi to QC/Lab-2 with reason | `relocation` event stores `previousArea/previousLocation/reason`; asset `currentArea/Location` updated; `nextDueAt` recomputed from `lastInspectionAt` + new area interval; QR URL still `/apar/WFPDN-CO-001` |
| 6 | Closure | Temuan tab Open → Tutup Temuan with correctiveAction+closureNotes | Finding `open→closed` once, `closedAt/closedBy` set, `openFindingCount Math.max(0,-1)` decremented once, new `finding_closure` event with `assetSnapshot`; second close rejected `Finding already closed` |
| 7 | Authenticated field route | In incognito, open `http://localhost:3113/apar/WFPDN-CO-001` | Redirect `/auth/login?from=/apar/WFPDN-CO-001`; login returns to asset page; back button + asset card + 3 large buttons visible |
| 8 | Invalid route | Open `/apar/bad-id` and `/apar/WFPDN-CO-999` (missing) | `bad-id` → friendly `notFound()` before fetch (`serialNumberSchema`); missing valid serial → `notFound()` after `getAparAsset` null |
| 9 | 320px UI | Mobile widths 320px + 375px: internal tabs (Overview/Master/Riwayat/Temuan/Konfigurasi) + public `/apar/[id]` card + inspection radio groups | No horizontal scroll; wrapping `TabsList`, stacked filters, cards vs table breakpoints, 44px touch targets, keyboard focus, reduced-motion safe |
| 10 | QR print/scan | Single QR Download/Cetak from detail sheet + master row; bulk select ≥1 active then `Cetak Label (n)`; scan printed label with phone camera | Single SVG `${serialNumber}-qr.svg` black #000000 on white #FFFFFF `level Q` margin 4 `<title>`; 3×5 Letter grid (15 labels per page), each label shows only QR + mono serial + `ID Lokasi:` + hint `Scan untuk inspeksi / report APAR` (no interval/due), `page-break-after:always` per sheet; scan opens canonical `/apar/WFPDN-CO-001`; relocated asset still same QR; bulk active-only |
| 11 | Expiry gate | Clear asset expiry (or new asset flow), try Inspection/Report | Transaction rejects `Tgl Exp belum diisi`; public buttons disabled; fill expiry → actions work |
| 12 | Weight guards | Inspection with brutto ≤ empty; inspection without empty set | Rejects brutto-guard error / netto minimum; amber banner prompts completing empty in Detail APAR |
| 13 | Admin delete | As admin, detail sheet Hapus APAR, type wrong serial then exact serial | Wrong serial keeps button disabled; exact serial deletes asset + writes `asset_deleted` event; non-admin never sees button |

Rows 1–10 map directly to spec `Verification` section `docs/superpowers/specs/2026-09-01-apar-management-design.md:309`; rows 11–13 cover expiry gating, weight guards, and admin delete. No additional indexes or Storage paths are expected to be required during this pass.

---

## Known Gaps / Follow-Ups

**Explicitly out of MVP (see spec:8):** anonymous users, offline/PWA, NFC, GPS validation, notifications, assignment/SLA, vendor portal, CMMS/SAP integration, photos/videos/Storage + `storage.rules` paths, Excel master migration, bulk import dry-run, printable assignment sheets beyond QR labels. In-web scanner is now included (`html5-qrcode`); do not treat its absence as a gap. Do not treat remaining gaps as bugs.

Deferred prod-hardening (requires explicit approval before deploy): tighten `firebase/firestore.rules` + `firebase/database.rules.json` from open `allow read, write: if true` to `request.auth != null` + role checks, enforce append-only `events` (allow create, deny update/delete), restrict `findings` closure fields, and keep `areaConfigs` privileged; validate via `pnpm deploy:firebase:dry` then approved deploy. See `firebase/AGENTS.md` + hardening plan `docs/superpowers/plans/2026-08-25-rtdb-rules.md`. Index additions stay on-demand via console error links only (see Index Findings).

UX gaps tracked as non-blocking: no photo evidence, no assignment/SLA queue, no Excel import, no offline queue/Bulk import helpers, no dedicated mobile header offline banner customization. Bulk print is single doc (async chunked 30 yielding to main thread) — splitting into multiple `window.open` docs (30 per window) was considered but would trigger popup blockers; keep single doc unless reviewer requests split.

Files untracked in repo (`docs/UPA_APAR_Management_*` local plan doc, `firestore-debug.log`) are intentionally preserved and not staged.

---

## File Map

```text
features/apar-management/
├── AGENTS.md                              # this subtree guide (scope, scanner policy, shadcn)
├── README.md                              # this file (Firestore, checklist, transactions, QR + scanner)
├── index.ts                               # barrel: AparManagementDashboard only
├── model/
│   ├── constants.ts                       # dynamic areas, 5 checklist keys/labels, 6 finding categories, statuses, intervals + APAR_PAGE_SIZE=30 + APAR_EXPIRY_WARNING_DAYS=30
│   ├── types.ts                           # AparAsset/Event/Finding/AreaConfig unions (capacity number, emptyWeightKg, expiryDate, pressurePsi)
│   ├── schema.ts                          # Zod: serialNumberSchema WFPDN-(CO|PW|FB)-NNN + locationIdSchema dotted, weightKg/pressurePsi, assetForm/inspection/report/relocation/closure/areaConfig
│   ├── derived-status.ts                  # deriveComplianceStatus / getNextDueAt
│   ├── expiry.ts                          # getExpiryRemaining / intervalToYMD (Kurang X / Expired X lalu)
│   └── overview.ts                        # deriveAparOverview 6 KPIs
├── lib/
│   ├── ids.ts                             # normalizeAparId=trim + buildAparSerialNumber/parseAparSerialNumber/getSerialCategory
│   ├── checklist.ts                       # deriveInspectionResult / getFailedChecklistCategories
│   ├── date-input.ts                        # formatTanggalId / parse+toDateInputValue / formatMonthKeyId (id-ID)
│   └── parse-scanned.ts                   # parseScannedSerialNumber /apar/WFPDN-… serial parser
├── data/
│   ├── assets-firestore.ts                # subscribeAparAssets (+limitCount), fetchAllAparAssets, getAparAsset, create/update/status/deleteAparAsset (+serial guard)
│   ├── events-firestore.ts                # submitAparInspection/Report/relocateApar, updateAparEvent/deleteAparEvent (+closed-finding guard), subscribeAparEvents, fetchAllAparEvents (weight + PSI + expiry gate)
│   ├── findings-firestore.ts              # closeAparFinding, updateAparFinding/deleteAparFinding (+closed guard), subscribeAparFindings, fetchAllAparFindings
│   ├── area-config-firestore.ts           # subscribeAparAreaConfigs, create/update helpers (add, activate, deactivate; no rename/delete)
│   └── qr.ts                              # buildAparQrUrl(serialNumber, origin) (+aliases getAparPublicUrl/getAparQrValue/getAparPublicPath), generateQrSvgString, downloadQrSvg, buildQrPrintHtml(+Chunked 3x5 grid), openBulkQrPrint
├── hooks/
│   └── use-apar-area-configs.ts           # active areas subscription for forms/filters
├── ui/
│   ├── dashboard.tsx                      # 5-tab shell ProjectDashboardHeader rose (Overview/Master/Riwayat/Temuan + Konfigurasi)
│   ├── overview-tab.tsx                   # KPIs + overdue + recent N.OK
│   ├── master-apar-tab.tsx                # search/filters, table+cards, bulk select/print, per-row QR + Scan QR trigger
│   ├── inspection-history-tab.tsx         # filtered events timeline/table (weights + PSI)
│   ├── findings-tab.tsx                   # Open/Closed/All + closure dialog
│   ├── area-config-tab.tsx                # areaConfigs table editable (intervalDays, active, effectiveFrom)
│   ├── asset-form-dialog.tsx              # Zod RHF create/edit numeric capacity/empty/expiry (Form + Dialog + Input/Select/Textarea)
│   ├── asset-detail-sheet.tsx             # detail + inline inspection/report/relocation/QR/status/delete (Sheet + AlertDialog + Select)
│   ├── inspection-form.tsx                # 5 radios + derived result badge + conditional description + brutto/PSI (Form + RadioGroup)
│   ├── report-form.tsx                    # categories + description (Form + Checkbox)
│   ├── relocation-form.tsx                # area/location + reason (Form + Select)
│   ├── finding-closure-dialog.tsx         # correctiveAction + closureNotes (Dialog + Textarea)
│   ├── event-edit-dialog.tsx              # edit inspection/report events (closed-finding guard)
│   ├── finding-edit-dialog.tsx            # edit open finding fields
│   ├── qr-print-settings-dialog.tsx       # QR/size sliders (persisted v2 key)
│   ├── apar-date-picker.tsx               # shadcn Popover+Calendar id-ID Senin (expiry, filter tanggal)
│   ├── apar-month-picker.tsx              # grid 12 bulan id-ID (bulan rekap)
│   ├── qr-label-dialog.tsx                # QRCodeSVG Q/4 black/white + Download/Print single + Bulk chunked
│   ├── apar-public-client.tsx             # /apar/[serialNumber] client: back button + card + 3 large actions + Scan QR
│   ├── apar-scanner.tsx                   # Html5Qrcode 2.3.8 start({facingMode}) + scanFile fallback + retryCameraStart
│   └── apar-scanner-dialog.tsx            # Dialog + Card + Button, pre-prompt + denied guide + Coba lagi retry
  app/apar/[serialNumber]/
├── page.tsx:9                             # trim+uppercase + serialNumberSchema → notFound, ProtectedRoute wrapper
├── loading.tsx / error.tsx / not-found.tsx
└── (field chrome-free shell)
 next.config.ts                            # Permissions-Policy camera=(self) required for html5-qrcode
 next-config.test.ts                        # regression: camera=(self) not camera=()
```

Related: `features/README.md` registry + `features/AGENTS.md` boundaries + `AGENTS.md` in this folder (scanner policy, shadcn) + `docs/superpowers/specs/2026-09-01-apar-management-design.md` spec + `firebase/README.md` `firebase/AGENTS.md` `firebase/firestore.rules:6` + `next.config.ts:23` `next-config.test.ts`.

Not covered here: `firmware/` never imported; `production-flow/` month-key sharing not reused; `Storage` not touched.
