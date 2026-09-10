# APAR Serial Identity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Use immutable `WFPDN-(CO|PW|FB)-(001–999)` serial numbers as APAR asset, QR, and relation identities while allowing dotted location IDs to change during relocation. Each category sequence starts at `001` and increments to next number.

**Architecture:** Replace all `aparId` identity fields with `serialNumber`; add `locationId` as mutable location code. Keep event/finding documents auto-ID but migrate their foreign keys. Firestore asset documents move through copy-to-new-ID, reference rewrites, then delete-old-ID. Per-category `serialMaximums/{CO|PW|FB}` documents provide atomic serial sequence locks.

**Tech Stack:** Next.js, TypeScript, Zod, React Hook Form, Firebase Client SDK, Firestore rules, `tsx` Node tests.

## Global Constraints

- Use `pnpm`; do not add dependencies.
- Keep APAR paths under `projects/apar-management/*`.
- QR encodes serial only; it never encodes mutable location data.
- Run migration dry-run first. Do not run `--apply` or deploy rules without explicit approval.
- Do not commit unless explicitly requested.

---

### Task 1: Identity validation and model

**Files:**
- Modify: `features/apar-management/model/types.ts`
- Modify: `features/apar-management/model/schema.ts`
- Replace: `features/apar-management/lib/ids.ts`
- Create: `features/apar-management/lib/serial-number.test.ts`
- Modify: `features/apar-management/model/apar-rules.test.ts`

**Interfaces:**
- Produces `serialNumberSchema`, `locationIdSchema`, `buildAparSerialNumber(type, number)`, `parseAparSerialNumber(value)`, and `getSerialCategory(type)`.
- `AparAsset`, `AparEvent`, and `AparFinding` expose `serialNumber`; asset exposes `locationId`.

- [ ] Write tests for valid CO/PW/FB serials, rejected invalid serials, category mapping, and dotted location IDs.
- [ ] Run `pnpm exec tsx --test features/apar-management/lib/serial-number.test.ts features/apar-management/model/apar-rules.test.ts`; expect missing exports failure.
- [ ] Implement schemas, helpers, and renamed model fields with no legacy `aparId` public field.
- [ ] Re-run same test command; expect pass.

### Task 2: Asset persistence and serial allocation

**Files:**
- Modify: `features/apar-management/data/assets-firestore.ts`
- Modify: `features/apar-management/data/apar-firestore.test.ts`
- Modify: `features/apar-management/ui/asset-form-dialog.tsx`

**Interfaces:**
- `getAparAsset(projectId, serialNumber)` resolves `assets/{serialNumber}`.
- `createAparAsset` writes serial document IDs.
- `getNextAparSerialNumber(projectId, type): Promise<string>` returns one greater than maximum matching asset document ID or `serialMaximums/{category}.maximum`.
- `createAparAsset` transaction reads `serialMaximums/{category}`, rejects candidates not strictly greater than its observed maximum, then writes the candidate as its atomic sequence lock.

- [ ] Write tests asserting assets sort by `locationId`, use serial document IDs, retain the atomic category maximum after asset deletion, and reject a stale lower serial after a higher serial commits.
- [ ] Run Firestore emulator test; expect identity assertions fail before implementation.
- [ ] Add `serialMaximumRef`; read asset document IDs plus `serialMaximums/{category}` for suggestions; read/update the counter inside asset-create transaction before strictly-greater validation; preserve serial IDs and mutable `locationId` updates.
- [ ] Replace form's former ID field with `ID Lokasi`; build prefix/category/number serial controls and preview; populate suggested serial for create.
- [ ] Re-run unit and emulator tests; expect pass.

### Task 3: Transactions, events, findings, and relocation

**Files:**
- Modify: `features/apar-management/data/events-firestore.ts`
- Modify: `features/apar-management/data/findings-firestore.ts`
- Modify: `features/apar-management/ui/inspection-form.tsx`
- Modify: `features/apar-management/ui/report-form.tsx`
- Modify: `features/apar-management/ui/relocation-form.tsx`
- Modify: `features/apar-management/data/events-firestore.test.ts`
- Modify: `features/apar-management/data/apar-firestore.test.ts`

**Interfaces:**
- Event/finding foreign key is `serialNumber`.
- Relocation input includes `locationId`, `area`, `location`, and `reason`.

- [ ] Write tests proving inspection/report/finding/closure use serial foreign keys and relocation changes only `locationId`/placement while preserving serial identity.
- [ ] Run tests and confirm failures are caused by `aparId` behavior.
- [ ] Rewrite transaction refs, query filters, payloads, snapshots, and relocation form to use serial and location ID.
- [ ] Re-run tests and emulator suite; expect pass.

#### Task 3 Review Follow-up Results

| Stage | Command | Result |
| --- | --- | --- |
| Red | `pnpm exec tsx --test features/apar-management/data/apar-firestore.test.ts` | New location-snapshot and concurrent inspection/report/closure tests added first. Run timed out because no emulator was listening on `127.0.0.1:8088`. |
| Green | `pnpm exec tsx --test features/apar-management/data/apar-firestore.test.ts` | PASS: 16 tests, including asset-created/updated/status/deleted `locationId` snapshots and concurrent inspection/report/duplicate-closure summary regression. |

