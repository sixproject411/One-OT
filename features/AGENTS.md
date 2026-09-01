# AGENTS.md: Features Subtree Agent Guide

**Scope:** This guide applies to all work inside the `features/` subtree. It groups 11 feature modules behind a single dispatcher. It does not repeat root verification or Firebase rule guidance.

> **See `../AGENTS.md` at the project root for `pnpm lint` `npx tsc --noEmit` `pnpm build` and `pnpm only` rules.**
> **See `README.md` in this folder for the registry, scale, and Firebase inventory.**
> **See `../app/(dashboard)/projects/[id]/page.tsx:40` for the routing dispatcher that hosts these dashboards.**
> **See `../firebase/README.md:1` for Firestore collections and RTDB paths used by these features.**

---

## Directory Map

| Path | Contents | When you touch it |
|------|----------|-------------------|
| `cooler-monitor/` `energy-monitoring/` `mixer-automation/` | RTDB live monitors `data/realtime.ts` + `data/history.ts` + `ui/dashboard.tsx` | live sensor, history chart, control pulse |
| `tray-watcher/` | Hybrid 3-route feature `data/realtime.ts:608` + `data/history.ts` + `data/crash-log.ts` + 11 `ui/*.tsx` | gateway cards, node 4-tab detail, crash backtrace |
| `production-flow/` | Heavyweight 278 files 64 dirs `data/75` `model/33` `ui/124` `daily-report/20` `input/config.ts` | monthly OEE, PVA, BS, EEPE, LHP, RP Wafer, SIC, downtime, item mapping |
| `production-daily-report-form/` | Form 11 files `data/config+draft+reports` `model/schema.ts:559` `ui/report-form.tsx:3404` | daily report per line with Storage attachments |
| `quick-attendance/` | 24 files `data/9` + `lib/2` + `ui/master-data/7` | 8 collections exception-based attendance |
| `shift-report-builder/` | 6 files `data/2` `model/2` `ui/dashboard.tsx:993` | HT/HK/HL staffing plus WhatsApp formatter |
| `technical-warehouse/` | 6 files `data/warehouse.ts:373` `model/types.ts` `ui/dashboard.tsx:2061` | inventory and transactions |
| `apar-management/` | 22 files `model/5` `data/5` `lib/2` `ui/13` on `projects/apar-management/{assets,events,findings,areaConfigs}`; routes `/projects/apar-management` (dispatcher) + `/apar/[aparId]` (ProtectedRoute `?from=`); `model/schema.ts` `^APAR-\d{3}$` + 10-item checklist `OK/N.OK` derived result; transactions `runTransaction` inspection/report/relocation/closure + QR canonical `buildAparQrUrl` `/apar/APAR-001` only, no Storage photos | APAR master (create via Admin `/admin/projects` then Master APAR tab), inspections/report/relocation/finding closure, compliance `unknown/on_time/due_soon/overdue`, QR print; see `README.md` + `model/schema.ts:1` `data/events-firestore.ts:69` `lib/checklist.ts:9` `data/qr.ts:3` |
| `yield-management-system/` | 5 files `data/period-map-config.ts` `lib/consolidate-daily-weekly.ts:1661` | client-side Excel consolidation |
| `production-flow/daily-report/` | 20 files `data/4` `model/3` `ui/6` + `hooks/4` | production flow daily report subfeature, not the same as `production-daily-report-form/` |
| `production-flow/docs/` | `WEEKLY.md:23K` `eepe-comparison` `PERFORMANCE-BEST-PRACTICE-AUDIT` `PVA-EXCEL-EXPORT-MIGRATION` `HIDE-ENTITY-ALGORITHM` | deep design notes, read before you change weekly or PVA |
| `production-flow/input/` | `config.ts:527` + `README.md` | upload policy, pivot schema, bundle slot markers |

---

## File Boundaries

