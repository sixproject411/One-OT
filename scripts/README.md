# scripts/

Local automation for Firestore migrations, Excel preset validation, MPP recaps, OEE Portal sync, and Python sanitizers. Scripts in this folder do not ship with the Next.js build. You run them manually from the terminal with `pnpm` or `tsx` or `venv python`.

The web app reads migration results and uploads. Scripts prepare data before it enters Firestore.

---

## Structure

```
scripts/
├── README.md                          # this file: root map
├── AGENTS.md                          # agent boundaries for this subtree
├── migrate-projects.ts                # seed 4 projects (destructive)
├── migrate-production-flow-monthly.ts # latest -> monthKey (9 datasets)
├── migrate-daily-report-draft.ts      # draft latest -> monthKey
├── seed-quick-attendance.ts           # seed attendance master (safe merge)
├── check-pva-cluster.ts               # verify PVA builder vs fixture (read-only)
├── delete-item-mappings.ts            # delete mappings by line (destructive)
├── analyze/                           # 14 ad-hoc validators (read-only)
├── excel-data/                        # raw drops, 4 monthly xlsx
├── gla/                               # GLA Pandaan Jun-Aug 2026
├── hiradc/                            # HIRADC Teknik R0
├── mpp/                               # Python MPP recap + HKHT/HL per month + README.md
├── oee-sync/                          # TS downtime sync to otlink.ot.id + README.md
└── python/                            # sanitizer + bsbb/bsbk/lhp + gmail-tools + AGENTS.md
```

Subfolders with detailed READMEs: `mpp/README.md` 208 lines, `oee-sync/README.md` 249 lines, `python/sanitizer/README.md` 166 lines, `python/gmail-tools/README.md` 119 lines, `python/AGENTS.md`. Read those files before you run tools inside a subfolder.

---

## Prerequisites

1. Install root dependencies with `pnpm install`.
2. Fill `.env.local` with `NEXT_PUBLIC_FIREBASE_*` for migrations `lib/firebase/config.ts:6`. Add `OEE_PORTAL_NIK` and `OEE_PORTAL_PASSWORD` only if you run live `oee-sync`.
3. For Python use `scripts/python/venv/bin/python`. Do not use system python or global installs.

---

## Entry Points

### Migrations and Seeds (Firestore)

| Script | Purpose | Nature | CLI |
|--------|---------|--------|-----|
| `migrate-projects.ts` | Delete all `projects`, recreate 4 seeds from `lib/firebase/seed-projects.ts:10` | destructive | `pnpm migrate:projects` |
| `migrate-production-flow-monthly.ts` | Copy 9 datasets from `latest` to `YYYY-MM` per project | safe skip when target exists, write with `--force` | `pnpm migrate:production-flow-monthly [--project=<id>] [--force]` |
| `migrate-daily-report-draft.ts` | Copy draft `latest` to `monthKey` then delete `latest` | destructive, `latest` disappears | `pnpm tsx scripts/migrate-daily-report-draft.ts [--project=<id>] [--dry-run]` |
| `seed-quick-attendance.ts` | Seed 7 master collections for `quick-attendance`, 9 lines 3 teams 11 statuses `lib/firebase/seed-quick-attendance.ts` | safe merge, idempotent | `pnpm seed:quick-attendance` |
| `seed-apar-august.ts` | Preview/import 90 APAR masters and 8 area configs from August 2026 workbook | dry-run by default, `--apply` writes Firestore | `pnpm seed:apar-august [--apply]` |
| `delete-item-mappings.ts` | Delete all `productionFlowItemMappingsByLine` in batches of 450 | destructive, 3 second window before execution | `pnpm tsx scripts/delete-item-mappings.ts [--project=<id>] [--dry-run]` |
| `check-pva-cluster.ts` | Compare `buildPlanVsActualClusterAoa` against fixture `features/production-flow/output/mapping-group-cluster-2026-04.json` | read-only, exit 0/1/2 | `pnpm tsx scripts/check-pva-cluster.ts` |

Migrated `production-flow-monthly` datasets: `productionFlowRpWafer`, `RpWaferAwal`, `LhpInputFg`, `EepePershiftMonthly`, `EepeManualMonthly`, `BpRekapBs`, `RpWaferItems`, `RpWaferAwalItems`, `LhpInputFgItems`.

Run `--dry-run` first for `daily-report-draft` and `delete-item-mappings`. `migrate:projects` has no dry-run, confirm manually before you press enter.

### Analyze (Preset Validation)

14 read-only scripts in `analyze/`. Run them with `pnpm tsx scripts/analyze/<name>.ts`. They do not write to Firestore.

| Script | What it checks |
|--------|----------------|
| `analyze-input-files.ts` | Scan `features/production-flow/input/*.xlsx` range and first 5 rows |
| `analyze-bp-rekap-bs-match.ts` | `bp-rekap-bs` auto vs custom weekMode |
| `analyze-downtime-match.ts` | Daily downtime vs OEE |
| `analyze-lhp-match.ts` `analyze-lhp-raw-match.ts` | `extractInputFgRows` and `isLhpInputFgWorkbook` |
| `analyze-oee-entry-match.ts` `analyze-oee-report-match.ts` | OEE entry and report vs sanitized CSV |
| `analyze-rp-awal-match.ts` `analyze-rp-update-match.ts` | RP Awal and Update vs extraction |
| `analyze-entry-sanitization.ts` `2` `3` `analyze-entry-file.ts` | `data_only`, hidden rows and columns, `#REF!` to blank, empty row removal |
| `analyze-item-mappings.ts` | `ItemMappingByLine` and `ItemMappingCluster` clusters |

Use analyze results to debug `features/production-flow/model/presets/` and `features/production-flow/data/` before you change production logic.

