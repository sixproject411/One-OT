# AGENTS.md: Firebase Subtree Agent Guide

**Scope:** This guide applies to all work inside the `firebase/` subtree. It covers Firestore, Realtime Database, Storage rules and indexes.

> **See `../AGENTS.md` at the repo root for pnpm, lint, and verification.**
> **See `README.md` in this folder for collections map and deploy.**

---

## When to Edit What

| Task | Edit file | Check before you edit |
|------|-----------|-----------------------|
| Change collection access | `firestore.rules` | `lib/firebase/*.ts` path + `firestore.indexes.json` if you add a query |
| Change RTDB gateway path | `database.rules.json` | `../firmware/UPATrayWatcher/UPATrayWatcherV5/UPATrayWatcherV5Bridge/Firebase.ino` + `lib/firebase/rtdb.ts` |
| Change upload limit or mime | `storage.rules` | `features/production-daily-report-form/model/schema.ts` 20 photos, 5 videos limit |
| Add new query | `firestore.indexes.json` | Error `FAILED_PRECONDITION` link from console, copy index JSON |
| Change project mapping | `../firebase.json` | CLI reads this, run `pnpm deploy:firebase:dry` after |

---

## File Boundaries

- **Rules**: `firestore.rules`, `database.rules.json`, `storage.rules`: keep syntax valid, keep `rules_version = '2';` for Firestore if you use `{path=**}`.
- **Indexes**: `firestore.indexes.json`: keep valid JSON, keep `density: SPARSE_ALL` for existing entries. Do not delete `fieldOverrides` for `activity.createdAt` without audit of `collectionGroup(activity)` queries.
- **Config**: `../firebase.json`: maps rules to deploy targets. Change here only if you move a rules file.
- **Do not create** `firebase/storage.rules.bak` or temp files in this folder. Use `tmp/` outside repo if you need scratch.

---

## Security Model

- **Firestore**: client SDK only, no Admin SDK. APAR paths and `/users/{userId}` enforce authentication and role/ownership checks (`firestore.rules:24-88`). Remaining non-APAR paths are intentionally open (`firestore.rules:90-118`) and are not production-hardened.
- **RTDB**: JSON tree `.read` and `.write` per path `database.rules.json:2`. Open dev `true`. Prod must use `"auth != null"` per `projects/UPATrayWatcher`, `UPACoolerMonitor`, etc. `docs/superpowers/plans/2026-08-25-rtdb-rules.md` details.
- **Storage**: authenticated reads/deletes; authenticated writes to daily-report `photos`, `videos`, and `thumbnails` require `request.resource.size <= 10*1024*1024` plus image/video MIME checks (`storage.rules:21-36`). Deny `/{allPaths=**}` must stay last `storage.rules:39`.
- **Indexes**: no auth, only performance. Added indexes cost writes. Remove unused indexes only after you confirm no query uses them.

---

## Syntax Pitfalls

- **Firestore version**: use `rules_version = '2';` first line when using recursive wildcards such as `match /{path=**}/activity/{activityId}`. Without v2, `{path=**}` behaves differently.
- **RTDB root deny**: do not grant `".read": true` at root. Grant per `projects/{projectId}` child.
- **Storage order**: `match /{allPaths=**} { allow ... if false; }` must stay last, else it overrides earlier allows.
- **JSON validity**: `database.rules.json` and `firestore.indexes.json` must parse as JSON. A trailing comma breaks deploy.

---

## Build and Verify

No TypeScript build for this subtree, but you verify rules and indexes before deploy.

```bash
# JSON parse check: must exit 0
node -e "JSON.parse(require('fs').readFileSync('firebase/database.rules.json','utf8'))"
node -e "JSON.parse(require('fs').readFileSync('firebase/firestore.indexes.json','utf8'))"

# Dry run deploy: no write
pnpm deploy:firebase:dry
# or
firebase deploy --only firestore,database,storage --project ot-upa-insight --dry-run

# Rules playground manual: Firebase console Firestore Rules tab
```

After you touch TS that uses new collections, also run:

```bash
pnpm lint
npx tsc --noEmit
```

Before you claim done, run full `npx tsc --noEmit` (see `../AGENTS.md` verification order).

---

## Deploy Rules

| Command | Scope |
|---------|-------|
| `pnpm deploy:firebase` | firestore + database + storage |
| `pnpm deploy:firebase:rules` | firestore:rules + database + storage |
| `pnpm deploy:firebase:dry` | dry run |

Explicit approval required for any `pnpm deploy:firebase*` (see `../AGENTS.md` Ask First). Never run without your human approving.

---

## Working Agreement

- **Always**: Keep `rules_version = '2';` for Firestore. Keep `storage.rules` deny-all last. Keep `firebase.json` path correct.
- **Ask first**: Tighten `firestore.rules` from `if true` to `auth != null` for prod, change RTDB root from `true` to `auth != null`, add role-based `get()` check.
- **Never**: Commit `.env` with `NEXT_PUBLIC_FIREBASE_*` secrets, deploy rules without `pnpm deploy:firebase:dry` check, set `allow read, write: if true` in prod, delete an index without confirming no query needs it, or create `firebase/*.rules.bak`.
