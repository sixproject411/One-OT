# Power Monitoring Milestone 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build live Power Monitoring dashboard with device autodiscovery, admin configuration, and capability-aware detail view.

**Architecture:** RTDB owns latest device payloads at `projects/power-monitoring/devices/{deviceId}`. Firestore owns durable device config at `projects/power-monitoring/devices/{deviceId}`. Client subscribes once to each source, normalizes unsafe RTDB payloads, then merges both device sets by immutable `deviceId`.

**Tech Stack:** Next.js App Router, React 19, TypeScript strict, Firebase RTDB/Firestore client SDK, Zod, react-hook-form, Shadcn UI, Lucide.

## Global Constraints

- Keep legacy `features/energy-monitoring` unchanged.
- No Firebase rules, deployment, migration, firmware, history write, export, or delete workflow in this milestone.
- Use `DEFAULT_TARIFF_RP_PER_KWH = 1114.74` as display-only temporary tariff.
- Device online when `Date.now() - lastSeenAt <= 60_000`.
- Live display must tolerate missing/invalid fields; never render `NaN`.
- New feature barrel exports dashboard and device detail only.
- Dashboard follows `ProjectDashboardHeader` + Tabs + Card contract.

---

### Task 1: Model and Pure Functions

**Files:**
- Create: `features/power-monitoring/model/types.ts`
- Create: `features/power-monitoring/model/constants.ts`
- Create: `features/power-monitoring/model/schema.ts`
- Create: `features/power-monitoring/lib/reading-normalizer.ts`
- Create: `features/power-monitoring/lib/device-status.ts`
- Create: `features/power-monitoring/lib/merge-devices.ts`
- Test: `features/power-monitoring/lib/power-monitoring.test.ts`

- [ ] Write failing tests for invalid telemetry, online boundary, and RTDB/Firestore device union.
- [ ] Run `pnpm exec tsx --test features/power-monitoring/lib/power-monitoring.test.ts`; confirm missing-module failure.
- [ ] Implement `normalizePowerReading`, `getPowerDeviceStatus`, and `mergePowerDevices` with no Firebase dependency.
- [ ] Re-run test; expect all cases pass.

### Task 2: Data Sources and Hook

**Files:**
- Create: `features/power-monitoring/data/realtime.ts`
- Create: `features/power-monitoring/data/devices-firestore.ts`
- Create: `features/power-monitoring/hooks/use-power-devices.ts`

- [ ] Subscribe `onValue` to RTDB device root and return Firebase unsubscribe.
- [ ] Subscribe Firestore config collection with `onSnapshot`; upsert config with `serverTimestamp()`.
- [ ] Merge source state in hook; expose `{ devices, loading, error }`; clean both subscriptions in effect cleanup.

### Task 3: Dashboard and Admin Configuration

**Files:**
- Create: `features/power-monitoring/ui/dashboard.tsx`
- Create: `features/power-monitoring/ui/device-card.tsx`
- Create: `features/power-monitoring/ui/device-config-dialog.tsx`
- Create: `features/power-monitoring/index.ts`

- [ ] Render header, compact KPI cards, device grid, empty/error states, and history-unavailable card.
- [ ] Gate config action/dialog with `useRole().isAdmin`; validate config using Zod + react-hook-form.
- [ ] Link devices to `/projects/power-monitoring/device/{deviceId}`; use `tabular-nums`, `aria-live`, keyboard-visible controls, `active:scale-[.97]`.

### Task 4: Detail Route and Registration

**Files:**
- Create: `app/(dashboard)/projects/[id]/device/[deviceId]/page.tsx`
- Create: `app/(dashboard)/projects/[id]/device/[deviceId]/loading.tsx`
- Create: `app/(dashboard)/projects/[id]/device/[deviceId]/error.tsx`
- Create: `features/power-monitoring/ui/device-detail.tsx`
- Modify: `app/(dashboard)/projects/[id]/page.tsx`
- Modify: `components/dashboard/index.ts`
- Modify: `components/ui/page-loading.tsx`
- Modify: `features/README.md`
- Modify: `app/README.md`

- [ ] Add guarded dispatcher branch and dashboard barrel export.
- [ ] Reject nested detail IDs except `power-monitoring`; wrap content with `ProjectAccessRoute`.
- [ ] Add Overview, Live Data, Electrical, Power Quality, and Configuration tabs; hide unavailable metrics by capability.
- [ ] Add loading/error boundaries and route/docs index entries.

### Task 5: Verification

**Files:** all above.

- [ ] Run `pnpm exec tsx --test features/power-monitoring/lib/power-monitoring.test.ts`.
- [ ] Run `pnpm lint`.
- [ ] Run `npx tsc --noEmit`.
- [ ] Run `pnpm build`.
- [ ] QA unauthenticated nested route redirect, dashboard route build inclusion, and fresh device empty state in `pnpm dev`.
