from __future__ import annotations

import argparse
from pathlib import Path

from sanitizer_core import sanitize_workbook, save_report_json


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Sanitize Excel files by keeping final values, removing hidden rows/cols, and blanking error cells."
    )

    input_group = parser.add_mutually_exclusive_group(required=True)
    input_group.add_argument("--input", type=str, help="Path to one .xlsx file")
    input_group.add_argument(
        "--input-dir", type=str, help="Path to directory containing .xlsx files"
    )

    parser.add_argument(
        "--outdir",
        type=str,
        default=str(Path(__file__).resolve().parent / "output"),
        help="Output directory for sanitized files, CSV exports, and report.json",
    )
    parser.add_argument(
        "--sheets",
        type=str,
        default="",
        help="Comma-separated sheet names to sanitize. Empty means all sheets.",
    )
    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Show per-sheet progress logs.",
    )
    parser.add_argument(
        "--debug-rows",
        action="store_true",
        help="Show row-level debug logs (hidden rows and dropped rows).",
    )
    parser.add_argument(
        "--debug-cells",
        action="store_true",
        help="Show cell-level debug logs for sanitized cells.",
    )
    parser.add_argument(
        "--progress-every",
        type=int,
        default=500,
        help="Print progress every N written rows when --verbose is enabled.",
    )
    parser.add_argument(
        "--max-cell-logs",
        type=int,
        default=2000,
        help="Maximum number of cell-level debug logs when --debug-cells is enabled.",
    )
    parser.add_argument(
        "--row-scan-col",
        type=int,
        default=1,
        help="Primary column index for effective row scan (default: 1/A).",
    )
    parser.add_argument(
        "--row-empty-streak-stop",
        type=int,
        default=500,
        help="Stop row scan after N consecutive empty rows (default: 500).",
    )
    parser.add_argument(
        "--row-buffer",
        type=int,
        default=50,
        help="Additional rows after last non-empty row (default: 50).",
    )
    parser.add_argument(
        "--max-source-rows",
        type=int,
        default=0,
        help="Optional hard cap for scanned source rows (0 disables cap).",
    )

    return parser.parse_args()


def collect_input_files(args: argparse.Namespace) -> list[Path]:
    if args.input:
        path = Path(args.input).resolve()
        if not path.exists() or path.suffix.lower() != ".xlsx":
            raise FileNotFoundError(f"Invalid --input file: {path}")
        return [path]

    input_dir = Path(args.input_dir).resolve()
    if not input_dir.exists() or not input_dir.is_dir():
        raise FileNotFoundError(f"Invalid --input-dir directory: {input_dir}")

    files = sorted(path for path in input_dir.glob("*.xlsx") if path.is_file())
    if not files:
        raise FileNotFoundError(f"No .xlsx files found in: {input_dir}")
    return files


def parse_selected_sheets(raw: str) -> set[str] | None:
    if not raw.strip():
        return None
    selected = {item.strip() for item in raw.split(",") if item.strip()}
    return selected or None


def main() -> int:
    args = parse_args()
    input_files = collect_input_files(args)
    outdir = Path(args.outdir).resolve()
    selected_sheets = parse_selected_sheets(args.sheets)

    reports = []

    for input_file in input_files:
        base_name = input_file.stem
        excel_out = outdir / f"{base_name}.sanitized.xlsx"
        csv_out_dir = outdir / f"{base_name}.csv"

        report = sanitize_workbook(
            input_path=input_file,
            output_excel_path=excel_out,
            output_csv_dir=csv_out_dir,
            selected_sheets=selected_sheets,
            verbose=args.verbose,
            debug_rows=args.debug_rows,
            debug_cells=args.debug_cells,
            progress_every=args.progress_every,
            max_cell_logs=args.max_cell_logs,
            row_scan_col=args.row_scan_col,
            row_empty_streak_stop=args.row_empty_streak_stop,
            row_buffer=args.row_buffer,
            max_source_rows=args.max_source_rows,
        )
        reports.append(report)

        totals = report.totals
        print(f"[OK] {input_file.name}")
        print(f"     sheets: {report.sheets_processed}")
        print(f"     hidden rows skipped: {totals['hidden_rows_skipped']}")
        print(f"     hidden cols skipped: {totals['hidden_cols_skipped']}")
        print(f"     error cells blanked: {totals['error_cells_blank']}")
        print(f"     rows written: {totals['rows_written']}")
        print(f"     output xlsx: {report.output_excel}")
        print(f"     output csv dir: {report.output_csv_dir}")

    report_path = outdir / "report.json"
    save_report_json(report_path, reports)
    print(f"\nReport saved: {report_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
