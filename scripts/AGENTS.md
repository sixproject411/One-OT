# AGENTS.md: Scripts Subtree Agent Guide

**Scope:** This guide applies to all work inside the `scripts/` subtree. It covers local automation, migrations, analysis, and Python tooling. It does not repeat root guidance.

> **See `../AGENTS.md` at the project root for verification `pnpm lint` `npx tsc --noEmit` `pnpm build` and deploy prohibitions.**
> **See `README.md` in this folder for entry point map and CLI.**
> **See `python/AGENTS.md` for detailed Python venv rules.**

---

## Directory Map

| Path | Contents | Nature |
|------|----------|--------|
| `migrate-projects.ts` `migrate-production-flow-monthly.ts` `migrate-daily-report-draft.ts` `seed-quick-attendance.ts` | Firestore migrations via Client SDK | destructive except `seed-quick-attendance` |
| `check-pva-cluster.ts` `delete-item-mappings.ts` | Cluster check and mapping deletion | check is safe, delete is destructive |
| `analyze/` 14 files `analyze-*.ts` | Preset and sanitization validators | safe read-only |
| `excel-data/` `gla/` `hiradc/` | Raw xlsx drops | data only, do not edit for production |
| `mpp/` `gen_rekap_*.py` + `01_JANUARI` to `07_JULI` | MPP Python recaps | writes local `Rekap_*.xlsx` |
| `oee-sync/` `downtime-sync.ts` `audit-sync.ts` `index.ts` `lib/` | Downtime sync to otlink.ot.id | dry-run is safe, live is destructive |
| `python/` `sanitizer/` `bsbb/` `bsbk/` `lhp/` `gmail-tools/` `venv/` | Sanitizers and consolidators | writes local `output/` |

---

## Directory Boundaries

- **Root migrations** `migrate-*.ts` `seed-quick-attendance.ts`: You may edit migration logic. Do not change `.env` loader paths without checking the `readFileSync` in those files. Do not hardcode `projectId`.
- **Analyze** `analyze/`: Safe to add new validators. Run all with `pnpm tsx scripts/analyze/<name>.ts`, they do not write to Firestore.
- **Raw drops** `excel-data/` `gla/` `hiradc/`: Do not commit processed output here. Sanitize first via `python/sanitizer`, output goes to `python/*/output/`.
- **MPP** `mpp/`: Editing `gen_rekap_*.py` is safe. Read `mpp/README.md` for Regu filter and output format before you change logic.
- **OEE Sync** `oee-sync/`: Editing mappings in `config/category-mapping.ts` and resolvers in `lib/` is safe. Live sync needs `OEE_PORTAL_NIK` and `OEE_PORTAL_PASSWORD` in `.env.local` and Playwright `chromium`.
- **Python** `python/`: Follow `python/AGENTS.md`. `venv/` `.venv/` `__pycache__/` `output/` are READ-ONLY for agents, do not commit. `sanitizer/` `bsbb/` `bsbk/` `lhp/` allow edits to configs and scripts.
- **Web boundary**: Do not import `scripts/` into `app/` or `features/` or `lib/`. Scripts run separately from the web build.

---

## Safe vs Destructive

**Safe (you may run without special approval):**

- `pnpm seed:quick-attendance` merge via `writeBatch` `merge:true`
- `pnpm tsx scripts/check-pva-cluster.ts`
- `pnpm tsx scripts/analyze/*.ts`
- `pnpm tsx scripts/oee-sync/index.ts` `audit-sync.ts` `downtime-sync.ts --dry-run`
- `scripts/python/venv/bin/python scripts/python/sanitizer/sanitize_excel.py --input ... --outdir ...`
- `python3 scripts/mpp/gen_rekap_*.py` `scripts/python/bsbb/consolidate_bsbb.py` `scripts/python/bsbk/consolidate_bsbk.py` `scripts/python/lhp/extract_input_fg_minimal.py`
- `scripts/python/gmail-tools/gmail_tool.py auth/status/search` read-only

**Destructive (ask first, dry-run first):**

- `pnpm migrate:projects` deletes all `projects` docs then recreates 4 via `seedProjectsReplace`
- `pnpm migrate:production-flow-monthly --force` overwrites target docs that already exist
- `pnpm tsx scripts/migrate-daily-report-draft.ts` without `--dry-run` deletes `latest` doc
- `pnpm tsx scripts/delete-item-mappings.ts` without `--dry-run` deletes all mappings in batches of 450
- `pnpm tsx scripts/oee-sync/downtime-sync.ts` without `--dry-run` writes to the real portal `https://otlink.ot.id`
- Anything that writes to production Firestore or an external portal

