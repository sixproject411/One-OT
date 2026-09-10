# Python tools

Python utilities under `scripts/python/` prepare workbook data and read Gmail without changing email. Use `AGENTS.md` for interpreter and edit boundaries.

## Tools

| Tool | Entry point | Main output |
| --- | --- | --- |
| Sanitizer | `sanitizer/sanitize_excel.py` | Sanitized XLSX, sheet CSV files, `report.json` |
| BSBB | `bsbb/consolidate_bsbb.py` | `consolidate_bsbb.csv`, `consolidate_bsbb.xlsx` |
| BSBK | `bsbk/consolidate_bsbk.py` | `consolidate_bsbk.csv`, `consolidate_bsbk.xlsx` |
| LHP | `lhp/extract_input_fg_minimal.py` | `input-fg-minimal.csv` |
| Gmail | `gmail-tools/gmail_tool.py` | Terminal results, JSON, or downloaded attachments |

## Interpreter

- Sanitizer and Gmail: `scripts/python/venv/bin/python`
- BSBB: `scripts/python/bsbb/.venv/bin/python`
- LHP: `scripts/python/lhp/.venv/bin/python`
- BSBK and MPP: `scripts/python/venv/bin/python` when dependencies are available

This checkout has repo, BSBB, and LHP interpreters. It has no `bsbk/.venv`. Repo venv currently includes `pandas`, `openpyxl`, `google-auth`, and `google-api-python-client`. No Python requirements file exists in this tree. Do not assume global packages or install globally.

## Safety and credentials

Do not edit or commit `venv/`, `.venv/`, `__pycache__/`, `output/`, generated CSV/XLSX files, raw input workbooks, `credentials.json`, or `token.json`. Gmail access is read-only. Store OAuth client credentials at `gmail-tools/credentials.json`; `auth` creates `gmail-tools/token.json`. Both files are gitignored and must remain local.

## Further commands

See `AGENTS.md` for complete flags and examples. The authoritative subfolder references are `sanitizer/README.md`, `../mpp/README.md`, and `../oee-sync/README.md`.

Run Gmail tests with:

```bash
scripts/python/venv/bin/python -m pytest scripts/python/gmail-tools/tests
```

No general test runner exists for sanitizer, BSBB, BSBK, LHP, or MPP. Use command summaries and read-only `scripts/analyze/` validators.