- **Per-feature barrel:** Every `features/<name>/index.ts` must export a single dashboard. Do not export `data/` helpers from the barrel. Add helpers only in `data/` and import them directly from `features/<name>/data/*`. Only `tray-watcher/index.ts` may export gateway and node detail for nested routes; `apar-management/index.ts` adds `AparPublicClient` re-export only for `app/apar/[aparId]/page.tsx:9` (field route outside dashboard, still `ProtectedRoute`).
- **Production flow is the boundary:** Do not share `production-flow/data/` helpers across features without moving shared code to `production-flow/data/shared/` or `lib/`. Keep `cooler-monitor` `energy-monitoring` `mixer-automation` `tray-watcher` `quick-attendance` self-contained. APAR (`apar-management`) is similarly self-contained: its `projects/apar-management/*` Firestore helpers never touch RTDB/Storage or `production-flow/data/shared/month-key-utils.ts`.
- **No cross-import of firmware:** Never import `firmware/` into `features/`. Firmware builds with Arduino, features build with Next.js. Boundary enforced in `../AGENTS.md:1`.
- **Docs placement:** Per-feature deep notes go to `features/<name>/docs/` or `features/production-flow/docs/` for heavyweight topics. Do not add those notes to `../README.md:1`. Add only a link row in `features/README.md:1`. APAR follows this with `features/apar-management/README.md:1` as the single authoritative doc; spec mirror lives in `docs/superpowers/specs/2026-09-01-apar-management-design.md` Implementation Snapshot.
- **`backup/` and `output/`:** `features/production-flow/backup/` and `output/` hold sanitized xlsx and csv fixtures. Do not commit new raw xlsx without sanitizing through `scripts/python/sanitizer/`. Do not edit `__fixtures__` without fixing `scripts/analyze/*.ts` expectations.
- **`input/`:** `features/production-flow/input/` holds config, not sample workbooks. Keep sample `*.xlsx` under 200 KB and gitignore larger ones. The `excel/` folder holds specs, not workbooks.

---

## Shared Patterns You Must Keep

- **Props contract:** Every `features/*/ui/dashboard.tsx` receives `projectId` `projectName` `projectDescription` `iconName` `accentColor` from the dispatcher `app/(dashboard)/projects/[id]/page.tsx:40`. Keep that signature. Add optional props only with defaults.
- **Shell:** Inside a dashboard you render `ProjectDashboardHeader` then `Tabs` then `Card`. You derive classes with `getAccentClasses(accentColor)` and icons with `getIconComponent(iconName)` and merge with `cn()` from `lib/utils.ts:1`.
- **Month key:** All `production-flow` persistence uses `features/production-flow/data/shared/month-key-utils.ts:1` with `YYYY-MM` keys and `useSharedMonth` from `hooks/use-shared-month.ts:1`. Do not invent a second key format.
- **AOA:** Firestore stores compressed `CellAOA` through `aoa-compression.ts`. Do not write raw `xlsx` blobs to Firestore.
- **Guards:** Route guards live outside features in `components/auth/protected-route.tsx:1` `admin-route.tsx:1` `project-access-route.tsx:1`. Features may call `useAuth` from `lib/firebase/auth-context.tsx:1` to read `userProfile` but must not redirect based on it. APAR public route `app/apar/[aparId]/page.tsx:9` is the field exception: outside `(dashboard)` but explicitly wrapped in `ProtectedRoute` with `?from=/apar/APAR-001` redirect; it never invents auth logic inside `features/apar-management/`.
- **File names and types:** Files use `kebab-case`, types use `as const` unions (no `enum`), hooks use `use-`, imports use `@/` absolute, type-only imports use `import type`.

---

## When to Read What

| Task | Read first |
|------|-----------|
| Add a new feature | `README.md` in this folder for registry and checklist, then `app/(dashboard)/projects/[id]/page.tsx:40` for dispatcher pattern |
| APAR master or inspection | `apar-management/README.md:1` first, then `model/schema.ts:1` `data/assets-firestore.ts:1` `data/events-firestore.ts:69` `lib/checklist.ts:9` `data/qr.ts:3`; for compliance `model/derived-status.ts:11` `model/overview.ts:1`; for field route `app/apar/[aparId]/page.tsx:1` + `ui/apar-public-client.tsx:27` |
| Live sensor feature | `tray-watcher/README.md:1` as template plus `data/realtime.ts:1` in `cooler-monitor` or `energy-monitoring` |
| Monthly Firestore feature | `production-flow/data/shared/month-key-utils.ts:1` plus a sample `data/*-firestore.ts` with `subscribe*MonthKeys` |
| Excel ingestion | `production-flow/model/presets/preset-registry.ts:1` plus `input/config.ts:1` markers plus `lib/ai/project-contexts/README.md:1` when you need AI context |
| Daily report form | `production-daily-report-form/model/schema.ts:1` 559-line Zod plus `data/draft.ts:1` plus `firebase/storage.rules:21` for limits |
| Attendance mastery | `quick-attendance/data/employee-firestore.ts:1` plus `lib/attendance-rules.ts:1` plus `prd.md` |
| Weekly or PVA changes | `production-flow/docs/WEEKLY.md:1` and `production-flow/docs/PVA-EXCEL-EXPORT-MIGRATION.md:1` before you edit `data/pva/` or `ui/components/pva/` |
| Item mapping clusters | `production-flow/data/item-mapping/item-mapping-by-line-firestore.ts:1` plus `item-mapping-cluster-firestore.ts:1` plus `ui/components/item-database/` |
| Performance audit | `production-flow/docs/PERFORMANCE-BEST-PRACTICE-AUDIT.md:1` before you add `useMemo` or virtual scrolling |
| Verify without runner | `scripts/analyze/*.ts` with `tsx scripts/analyze/<name>.ts` plus `plan-vs-actual-cluster-builder.test.ts` fixture |

