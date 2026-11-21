# Firebase OT-UPA-Insight

Firestore, Realtime Database, and Storage for live IoT and daily reports. The web app uses the Firebase JS SDK, the ESP32 Bridge writes RTDB, the portal reads gateway status.

---

## Files

| File | Purpose | Current Status |
|------|---------|---------------|
| `firestore.rules` | Firestore access rules | APAR and users hardened at `firestore.rules:24-88`; non-APAR paths remain open at `firestore.rules:90-118` |
| `database.rules.json` | RTDB rules | open dev `".read": true, ".write": true` at `database.rules.json:3-4` |
| `storage.rules` | Storage rules | strict authenticated access + 10 MB + image/video MIME checks `storage.rules:21-36` |
| `firestore.indexes.json` | Firestore indexes | 6 composite indexes + `fieldOverrides` at `firestore.indexes.json:2-118` |
| `firebase.json` | Rules to CLI mapping | `firestore` `database` `storage` mappings at `firebase.json:1-12` |

`firebase.json` links `firebase/firestore.rules`, `firebase/database.rules.json`, `firebase/storage.rules`. The `firebase deploy` CLI reads this file.

---

## Architecture

```mermaid
flowchart TB
    Web["Web Next.js\nlib/firebase/config.ts:6"] --> FS["Firestore\nusers, projects, production-flow"]
    Web --> RTDB["RTDB\ntray-watcher gateways\ncooler, energy"]
    Web --> ST["Storage\ndaily-report photos, videos, thumbnails"]
    Bridge["ESP32 Bridge\nFirebaseClient"] --> RTDB
    Bridge --> Hist["Firestore\nhistory subcollections"]
    FS --> IDX["Indexes\nfirestore.indexes.json"]
    Rules["firestore.rules\n+ database.rules.json\n+ storage.rules"] -.-> FS
    Rules -.-> RTDB
    Rules -.-> ST
```

The web app initializes once with `getApps() ? getApp() : initializeApp(firebaseConfig)` using 8 `NEXT_PUBLIC_FIREBASE_*` vars.

---

## Firestore Collections

The SDK writes directly from the browser. The repo has no Admin SDK.

### Root Collections

| Path | Written from | Description |
|------|--------------|-------------|
| `users/{uid}` | `lib/firebase/firestore.ts` `lib/firebase/users.ts` | Profile `uid, email, fullName, role, favoriteProjectIds` |
| `projects/{projectId}` | `lib/firebase/projects.ts` `lib/firebase/seed-projects.ts` | 4 seeds `energy-monitoring, mixer-automation, biscuit-counter, tray-watcher` |
| `positions/{id}` | `lib/firebase/positions.ts` | Positions and hierarchy |
| `position-options/meta` | `lib/firebase/positions.ts` | Single doc `departments, levels, orderMode` |
| `settings/ai-providers` | `lib/firebase/ai-settings.ts` | Single doc `providers {openai, google, anthropic, openrouter, groq}` |
| `ai-provider-models/{provider}` and `ai-provider-models/{provider}/models/{modelId}` | `lib/firebase/ai-provider-models.ts` | Provider metadata and model cache with 10 minute TTL |
| `projects/{projectId}/activity/{logId}` | `lib/firebase/activity.ts` | Activity log, query with `collectionGroup(activity)` |
| `projects/input-laporan-teknik/reports/{reportId}` | `features/input-laporan-teknik/data/reports-firestore.ts` | LKM and legacy technical reports, PM maintenance logs, gas/electricity/water meter readings; status history in `logs/{logId}` |

### Production Flow (per-monthKey)

Production-flow monthly helpers use `latest` plus `YYYY-MM` documents where applicable. Migrate with `pnpm migrate:production-flow-monthly`.

| Example Collection | Helper |
|-------------------|--------|
| `projects/{projectId}/productionFlowItemMappingsByLine/{doc}` | `features/production-flow/data/item-mapping/item-mapping-by-line-firestore.ts` |
| `projects/{projectId}/productionFlowItemMappingClusters/{doc}` | `features/production-flow/data/item-mapping/item-mapping-cluster-firestore.ts` |
| `projects/{projectId}/productionDailyReportReports/{dateKey}` | `features/production-daily-report-form/data/reports.ts` |
| `projects/{projectId}/productionFlowDailyReportReports/{dateKey}` | `features/production-flow/daily-report/data/reports.ts` |
| `projects/{projectId}/productionFlow*` other | `features/production-flow/data/*` 17 subdirs |