#### Task 3 Review Follow-up: Transaction History Retry

| Stage | Command | Result |
| --- | --- | --- |
| Red | `pnpm exec tsx --test features/apar-management/data/events-firestore.test.ts` | FAIL expected: `finding summary history is re-read through each transaction attempt` could not find `getCurrentAssetHistory` in `findings-firestore.ts`. |
| Green | `pnpm exec tsx --test features/apar-management/data/events-firestore.test.ts` | PASS: 8 tests. Update/delete discover event/finding refs with queries, then transaction-read every needed document on each callback attempt. |
| Regression | `pnpm exec tsx --test features/apar-management/data/apar-firestore.test.ts` | Barrier regression added: competing transaction commits after first read, blocked transaction retries exactly once, then finding update verifies summary interval. Run blocked because Firestore emulator was unavailable at `127.0.0.1:8088`. |
| Lint | `pnpm lint` | PASS. |
| Type check | `npx tsc --noEmit` | BLOCKED by existing serial-identity Task 4/5 `aparId` references outside this follow-up scope. |
| Diff | `git diff --check` | PASS. |

### Task 4: QR, scanning, route, and feature displays

**Files:**
- Modify: `features/apar-management/data/qr.ts`
- Modify: `features/apar-management/lib/parse-scanned.ts`
- Modify: `features/apar-management/lib/parse-scanned.test.ts`
- Modify: `app/apar/[aparId]/page.tsx`
- Modify: `features/apar-management/ui/apar-public-client.tsx`
- Modify: `features/apar-management/ui/apar-scanner-dialog.tsx`
- Modify: `features/apar-management/ui/master-apar-tab.tsx`
- Modify: `features/apar-management/ui/asset-detail-sheet.tsx`
- Modify: `features/apar-management/ui/overview-tab.tsx`
- Modify: `features/apar-management/ui/inspection-history-tab.tsx`
- Modify: `features/apar-management/ui/findings-tab.tsx`
- Modify: `features/apar-management/ui/qr-label-dialog.tsx`
- Modify: `features/apar-management/ui/apar-public-route.test.ts`

**Interfaces:**
- `/apar/[serialNumber]` and scanner parser accept canonical serial QR URL or plain serial.

- [ ] Write parser/route tests for `https://host/apar/WFPDN-CO-001`, plain serial input, case normalization, and invalid values.
- [ ] Run route/parser tests; expect dotted-ID expectations to fail.
- [ ] Implement serial URL parsing/generation and rename route/client parameters; replace UI identity displays, keys, filters, actions, and QR labels with serial + location ID labels.
- [ ] Re-run parser/route tests; expect pass.

### Task 5: Recap and August seed data

**Files:**
- Modify: `features/apar-management/data/rekap-excel.ts`
- Modify: `features/apar-management/data/rekap-excel.test.ts`
- Modify: `scripts/seed-apar-august-data.ts`
- Modify: `scripts/seed-apar-august-data.test.ts`
- Modify: `scripts/seed-apar-august.ts`

**Interfaces:**
- Excel D column is `locationId`; serial is APAR identity in metadata/nomor APAR sheet.
- Seed plan produces `locationId` and serial document IDs.

- [ ] Write tests asserting recap joins by serial and renders location ID in previous ID column; seed fixture first record has `locationId: "01.01.01"`.
- [ ] Run recap/seed tests; expect failures due to `aparId` assumptions.
- [ ] Implement serial joins, corrected labels, and seed payload/document ID behavior.
- [ ] Re-run recap/seed tests; expect pass.

### Task 6: Firestore rules and migration

**Files:**
- Modify: `firebase/firestore.rules`
- Modify: `firebase/firestore.rules.test.ts`
- Replace: `scripts/migrate-apar-serials.ts`
- Modify: `package.json`

**Interfaces:**
- Migration command: `pnpm migrate:apar-identity [--apply]`.
- Migration plan validates source IDs and produces asset-copy, event/finding rewrites, and old-asset deletes.

- [ ] Write rules-source tests proving serial immutability and allowed location snapshot changes. Write pure migration-plan tests for 90 assets, collision rejection, and idempotent rerun.
- [ ] Run tests; expect missing migration plan / old rules failures.
- [ ] Implement rule changes and migration script with default dry-run, authenticated admin, batches below 500 writes, target collision validation, copy/update/delete ordering, and concise report.
- [ ] Run rules tests and migration plan tests; expect pass.
- [ ] Run `pnpm deploy:firebase:dry`; expect dry-run success. Do not deploy.

### Task 7: Full verification

**Files:**
- Modify only test expectations and docs discovered by verification.

- [ ] Run all APAR node tests, including parser, model, data, UI static checks, recap, and seed tests.
- [ ] Run Firestore emulator integration suite.
- [ ] Run `pnpm lint`.
- [ ] Run `npx tsc --noEmit`.
- [ ] Run `pnpm build`.
- [ ] Run `git diff --check` and `pnpm migrate:apar-identity` dry-run.
- [ ] Manually QA create/edit/relocation/scan/QR print/recap as admin and inspection/report as user.
