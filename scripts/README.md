# Scripts

Manual automation for Firestore migrations, APAR data, production-flow analysis, MPP workbooks, OEE Portal sync, and Python tools. Run commands from repository root. Scripts do not ship with the Next.js build.

## Entry points

| Script or folder | Purpose | Safety |
| --- | --- | --- |
| `migrate-projects.ts` | Replace all `projects` documents with four seeds | Deletes all project documents |
| `migrate-production-flow-monthly.ts` | Copy `latest` data to `monthKey` documents | `--force` overwrites existing targets |
| `migrate-daily-report-draft.ts` | Move daily-report `latest` draft to a month | Deletes `latest` without `--dry-run` |
| `seed-quick-attendance.ts` | Merge attendance master data | Idempotent merge |
| `seed-apar-august.ts` | Load August APAR workbook plan | Dry-run unless `--apply` |
| `migrate-apar-serials.ts` | Migrate dotted APAR IDs to serial IDs | Dry-run unless `--apply` |
| `check-pva-cluster.ts` | Check Plan-vs-Actual cluster fixture | Read-only |
| `delete-item-mappings.ts` | Delete all mappings for selected projects | Dry-run first |
| `repair-laporan-teknik-counters.ts` | Realign technical-report counters to max stored number + 1 | Dry-run unless `--apply`; Admin SDK only |
| `analyze/` | Fourteen production-flow validators | Read-only |
| `mpp/` | Attendance, MPP, and difference recaps | Writes local XLSX files |
| `oee-sync/` | OEE Portal downtime sync and audit | Live sync writes external portal |
| `python/` | Sanitizer, BSBB, BSBK, LHP, and Gmail tools | See `python/AGENTS.md` |
| `apps-script/laporan-teknik-drive-upload.gs` | Apps Script web app that copies technical-report photos into Drive using the folder owner's quota | Secrets live in Script Properties, not in source |

## Setup

Install root dependencies and configure Firebase variables before Firestore commands:

```bash
pnpm install
```