### Quick Attendance (9 collections)

`features/quick-attendance/data/*` uses `quickAttendanceAllocationTypes`, `quickAttendanceTeams`, `quickAttendanceShifts`, `quickAttendanceStatuses`, `quickAttendanceDailyHeaders`, `quickAttendanceDailyDetails`, `quickAttendanceEmployees`, `quickAttendanceEmployeeAssignments`, and `quickAttendanceProductionLines`.

---

## Realtime Database Paths

Live IoT uses `lib/firebase/rtdb.ts` `getDatabase(app)`. The ESP32 Bridge writes through `FirebaseClient`.

| Path | Writer | Web uses it for |
|------|--------|-----------------|
| `projects/UPATrayWatcher/gateways/{bridgeDevId}/status` | Bridge V5 | Gateway status on dashboard |
| `projects/UPATrayWatcher/gateways/{bridgeDevId}/devices/{deviceId}/status` | Bridge V5 | Live node status |
| `projects/UPATrayWatcher/gateways/{bridgeDevId}/devices/{deviceId}/control` | Web + Bridge | Node command, ACK, config |
| `projects/UPATrayWatcher/gateways/{bridgeDevId}/devices/{deviceId}/info` | Web | Node line and location |
| `projects/UPATrayWatcher/gateways/{bridgeDevId}/commands` | Web + Bridge | Bridge-level commands |
| `projects/UPACoolerMonitor/devices/{deviceId}/...` | `firmware/UPACoolerMonitor/UPACoolerMonitorV4/Bridge` | Cooler status, info, and control pulse |
| `projects/UPAEnergyMonitoring/devices/{deviceId}/...` | web legacy integration | Energy metrics; deprecated firmware is under `firmware/deprecated/UPAEnergyMonitoring/` |

The dashboard uses `subscribeCoolerMonitorDevices`, `subscribeEnergyMonitoringDevices`, and `subscribeTrayWatcherGateways` from feature `data/realtime.ts` modules.

`bridgeDevId` namespaces tray-watcher gateways. Cooler and energy paths use device IDs directly.

---

## Storage Paths

`firebase/storage.rules:21-37` controls daily report file access.

| Path | Access | Limit |
|------|--------|-------|
| `projects/{projectId}/daily-report/{monthKey}/{dateKey}/photos/{fileName}` | authenticated read/delete/write image | 10 MB `storage.rules:21-25` |
| `projects/{projectId}/daily-report/{monthKey}/{dateKey}/videos/{fileName}` | authenticated read/delete/write video | 10 MB `storage.rules:27-31` |
| `projects/{projectId}/daily-report/{monthKey}/{dateKey}/thumbnails/{fileName}` | authenticated read/delete/write image | 10 MB `storage.rules:33-37` |
| `/{allPaths=**}` | deny read, write, delete | `if false` `storage.rules:39` must be last |

Validation uses `request.auth != null`, `request.resource.size`, `request.resource.contentType.matches()`. 10 MB equals `10 * 1024 * 1024`.

---

## Indexes

`firebase/firestore.indexes.json:2` stores 6 composite indexes. Without an index, queries fail with `FAILED_PRECONDITION` and a link to create the index.

| # | CollectionGroup | Fields | Used by |
|---|-----------------|--------|---------|
| 1 | `activity` COLLECTION_GROUP SPARSE_ALL | `userId ASC, createdAt DESC` | `collectionGroup(db, "activity")` with `where userId` `orderBy createdAt` `lib/firebase/activity.ts` |
| 2 | `crashLog` COLLECTION | `deviceId ASC, eventAt DESC` | `getCrashLogPage` `features/tray-watcher/data/crash-log.ts` |
| 3 | `positions` COLLECTION | `active ASC, order ASC` | `query(collection(db, "positions"), orderBy)` `lib/firebase/positions.ts` |
| 4 | `productionFlowItemMappingsByLine` | `monthKey ASC, createdAt ASC` | `item-mapping-by-line-firestore.ts` |
| 5 | `productionFlowMppItemMappings` | `monthKey ASC, createdAt ASC` | `mpp` mapping |
| 6 | `resetHistory` | `deviceId ASC, eventAt DESC` | `getResetHistoryPage` `features/tray-watcher/data/history.ts` |

