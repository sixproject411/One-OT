# Task 2 Implementation Report — Scheduled Server Cleanup

## Outcome

Added Firebase Functions v2 scheduled cleanup for expired Power Monitoring 15-minute history documents. Cleanup runs daily at midnight Asia/Jakarta, retains current and malformed/missing dates, deletes only documents under `projects/power-monitoring/devices/{deviceId}/history`, and processes deletes in batches of 450.

No deployment was performed.

## Changed files

- `functions/package.json`
  - Added Firebase Functions workspace package with `firebase-admin`, `firebase-functions`, TypeScript, `tsx`, and test/build scripts.
- `functions/tsconfig.json`
  - Added strict NodeNext TypeScript build configuration.
- `functions/src/index.ts`
  - Initializes Firebase Admin SDK once.
  - Exports `cleanupPowerHistory` using `onSchedule` with `0 0 * * *`, `Asia/Jakarta`, and scheduler retries.
- `functions/src/power-history-cleanup.ts`
  - Added pure `isExpiredPowerHistory` helper.
  - Added pure `isPowerHistoryDocumentPath` helper.
  - Added factory-date conversion and scoped Firestore cleanup with bounded batches.
- `functions/src/power-history-cleanup.test.ts`
  - Added TDD coverage for prior-date deletion eligibility, current-date preservation, malformed/missing dates, and path filtering.
- `firebase.json`
  - Added Functions source mapping to `functions`.
- `pnpm-workspace.yaml`
  - Added `functions` workspace.
- `pnpm-lock.yaml`
  - Locked Functions dependencies.

## Verification

### TDD failing test

Command:

```bash
pnpm exec tsx --test functions/src/power-history-cleanup.test.ts
```

Output:

```text
Error: Cannot find module './power-history-cleanup'
...
✖ functions/src/power-history-cleanup.test.ts
ℹ tests 1
ℹ pass 0
ℹ fail 1
```

Expected failure confirmed because cleanup implementation was absent.

### Passing Functions tests

Command:

```bash
pnpm --filter @ot-upa-insight/functions test
```

Output:

```text
functions | WARN Unsupported engine: wanted: {"node":"20"} (current: {"node":"v24.2.0","pnpm":"10.11.0"})
✔ marks prior factory dates as expired
✔ preserves current factory date history
✔ preserves malformed and missing factory dates
✔ accepts only power monitoring history document paths
ℹ tests 4
ℹ pass 4
ℹ fail 0
```

### Passing Functions build

Command:

```bash
pnpm --filter @ot-upa-insight/functions build
```

Output:

```text
functions | WARN Unsupported engine: wanted: {"node":"20"} (current: {"node":"v24.2.0","pnpm":"10.11.0"})
> @ot-upa-insight/functions@ build
> tsc
```

### Repository checks

Command:

```bash
pnpm lint
```

Output: no output; exit code `0`.

Command:

```bash
npx tsc --noEmit
```

Output: no output; exit code `0`.

Command:

```bash
git diff --check
```

Output: no output; exit code `0`.

## Commit

```text
9e1bf749f5a57533042c69dd199c02aebce41dcd
feat: add scheduled power history cleanup
```

## Concerns

- Functions package declares Node 20; verification environment runs Node v24.2.0 and reports an engine warning.
- No Firestore emulator or production execution was used, so live query permissions, data volume, and scheduler behavior remain unverified.
- No Firebase deployment was performed, as required.

---

# Task 2 Review Fix Report

## Fixes

- Changed `cleanupPowerHistoryForDate` to query each device history collection with `limit(450)`, delete each page before requesting the next page, and continue with `startAfter` cursor snapshots.
- Added emulator-free fake Firestore tests covering 451 expired documents across multiple pages/batches, exact path exclusions, query errors, commit errors, and safe repeated execution.
- Added invalid calendar-date validation tests, invalid current-date rejection coverage, and Jakarta midnight boundary tests for `getCurrentFactoryDate`.
- No scheduled-function timeout was added; existing Functions v2 API does not require one for this scoped change.

## Verification

### TDD failing test before pagination implementation

Command:

```bash
pnpm --filter @ot-upa-insight/functions test
```

Output:

```text
functions | WARN Unsupported engine: wanted: {"node":"20"} (current: {"node":"v24.2.0","pnpm":"10.11.0"})
✔ 9 existing/new tests passed
✖ paginates and deletes 451 expired documents while preserving excluded documents
AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal:
+ actual - expected
  + []
  - [450, 450]
ℹ tests 10
ℹ pass 9
ℹ fail 1
```

The failure demonstrated that the old implementation did not perform the required second page query.

### Passing Functions tests

Command:

```bash
pnpm --filter @ot-upa-insight/functions test
```

Output:

```text
functions | WARN Unsupported engine: wanted: {"node":"20"} (current: {"node":"v24.2.0","pnpm":"10.11.0"})
✔ marks prior factory dates as expired
✔ preserves current factory date history
✔ preserves malformed and missing factory dates
✔ rejects invalid current factory dates before touching Firestore
✔ formats factory date across Jakarta midnight
✔ accepts only power monitoring history document paths
✔ paginates and deletes 451 expired documents while preserving excluded documents
✔ propagates history query errors
✔ propagates batch commit errors
✔ is safe to rerun after successful cleanup
ℹ tests 10
ℹ pass 10
ℹ fail 0
```

### Passing Functions build

Command:

```bash
pnpm --filter @ot-upa-insight/functions build
```

Output:

```text
functions | WARN Unsupported engine: wanted: {"node":"20"} (current: {"node":"v24.2.0","pnpm":"10.11.0"})
> @ot-upa-insight/functions@ build
> tsc
```

### Repository checks

Commands:

```bash
pnpm lint
npx tsc --noEmit
git diff --check
```

Outputs: `pnpm lint`, `npx tsc --noEmit`, and `git diff --check` produced no errors; each exited with code `0`.

## Fix commit

```text
9f78eb1e6e22d61a66543a717a1a53513cfcf9e2
fix: paginate power history cleanup
```

## Fix concerns

- Verification environment runs Node v24.2.0 while Functions package declares Node 20, producing an engine warning.
- Tests use a minimal fake Firestore; no Firestore emulator or production execution was run.
- No Firebase deployment was performed.
