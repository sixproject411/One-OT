# features/

12 feature modules for OT-UPA-Insight. Each feature owns its data, model, and UI. You plug a feature through `features/<name>/index.ts` and route it from `app/(dashboard)/projects/[id]/page.tsx:41`.

The portal groups features by how they touch Firebase. RTDB features read live sensors, Firestore features read monthly collections, client-only features run consolidation in the browser.

---

## Feature Registry

| Feature | Route | Entry Export | Files | LOC | Firebase Surface | Docs |
|---------|-------|--------------|-------|-----|------------------|------|
| `cooler-monitor` | `/projects/[id]` via dispatcher | `CoolerMonitorDashboard` | 4 | 2,987 | RTDB `UPACoolerMonitor` + Firestore history | none |
| `energy-monitoring` | `/projects/[id]` | `EnergyMonitoringDashboard` | 4 | 2,387 | RTDB `UPAEnergyMonitoring` + Firestore history | none |
| `power-monitoring` | `/projects/power-monitoring` + `/projects/power-monitoring/device/[deviceId]` | `PowerMonitoringDashboard` + `PowerDeviceDetail` | 11 | new | RTDB `projects/power-monitoring/devices` + Firestore device config | `docs/superpowers/plans/2026-09-11-power-monitoring-milestone-1.md` |
| `mixer-automation` | `/projects/[id]` | `MixerDashboard` | 3 | 522 | RTDB `UPAMixerAutomation` valve and flow, no history | none |
| `tray-watcher` | `/projects/[id]` + `[gatewayId]` + `[nodeId]` | `TrayWatcherDashboard` + `GatewayDetail` + `NodeDetail` | 18 | 5,206 | RTDB `UPATrayWatcher/gateways/{bridgeDevId}` + Firestore `alarmHistory` `resetHistory` `crashLog` | `README.md` 22K |
| `production-flow` | `/projects/[id]` | `ProductionFlowDashboard` | 278 | 168,140 | Firestore `productionFlow*` per-monthKey + `daily-report` | `docs/` 5 md + `input/README.md` |
| `production-daily-report-form` | `/projects/[id]` | `ProductionDailyReportDashboard` | 11 | 7,506 | Firestore `daily-report` + Storage `daily-report/{monthKey}/{dateKey}/photos` | none |
| `quick-attendance` | `/projects/[id]` | `QuickAttendanceDashboard` | 24 | 8,508 | Firestore 10 attendance data surfaces | `prd.md` |
| `input-laporan-teknik` | `/projects/[id]` + `/projects/input-laporan-teknik/catat/[jenis]` | `InputLaporanTeknikDashboard` + capture page | 24 | 3,485 | Firestore `projects/input-laporan-teknik/{reports,logs,machines,counters,meta}`; Supabase Storage `daily-reports` attachments | `docs/tutorial-input-laporan-teknik.md`, `input-laporan-teknik/docs/storage-retention.md` |
| `shift-report-builder` | `/projects/[id]` | `ShiftReportBuilderDashboard` | 6 | 1,541 | Firestore `shift-report-builder` draft and config, else local | none |
| `technical-warehouse` | `/projects/[id]` | `TechnicalWarehouseDashboard` | 6 | 3,155 | Firestore `technical-warehouse` inventory and transactions | none |
| `apar-management` | `/projects/apar-management` + `/apar/[serialNumber]` | `AparManagementDashboard` + `AparPublicClient` | 63 | 10,183 | Firestore `projects/apar-management/assets` `events` `findings` `areaConfigs` `serialMaximums` (no Storage) | `README.md` |
| `yield-management-system` | `/projects/[id]` | `YieldManagementSystemDashboard` | 5 | 3,212 | Client-only consolidate, `period-map-config` in Firestore | none |

424 files, 104 dirs, 215,492 LOC across `features/`. `production-flow` alone holds 78 percent of feature code (278 files, 168,140 LOC, 63 dirs).

---

## Structure

