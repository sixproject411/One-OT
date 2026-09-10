# AGENTS.md: APAR Management Subtree

Scope: `features/apar-management/` only. Self-contained Firestore-only feature on `projects/apar-management/{assets,events,findings,areaConfigs,serialMaximums}` with two routes `/projects/apar-management` (dispatcher `app/(dashboard)/projects/[id]/page.tsx:137`) and `/apar/[serialNumber]` (field `app/apar/[serialNumber]/page.tsx:9`). Identity: serial `WFPDN-(CO|PW|FB)-NNN` is the permanent asset doc ID + QR payload; dotted `01.01.01` is mutable `locationId`.

> Read `../../AGENTS.md:1` for `pnpm lint` `npx tsc --noEmit` `pnpm build` and `pnpm only`.
> Read `../AGENTS.md:1` for dashboard shell and `../README.md:1` for portal registry.
> Canonical reference for this feature is `README.md:1` in this folder plus `model/schema.ts` `data/events-firestore.ts` (`submitAparInspection`) `lib/checklist.ts` (`deriveInspectionResult`) `data/qr.ts` (`buildAparQrUrl`).

---

## Directory Map

| Path | Contents | When you touch it |
|------|----------|-------------------|
| `model/` | `constants.ts` dynamic areas + 5 checklist `APAR_CHECKLIST_KEYS` + 6 finding categories `APAR_FINDING_CATEGORIES` + `APAR_PAGE_SIZE=30` + `APAR_DUE_SOON_DAYS=7` + `APAR_EXPIRY_WARNING_DAYS=30`, `schema.ts` Zod `serialNumberSchema` (`model/schema.ts:12` `WFPDN-(CO|PW|FB)-NNN` 001–999, permanent doc ID) + mutable `locationIdSchema` (`model/schema.ts:13` dotted) + asset/inspection/report/relocation/closure + `weightKg`/`pressurePsi`, `types.ts` `as const` unions, `derived-status.ts` `deriveComplianceStatus`/`getNextDueAt`, `expiry.ts` `getExpiryRemaining`/`intervalToYMD`, `overview.ts` 6 KPIs | checklist, compliance, validation, expiry |
| `lib/` | `ids.ts` `normalizeAparId`=trim (`lib/ids.ts:9`) + `buildAparSerialNumber` (`lib/ids.ts:17`) / `parseAparSerialNumber` / `getSerialCategory` (serials validated by `serialNumberSchema`), `checklist.ts` `deriveInspectionResult` | ID or result helpers |
| `data/` | `assets-firestore.ts` assets + summary + `create/update/status/deleteAparAsset` + `fetchAllAparAssets` + `getNextAparSerialNumber` (`data/assets-firestore.ts:53`) serial-as-doc-ID + category-vs-type guard + `serialMaximums/{CO,PW,FB}` counters, `events-firestore.ts` `submitAparInspection`/`submitAparReport`/`relocateApar` + `updateAparEvent`/`deleteAparEvent` + `fetchAllAparEvents`, `findings-firestore.ts` `closeAparFinding` + `updateAparFinding`/`deleteAparFinding` + `fetchAllAparFindings`, `area-config-firestore.ts`, `qr.ts` `buildAparQrUrl` + `qrcodegen` print (`buildQrPrintHtml`/`buildQrPrintHtmlChunked`/`openBulkQrPrint`) | Firestore writes, QR |
| `ui/` | `dashboard.tsx` 5 tabs, `overview-tab.tsx`, `master-apar-tab.tsx` master + bulk QR, `inspection-history-tab.tsx`, `findings-tab.tsx`, `asset-form-dialog.tsx` numeric capacity/empty/expiry, `asset-detail-sheet.tsx` + admin delete, `inspection-form.tsx` 5 radios + brutto/PSI, `report-form.tsx`, `relocation-form.tsx`, `finding-closure-dialog.tsx`, `event-edit-dialog.tsx`, `finding-edit-dialog.tsx`, `qr-label-dialog.tsx` `QRCodeSVG level Q`, `qr-print-settings-dialog.tsx`, `apar-public-client.tsx` (`ui/apar-public-client.tsx:31`) `/apar/[serialNumber]` + back button, `apar-scanner.tsx` + `apar-scanner-dialog.tsx` `html5-qrcode 2.3.8`, `area-config-tab.tsx` editable | master, inspection, field QR/scan |
| `hooks/` | `use-apar-area-configs.ts` active areas subscription | area options in forms |
| `index.ts` | Barrel `AparManagementDashboard` only | dispatcher entry |

