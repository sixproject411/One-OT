# AGENTS.md — Python Scripts Subtree Guide

**Location:** `scripts/python/`

---

## Scope & Boundaries
- Applies ONLY to `scripts/python/` subtree.
- **Editable:** Scripts/configs in `sanitizer/`, `bsbb/`, `bsbk/`, `lhp/`, `web/` (if present), and JSON config files.
- **Do NOT edit/commit:**
  - `venv/` (repo venv), any `.venv/` under subfolders (e.g., `bsbb/.venv/`, `lhp/.venv/`)
  - Any `__pycache__/` directories
  - Any `output/`, `dist/`, or sanitizer result folders

---

## Virtual Environment
- Use only the repo venv: `scripts/python/venv/`
- **Prefer:** `scripts/python/venv/bin/python` (never hardcode absolute workspace paths)
- Never install packages globally or outside this venv for sanitizer workflows.

---

## Sanitizer Workflow
- Entry points: `sanitizer/sanitize_excel.py` (CLI), `sanitizer/sanitizer_core.py` (core)

### Example: Single File
```bash
scripts/python/venv/bin/python scripts/python/sanitizer/sanitize_excel.py \
  --input "/path/to/input.xlsx" \
  --outdir "/path/to/output-dir"
```

### Example: Specific Sheets & Debug
```bash
scripts/python/venv/bin/python scripts/python/sanitizer/sanitize_excel.py \
  --input "/path/to/input.xlsx" \
  --outdir "/path/to/output-dir" \
  --sheets "Input FG,PERSHIFT" \
  --verbose --debug-rows --debug-cells
```
- Sheet names: comma-separated list; spaces are allowed in names, but avoid extra spaces after commas. For large files, start with 1–2 sheets.
- See `sanitizer/README.md` for all flags (performance, debug, etc).

---

## Outputs & Rules
- Outputs: `<outdir>/<name>.sanitized.xlsx`, `<outdir>/<name>.csv/<sheet>.csv`, `<outdir>/report.json`
- Never edit/commit anything in `venv/`, any `.venv/`, `__pycache__/`, or output folders.
- Do not hand-edit generated sanitizer outputs.
- Always use the venv Python for all sanitizer operations.
- If unsure, check `sanitizer/README.md` for authoritative commands/flags.

---

See /AGENTS.md for repo-wide rules and verification commands. This file only adds scripts/python-specific guidance.