```
features/
├── README.md                              # this file: registry and matrix
├── AGENTS.md                              # agent boundaries for this subtree
├── cooler-monitor/
│   ├── index.ts                           # export CoolerMonitorDashboard
│   ├── data/realtime.ts                   # subscribeCoolerMonitorDevices + power pulse
│   ├── data/history.ts                    # subscribeCoolerMonitorHistory
│   └── ui/dashboard.tsx                   # 2700 lines, LED + telemetry + history
├── energy-monitoring/
│   ├── index.ts
│   ├── data/realtime.ts + history.ts
│   └── ui/dashboard.tsx                   # V/A/W/kWh/Hz/PF + Recharts
├── mixer-automation/
│   ├── index.ts
│   ├── data/realtime.ts                   # subscribeMixerDevices + sendMixerCommand
│   └── ui/dashboard.tsx                   # valve and flow control
├── tray-watcher/
│   ├── index.ts                           # 3 exports: Dashboard + GatewayDetail + NodeDetail
│   ├── data/realtime.ts + history.ts + crash-log.ts + cascade-delete.ts
│   └── ui/dashboard.tsx + 11 ui/*.tsx     # gateway cards, node detail 4 tabs, crash log
├── production-flow/                       # heavyweight, see section below
│   ├── index.ts -> ui/dashboard.tsx       # production-flow branch in 11-way dispatcher
│   ├── data/ 75 files 18 subdirs
│   ├── model/ 33 files 27 presets
│   ├── ui/ 124 files components/hooks/lib
│   ├── daily-report/ 20 files
│   ├── input/config.ts 527 lines + README.md
│   ├── backup/ 16 files 5 xlsx in 11 csv out
│   ├── docs/ 5 md (WEEKLY, EEPE, PERFORMANCE, PVA-MIGRATION, HIDE-ENTITY)
│   ├── excel/OEE-ENTRY-README.md 61-col Entry spec
│   └── output/ empty
├── production-daily-report-form/
│   ├── index.ts
│   ├── data/config.ts + draft.ts + reports.ts
│   ├── model/schema.ts 559 lines Zod
│   └── ui/dashboard.tsx + report-form.tsx 3404 lines + 4 ui/*.tsx
├── quick-attendance/
│   ├── index.ts
│   ├── data/ 9 firestore files + firestore-date-utils.ts
│   ├── lib/attendance-rules.ts + generate-attendance-data.ts
│   └── ui/dashboard.tsx + master-data/ 7 sections + input-absensi-tab.tsx
├── shift-report-builder/
│   ├── index.ts
│   ├── data/config.ts + draft.ts
│   ├── model/schema.ts + formatter.ts
│   └── ui/dashboard.tsx 993 lines
├── technical-warehouse/
│   ├── index.ts
│   ├── data/warehouse.ts 373 lines
│   ├── model/types.ts
│   └── ui/dashboard.tsx 2061 lines + inventory-table.tsx + stats-overview.tsx
├── apar-management/
│   ├── index.ts -> ui/dashboard.tsx (+ AparPublicClient for /apar/[serialNumber])
│   ├── model/ constants.ts types.ts schema.ts derived-status.ts overview.ts + lib/checklist.ts ids.ts
│   ├── data/ assets-firestore.ts events-firestore.ts findings-firestore.ts area-config-firestore.ts qr.ts
│   └── ui/ dashboard.tsx overview-tab.tsx master-apar-tab.tsx inspection-history-tab.tsx findings-tab.tsx asset-form-dialog.tsx asset-detail-sheet.tsx inspection-form.tsx report-form.tsx relocation-form.tsx finding-closure-dialog.tsx qr-label-dialog.tsx apar-public-client.tsx (+ README.md)
│       app/apar/[serialNumber]/page.tsx outside dashboard, ProtectedRoute /auth/login?from=
└── yield-management-system/
    ├── index.ts
    ├── data/period-map-config.ts
    ├── lib/consolidate-daily-weekly.ts 1661 lines
    └── ui/dashboard.tsx 1196 lines + help-guide.tsx
```

---

## Architecture

