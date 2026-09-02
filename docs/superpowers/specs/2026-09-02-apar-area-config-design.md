# APAR Area Configuration UI Design

**Status:** Approved — ready for plan and implementation. Fixes `Active area configuration not found` by exposing interval management.

**Feature ID:** `apar-management` area config tab (tab ke-5)

**Purpose:** Let any authenticated user view and edit per-area inspection interval and active flag. Interval change affects only future inspections/relocations (future-only B), not retroactive bulk recalc.

## Scope

MVP ships 5 controlled areas `Produksi/QC/Teknik/PPIC/Logistik` with `intervalDays 30` default. No UI existed — data layer `area-config-firestore.ts:34 ensureDefault` existed but never called, causing inspection to throw `Active area configuration not found` when `areaConfigs/{area}` missing.

In scope:
- Visible tab `Konfigurasi` in `AparManagementDashboard` (5th tab).
- Subscribe + auto-seed 5 configs if empty, fix missing error.
- Per-area edit: `intervalDays 1-365`, `active` switch, `notes` optional, `effectiveFrom` updated on save.
- Future-only semantics: `nextDueAt` only recomputed on next inspection/relocation using new interval; existing `nextDueAt` unchanged.
- All authenticated users allowed (choice A).

Out of scope:
- Bulk recalc existing `nextDueAt` (deferred preview C), photos/Storage, `firebase.rules/indexes` deploy, `html5-qrcode`, PWA, notifications, import.

## Users And Access

All authenticated users (`useAuth` user exists) may view and save. No `isAdmin` gate. Unauthenticated still blocked by `ProtectedRoute` at dashboard level. Audit via `actor` stored in transaction `updatedBy`.

## Data Model

Firestore single project doc:
```
projects/apar-management/
  areaConfigs/{area}  // area enum key
```

Fields `AparAreaConfig` `types.ts:110`:
- `area: AparArea` enum 5
- `intervalDays: number` 1-365
- `active: boolean`
- `effectiveFrom: Timestamp`
- `notes: string` max 1000
- `createdAt/updatedAt: Timestamp`

Validation `schema.ts:76 areaConfigSchema` — `z.enum(APAR_AREAS)`, `intervalDays int positive 1-365`, `active boolean`, `notes max 1000`. File adds transaction helper `updateAparAreaConfig` using `runTransaction` read + update `intervalDays/active/notes/effectiveFrom Timestamp.now()/updatedAt`.

Existing helpers reused: `areaConfigRef`, `subscribeAparAreaConfigs` `orderBy area limit 300`, `ensureDefaultAparAreaConfigs` for seed, `APAR_AREAS`, `APAR_DEFAULT_INTERVAL_DAYS 30`.

## Routes And Architecture

No new route. Extend existing dashboard:

```
features/apar-management/ui/dashboard.tsx:37
  Tabs 5 triggers: Overview | Master APAR | Riwayat | Temuan | Konfigurasi
  TabsContent config -> AreaConfigTab

features/apar-management/ui/area-config-tab.tsx (new)
  props {projectId, actor}
  subscribeAparAreaConfigs -> configs[]
  ensureDefault if loading done && empty
  per-row Form RHF

features/apar-management/data/area-config-firestore.ts (modify)
  add updateAparAreaConfig
```

Dispatcher unchanged, auth guard unchanged.

## Interface Design

Shell keeps existing neutral Shadcn + rose APAR identity, emerald/amber/red compliance, mono IDs.

Table header `Konfigurasi Area — Atur interval inspeksi per area. Perubahan hanya untuk inspeksi berikutnya.`

- Desktop: `Card overflow-hidden` `Table` `hidden md:block overflow-x-auto` 5 rows, columns `Area | Interval hari | Aktif | Terhitung sejak | Aksi`.
  - `Area` mono `Produksi` etc.
  - `Interval` `Input type=number min 1 max 365 min-h-11 w-24` + suffix `hari`.
  - `Aktif` `Switch` `extend-touch-target` 44px.
  - `Terhitung sejak` `id-ID date medium` from `effectiveFrom`.
  - `Simpan` `Button min-h-11` per row, `disabled` if `!dirty || isSubmitting`.

- Mobile: `md:hidden` cards per area `rounded-lg border p-4` `flex justify-between` interval+switch, `Simpan` full width.

- States: loading `Skeleton` 5 rows `h-11`, error `Gagal memuat konfigurasi` + `Coba lagi` retry, success `sonner toast Konfigurasi Produksi diperbarui`, `console.error` diagnostics.

- Touch: all `Input/Switch/Button` `min-h-11` 44px, `extend-touch-target after:-inset-3` for Switch/Checkbox, `motion-reduce` respected.

## Validation And Atomicity

- Zod `areaConfigSchema` per row; `intervalDays` coerced to number, reject `0/366/NaN/empty`.
- `runTransaction` reads `areaConfigRef`, throws `Konfigurasi area tidak ditemukan` if missing (translated), checks `active` boolean, then `update {intervalDays, active, notes, effectiveFrom: Timestamp.now(), updatedAt: serverTimestamp(), updatedBy: actor.uid}`.
- Inspection `submitAparInspection` and `relocateApar` already use `assertActiveConfig` reading submitted `values.area` — after config edit, next inspection picks new `config.intervalDays` via `getNextDueAt`.

Future-only B: existing assets `nextDueAt` not bulk-updated. Preview client-side computed but not persisted: header hint `Berlaku untuk inspeksi berikutnya (N aset akan pakai interval baru)`.

## Query And Security

No new index. Single `orderBy area` already exists. No `firebase.rules/indexes` edit, no Storage, no new deps, no route. Stays `allow true` open-dev, hardening deferred per `firebase/AGENTS.md`.

## Verification

```bash
pnpm lint
npx tsc --noEmit
pnpm build
pnpm tsx --test features/apar-management/model/apar-rules.test.ts features/apar-management/model/overview.test.ts features/apar-management/ui/apar-public-route.test.ts
```

Manual 320px/375px:
- Create `apar-management` project, open `Konfigurasi` tab empty -> auto-seed 5 rows 30 hari.
- Edit `Produksi 30→14` Simpan -> toast sukses, `Terhitung sejak` now, inspect `APAR-001` Produksi -> `nextDueAt` 14 hari ke depan.
- Set `QC active false` -> inspeksi QC block `tidak aktif`, relokasi ke QC block.
- Mobile 320 no horizontal scroll, all controls 44px, tabs wrap 2 baris.

## Research Basis

Repo: `data/area-config-firestore.ts`, `events-firestore.ts:82 assertActiveConfig`, `constants.ts APAR_AREAS`, `schema.ts:76`, `dashboard.tsx`.

Context7: Shadcn `Dialog/Form/Select/Switch` RHF binding `field.value/onCheckedChange`, `Table` `overflow-x-auto`, `Switch` `touch-manipulation`.

Exa: facility fire code interval auto-generate from `lastCompletion + interval` (OxMaint/Bentley), alert 14/7 days, closed-loop corrective, not bulk retroactive.

## Delivery Order

1. Area config tab + update helper + auto-seed.
2. Future: preview impacted count + bulk recalc button (C), hardening rules.