`fieldOverrides` for `activity.createdAt` adds `arrayConfig CONTAINS` + `COLLECTION_GROUP DESC` so `collectionGroup` queries work.

Add a new index when you create a `where` + `orderBy` query. Copy the error link from the console, or add manually to this file then run `pnpm deploy:firebase`.

---

## Current Security Rules

| Service | File | Current Content | Fit for |
|---------|------|-----------------|---------|
| Firestore | `firestore.rules:24-88` | Authenticated APAR rules plus owner/admin user rules | APAR/users protected |
| Firestore | `firestore.rules:90-118` | Open `allow read, write: if true` for remaining paths | dev only, not production-safe |
| RTDB | `database.rules.json:3-4` | `{ "rules": { ".read": true, ".write": true } }` | dev only, open |
| Storage | `storage.rules:21-36` | Authenticated daily-report photos/videos/thumbnails with 10 MB and MIME checks | strict for listed paths |

APAR and user rules require auth; remaining Firestore and all RTDB paths are open. Do not use current non-APAR rules in production. Anyone who knows affected project/path IDs can read and write open data.

Rules hardening notes:

- Keep `rules_version = '2';` on first line; recursive activity wildcard is used at `firestore.rules:108`.
- Harden remaining open Firestore matches (`firestore.rules:90-118`) with feature-specific auth and role checks before production.
- RTDB should use `".read": "auth != null"` per path, not root `".read": true`; current root remains open at `database.rules.json:3-4`.

The hardening plan lives in `docs/superpowers/plans/2026-08-25-rtdb-rules.md`: deny root, grant `auth != null` per `projects/UPATrayWatcher`, `UPACoolerMonitor`, `UPAEnergyMonitoring` paths.

---

## Deploy

| Command | Scope |
|---------|-------|
| `pnpm deploy:firebase` | deploy firestore + database + storage `firebase.json` |
| `pnpm deploy:firebase:rules` | deploy rules only |
| `pnpm deploy:firebase:dry` | dry run, check without writing |

The CLI uses project `ot-upa-insight` `package.json:13`:

```bash
firebase deploy --only firestore,database,storage --project ot-upa-insight --dry-run
```

Or manually:

```bash
firebase deploy --only firestore:rules --project ot-upa-insight
firebase deploy --only database --project ot-upa-insight
firebase deploy --only storage --project ot-upa-insight
```

Rule updates take 1 minute for new queries, 10 minutes for active listeners.

---

## Testing Rules

- Firestore Rules Playground: Firebase console, Firestore, Rules, Playground. Select unauthenticated, authenticated anonymous, or specific uid, set path `users/abc123`, run.
- Emulator: `firebase emulators:start --only firestore,database` when you have local emulators.
- Storage test: try to upload a file larger than 10 MB or with a wrong `contentType`. Storage rules should return `PERMISSION_DENIED`.

---

## Safe Changes

- Add a new collection: create `lib/firebase/<name>.ts` with `collection(db, ...)`, add an index when your query uses `orderBy` + `where`, do not make `firestore.rules` more open.
- Change Storage limit: edit `isUnderDailyReportLimit()` `storage.rules:9`, update validation in `features/production-daily-report-form/model/schema.ts` (20 photos, 5 videos).
- Change RTDB path: edit `database.rules.json` together with `UPATrayWatcherV5Bridge/Firebase.ino` and `lib/firebase/rtdb.ts` so paths stay in sync.

Do not edit `firebase/firestore.indexes.json` manually without checking `git diff` from the auto-create link in the console.

---

## License

Internal. PT Ultra Prima Abadi. Do not share rules outside the repo without review.