```mermaid
flowchart TB
    Route["app/(dashboard)/projects/[id]/page.tsx:41\ndispatcher 11 branches"] --> Barrel["features/*/index.ts\nsingle export *Dashboard"]
    Barrel --> Dash["features/*/ui/dashboard.tsx\nProjectDashboardHeader + Tabs + Card"]
    Dash --> Data["data/\nrealtime.ts for RTDB\n*-firestore.ts for Firestore\nfirestore-date-utils.ts"]
    Dash --> Model["model/\nschema.ts Zod\ntypes.ts as const"]
    Dash --> UIComp["ui/components/\n+ ui/lib/ + ui/hooks/"]
    Data --> FB["Firebase\nlib/firebase/config.ts db\nlib/firebase/rtdb.ts rtdb\nper-monthKey helpers"]
    UIComp --> Shared["Shared UI\ncomponents/ui/*\nlib/utils cn()\nhooks/use-shared-month"]
```

---

## Data vs Model vs UI

| Layer | IoT features `cooler-*` `energy-*` `mixer-*` `tray-watcher` | CRUD and Form features `quick-attendance` `technical-warehouse` `yield-*` `shift-report` `daily-report-form` | `production-flow` |
|-------|---------------------------------------------------------------|----------------------------------------------------------------------------------------------------------------|-------------------|
| `data/` | `realtime.ts` `onValue` + `history.ts` `onSnapshot` | `*-firestore.ts` with `subscribe*` `get*` `save*` via `collection` and `doc` | 18 subdirs `attendance` `bp-bs` `config/21` `oee` `pva` `rp-wafer` `lhp` `mpp` `eepe` `sic` `weekly` `item-mapping` `master` plus `shared/month-key-utils` |
| `model/` | none, types inline in `data/realtime.ts` | `model/schema.ts` Zod or `model/types.ts` unions | 27 preset files `preset-registry.ts` + `lhp-input-fg-extractor 1160` `mpp-preset 962` plus `xlsx-sheet-utils` |
| `lib/` `hooks/` | none or single `data/realtime.ts` helper | `lib/*` 1 to 2 files, hooks 0 to 2 | `ui/hooks/11` `use-master-lines/items/mesins/sic-board` `ui/lib/25` attendance/bp-bs/eepe/oee/pva |
| `ui/` | `dashboard.tsx` single file 423 to 2700 lines | `dashboard.tsx` + 2 to 7 `ui/*.tsx` | `dashboard.tsx` dispatcher + 8 component groups `attendance` `bp-bs` `oee` `pva` `sic` `weekly` `master-data` `item-database` + `daily-report/` embedded |

---

## Production Flow Deep Dive

`production-flow` owns `77 percent` of feature code. Split it mentally into three planes.

**Data plane** `data/75` - 18 subdirs:
- `config/21` table style and threshold persistence, `master/7` lines and items and mesins, `pva/4` `plan-vs-actual-builder 1115` `rp-wafer/2` `lhp/3` `eepe/6` `bp-bs/2` `oee/4` `downtime/1` `downtime-oven/2` `mpp/5` `mpp-tk-cluster-builder 459` `sic/2` `weekly/1` `item-mapping/2` `estimasi-bs/1` `shared/4` `aoa-compression` `sic-types`
- All Firestore with dual write `latest` + `YYYY-MM` per `monthKeyUtils`, `subscribe*MonthKeys` pattern, Storage not used here (that belongs to `production-daily-report-form`)

**Model plane** `model/33` - preset pipeline:
- `model/presets/preset-registry.ts` detects workbook shape, routes to `lhp-input-fg`, `rp-wafer`, `bp-rekap-bs`, `eepe-manual-b`, `oee-entry`, `mpp`, etc.
- `input/config.ts` 527 lines owns `UploadPolicy` `PivotSchema` `BundleSlot` markers (`TGL` `HARI` `ITEM` `GRAND`) used before presets

**UI plane** `ui/124` - `dashboard.tsx` dispatches 10 branches based on Firestore `hasLines` `hasItems` gates. Biggest tabs: `attendance-processing-tab 4606` `rencana-produksi-tab 3209` `plan-vs-actual-tab 3065` `oee-processing-tab 2932`. Helpers in `ui/lib/pva` `bp-bs` `eepe` `oee` and hooks `use-master-*`.

