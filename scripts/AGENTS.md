# Scripts subtree guide

This guide covers manual automation under `scripts/`. Scripts run outside the Next.js build. Read root `AGENTS.md` for repository-wide verification and deployment rules.

## Directory map

| Path | Purpose | Writes |
| --- | --- | --- |
| `migrate-projects.ts` | Replace all `projects` documents with four seed projects | Firestore, destructive |
| `migrate-production-flow-monthly.ts` | Copy `latest` production-flow documents to `monthKey` documents | Firestore |
| `migrate-daily-report-draft.ts` | Move daily-report draft from `latest` to `monthKey` | Firestore, deletes `latest` |
| `seed-quick-attendance.ts` | Merge Quick Attendance master data | Firestore, idempotent |
| `seed-apar-august.ts` | Preview or seed August 2026 APAR areas and assets | Firestore only with `--apply` |
| `migrate-apar-serials.ts` | Convert dotted APAR asset IDs to serial IDs and rewrite references | Firestore only with `--apply` |
| `check-pva-cluster.ts` | Compare Plan-vs-Actual cluster output with fixture | Read-only |
| `delete-item-mappings.ts` | Delete item mappings in batches of 450 | Firestore, destructive |
| `analyze/` | Fourteen production-flow validators | Read-only |
| `mpp/` | Attendance, MPP, and difference workbook generators | Local XLSX files |
| `oee-sync/` | OEE Portal downtime sync, audit, and mapping checks | External portal only in live mode |
| `python/` | Excel sanitizer, BSBB, BSBK, LHP, and Gmail tools | Local output files or Gmail read-only |
| `apps-script/` | Apps Script web app for Drive photo copies | Drive files in configured folder; secrets in Script Properties |
| `excel-data/`, `gla/`, `hiradc/` | Raw workbook drops | Data only; do not edit |

## Boundaries

- Do not import `scripts/` into `app/`, `features/`, or `lib/`
- Do not edit `excel-data/`, `gla/`, or `hiradc/` source workbooks
- Do not edit or commit `python/venv/`, any local `.venv/`, `__pycache__/`, `output/`, or generated sanitizer results
- Do not commit `.env`, `.env.local`, `credentials.json`, or `token.json`
- Use relative paths or `process.cwd()` in new TypeScript scripts; existing MPP generators contain fixed local paths
- Root TypeScript scripts load `.env` and `.env.local`; migrations use Firebase Client SDK configuration from `NEXT_PUBLIC_FIREBASE_*`

## Firestore collections

`migrate-production-flow-monthly.ts` processes these subcollections under `projects/{projectId}`:

- `productionFlowRpWafer`
- `productionFlowRpWaferAwal`
- `productionFlowLhpInputFg`
- `productionFlowEepePershiftMonthly`
- `productionFlowEepeManualMonthly`
- `productionFlowBpRekapBs`
- `productionFlowRpWaferItems`
- `productionFlowRpWaferAwalItems`
- `productionFlowLhpInputFgItems`

Item mapping tools use `productionFlowItemMappingsByLine`, `productionFlowRpWaferItems`, `productionFlowRpWaferAwalItems`, and `productionFlowLhpInputFgItems`. Daily-report draft uses `productionFlowDailyReportDraft`.

APAR tools use `projects/apar-management/{areaConfigs,assets,events,findings,serialMaximums}`. APAR apply operations require `APAR_ADMIN_EMAIL` and `APAR_ADMIN_PASSWORD` in `.env.local`.

## Safety

Run a preview before every operation that can delete or overwrite data:

- `seed-apar-august.ts` is dry-run by default; add `--apply` to write
- `migrate-apar-serials.ts` is dry-run by default; add `--apply`; add `--force` only after reviewing reported conflicts
- `migrate-production-flow-monthly.ts` skips existing month documents; `--force` overwrites them
- `migrate-daily-report-draft.ts` supports `--dry-run`; without it, the `latest` document is deleted
- `delete-item-mappings.ts` supports `--dry-run` and waits three seconds before deletion
- `migrate-projects.ts` has no dry-run and deletes all `projects`; confirm target and backup state manually
- `oee-sync/downtime-sync.ts --dry-run` previews submissions; without it, the script writes to `https://otlink.ot.id`

