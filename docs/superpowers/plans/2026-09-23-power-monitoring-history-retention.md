# Power Monitoring History Retention Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** Add permanent raw daily Power Monitor snapshots at 06:00 Asia/Jakarta, remove temporary 15-minute history at daily rollover, and expose retained history in the web UI.

**Architecture:** Firmware keeps existing 15-minute writes and adds a separate deterministic daily write under `dailyHistory/{YYYYMMDD}`. A Firebase Functions v2 scheduled job deletes only old `history` documents. Web reads daily history for retained month reporting and keeps 15-minute history for current-day detail.

**Tech Stack:** Arduino-ESP32 3.3.4, FirebaseClient firmware SDK, Firebase JavaScript SDK 12.8.0, Firebase Functions v2, Firebase Admin SDK, TypeScript strict, Next.js 16 App Router, React 19, pnpm.

**Spec:** `docs/superpowers/specs/2026-09-23-power-monitoring-history-retention-design.md`

## Global Constraints

- Store daily readings raw; do not average, aggregate, or transform them in firmware before storage.
- Use Asia/Jakarta for factory date and 06:00 scheduling; preserve UTC timestamps in stored documents.
- Keep temporary history at `projects/power-monitoring/devices/{deviceId}/history/{intervalKey}`.
- Store permanent daily history at `projects/power-monitoring/devices/{deviceId}/dailyHistory/{YYYYMMDD}`.
- Daily writes must be idempotent; Firestore `409` means daily record already exists and is success.
- Daily upload must not block PM reading, OTA, diagnostics, latest writes, or 15-minute history.
- Scheduled cleanup must delete only old 15-minute history, never daily history or diagnostics.
- Do not deploy Firebase Functions, Firestore rules, or other Firebase services.
- Do not change firmware/libraries or unrelated PM, OTA, reset, or crash behavior.
- Use pnpm. Keep changes on current branch because user declined isolated worktree.

## Review Focus

- Device boots at 08:00 with no daily document: upload first valid raw reading once; test in Task 1.
- Device reconnects repeatedly after daily upload: deterministic date ID and 409 handling prevent duplicates; test in Task 1.
- Device clock is before 06:00: no daily write; test factory-time gate in Task 1.
- Cleanup runs twice or after partial deletion: only prior-date `history` documents are targeted; test in Task 2.
- Temporary 15-minute history disappears from month queries: dashboard month reporting uses retained daily history; test mapping/query behavior in Task 3.

---

### Task 1: Firmware daily raw history

**Files:**
- Modify: `firmware/UPAPowerMonitoring/UPAPowerMonitorV1/FirestoreHistory.ino`
- Modify: `firmware/UPAPowerMonitoring/UPAPowerMonitorV1/NetworkFirebase.ino`
- Modify: `firmware/UPAPowerMonitoring/UPAPowerMonitorV1/UPAPowerMonitorV1.ino`
- Create: `firmware/UPAPowerMonitoring/UPAPowerMonitorV1/HistoryPolicy.h`
- Create: `firmware/UPAPowerMonitoring/tests/history_policy_test.cpp`

**Interfaces:**
- Produces `servicePowerDailyHistory()` and calls it from the existing Firebase task loop without blocking `servicePowerHistory()`.
- Produces deterministic daily path `projects/power-monitoring/devices/{DEVICE_ID}/dailyHistory/{YYYYMMDD}`.
- Extends 15-minute documents with `factoryDate` in `YYYY-MM-DD` Asia/Jakarta format.
- `HistoryPolicy.h` exposes pure host-testable helpers `isDailyHistoryDue(int hour, int minute)`, `formatFactoryDate(year, month, day, output, outputSize)`, and `formatDailyDocumentId(year, month, day, output, outputSize)`.