Field route `app/apar/[serialNumber]/page.tsx:9` is outside `(dashboard)` but wrapped with `ProtectedRoute` `?from=/apar/WFPDN-CO-001`; `index.ts` must not re-export `data/*`.

---

## File Boundaries

- **Barrel:** `index.ts` exports only `AparManagementDashboard`. Approved exception: `AparPublicClient` re-export for `app/apar/[serialNumber]/page.tsx:9` only. Never export `data/` helpers from the barrel.
- **Self-contained:** `features/apar-management/` never touches `firebase/rtdb.ts`, `firebase/storage.rules`, or `features/production-flow/data/shared/month-key-utils.ts`. Keep `projects/apar-management/*` flat paths; do not add month-key sharding.
- **No firmware import:** Never import `firmware/` into this feature.
- **No Storage photos in MVP:** `model/schema.ts` forms carry `description` + `temporaryAction`/`correctiveAction` text only; adding Storage requires new `firebase/storage.rules` path + schema + data helper after approval.
- **QR canonical:** `data/qr.ts:13` `buildAparQrUrl` encodes only the normalized serial (`WFPDN-CO-001`; trim + uppercase); relocation changes `locationId`, never the serial, so the same QR stays valid. Never encode area/location/result in QR.
- **Asset fields:** `capacity`/`emptyWeightKg` are numbers (kg, 2 decimals via `weightKg`); `expiryDate` is required `Timestamp|null` and blocks inspection/report when null (`submitAparInspection`/`submitAparReport` expiry gate); inspection takes scale `grossWeightKg` and derives `net = gross - empty`; `pressurePsi` is optional integer 1–1000, independent of checklist result.
- **Delete:** `deleteAparAsset` is admin-only (`isAdmin` gate in `asset-detail-sheet.tsx`), requires typing the exact serial number, rejects when open findings remain, emits `asset_deleted` audit event. Never soft-delete.
- **Shadcn UI (new-york):** Style `new-york` via `components.json:4` with `cssVariables` true and `cn()` from `lib/utils.ts:1`. Extend with `cva` only where existing pattern uses it. Installed primitives: `dialog` `card` `badge` `tabs` `table` `button` `input` `select` `textarea` `sheet` `alert-dialog` `checkbox` `skeleton` `form` `radio-group` `progress` `label`. Compose via primitives; do not build custom `div` alerts/empty states.

---

## Shared Patterns You Must Keep

- **Props contract:** `ui/dashboard.tsx` receives `projectId` `projectName` `projectDescription` `iconName` `accentColor` from dispatcher `app/(dashboard)/projects/[id]/page.tsx:40`. Merge accent via `getAccentClasses(accentColor)` and icons via `getIconComponent(iconName)` plus `cn()`.
- **Shell:** `ProjectDashboardHeader` then `Tabs` then `Card`. Keep `"use client"` only for hooks/browser (`html5-qrcode`, `Html5Qrcode`).
- **Validation:** Zod in `model/schema.ts` with `superRefine` for `N.OK → description required`; display via `components/ui/form` `FormField` `FormMessage` + `toast` from `sonner` and `console.error` for dev diagnostics.
- **Accessibility (Radix):** Preserve `DialogTitle`/`DialogDescription`, `Label` + `aria-invalid`, `Focus` trap in `dialog`/`sheet`/`alert-dialog`. Use semantic colors `bg-primary` `text-muted-foreground`, not raw `bg-blue-500`. Provide 44px targets (`min-h-11`) on field buttons and scan controls.
- **Subscriptions:** `subscribeAparAssets`/`subscribeAparEvents`/`subscribeAparFindings` take `limitCount` (default `APAR_PAGE_SIZE=30`, `orderBy locationId` (`data/assets-firestore.ts:82`) / `orderBy createdAt desc`) with `Muat lagi` +50 in UI; active filters and recap export use one-shot `fetchAll*` instead, then client-side filter to avoid composite indexes. Do not add `firebase/firestore.indexes.json` entries without a concrete console error link.
- **Transactions:** All multi-doc writes via `runTransaction` reading current `assets/{id}` and `areaConfigs/{area}` then creating `events/{id}`/`findings/{id}` + updating asset summary (`lastActivityAt` `lastInspectionAt` `lastResult` `nextDueAt` `complianceStatus` `openFindingCount`). Derive QR/reprint never mutates history.

---

## Scanner & Camera Policy