`delete-item-mappings.ts` waits 3 seconds before execution so you can cancel with Ctrl+C if you targeted the wrong project.

---

## Setup and Run

### Migrations

```bash
pnpm migrate:projects
pnpm migrate:production-flow-monthly --project=quick-attendance
pnpm migrate:production-flow-monthly --force
pnpm tsx scripts/migrate-daily-report-draft.ts --dry-run
pnpm tsx scripts/migrate-daily-report-draft.ts --project=biscuit-counter
pnpm seed:quick-attendance
```

All migrations load `.env` and `.env.local` via `readFileSync`, singleton `getApps() ? getApp() : initializeApp()`.

### Analyze

```bash
pnpm tsx scripts/analyze/analyze-input-files.ts
pnpm tsx scripts/analyze/analyze-bp-rekap-bs-match.ts
pnpm tsx scripts/analyze/analyze-item-mappings.ts
```

### MPP

```bash
python3 scripts/mpp/gen_rekap_monthly.py 03_MARET
python3 scripts/mpp/gen_rekap_mpp.py
python3 scripts/mpp/gen_rekap_selisih.py
```

Read `mpp/README.md` for the meaning of `Regu X` `Rg X` `Bulanan` `Makloon` filters.

### OEE Sync

```bash
npx playwright install chromium
pnpm tsx scripts/oee-sync/index.ts
pnpm tsx scripts/oee-sync/downtime-sync.ts --dry-run --date-from 2026-05-01 --date-to 2026-05-31
pnpm tsx scripts/oee-sync/audit-sync.ts --date-from 2026-05-01
```

### Python Sanitizer

```bash
scripts/python/venv/bin/python scripts/python/sanitizer/sanitize_excel.py \
  --input "scripts/python/sanitizer/input/EEPE PND 21 FEBRUARI 2026.xlsx" \
  --outdir "scripts/python/sanitizer/output" \
  --sheets "PERSHIFT,PERIODICALLY" --verbose

scripts/python/venv/bin/python scripts/python/sanitizer/sanitize_excel.py \
  --input-dir "scripts/python/sanitizer/input" \
  --outdir "scripts/python/sanitizer/output"
```

Do not use system `python` or `python3`, use `scripts/python/venv/bin/python`.

---

## When to Read What

| Task | Read first |
|------|-----------|
| Projects or monthly migration | `README.md` entry point table and `lib/firebase/seed-projects.ts` |
| Attendance seed | `lib/firebase/seed-quick-attendance.ts` and `README.md` |
| New preset validation | No `analyze/README` yet, read `features/production-flow/model/presets/` and sample `analyze-bp-rekap-bs-match.ts` |
| MPP recap | `mpp/README.md` |
| Downtime sync | `oee-sync/README.md` `oee-sync/config/category-mapping.ts` |
| Excel sanitization | `python/sanitizer/README.md` `python/AGENTS.md` |
| BSBB BSBK LHP consolidation | `python/bsbb/` `bsbk/` `lhp/` local output, check `period-map.json` when present |

---

## Common Pitfalls

- **DO NOT run destructive migrations without `--dry-run` when the option exists.**
- **DO NOT write to the live `oee-sync` portal without a clean dry-run.**
- **DO NOT edit `venv/` `.venv/` `__pycache__/` `output/`.**
- **DO NOT import `scripts/` into the web app.**
- **DO NOT commit `.env` `.env.local` or `credentials.json` `token.json` for gmail-tools.**
- **DO NOT hardcode absolute workspace paths, use `process.cwd()` or relative paths.**

---

## Working Agreement

- **Always**: Run `--dry-run` first for migrations and oee-sync. Check `README.md` before you add a new script, add a row to the Entry Point table when you add a file.
- **Ask first**: Change 4-level category mapping `oee-sync/config/category-mapping.ts`, change Regu filter `mpp/`, add a new dataset in `migrate-production-flow-monthly.ts`, delete mappings in bulk.
- **Never**: Edit vendored `python/venv`, commit raw output to `excel-data/` `gla/` `hiradc/`, skip Playwright install before sync.