- [ ] **Step 1: Write failing tests** in `firmware/UPAPowerMonitoring/tests/history_policy_test.cpp` for factory-date formatting, the 06:00 gate, late-start eligibility, and deterministic daily document IDs. Compile with `g++ -std=c++17 -I firmware/UPAPowerMonitoring/UPAPowerMonitorV1 firmware/UPAPowerMonitoring/tests/history_policy_test.cpp -o /tmp/upa-history-policy-test`.
- [ ] **Step 2: Run focused tests and verify failure** because daily policy helpers/behavior do not exist.
- [ ] **Step 3: Implement minimal firmware behavior**:
  - Configure local timezone as WIB/Asia-Jakarta after NTP setup without changing UTC timestamp formatting.
  - Build `factoryDate` from local time and add it to 15-minute documents.
  - Add separate daily pending/in-flight/retry/backoff state.
  - Gate daily writes until local time is at least 06:00 and a valid PM reading exists.
  - Use `YYYYMMDD` document ID and create-document semantics; treat 409 as success.
  - Store the exact current PM reading fields without averaging or aggregation.
  - Retry on reconnect and later startup when today’s record is absent.
  - Keep existing 15-minute, diagnostics, OTA, latest, and PM polling order/behavior intact.
- [ ] **Step 4: Run focused tests and verify pass.** Run the `g++` command above and execute `/tmp/upa-history-policy-test`; also run any existing firmware host diagnostics test.
- [ ] **Step 5: Review firmware diff** for local-time/UTC separation, callback state cleanup, retry backoff, and no blocking loop.
- [ ] **Step 6: Commit** with `feat: add daily power history snapshots`.

### Task 2: Scheduled server cleanup

**Files:**
- Create: `functions/package.json`
- Create: `functions/tsconfig.json`
- Create: `functions/src/index.ts`
- Create: `functions/src/power-history-cleanup.ts`
- Create: `functions/src/power-history-cleanup.test.ts`
- Modify: `firebase.json`
- Modify: `pnpm-workspace.yaml`
- Modify: root `package.json` only for focused Functions build/test scripts if required

**Interfaces:**
- Produces scheduled export `cleanupPowerHistory` from `functions/src/index.ts`.
- Produces pure helper `isExpiredPowerHistory(factoryDate: unknown, currentFactoryDate: string): boolean` for tests.
- Produces pure helper `isPowerHistoryDocumentPath(path: string): boolean` for path-scope tests.
- Cleanup operates only under `projects/power-monitoring/devices/{deviceId}/history` and never `dailyHistory`.

- [ ] **Step 1: Write failing unit tests** in `functions/src/power-history-cleanup.test.ts` for prior-date deletion, current-date preservation, malformed/missing date preservation, and path filtering that excludes `dailyHistory`, `resetHistory`, and `crashLog`.
- [ ] **Step 2: Run Functions unit tests and verify failure** because cleanup helper and package are absent.
- [ ] **Step 3: Add Functions package** with `firebase-functions` v2, `firebase-admin`, TypeScript build, and pnpm test/build scripts. Add Firebase Functions source mapping in `firebase.json`; do not add deployment execution.
- [ ] **Step 4: Implement cleanup**:
  - Export `onSchedule` with cron `0 0 * * *` and `timeZone: "Asia/Jakarta"`.
  - Initialize Admin SDK once.
  - Enumerate Power Monitoring device documents, query each nested `history` collection by `factoryDate < currentFactoryDate`, and delete in bounded batches.
  - Keep reruns idempotent and throw on failed batch/delete operations so scheduler retry can run.
  - Never use web/client Firebase SDK or delete broad collection groups without verifying the Power Monitoring path.
- [ ] **Step 5: Run Functions tests and build**; verify pass without deploying.
- [ ] **Step 6: Commit** with `feat: add scheduled power history cleanup`.

### Task 3: Daily history web data and UI