Set `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_DATABASE_URL`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`, `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`, and `NEXT_PUBLIC_FIREBASE_APP_ID` in `.env.local`. APAR apply commands also require `APAR_ADMIN_EMAIL` and `APAR_ADMIN_PASSWORD`. OEE live sync requires `OEE_PORTAL_NIK` and `OEE_PORTAL_PASSWORD`.

## Firestore migrations

`migrate-production-flow-monthly.ts` reads `projects/{projectId}/{collection}/latest` and writes `projects/{projectId}/{collection}/{monthKey}` for these exact collections:

- `productionFlowRpWafer`
- `productionFlowRpWaferAwal`
- `productionFlowLhpInputFg`
- `productionFlowEepePershiftMonthly`
- `productionFlowEepeManualMonthly`
- `productionFlowBpRekapBs`
- `productionFlowRpWaferItems`
- `productionFlowRpWaferAwalItems`
- `productionFlowLhpInputFgItems`

Run APAR seed preview and apply separately:

```bash
pnpm seed:apar-august
pnpm seed:apar-august --apply
```

The seed reads its August workbook, reports area and asset counts, and writes `areaConfigs`, `assets`, and seed `events` under `projects/apar-management` only with `--apply`.

Run APAR identity migration preview and apply separately:

```bash
pnpm migrate:apar-serials
pnpm migrate:apar-serials --apply
pnpm migrate:apar-serials --apply --force
pnpm migrate:apar-identity
```

The migration copies dotted asset IDs to serial IDs, updates `events` and `findings`, updates `serialMaximums`, then deletes old asset documents. `--force` permits writes when the plan reports conflicts; review every error first. `migrate:apar-identity` is the package alias for the same script.

Other commands:

```bash
pnpm migrate:projects
pnpm migrate:production-flow-monthly --project=quick-attendance
pnpm migrate:production-flow-monthly --force
pnpm tsx scripts/migrate-daily-report-draft.ts --dry-run
pnpm tsx scripts/migrate-daily-report-draft.ts --project=biscuit-counter
pnpm seed:quick-attendance
pnpm tsx scripts/delete-item-mappings.ts --dry-run --project=biscuit-counter
```

`migrate-projects` has no dry-run and deletes all `projects` documents. `migrate-production-flow-monthly` skips existing month documents unless `--force` is present. `delete-item-mappings` deletes `productionFlowItemMappingsByLine` in batches of 450 after a three-second cancellation window.

`repair-laporan-teknik-counters.ts` reads every `projects/input-laporan-teknik/reports` document, computes the highest stored sequence per canonical `jenis-ddMMyy-` prefix, and aligns the matching `counters` document to `max + 1`. Legacy counters containing a team token are left untouched. It needs `FIREBASE_SERVICE_ACCOUNT_KEY` or `GOOGLE_SERVICE_ACCOUNT_JSON` in `.env.local` because client rules only permit a counter increment of exactly one.

```bash
pnpm fix:laporan-teknik-counters
pnpm fix:laporan-teknik-counters --apply
```

## Analyze

Run any validator with:

```bash
pnpm tsx scripts/analyze/<filename>.ts
```

Actual filenames:

- `analyze-bp-rekap-bs-match.ts`
- `analyze-downtime-match.ts`
- `analyze-entry-file.ts`
- `analyze-entry-sanitization.ts`
- `analyze-entry-sanitization2.ts`
- `analyze-entry-sanitization3.ts`
- `analyze-input-files.ts`
- `analyze-item-mappings.ts`
- `analyze-lhp-match.ts`
- `analyze-lhp-raw-match.ts`
- `analyze-oee-entry-match.ts`
- `analyze-oee-report-match.ts`
- `analyze-rp-awal-match.ts`
- `analyze-rp-update-match.ts`

Validators inspect production-flow input workbooks, sanitized files, mappings, and preset extraction behavior. They do not write Firestore.

## MPP

Actual month directories are `01_JANUARI`, `02_FEBRUARI`, `03_MARET`, `04_APRIL`, `05_MEI`, `06_JUNI`, `07_JULI`, and `08_AGUSTUS`. Source and generated files vary by month; inspect `mpp/README.md` before running a generator.

```bash
scripts/python/venv/bin/python scripts/mpp/gen_rekap_monthly.py
scripts/python/venv/bin/python scripts/mpp/gen_rekap_monthly.py 02_FEBRUARI
scripts/python/venv/bin/python scripts/mpp/gen_rekap_mpp.py
scripts/python/venv/bin/python scripts/mpp/gen_rekap_selisih.py
```

Generators write `Rekap_Harian_*.xlsx`, `Rekap_MPP_*.xlsx`, and `Rekap_Selisih_*.xlsx` into month directories. The attendance generator accepts one or more month directory arguments. MPP and difference generators use configured month lists and may skip months without required inputs.

## OEE sync

OEE scripts read this sanitized CSV path:

`features/production-flow/input/5. OEE & EPE Report - UPA - WF - Analysis Format Mei 2026 Pandaan__Entry__sanitized.csv`

Install the browser once:

```bash
npx playwright install chromium
```

Run mapping checks, dry-run sync, and audit:

```bash
pnpm tsx scripts/oee-sync/index.ts
pnpm tsx scripts/oee-sync/downtime-sync.ts --dry-run --date-from 2026-05-01 --date-to 2026-05-31
pnpm tsx scripts/oee-sync/downtime-sync.ts --dry-run --lines 9,18 --output oee-dry-run.json
pnpm tsx scripts/oee-sync/audit-sync.ts --date-from 2026-05-01 --date-to 2026-05-31 --lines 9,18 --output oee-audit.json
```

Both sync and audit accept `--date-from`, `--date-to`, `--lines` with comma-separated numbers, and `--output`. Live downtime sync omits `--dry-run` and submits to `https://otlink.ot.id`; run and review dry-run first.

## Python

Read `python/AGENTS.md` and `python/README.md`. Sanitizer and Gmail use `scripts/python/venv/bin/python`; BSBB and LHP use local `.venv` interpreters; BSBK and MPP use the repo interpreter when dependencies are available. Never assume global installation.

## Verification

After TypeScript changes:

```bash
pnpm lint
npx tsc --noEmit
```

Gmail tests:

```bash
scripts/python/venv/bin/python -m pytest scripts/python/gmail-tools/tests
```

No general test runner exists for sanitizer, BSBB, BSBK, LHP, or MPP. Use command output and read-only analyzers for validation.
