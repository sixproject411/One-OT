# Excel Sanitizer (Python)

This sanitizer:

- reads the **final value** from a workbook (`data_only=True`), not formulas
- removes all data from **hidden rows** and **hidden columns**
- replaces Excel error values (text that starts with `#`, for example `#REF!`, `#DIV/0!`) with **blank**
- drops rows that are empty after sanitization
- produces **Excel + CSV + report JSON** output

## File Locations

- CLI entry point: `scripts/python/sanitizer/sanitize_excel.py`
- Core sanitizer: `scripts/python/sanitizer/sanitizer_core.py`

## Prerequisites

Use the repository virtual environment:

`scripts/python/venv/bin/python`

Make sure `openpyxl` is available in the venv.

## How to Run

### 1) Single file

```bash
/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/venv/bin/python \
  /home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/sanitize_excel.py \
  --input "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/input/EEPE PND 21 FEBRUARI 2026.xlsx" \
  --outdir "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/output"
```

### 2) Batch a folder

```bash
/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/venv/bin/python \
  /home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/sanitize_excel.py \
  --input-dir "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/input" \
  --outdir "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/output"
```

### 3) Specific sheets only

```bash
/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/venv/bin/python \
  /home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/sanitize_excel.py \
  --input-dir "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/input" \
  --outdir "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/output" \
  --sheets "Input FG,PERSHIFT,PERIODICALLY,REKAP_BS"
```

### 3a) Sheet selection per file (recommended)

Use `--sheets` to run faster and target the sheets you need.

#### A. LHP Oracle file (focus on `Input FG`)

```bash
/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/venv/bin/python \
  /home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/sanitize_excel.py \
  --input "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/input/2. LHP Oracle All - Pandaan Februari 21 Februari 2026.xlsx" \
  --outdir "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/output" \
  --sheets "Input FG" \
  --row-empty-streak-stop 500 \
  --row-buffer 50 \
  --verbose
```

#### B. EEPE file (focus on `PERSHIFT` and `PERIODICALLY`)

```bash
/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/venv/bin/python \
  /home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/sanitize_excel.py \
  --input "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/input/EEPE PND 21 FEBRUARI 2026.xlsx" \
  --outdir "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/output" \
  --sheets "PERSHIFT,PERIODICALLY" \
  --verbose
```

#### C. BP Pandaan file (focus on `REKAP_BS`)

```bash
/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/venv/bin/python \
  /home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/sanitize_excel.py \
  --input "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/input/BP Pandaan Februari 2026 21 Februari 2026.xlsx" \
  --outdir "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/output" \
  --sheets "REKAP_BS" \
  --verbose
```

#### D. Free combinations (examples)

```bash
--sheets "Input FG,PERSHIFT"
--sheets "REKAP_BS,TRM_SPL"
--sheets "PERIODICALLY"
```

Notes:

- Sheet names must match the workbook exactly.
- Separate with commas. No extra spaces needed after commas.
- For large files, start with 1 to 2 sheets first.

### 4) Verbose and debug progress

```bash
/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/venv/bin/python \
  /home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/sanitize_excel.py \
  --input-dir "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/input" \
  --outdir "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/output" \
  --verbose \
  --debug-rows \
  --debug-cells \
  --progress-every 200 \
  --max-cell-logs 3000
```

Debug flag notes:

- `--verbose`: progress per sheet plus checkpoints every N rows
- `--debug-rows`: log when a row gets skipped (hidden) and when a row gets dropped because it is empty
- `--debug-cells`: log when a cell gets blanked (error `#...` or normalized empty token)
- `--progress-every`: progress interval when you use `--verbose`
- `--max-cell-logs`: cap cell log output to keep terminal output readable

## Performance Options (recommended for large files)

The sanitizer uses an effective row limit to avoid scanning millions of empty rows.

- `--row-scan-col` (default `1`): reference column for data scan (`1` means A)
- `--row-empty-streak-stop` (default `500`): stop scan after N consecutive empty rows
- `--row-buffer` (default `50`): add buffer after the last non-empty row
- `--max-source-rows` (default `0`): hard cap on source rows scanned (`0` means disabled)

Safe example for very large workbooks:

```bash
/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/venv/bin/python \
  /home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/sanitize_excel.py \
  --input "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/input/2. LHP Oracle All - Pandaan Februari 21 Februari 2026.xlsx" \
  --outdir "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/python/sanitizer/output" \
  --sheets "Input FG" \
  --row-scan-col 1 \
  --row-empty-streak-stop 500 \
  --row-buffer 50 \
  --verbose
```

## Output Shape

For each input file `<name>.xlsx`:

- Sanitized Excel: `<outdir>/<name>.sanitized.xlsx`
- CSV per sheet: `<outdir>/<name>.csv/<sheet>.csv`

Plus combined report:

- `<outdir>/report.json`

## Important Notes

- `openpyxl` **does not recalculate formulas**. The value used is the cached result stored in the Excel file.
- When a formula has no cached result, its value may be empty (`None`) in sanitizer output.