- **Dependency:** `html5-qrcode@2.3.8` via `ui/apar-scanner.tsx:4` `Html5Qrcode.start({facingMode:"environment"}, {fps:10, qrbox:250})` with hidden `apar-scanner-hidden` `scanFile` fallback and `Upload gambar` `accept="image/*"`. Generation stays `qrcode.react@4.2.0` `QRCodeSVG level Q margin 4`.
- **Permissions header:** `next.config.ts:29` must be `Permissions-Policy: camera=(self), geolocation=(), microphone=(), payment=(), usb=()` (global `/(.*)`). `camera=()` blocks `getUserMedia` before browser prompt. Verify with `curl -I http://localhost:3113/apar/WFPDN-CO-001 | grep Permissions-Policy` → `camera=(self)` required.
- **Prompt flow:** `navigator.permissions.query({name:"camera"})` in `ui/apar-scanner.tsx` is read-only. Only `Html5Qrcode.start` triggers the actual browser prompt via `getUserMedia`. Keep `retryCameraStart` direct `start` without gating on `denied`; map any `NotAllowedError` to `Izin kamera ditolak atau diblokir · NotAllowedError` so `handleError` in `apar-scanner-dialog.tsx` retains the denied guide (`diblokir` keyword).
- **Lifecycle:** Camera container `#apar-scanner` stays mounted (`block`/`hidden` toggle), `scannerStopRef` stops on `open=false` and unmount cleanup. `Html5Qrcode.getCameras` last-device fallback only for `Overconstrained`/`NotFound`.

---

## When to Read What

| Task | Read first |
|------|------------|
| Master / asset CRUD | `README.md:1` + `model/schema.ts` `data/assets-firestore.ts` `data/area-config-firestore.ts` |
| Inspection / report / relocation | `data/events-firestore.ts` (`submitAparInspection`) + `lib/checklist.ts` + `model/derived-status.ts` |
| Field route / public client | `app/apar/[serialNumber]/page.tsx:9` + `ui/apar-public-client.tsx` + `ProtectedRoute` |
| Expiry / weight / pressure | `model/expiry.ts` + `model/schema.ts` (`weightKg`) + `data/events-firestore.ts` (expiry gate) |
| Scanner / camera header | `ui/apar-scanner.tsx` `ui/apar-scanner-dialog.tsx` + `next.config.ts` + `next-config.test.ts` |
| QR print | `data/qr.ts` (`generateQrSvgString` `buildQrPrintHtml`) + `ui/qr-label-dialog.tsx` |
| Compliance / overview | `model/derived-status.ts` `model/overview.ts` + `ui/overview-tab.tsx` |
| Shadcn form / dialog | `components/ui/dialog.tsx` `form.tsx` `sheet.tsx` + `ui/inspection-form.tsx` `asset-form-dialog.tsx` |

---

## Common Pitfalls

- **DO NOT add a second dispatcher.** All routing goes through `app/(dashboard)/projects/[id]/page.tsx:40` except the single approved field route `app/apar/[serialNumber]/page.tsx:9`.
- **DO NOT add `camera=()` or re-block camera in `next.config.ts`.** That silently breaks QR scanning on `localhost` and hosting.
- **DO NOT gate `Coba lagi` on `permissions.query` `denied`.** Only `getUserMedia` inside `Html5Qrcode.start` can request permission.
- **DO NOT bypass `ProtectedRoute` for `/apar/[serialNumber]`.** Keep guard at page shell; do not add auth logic inside `features/apar-management/`.
- **DO NOT validate a PSI green range or auto-derive checklist from `pressurePsi`.** Pressure is an optional note; `OK/N.OK` stays manual.
- **DO NOT expose delete outside admin.** No bulk delete, no delete in master tab rows.
- **DO NOT commit `.env` or raw xlsx >200 KB, or edit `firmware/libraries/`.**
- **DO NOT touch `firebase/firestore.rules` `firebase/database.rules.json` `firestore.indexes.json` without explicit approval + `pnpm deploy:firebase:dry`.**

---

## Working Agreement

- **Always:** Keep `kebab-case` files, `as const` unions (no `enum`), `@/` absolute imports, `import type` for types, `cn()` for classes, `sonner toast` for user feedback. Add `index.ts` barrel + typed `data/*` subscriptions. Run `pnpm lint` `npx tsc --noEmit` after TS changes and `pnpm build` when touching routes/headers.
- **Ask first:** Add a new Firestore collection with an index, change `input/config.ts` markers, add `Storage` photo paths or another `html5-qrcode` flow, or expose `areaConfigs` UI beyond the typed helper.
- **Never:** Ship `allow read, write: if true` as production security, claim hardening was deploy-verified without a dry run, or encode changing data in QR.