**Files:**
- Modify: `features/power-monitoring/model/history-types.ts`
- Create: `features/power-monitoring/data/daily-history-firestore.ts`
- Modify: `features/power-monitoring/lib/history.ts`
- Create: `features/power-monitoring/hooks/use-daily-history.ts`
- Create: `features/power-monitoring/ui/daily-history-tab.tsx`
- Modify: `features/power-monitoring/ui/device-detail.tsx`
- Modify: `features/power-monitoring/hooks/use-overview-history.ts`
- Modify: `features/power-monitoring/ui/dashboard.tsx`
- Create: `features/power-monitoring/lib/daily-history.test.ts`

**Interfaces:**
- Daily query reads `projects/power-monitoring/devices/{deviceId}/dailyHistory` ordered by `timestamp` or `factoryDate` descending/ascending as required by existing chart/table components.
- Daily records normalize the same raw PM fields as `PowerHistoryReading`.
- Current-day 15-minute charts remain unchanged; retained month reporting uses daily history.
- `useDailyHistory(deviceId, range)` returns `{ readings, loading, error, reload }` using the same shape as `useDeviceHistory`.

- [ ] **Step 1: Write failing tests** in `features/power-monitoring/lib/daily-history.test.ts` for valid raw daily mapping, malformed field filtering, factory-month range filtering, and empty daily history.
- [ ] **Step 2: Run focused tests and verify failure.**
- [ ] **Step 3: Implement typed daily Firestore helper and normalization** using existing `db`, project/device path conventions, and safe primitive checks.
- [ ] **Step 4: Add read-only Daily History tab** with existing UI patterns. Show raw timestamp and PM fields; do not present daily values as averages or calculated aggregates.
- [ ] **Step 5: Update dashboard month data source** so month history/KPI does not depend on deleted 15-minute documents. Keep today’s detail on temporary history. Preserve existing cumulative-energy semantics when calculating month consumption from retained daily snapshots.
- [ ] **Step 6: Run focused UI tests, affected ESLint, and web typecheck.**
- [ ] **Step 7: Commit** with `feat: show retained daily power history`.

### Task 4: Device deletion and integrated verification

**Files:**
- Modify: `features/power-monitoring/data/devices-firestore.ts`
- Create: `features/power-monitoring/lib/device-history-paths.ts`
- Create: `features/power-monitoring/lib/device-history-paths.test.ts`
- No Firebase deployment files beyond Task 2 configuration

**Interfaces:**
- `deletePowerDevice(deviceId)` deletes both nested `history` and `dailyHistory` before deleting device config and RTDB data.
- Return value remains backward-compatible unless an existing caller needs the daily deletion count.
- `getPowerDeviceHistorySubcollections(deviceId)` returns exact nested paths for `history` and `dailyHistory`.

- [ ] **Step 1: Write failing path test** in `features/power-monitoring/lib/device-history-paths.test.ts` proving both nested collection paths are returned.
- [ ] **Step 2: Run focused test and verify failure.**
- [ ] **Step 3: Implement `getPowerDeviceHistorySubcollections()` and use existing client batch helper for both paths only during explicit admin device deletion.** Do not reuse it in scheduled server cleanup.
- [ ] **Step 4: Run focused test and affected lint/typecheck.**
- [ ] **Step 5: Inspect Firestore indexes** for daily query requirements; add an index only if query shape requires one. Do not deploy.
- [ ] **Step 6: Run integration verification:** `pnpm lint`, `pnpm typecheck`, `pnpm typecheck:all`, `pnpm build`, Functions build/test, focused tests, and `git diff --check`.
- [ ] **Step 7: Review complete diff and report Arduino IDE compile/upload as manual verification still required.**
- [ ] **Step 8: Commit** with `fix: remove daily power history with device`.

## Deployment checklist

Do not run deployment commands automatically. After code review and user approval, deploy Functions separately, then compile/upload firmware in Arduino IDE, verify one daily document after 06:00, verify duplicate retry produces one document, and verify cleanup against a controlled test document before production use.