Deep docs live in `production-flow/docs/`:
- `WEEKLY.md` 23K, `eepe-comparison-periodic-vs-output.md` 15K, `PERFORMANCE-BEST-PRACTICE-AUDIT.md` 7.7K, `PVA-EXCEL-EXPORT-MIGRATION.md` 4.4K, `HIDE-ENTITY-ALGORITHM.md`
- `excel/OEE-ENTRY-README.md` 61-column Entry sheet spec
- `input/README.md` marker and policy config

When you change weekly or PVA logic, read those docs before you touch `data/pva/` or `ui/components/pva/`.

---

## Shared Conventions

- **Barrel:** Every `features/*/index.ts` exports a single dashboard. Only `tray-watcher/index.ts` adds `TrayWatcherGatewayDetail` and `TrayWatcherNodeDetail` for nested routes.
- **Shell:** Every `ui/dashboard.tsx` is `"use client"` and renders `ProjectDashboardHeader` from `components/dashboard/shared/project-dashboard-header.tsx:1` plus `Tabs` `Card` `Badge` `getAccentClasses(accentColor)` `getIconComponent(iconName)` `cn()` from `lib/utils.ts:1` plus `sonner toast`.
- **Month key:** All `production-flow` reads go through `features/production-flow/data/shared/month-key-utils.ts:1` plus `firestore-date-utils.ts` and `useSharedMonth` from `hooks/use-shared-month.ts:1` with `localStorage selected_month_<projectId>`.
- **AOA:** `aoa-compression.ts` compresses `CellAOA` for Firestore, `sic-types.ts` defines `SicBoard`.
- **No enum:** Every type uses `as const` unions. File names use `kebab-case`. Hooks use `use-*`. Imports use `@/` absolute.
- **Auth:** Features call `useAuth` from `lib/firebase/auth-context.tsx:1` only for data scoping, never for route guards. Guards live in `components/auth/protected-route.tsx:1`.
- **Excel:** `xlsx-js-style` read inside `model/presets/`, `exceljs` write for PVA freeze pane, client-side `consolidateDailyWeeklyFiles` in `yield-management-system/lib/consolidate-daily-weekly.ts:1`.
- **Error handling:** User feedback through `toast`, dev diagnostics through `console.error`, `captureException` only through `lib/monitoring.ts:1`.

---

## Firebase Inventory

| Feature | RTDB Path | Firestore Collections | Storage |
|---------|-----------|----------------------|---------|
| `cooler-monitor` | `projects/UPACoolerMonitor/...` via `data/realtime.ts:1` | `cooler-monitor-history` subcollection | none |
| `energy-monitoring` | `projects/UPAEnergyMonitoring/...` | `energy-monitoring-history` | none |
| `mixer-automation` | `projects/UPAMixerAutomation/devices/{deviceId}/status|command` | none | none |
| `tray-watcher` | `projects/UPATrayWatcher/gateways/{bridgeDevId}/devices/{deviceId}/status` 25 fields `data/realtime.ts:20` | `alarmHistory` `resetHistory` `crashLog` per node | none |
| `production-flow` | none | `projects/{id}/productionFlow*` `productionFlowItemMappingsByLine` `productionFlowItemMappingClusters` `daily-report/{monthKey}` per-monthKey, `config/*` table styles | none |
| `production-daily-report-form` | none | `production-daily-report-form/data/*` `draft` `reports` `config` | `projects/{id}/daily-report/{monthKey}/{dateKey}/photos|videos|thumbnails` 10 MB `firebase/storage.rules:21` |
| `input-laporan-teknik` | none | `projects/input-laporan-teknik/reports/{reportId}` (LKM, PM, and meter readings) + `logs/{logId}` | Supabase bucket `daily-reports`, report attachments |
| `quick-attendance` | none | 10 attendance data surfaces | none |
| `shift-report-builder` | none | `shiftReportBuilderConfig` `draft` | none |
| `technical-warehouse` | none | `technicalWarehouseInventory` `transactions` | none |
| `apar-management` | none | `projects/apar-management/assets/{WFPDN-CO-001}` `events/{eventId}` `findings/{findingId}` `areaConfigs/{area}` `serialMaximums/{category}` — 5-item checklist (`cylinder`..`nozzle`) derived `OK/N.OK`, transactions `runTransaction` inspection/report/relocation/closure, QR canonical `/apar/WFPDN-CO-001` (no photo in MVP) | none |
| `yield-management-system` | none | `yieldPeriodMapConfig` | none |

