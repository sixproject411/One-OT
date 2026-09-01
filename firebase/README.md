# Firebase OT-UPA-Insight

Firestore, Realtime Database, and Storage for live IoT and daily reports. The web app uses the Firebase JS SDK, the ESP32 Bridge writes RTDB, the portal reads gateway status.

---

## Files

| File | Purpose | Current Status |
|------|---------|---------------|
| `firestore.rules` | Firestore access rules | open dev `allow read, write: if true` `firestore.rules:6` |
| `database.rules.json` | RTDB rules | open dev `".read": true, ".write": true` `database.rules.json:2` |
| `storage.rules` | Storage rules | strict `isAuthenticated()` + 10 MB + `image/.*` `video/.*` `storage.rules:21` |
| `firestore.indexes.json` | Firestore indexes | 6 composite indexes + `fieldOverrides` `firestore.indexes.json:2` |
| `firebase.json` | Rules to CLI mapping | `firestore` `database` `storage` `firebase.json:5` |

`firebase.json` links `firebase/firestore.rules`, `firebase/database.rules.json`, `firebase/storage.rules`. The `firebase deploy` CLI reads this file.

---

## Architecture

```mermaid
flowchart TB
    Web["Web Next.js\nlib/firebase/config.ts:6"] --> FS["Firestore\nusers, projects, production-flow"]
    Web --> RTDB["RTDB\ntray-watcher gateways\ncooler, energy"]
    Web --> ST["Storage\ndaily-report photos"]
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
| `ai-provider-models/{provider}` | `lib/firebase/ai-provider-models.ts` | Model list cache with 10 minute TTL |
| `projects/{projectId}/activity/{logId}` | `lib/firebase/activity.ts` | Activity log, query with `collectionGroup(activity)` |

### Production Flow (per-monthKey)

All production-flow collections use dual write `latest` + `YYYY-MM`. Migrate with `pnpm migrate:production-flow-monthly`.

| Example Collection | Helper |
|-------------------|--------|
| `projects/{projectId}/productionFlowItemMappingsByLine/{doc}` | `features/production-flow/data/item-mapping/item-mapping-by-line-firestore.ts` |
| `projects/{projectId}/productionFlowItemMappingClusters/{doc}` | `features/production-flow/data/item-mapping/item-mapping-cluster-firestore.ts` |
| `projects/{projectId}/daily-report/{monthKey}/{dateKey}` | `features/production-daily-report-form/data/reports.ts` |
| `projects/{projectId}/productionFlow*` other | `features/production-flow/data/*` 17 subdirs |

### Quick Attendance (8 collections)

`features/quick-attendance/data/*` uses collections `allocation-type, attendance-team, shift, status, daily-attendance-header, detail, employee, assignment, production-line`.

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
| `projects/UPACoolerMonitor/...` | Bridge V4 | Cooler status and power pulse |
| `projects/UPAEnergyMonitoring/...` | legacy | Energy metrics (deprecated but path remains) |

The dashboard subscribes through `subscribeCoolerMonitorDevices`, `subscribeEnergyMonitoringDevices`, `subscribeTrayWatcher` helpers in `features/*/data/realtime.ts`.

`bridgeDevId` namespaces gateways. Multiple Bridges run together when each has a different ID.

---

## Storage Paths

`firebase/storage.rules:21` controls daily report file access.

| Path | Access | Limit |
|------|--------|-------|
| `projects/{projectId}/daily-report/{monthKey}/{dateKey}/photos/{fileName}` | `isAuthenticated()` read, delete, write image | 10 MB `isUnderDailyReportLimit()` `storage.rules:9` |
| `projects/{projectId}/daily-report/{monthKey}/{dateKey}/videos/{fileName}` | `isAuthenticated()` read, delete, write video | 10 MB `storage.rules:17` |
| `projects/{projectId}/daily-report/{monthKey}/{dateKey}/thumbnails/{fileName}` | `isAuthenticated()` read, delete, write image | 10 MB `storage.rules:33` |
| `/{allPaths=**}` | deny read, write, delete | `if false` `storage.rules:39` must be last |

Validation uses `request.auth != null`, `request.resource.size`, `request.resource.contentType.matches()`. 10 MB equals `10 * 1024 * 1024`.

---

## Indexes

`firebase/firestore.indexes.json:2` stores 6 composite indexes. Without an index, queries fail with `FAILED_PRECONDITION` and a link to create the index.

| # | CollectionGroup | Fields | Used by |
|---|-----------------|--------|---------|
| 1 | `activity` COLLECTION_GROUP SPARSE_ALL | `userId ASC, createdAt DESC` | `collectionGroup(db, "activity")` with `where userId` `orderBy createdAt` `lib/firebase/activity.ts` |
| 2 | `crashLog` COLLECTION | `deviceId ASC, eventAt DESC` | `subscribeCrashLog` `features/tray-watcher/data/crash-log.ts` |
| 3 | `positions` COLLECTION | `active ASC, order ASC` | `query(collection(db, "positions"), orderBy)` `lib/firebase/positions.ts` |
| 4 | `productionFlowItemMappingsByLine` | `monthKey ASC, createdAt ASC` | `item-mapping-by-line-firestore.ts` |
| 5 | `productionFlowMppItemMappings` | `monthKey ASC, createdAt ASC` | `mpp` mapping |
| 6 | `resetHistory` | `deviceId ASC, eventAt DESC` | `resetHistory` `features/tray-watcher/data/history.ts` |

`fieldOverrides` for `activity.createdAt` adds `arrayConfig CONTAINS` + `COLLECTION_GROUP DESC` so `collectionGroup` queries work.

Add a new index when you create a `where` + `orderBy` query. Copy the error link from the console, or add manually to this file then run `pnpm deploy:firebase`.

---

## Current Security Rules

| Service | File | Current Content | Fit for |
|---------|------|-----------------|---------|
| Firestore | `firestore.rules:6` | `match /{document=**} { allow read, write: if true; }` | dev only, open |
| RTDB | `database.rules.json:2` | `{ "rules": { ".read": true, ".write": true } }` | dev only, open |
| Storage | `storage.rules:21` | `isAuthenticated() && size && contentType` | strict, prod ready |

Open rules suit local dev and firmware without claims. Do not use open rules in production. Anyone who knows `projectId` can read and write every doc.

Best practice from Firebase (`context7` `firestore/security/get-started`):

- Use `rules_version = '2';` on the first line when you use `collectionGroup` or `{path=**}` recursive wildcards.
- Replace `if true` with `if request.auth != null` at minimum, then add role checks `get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'admin'` when you need admin-only.
- RTDB should use `".read": "auth != null"` per path, not root `".read": true`.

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