### MPP (Python)

`mpp/README.md` is the source of truth. Summary:

- Monthly input `HKHT.xlsx` and `HL.xlsx` plus `MPP *.xlsx` in `01_JANUARI` through `07_JULI`.
- Output `Rekap_Harian_*.xlsx`, `Rekap_MPP_*.xlsx`, `Rekap_Selisih_*.xlsx` writes locally only.

```bash
python3 scripts/mpp/gen_rekap_monthly.py 03_MARET
python3 scripts/mpp/gen_rekap_mpp.py
python3 scripts/mpp/gen_rekap_selisih.py
```

Daily recap filter uses 3 AND rules: Work Group contains `Regu X` or `Rg X`, not `Bulanan` or `Ka Shift Makloon`, Attendance code and Job Title match the lists in `mpp/README.md`.

### OEE Sync (Playwright)

`oee-sync/README.md` is the source of truth. Summary:

```
oee-sync/
├── downtime-sync.ts       # main sync (--dry-run vs live)
├── audit-sync.ts          # audit MATCH/MISMATCH/MISSING/EXTRA
├── index.ts               # mapping test without browser
├── config/category-mapping.ts
└── lib/                   # portal-client, form-filler, category-mapper, regu/product-resolver
```

One-time setup:

```bash
pnpm install
npx playwright install chromium
# fill .env.local with OEE_PORTAL_NIK and OEE_PORTAL_PASSWORD
```

Safe workflow:

```bash
pnpm tsx scripts/oee-sync/index.ts                    # verify mapping G->1 H->3 I->2 and 4-level category
pnpm tsx scripts/oee-sync/downtime-sync.ts --dry-run  # preview without posting to portal
pnpm tsx scripts/oee-sync/audit-sync.ts               # compare CSV vs portal
# go live only when dry-run is clean
pnpm tsx scripts/oee-sync/downtime-sync.ts --date-from 2026-05-01 --date-to 2026-05-31
```

Live sync writes to the real portal at `https://otlink.ot.id`. Always dry-run first.

### Python (Sanitizer and Consolidation)

`scripts/python/AGENTS.md` defines venv boundaries. Summary:

| Tool | Entry | Output |
|------|-------|--------|
| Sanitizer | `sanitizer/sanitize_excel.py` via `scripts/python/venv/bin/python` | `<outdir>/<name>.sanitized.xlsx` + `<outdir>/<name>.csv/<sheet>.csv` + `report.json` |
| BSBB | `bsbb/consolidate_bsbb.py` | `output/consolidate_bsbb.xlsx` 15 metrics with calendar weeks |
| BSBK | `bsbk/consolidate_bsbk.py` | `output/consolidate_bsbk.xlsx` REKAP_BS Line09 18-24 |
| LHP | `lhp/extract_input_fg_minimal.py` | `output/input-fg-minimal.csv` Tgl/Line/Item/Actual |
| Gmail | `gmail-tools/gmail_tool.py` | read-only `auth/status/labels/search/read/download` |

Sanitizer example:

```bash
scripts/python/venv/bin/python scripts/python/sanitizer/sanitize_excel.py \
  --input "scripts/python/sanitizer/input/EEPE PND 21 FEBRUARI 2026.xlsx" \
  --outdir "scripts/python/sanitizer/output" \
  --sheets "PERSHIFT,PERIODICALLY" --verbose
```

Sanitizer uses `data_only=True`, drops hidden rows and columns, turns `#REF!` into blank, and removes empty rows. See `sanitizer/README.md` for `--sheets` `--row-empty-streak-stop` `--row-buffer` `--debug-cells` flags.

---

## Data Folders (Raw Drops)

`excel-data/` holds 4 monthly xlsx, `gla/` holds 3 xlsx for June to August 2026, `hiradc/` holds 1 HIRADC R0 xlsx. These are raw drops. Do not edit them directly for production, sanitize first through `python/sanitizer`. Do not commit raw output without sanitization.

---

## Safe vs Destructive

| Safe (read-only or merge) | Destructive (ask first) |
|---------------------------|-------------------------|
| `seed-quick-attendance` merge | `migrate-projects` deletes all projects |
| `check-pva-cluster` | `migrate-production-flow-monthly --force` overwrites target |
| `analyze/*` 14 scripts | `migrate-daily-report-draft` deletes `latest` |
| `oee-sync/index` `audit-sync` `downtime-sync --dry-run` | `delete-item-mappings` deletes all mappings |
| `python/*` writes to local `output/` only | `oee-sync downtime-sync` live writes to external portal |

When in doubt, run `--dry-run` or check `AGENTS.md` in this folder.

---

## Verification

After you change TypeScript:

```bash
pnpm lint
npx tsc --noEmit
```

Python has no global test runner. `gmail-tools` has `tests/` with 4 pytest cases, sanitizer validation uses `analyze/*`.

---

## Boundaries

- Do not import `scripts/` into the web app. Scripts and app build separately.
- Do not commit `venv/` `.venv/` `__pycache__/` `output/` `dist/` or sanitizer results you do not need.
- Do not hardcode absolute workspace paths in scripts, use `path.join(process.cwd(), ...)` or relative paths.

---

## Related Docs

- `scripts/python/AGENTS.md` venv and sanitizer boundaries
- `scripts/mpp/README.md` MPP filter and output format
- `scripts/oee-sync/README.md` sync flow and category mapping
- `scripts/python/sanitizer/README.md` complete sanitizer flags
- `AGENTS.md` at root for verification and deploy prohibitions
- `features/production-flow/` 278 files, the main domain that consumes script outputs

---

## Contact

Engineering (Project/RnD), PT Ultra Prima Abadi, Pandaan. For destructive migrations, coordinate with the Firestore admin first.
