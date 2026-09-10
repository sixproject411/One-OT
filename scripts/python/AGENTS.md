# Python scripts guide

This guide applies to `scripts/python/`. Read `../AGENTS.md` for scripts-wide safety rules.

## Editable files

Edit scripts and configuration under `sanitizer/`, `bsbb/`, `bsbk/`, `lhp/`, and `gmail-tools/` when required. Do not edit or commit `venv/`, any local `.venv/`, `__pycache__/`, `output/`, `dist/`, raw input workbooks, OAuth files, or generated results.

## Interpreter policy

Use interpreter matching tool location:

| Tool | Interpreter |
| --- | --- |
| Sanitizer | `scripts/python/venv/bin/python` |
| Gmail tools | `scripts/python/venv/bin/python` |
| BSBB | `scripts/python/bsbb/.venv/bin/python` |
| LHP | `scripts/python/lhp/.venv/bin/python` |
| BSBK | `scripts/python/venv/bin/python` when dependencies are available |
| MPP | `scripts/python/venv/bin/python` when dependencies are available |

The repo venv, `bsbb/.venv`, and `lhp/.venv` exist in this checkout. `bsbk/.venv` does not exist. The repo interpreter currently provides `pandas`, `openpyxl`, `google-auth`, and `google-api-python-client`. Do not install packages globally or assume another machine has them. No `requirements.txt` exists under `python/` or `gmail-tools/`; inspect imports and use an approved project environment when dependencies are missing.

## Sanitizer

Entry point: `sanitizer/sanitize_excel.py`. It reads cached values with `data_only=True`, removes hidden rows and columns, blanks Excel error values beginning with `#`, removes empty rows, and writes Excel, per-sheet CSV, and `report.json`.

```bash
scripts/python/venv/bin/python scripts/python/sanitizer/sanitize_excel.py \
  --input "scripts/python/sanitizer/input/EEPE PND 21 FEBRUARI 2026.xlsx" \
  --outdir scripts/python/sanitizer/output \
  --sheets "PERSHIFT,PERIODICALLY" --verbose
```

Use `--input` or `--input-dir` exactly one time. Other flags: `--outdir`, `--sheets`, `--verbose`, `--debug-rows`, `--debug-cells`, `--progress-every`, `--max-cell-logs`, `--row-scan-col`, `--row-empty-streak-stop`, `--row-buffer`, and `--max-source-rows`.

Outputs for input `<name>.xlsx`:

- `<outdir>/<name>.sanitized.xlsx`
- `<outdir>/<name>.csv/<sheet>.csv`
- `<outdir>/report.json`

`openpyxl` does not recalculate formulas. Sanitizer output uses cached workbook values.

## BSBB

Entry point: `bsbb/consolidate_bsbb.py`. It combines daily `PERSHIFT` and weekly `PERIODICALLY` workbooks into calendar or custom period reports.

```bash
scripts/python/bsbb/.venv/bin/python scripts/python/bsbb/consolidate_bsbb.py
scripts/python/bsbb/.venv/bin/python scripts/python/bsbb/consolidate_bsbb.py \
  --source-daily input/daily --source-weekly input/weekly \
  --period-mode custom --period-config period-map.json \
  --output-dir output --csv-name consolidate_bsbb.csv \
  --excel-name consolidate_bsbb.xlsx --line-format number
```

Flags: `--source-daily`, `--source-weekly`, `--sheet-daily`, `--sheet-weekly`, `--sheet-ytd`, `--period-mode` (`calendar` or `custom`), `--period-config`, `--output-dir`, `--csv-name`, `--excel-name`, and `--line-format` (`number` or `roman`). Defaults write `bsbb/output/consolidate_bsbb.csv` and `bsbb/output/consolidate_bsbb.xlsx`.

## BSBK

Entry point: `bsbk/consolidate_bsbk.py`. It reads one `REKAP_BS` workbook, extracts Line 09 and Lines 18 through 24 plus `Total`, and uses daily files for YTD lookup.

```bash
scripts/python/venv/bin/python scripts/python/bsbk/consolidate_bsbk.py \
  "scripts/python/bsbk/input/daily/BP Pandaan Januari 2026 21 Januari 2026.xlsx" \
  --sheet REKAP_BS --source-daily scripts/python/bsbk/input/daily \
  --output-dir scripts/python/bsbk/output
```

Flags: positional `excel_file`, `--sheet`, `--source-daily`, `--output-dir`, `--csv-name`, and `--excel-name`. Defaults output `consolidate_bsbk.csv` and `consolidate_bsbk.xlsx` in `bsbk/output`.

## LHP

Entry point: `lhp/extract_input_fg_minimal.py`. It extracts seven columns from `Input FG`: `Tgl`, `Line`, `Resources`, `Item No`, `Description`, `RP`, and `Actual Qty`.

```bash
scripts/python/lhp/.venv/bin/python scripts/python/lhp/extract_input_fg_minimal.py \
  --input "scripts/python/sanitizer/input/2. LHP Oracle All - Pandaan Februari 21 Februari 2026.xlsx" \
  --output scripts/python/lhp/output/input-fg-minimal.csv \
  --sheet "Input FG" --start-row 4 --empty-streak-stop 200
```

Required flags: `--input` and `--output`. Optional flags: `--sheet`, `--start-row`, and `--empty-streak-stop`. Output is CSV; command prints row count.

## Gmail tools

Entry point: `gmail-tools/gmail_tool.py`. Tool is read-only and uses Gmail scope `https://www.googleapis.com/auth/gmail.readonly`. Commands are `auth`, `status`, `labels`, `search`, `read`, and `download`.

Place OAuth client file at `scripts/python/gmail-tools/credentials.json`. `auth` writes `token.json` in the same directory. Never commit, share, or upload either file. `credentials.json` contains OAuth client identity; `token.json` contains account access tokens.

```bash
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py auth
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py status
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py labels --json
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py search \
  --query "has:attachment filename:xlsx" --max-results 10 --json
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py read \
  --message-id message_id --json --save output/message.json
scripts/python/venv/bin/python scripts/python/gmail-tools/gmail_tool.py download \
  --message-id message_id --outdir output/downloads
```

`search` flags: `-q/--query`, `--max-results`, `-d/--download`, `-o/--outdir`, `-j/--json`, and `-s/--save [PATH]`. `read` flags: `-m/--message-id`, `-j/--json`, and `-s/--save [PATH]`; IDs may be comma-separated. `download` flags: `-m/--message-id` and `-o/--outdir`. `labels` accepts `-j/--json`. Saved JSON defaults to `output/<command>-YYYYMMDD-HHMMSS.json`.

## Tests

Gmail tools contain four test modules under `gmail-tools/tests/`: authentication, service, parser, and CLI tests.

```bash
scripts/python/venv/bin/python -m pytest scripts/python/gmail-tools/tests
```

Other Python tools have no test runner. Validate sanitizer, BSBB, BSBK, and LHP outputs with their commands and relevant `scripts/analyze/` validators. Never treat generated output folders as source.
