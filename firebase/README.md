# Firebase OT-UPA-Insight

Firestore, Realtime Database, dan Storage untuk live IoT dan laporan harian. Web pakai Firebase JS SDK, Bridge ESP32 tulis RTDB, portal baca status gateway.

---

## Files

| File | Tujuan | Status sekarang |
|------|--------|-----------------|
| `firestore.rules` | Aturan akses Firestore | open dev `allow read, write: if true` `firestore.rules:6` |
| `database.rules.json` | Aturan RTDB | open dev `".read": true, ".write": true` `database.rules.json:2` |
| `storage.rules` | Aturan Storage | ketat `isAuthenticated()` + 10 MB + `image/.*` `video/.*` `storage.rules:21` |
| `firestore.indexes.json` | Index Firestore | 6 composite indexes + `fieldOverrides` `firestore.indexes.json:2` |
| `firebase.json` | Mapping rules ke CLI | `firestore` `database` `storage` `firebase.json:5` |

`firebase.json` hubung `firebase/firestore.rules`, `firebase/database.rules.json`, `firebase/storage.rules`. CLI `firebase deploy` baca file ini.

---

## Arsitektur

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

Web init sekali `getApps() ? getApp() : initializeApp(firebaseConfig)` dengan `NEXT_PUBLIC_FIREBASE_*` 8 vars.

---

## Firestore Collections

SDK tulis langsung dari browser. Tidak ada Admin SDK di repo.

### Koleksi root

| Path | Ditulis dari | Deskripsi |
|------|--------------|-----------|
| `users/{uid}` | `lib/firebase/firestore.ts` `lib/firebase/users.ts` | Profil `uid, email, fullName, role, favoriteProjectIds` |
| `projects/{projectId}` | `lib/firebase/projects.ts` `lib/firebase/seed-projects.ts` | 4 seed `energy-monitoring, mixer-automation, biscuit-counter, tray-watcher` |
| `positions/{id}` | `lib/firebase/positions.ts` | Posisi dan hierarchy |
| `position-options/meta` | `lib/firebase/positions.ts` | Single doc `departments, levels, orderMode` |
| `settings/ai-providers` | `lib/firebase/ai-settings.ts` | Single doc `providers {openai, google, anthropic, openrouter, groq}` |
| `ai-provider-models/{provider}` | `lib/firebase/ai-provider-models.ts` | Cache model list 10 menit |
| `projects/{projectId}/activity/{logId}` | `lib/firebase/activity.ts` | Activity log, query pakai `collectionGroup(activity)` |

### Production Flow (per-monthKey)

Semua koleksi production-flow pakai dual write `latest` + `YYYY-MM`. Migrasi via `pnpm migrate:production-flow-monthly`.

| Koleksi contoh | Helper |
|----------------|--------|
| `projects/{projectId}/productionFlowItemMappingsByLine/{doc}` | `features/production-flow/data/item-mapping/item-mapping-by-line-firestore.ts` |
| `projects/{projectId}/productionFlowItemMappingClusters/{doc}` | `features/production-flow/data/item-mapping/item-mapping-cluster-firestore.ts` |
| `projects/{projectId}/daily-report/{monthKey}/{dateKey}` | `features/production-daily-report-form/data/reports.ts` |
| `projects/{projectId}/productionFlow*` lain | `features/production-flow/data/*` 17 subdir |

### Quick Attendance (8 koleksi)

`features/quick-attendance/data/*` pakai koleksi `allocation-type, attendance-team, shift, status, daily-attendance-header, detail, employee, assignment, production-line`.

---

## Realtime Database Paths

Live IoT pakai `lib/firebase/rtdb.ts` `getDatabase(app)`. Bridge ESP32 tulis lewat `FirebaseClient`.

| Path | Writer | Dipakai web untuk |
|------|--------|-------------------|
| `projects/UPATrayWatcher/gateways/{bridgeDevId}/status` | Bridge V5 | Status gateway di dashboard |
| `projects/UPATrayWatcher/gateways/{bridgeDevId}/devices/{deviceId}/status` | Bridge V5 | Status node live |
| `projects/UPATrayWatcher/gateways/{bridgeDevId}/devices/{deviceId}/control` | Web + Bridge | Command, ACK, config node |
| `projects/UPATrayWatcher/gateways/{bridgeDevId}/devices/{deviceId}/info` | Web | Line dan lokasi node |
| `projects/UPATrayWatcher/gateways/{bridgeDevId}/commands` | Web + Bridge | Command level Bridge |
| `projects/UPACoolerMonitor/...` | Bridge V4 | Cooler status dan power pulse |
| `projects/UPAEnergyMonitoring/...` | legacy | Energy metrics (deprecated tapi path tetap ada) |

Dashboard subscribe lewat `subscribeCoolerMonitorDevices`, `subscribeEnergyMonitoringDevices`, `subscribeTrayWatcher` helpers di `features/*/data/realtime.ts`.

`bridgeDevId` jadi namespace gateway. Beberapa Bridge boleh hidup bersama selama ID berbeda.

---

## Storage Paths

`firebase/storage.rules:21` kontrol akses file harian.

| Path | Akses | Batas |
|------|-------|-------|
| `projects/{projectId}/daily-report/{monthKey}/{dateKey}/photos/{fileName}` | `isAuthenticated()` read, delete, write image | 10 MB `isUnderDailyReportLimit()` `storage.rules:9` |
| `projects/{projectId}/daily-report/{monthKey}/{dateKey}/videos/{fileName}` | `isAuthenticated()` read, delete, write video | 10 MB `storage.rules:17` |
| `projects/{projectId}/daily-report/{monthKey}/{dateKey}/thumbnails/{fileName}` | `isAuthenticated()` read, delete, write image | 10 MB `storage.rules:33` |
| `/{allPaths=**}` | deny read, write, delete | `if false` `storage.rules:39` harus paling akhir |