---

## Common Pitfalls

- **DO NOT add a second dispatcher.** All project routing goes through `app/(dashboard)/projects/[id]/page.tsx:40`. Do not create a parallel switch in a feature file. APAR field route `/apar/[aparId]` is the only approved outside-dashboard route and it still delegates to `features/apar-management/ui/apar-public-client.tsx:27`.
- **DO NOT duplicate month key logic.** Use `month-key-utils.ts` and `useSharedMonth`. A mismatched key breaks `migrate:production-flow-monthly`. APAR does not use month-key sharding at all — its paths are flat `assets/events/findings/areaConfigs`.
- **DO NOT write raw workbooks to Firestore.** Compress through `aoa-compression` and limit writes with `monthKey` sharding.
- **DO NOT import `features/production-flow/` into a lightweight monitor** like `mixer-automation` or `cooler-monitor`. Keep monitors at 3 to 4 files.
- **DO NOT leave a new feature without an index entry.** Update the table in `features/README.md:1` whenever you add or rename a feature.
- **DO NOT mix `production-flow/daily-report/` with `production-daily-report-form/`.** The first is the embedded 20-file subfeature, the second is the standalone 11-file feature. They share a name but not storage paths.
- **DO NOT add APAR Storage/photos, in-web scanner, anonymous auth, or Firestore rules/indexes without approval.** MVP is `^APAR-\d{3}$` + 10-item `OK/N.OK` derived result + `runTransaction` flows + canonical `/apar/APAR-001` QR only. See `features/apar-management/README.md:1` Known Gaps / Index Findings / Security. Any `firebase/firestore.rules` or `firestore.indexes.json` change needs explicit approval + `pnpm deploy:firebase:dry`.
- **DO NOT encode location/interval/result in QR.** `features/apar-management/data/qr.ts:3` `buildAparQrUrl` embeds only normalized APAR ID; relocation never changes QR.
- **DO NOT bypass `ProtectedRoute` for field route.** Deferring `ProtectedRoute` until auth loads caused `AparPublicClient` to fire unauthenticated `getAparAsset`; see `features/apar-management/ui/apar-public-client.tsx:27` guard pattern `useAuth` + `ProtectedRoute` at page shell.

---

## Working Agreement

- **Always:** Add `index.ts` that exports one dashboard, add typed `data/` helpers with `onSnapshot` subscriptions, add `"use client"` only when hooks or browser APIs need it, run `pnpm lint` and `npx tsc --noEmit` after TypeScript changes. For APAR, read `features/apar-management/README.md:1` for transaction/QR/no-photo boundaries before you touch `data/*-firestore.ts` or `data/qr.ts`.
- **Ask first:** Change `input/config.ts` upload policies or markers, change `preset-registry` detection order, add a new Firestore collection with a new `firestore.indexes.json` entry, remove a feature from the dispatcher. For APAR also ask before: tightening `firebase/firestore.rules` from open `allow read, write: if true`, adding any composite index beyond single-field `orderBy`, adding Storage photo paths or in-web `html5-qrcode` scanner, exposing `area-config-firestore.ts` UI beyond typed helper, or treating `features/apar-management/README.md` Quick Start as deploy-verified.
- **Never:** Edit `firmware/libraries/` from here, commit `.env` or raw `*.xlsx` larger than 200 KB, or move `production-flow/data/config/21` files without updating the portal table. Never add APAR Firestore rules/indexes, migrations/seeds, or production rule deploys without explicit approval; never claim field readability or prod auth hardening was deploy-verified in docs.
