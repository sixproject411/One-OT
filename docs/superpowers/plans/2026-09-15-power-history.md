# Power History Implementation Plan

> **For agentic workers:** Execute task-by-task with TDD. Run focused tests after each task, then full verification.

**Goal:** Add range-bounded 15-minute Power Monitoring history reads and a simple history table on device detail.

**Architecture:** Firestore stores deterministic interval documents under each device. A pure model/mapper layer validates history data, a range-bounded data helper reads it with `getDocs`, and `useDeviceHistory` exposes loading/error/data state to the Energy tab. Development fixtures seed 24 hours of deterministic readings without changing production firmware behavior.

**Tech Stack:** Next.js 16, React 19, TypeScript strict, Firebase 12 modular Firestore SDK, Zod, Node `tsx --test`, existing Shadcn UI.

## Global Constraints

- Use path `projects/power-monitoring/devices/{deviceId}/history/{intervalKey}`.
- Use deterministic document IDs `YYYYMMDD-HHmm` in UTC.
- Query only bounded ranges with `timestamp >= from` and `timestamp < to`, ordered ascending.
- Do not make browser responsible for automatic 15-minute persistence.
- Do not add dependencies, Firebase rules, or indexes unless verification proves need.
- Keep history failures local to Energy section; live overview must remain usable.
- Do not write production data from seed command without explicit opt-in.

### Task 1: History Model and Pure Helpers

**Files:**
- Create: `features/power-monitoring/model/history-types.ts`
- Create: `features/power-monitoring/lib/history.ts`
- Test: `features/power-monitoring/lib/history.test.ts`

- [ ] Write failing tests for interval key generation, required numeric fields, optional quality fields, malformed data rejection, and UTC day range.
- [ ] Run `pnpm exec tsx --test features/power-monitoring/lib/history.test.ts`; confirm missing-module failure.
- [ ] Implement `PowerHistoryReading`, `PowerHistoryDocument`, `getHistoryIntervalKey`, `normalizePowerHistory`, and `getUtcDayRange`.
- [ ] Run focused test; confirm pass.

### Task 2: Firestore History Data Layer

**Files:**
- Create: `features/power-monitoring/data/history-firestore.ts`
- Modify: `features/power-monitoring/lib/history.test.ts`

- [ ] Add tests for Firestore document mapping using plain fixture snapshots/helpers; keep Firebase network out of unit tests.
- [ ] Implement `getPowerDeviceHistory(deviceId, range)` with bounded `Timestamp` query and ascending `timestamp` order.
- [ ] Map document ID to `id`, normalize invalid fields, and return sorted valid readings.
- [ ] Add `getPowerHistoryCollection(deviceId)` and deterministic `createPowerHistoryDocumentId` helper for seed/delete reuse.
- [ ] Run focused tests.

### Task 3: History Hook

**Files:**
- Create: `features/power-monitoring/hooks/use-device-history.ts`

- [ ] Implement `useDeviceHistory(deviceId, range)` with `useEffect`, cancellation guard, loading state, local error state, and `reload` counter.
- [ ] Skip query when device ID or range is invalid.
- [ ] Run `pnpm lint` and `npx tsc --noEmit`.

### Task 4: Seed Fixtures and Command

**Files:**
- Create: `scripts/seed-power-history.ts`
- Create: `scripts/seed-power-history.test.ts`
- Modify: `package.json`

- [ ] Write failing tests for 24-hour, 15-minute fixture generation and dry-run option parsing.
- [ ] Implement deterministic fixtures for one device, default `UPA-PWR-001`, with `--device`, `--date`, `--hours`, and `--dry-run`.
- [ ] Use deterministic document IDs and Firestore `writeBatch` chunks below 500 writes.
- [ ] Require `--write` for remote writes; default command prints plan only.
- [ ] Add `seed:power-history` script.
- [ ] Run focused tests.

### Task 5: History Table UI

**Files:**
- Create: `features/power-monitoring/ui/history-table.tsx`
- Modify: `features/power-monitoring/ui/device-detail.tsx`

- [ ] Add Energy tab controls with Today default and Refresh button.
- [ ] Render loading, error, empty, and data states.
- [ ] Render bounded history columns: Timestamp, kW, kWh, Voltage, Current, PF, Hz.
- [ ] Use horizontal scrolling on narrow screens and tabular numeric values.
- [ ] Keep live device tabs functional when history query fails.
- [ ] Run lint, TypeScript, focused tests, and production build.

### Task 6: Verification

- [ ] Run all Power Monitoring tests and simulator tests.
- [ ] Run `pnpm lint`.
- [ ] Run `npx tsc --noEmit`.
- [ ] Run `pnpm build`.
- [ ] Run `git diff --check`.
- [ ] Manually test seed dry-run, seed write only against approved environment, detail Energy tab, empty history, and refresh.