APAR Firestore paths use authenticated and role-aware rules from `firebase/firestore.rules:24`. Non-APAR Firestore catchalls and RTDB root rules remain open for development. Storage stays strict with `request.auth != null` and mime checks `firebase/storage.rules:21`. APAR adds no Storage paths and no `firebase/firestore.indexes.json` composites.

---

## Existing Docs Gap

- **Template:** `tray-watcher/README.md` 400 lines is the only feature README that covers structure, 3 exports, 8 supporting components, and 25 RTDB fields. Copy its depth when you document a new feature.
- **Full:** `apar-management/README.md` covers routes, 5 collections, 5 checklist items, transaction flows, QR canonical rule, scanner, no-photo constraint, manual QA matrix, and Index Findings (no composites required); see also `docs/superpowers/specs/2026-09-01-apar-management-design.md` Implementation Snapshot.
- **Partial:** `production-flow/input/README.md` covers markers and pivot, `production-flow/docs/` covers 5 deep topics, `production-flow/excel/OEE-ENTRY-README.md` covers Entry sheet, `quick-attendance/prd.md` covers PRD.
- **Zero docs:** `cooler-monitor` `energy-monitoring` `mixer-automation` `production-daily-report-form` `shift-report-builder` `technical-warehouse` `yield-management-system` have no README. Use this registry as their index until they get one.

---

## Add a New Feature

1. Create `features/<name>/index.ts` that exports `Dashboard` from `features/<name>/ui/dashboard.tsx`. Accept `ProjectDashboardHeader` props `projectId` `projectName` `projectDescription` `iconName` `accentColor`.
2. Add `features/<name>/data/` with `subscribe*` helpers that use `db` from `lib/firebase/config.ts:18` or `rtdb` from `lib/firebase/rtdb.ts:1`. Keep every helper typed and test with `npx tsc --noEmit`.
3. Add `features/<name>/ui/dashboard.tsx` as `"use client"`. Compose `Card` `Tabs` `Badge` primitives from `components/ui/`. Persist table styles to Firestore when you need saved filters.
4. Add `features/<name>/model/` when you handle Excel. Reuse `xlsx-sheet-utils` and add a preset to `features/production-flow/model/presets/preset-registry.ts:1` when the workbook overlaps production-flow.
5. Register in the dispatcher `app/(dashboard)/projects/[id]/page.tsx:41`. Import your dashboard, add a branch that matches `project.id`.
6. Document with the checklist in `features/AGENTS.md:1`.

---

## Verification

No JavaScript test script ships in this subtree. Node tests run with `pnpm exec tsx --test`; ad-hoc regression scripts live in `scripts/analyze/*.ts`.

After you change TypeScript in `features/`:

```bash
pnpm lint
npx tsc --noEmit
pnpm build   # when you touch shared UI or routes
```

Manual browser QA runs on `pnpm dev` port `3113`.

---

## Related Docs

- `app/README.md:1` route table and guards that host these features
- `firebase/README.md:1` collections, RTDB paths, Storage paths, indexes
- `scripts/README.md:1` migration and analyze scripts that seed or validate these collections
- `firmware/README.md:1` ESP32 V5 and V4 specs that feed `tray-watcher` and `cooler-monitor`
- `AGENTS.md:1` at root for verification order and pnpm-only rule

---

## Contact

Engineering (Project/RnD), PT Ultra Prima Abadi, Pandaan. For Firestore path changes, coordinate `data/` helpers with `firebase/firestore.indexes.json:2` and `firebase/firestore.rules:24` for APAR paths.