Never run live OEE sync without reviewing a clean dry-run. Ask before production Firestore writes, external portal writes, bulk deletion, or `--force` overwrite.

## Commands

Run from repository root.

### Migrations and seeds

```bash
pnpm seed:apar-august
pnpm seed:apar-august --apply
pnpm migrate:apar-serials
pnpm migrate:apar-serials --apply
pnpm migrate:apar-serials --apply --force
pnpm migrate:apar-identity
pnpm migrate:projects
pnpm migrate:production-flow-monthly --project=quick-attendance
pnpm migrate:production-flow-monthly --force
pnpm tsx scripts/migrate-daily-report-draft.ts --dry-run
pnpm tsx scripts/migrate-daily-report-draft.ts --project=biscuit-counter
pnpm seed:quick-attendance
pnpm tsx scripts/delete-item-mappings.ts --dry-run --project=biscuit-counter
```

`migrate:apar-identity` aliases `migrate-apar-serials.ts`. `migrate:production-flow-monthly` has no dry-run flag; omit `--force` for skip-existing behavior.

### Analyze

```bash
pnpm tsx scripts/analyze/<filename>.ts
```

Actual files: `analyze-bp-rekap-bs-match.ts`, `analyze-downtime-match.ts`, `analyze-entry-file.ts`, `analyze-entry-sanitization.ts`, `analyze-entry-sanitization2.ts`, `analyze-entry-sanitization3.ts`, `analyze-input-files.ts`, `analyze-item-mappings.ts`, `analyze-lhp-match.ts`, `analyze-lhp-raw-match.ts`, `analyze-oee-entry-match.ts`, `analyze-oee-report-match.ts`, `analyze-rp-awal-match.ts`, and `analyze-rp-update-match.ts`. These scripts read production-flow inputs and do not write Firestore.

### OEE sync

OEE tools read `features/production-flow/input/5. OEE & EPE Report - UPA - WF - Analysis Format Mei 2026 Pandaan__Entry__sanitized.csv`.

```bash
npx playwright install chromium
pnpm tsx scripts/oee-sync/index.ts
pnpm tsx scripts/oee-sync/downtime-sync.ts --dry-run --date-from 2026-05-01 --date-to 2026-05-31
pnpm tsx scripts/oee-sync/downtime-sync.ts --dry-run --lines 9,18 --output oee-dry-run.json
pnpm tsx scripts/oee-sync/audit-sync.ts --date-from 2026-05-01 --date-to 2026-05-31 --lines 9,18 --output oee-audit.json
pnpm tsx scripts/oee-sync/downtime-sync.ts --date-from 2026-05-01 --date-to 2026-05-31
```

Supported sync and audit flags: `--date-from`, `--date-to`, `--lines` with comma-separated line numbers, and `--output`. Set `OEE_PORTAL_NIK` and `OEE_PORTAL_PASSWORD` in `.env.local` for live sync and audit.

## MPP

MPP folders exist from `01_JANUARI` through `08_AGUSTUS`. January and June may have incomplete or missing input files. Generators currently use local paths and expect source files in each month folder.

```bash
python scripts/mpp/gen_rekap_monthly.py
python scripts/mpp/gen_rekap_monthly.py 02_FEBRUARI 03_MARET
python scripts/mpp/gen_rekap_mpp.py
python scripts/mpp/gen_rekap_selisih.py
```

Read `mpp/README.md` for attendance filters, MPP team mapping, source workbook names, and output details. `gen_rekap_monthly.py` accepts one or more month directory names. MPP and difference generators process their configured month list and write local `Rekap_Harian_*.xlsx`, `Rekap_MPP_*.xlsx`, and `Rekap_Selisih_*.xlsx` files.

## Python

Read `python/AGENTS.md` and `python/README.md` before running Python tools. The sanitizer uses `scripts/python/venv/bin/python`. `bsbb` and `lhp` use their local `.venv`; `bsbk` and MPP use the documented available repo interpreter. Never assume a global package installation.

## Verification

After TypeScript changes, run:

```bash
pnpm lint
npx tsc --noEmit
```

Python Gmail tests run with the repo interpreter:

```bash
scripts/python/venv/bin/python -m pytest scripts/python/gmail-tools/tests
```

There is no general test runner for MPP, sanitizer, BSBB, BSBK, or LHP. Use their command output and the read-only `analyze/` scripts for validation.