Validasi memakai `request.auth != null`, `request.resource.size`, `request.resource.contentType.matches()`. Format 10 MB = `10 * 1024 * 1024`.

---

## Indexes

`firebase/firestore.indexes.json:2` simpan 6 composite indexes. Tanpa index, query `FAILED_PRECONDITION` minta link buat index.

| # | CollectionGroup | Fields | Query yang pakai |
|---|-----------------|--------|------------------|
| 1 | `activity` COLLECTION_GROUP SPARSE_ALL | `userId ASC, createdAt DESC` | `collectionGroup(db, "activity")` with `where userId` `orderBy createdAt` `lib/firebase/activity.ts` |
| 2 | `crashLog` COLLECTION | `deviceId ASC, eventAt DESC` | `subscribeCrashLog` `features/tray-watcher/data/crash-log.ts` |
| 3 | `positions` COLLECTION | `active ASC, order ASC` | `query(collection(db, "positions"), orderBy)` `lib/firebase/positions.ts` |
| 4 | `productionFlowItemMappingsByLine` | `monthKey ASC, createdAt ASC` | `item-mapping-by-line-firestore.ts` |
| 5 | `productionFlowMppItemMappings` | `monthKey ASC, createdAt ASC` | `mpp` mapping |
| 6 | `resetHistory` | `deviceId ASC, eventAt DESC` | `resetHistory` `features/tray-watcher/data/history.ts` |

`fieldOverrides` untuk `activity.createdAt` tambah `arrayConfig CONTAINS` + `COLLECTION_GROUP DESC` agar `collectionGroup` query jalan.

Tambah index baru jika kamu buat query `where` + `orderBy` baru. Copy error link dari console, atau tambah manual ke file ini lalu `pnpm deploy:firebase`.

---

## Security Rules Saat Ini

| Service | File | Isi sekarang | Cocok untuk |
|---------|------|--------------|-------------|
| Firestore | `firestore.rules:6` | `match /{document=**} { allow read, write: if true; }` | dev saja, open |
| RTDB | `database.rules.json:2` | `{ "rules": { ".read": true, ".write": true } }` | dev saja, open |
| Storage | `storage.rules:21` | `isAuthenticated() && size && contentType` | ketat, siap prod |

Open rules cocok untuk dev lokal dan firmware tanpa claim. Jangan pakai open di produksi. Orang yang tahu `projectId` bisa baca dan tulis semua doc.

Best practice dari Firebase (`context7` `firestore/security/get-started`):

- Pakai `rules_version = '2';` di baris pertama jika kamu pakai `collectionGroup` atau `{path=**}` recursive wildcard.
- Ganti `if true` jadi `if request.auth != null` minimal, lalu tambah role check `get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'admin'` jika perlu admin-only.
- RTDB pakai `".read": "auth != null"` per path, jangan grant root `".read": true`.

Rencana hardening ada di `docs/superpowers/plans/2026-08-25-rtdb-rules.md`: deny root, grant `auth != null` per `projects/UPATrayWatcher`, `UPACoolerMonitor`, `UPAEnergyMonitoring` path.

---

## Deploy

| Command | Aksi |
|---------|------|
| `pnpm deploy:firebase` | deploy firestore + database + storage `firebase.json` |
| `pnpm deploy:firebase:rules` | deploy hanya rules |
| `pnpm deploy:firebase:dry` | dry run, cek tanpa tulis |

CLI pakai project `ot-upa-insight` `package.json:13`:

```bash
firebase deploy --only firestore,database,storage --project ot-upa-insight --dry-run
```

Atau manual:

```bash
firebase deploy --only firestore:rules --project ot-upa-insight
firebase deploy --only database --project ot-upa-insight
firebase deploy --only storage --project ot-upa-insight
```

Update rules butuh 1 menit untuk query baru, 10 menit untuk listener aktif.

---

## Testing Rules

- Firestore Rules Playground: Firebase console, Firestore, Rules, Playground: pilih unauthenticated, authenticated anonymous, atau specific uid, set path `users/abc123`, run.
- Emulator: `firebase emulators:start --only firestore,database` jika kamu pasang emulator lokal.
- Storage test: coba upload file lebih dari 10 MB atau `contentType` salah, harus `PERMISSION_DENIED` di Storage rules.

---

## Perubahan yang Aman

- Tambah koleksi baru: buat file `lib/firebase/<nama>.ts` dengan helper `collection(db, ...)`, tambah index jika query pakai `orderBy` + `where`, jangan ubah `firestore.rules` jadi open lebih lebar.
- Ubah Storage limit: edit `isUnderDailyReportLimit()` `storage.rules:9`, sesuaikan validasi `features/production-daily-report-form/model/schema.ts` (20 foto, 5 video).
- Ubah RTDB path: edit `database.rules.json` bersama `UPATrayWatcherV5Bridge/Firebase.ino` dan `lib/firebase/rtdb.ts` agar path sama.

Jangan edit `firebase/firestore.indexes.json` manual tanpa cek `git diff` hasil auto-create dari console link.

---

## Lisensi

Internal. PT Ultra Prima Abadi. Jangan sebar rules ke luar repo tanpa review.
