#!/usr/bin/env python3
"""Generate horizontal daily attendance recap for any month."""

import pandas as pd
import re
import datetime
import sys
import os
import xml.etree.ElementTree as ET

# === CONFIG ===
BASE_DIR = "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/mpp"
SKILL_DIR = "/home/iwandwp/.config/opencode/skills/minimax-xlsx"
WORK_DIR = "/tmp/xlsx_work"

VALID_ATTENDANCE = ['HDIR - Hadir', 'IMSSG - Izin Masuk Siang', 'TLMBT - Terlambat', 'HOVT - Holiday Overtime']
VALID_JOB_TITLES = ['Daily Worker of Production', 'Operator Staff (NS)', 'Day Pay Worker']

MONTH_MAP = {
    '02_FEBRUARI': ('Feb', 2, 2026, 28),
    '03_MARET': ('Mar', 3, 2026, 31),
    '04_APRIL': ('Apr', 4, 2026, 30),
    '05_MEI': ('Mei', 5, 2026, 31),
    '06_JUNI': ('Jun', 6, 2026, 30),
    '07_JULI': ('Jul', 7, 2026, 31),
    '08_AGUSTUS': ('Agu', 8, 2026, 31),
}


def detect_sheet_and_columns(path):
    """Auto-detect sheet name and column positions."""
    import openpyxl
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    ws = wb.active
    sheet_name = ws.title
    
    # Read header row
    header = [cell.value for cell in next(ws.iter_rows(min_row=1, max_row=1))]
    wb.close()
    
    # Find column indices by name
    col_map = {}
    for i, name in enumerate(header):
        if name is None:
            continue
        name = str(name).strip()
        if name == 'Attendance (In)':
            col_map['att_in'] = i
        elif name == 'Job Title Name':
            col_map['job_title'] = i
        elif name in ('Work Group', 'Work Group Name'):
            col_map['work_group'] = i
        elif name == 'Attendance Date':
            col_map['date'] = i
    
    return sheet_name, col_map


def load_month_data(month_folder):
    """Load and combine HKHT + HL data for a month."""
    source_dir = f"{BASE_DIR}/{month_folder}"
    frames = []
    
    for src in ['HKHT', 'HL']:
        path = f"{source_dir}/{src}.xlsx"
        sheet_name, col_map = detect_sheet_and_columns(path)
        print(f"  {src}: sheet='{sheet_name}', cols={col_map}")
        
        df = pd.read_excel(path, sheet_name=sheet_name, header=0).iloc[1:].reset_index(drop=True)
        
        # Standardize column names
        df.columns = [str(c).strip() if c else f'_unnamed_{i}' for i, c in enumerate(df.columns)]
        
        # Rename to standard names if needed
        rename_map = {}
        for std_name in ['Attendance (In)', 'Job Title Name', 'Attendance Date']:
            if std_name in df.columns:
                rename_map[std_name] = std_name
        # Handle Work Group / Work Group Name
        if 'Work Group Name' in df.columns and 'Work Group' not in df.columns:
            df['Work Group'] = df['Work Group Name']
        
        frames.append(df)
    
    return pd.concat(frames, ignore_index=True)


def classify_group(wg):
    """Classify work group into Regu 1/2/3 or None (exclude)."""
    if pd.isna(wg):
        return None
    wg = str(wg)
    if 'Bulanan' in wg:
        return None
    if 'Makloon' in wg:
        return None
    m = re.search(r'(?:Regu|Rg)\s*(\d+)', wg)
    return f"Regu {m.group(1)}" if m else None


def generate_recap(month_folder):
    """Generate the recap xlsx for a given month folder."""
    month_code, month_num, year, num_days = MONTH_MAP[month_folder]
    print(f"\n{'='*50}")
    print(f"Generating recap for {month_folder}")
    print(f"{'='*50}")
    
    # Load data
    print("Loading data...")
    df = load_month_data(month_folder)
    print(f"  Total raw records: {len(df)}")
    
    # Filter 1: Attendance (In)
    df = df[df['Attendance (In)'].isin(VALID_ATTENDANCE)].copy()
    print(f"  After Attendance (In) filter: {len(df)}")
    
    # Filter 2: Job Title
    df = df[df['Job Title Name'].isin(VALID_JOB_TITLES)].copy()
    print(f"  After Job Title filter: {len(df)}")
    
    # Filter 3: Group classification
    df['Group'] = df['Work Group'].apply(classify_group)
    df = df[df['Group'].notna()].copy()
    print(f"  After Group filter: {len(df)}")
    
    print(f"\n  Group distribution:")
    for g, c in df['Group'].value_counts().items():
        print(f"    {g}: {c}")
    
    # Create pivot
    df['Date'] = pd.to_datetime(df['Attendance Date']).dt.date
    pivot = df.groupby(['Group', 'Date']).size().unstack(fill_value=0)
    pivot = pivot.reindex(['Regu 1', 'Regu 2', 'Regu 3'])
    
    # All dates in month
    all_dates = [datetime.date(year, month_num, d) for d in range(1, num_days + 1)]
    pivot = pivot.reindex(columns=all_dates, fill_value=0)
    
    # Total row
    pivot.loc['Total'] = pivot.sum()
    
    total_count = int(pivot.loc['Total'].sum())
    print(f"\n  Pivot: {pivot.shape[0]} rows x {pivot.shape[1]} cols")
    print(f"  Total: {total_count}")
    
    # === Generate XML ===
    # Copy template
    import shutil
    if os.path.exists(WORK_DIR):
        shutil.rmtree(WORK_DIR)
    shutil.copytree(f"{SKILL_DIR}/templates/minimal_xlsx", WORK_DIR)
    
    # sharedStrings
    strings = [""]
    for d in pivot.columns:
        strings.append(d.strftime("%d-%b"))
    for g in pivot.index:
        strings.append(g)
    strings.append("Total")  # Total column header
    
    count = len(strings)
    ss_xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
    ss_xml += f'<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="{count}" uniqueCount="{count}">\n'
    for s in strings:
        escaped = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
        ss_xml += f'  <si><t>{escaped}</t></si>\n'
    ss_xml += '</sst>'
    with open(f"{WORK_DIR}/xl/sharedStrings.xml", "w") as f:
        f.write(ss_xml)
    
    str_idx = {s: i for i, s in enumerate(strings)}
    
    def col_letter(n):
        result = ""
        while n > 0:
            n, rem = divmod(n - 1, 26)
            result = chr(65 + rem) + result
        return result
    
    # Worksheet
    ncols = len(pivot.columns)
    sheet_xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
    sheet_xml += '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">\n'
    sheet_xml += '  <sheetViews><sheetView workbookViewId="0">\n'
    sheet_xml += '    <pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/>\n'
    sheet_xml += '  </sheetView></sheetViews>\n'
    sheet_xml += '  <sheetFormatPr defaultRowHeight="15"/>\n'
    sheet_xml += '  <cols>\n'
    sheet_xml += '    <col min="1" max="1" width="10" customWidth="1"/>\n'
    sheet_xml += f'    <col min="2" max="{ncols+2}" width="7" customWidth="1"/>\n'
    sheet_xml += '  </cols>\n'
    sheet_xml += '  <sheetData>\n'
    
    # Header row
    sheet_xml += '    <row r="1" ht="18" customHeight="1">\n'
    sheet_xml += f'      <c r="A1" t="s" s="4"><v>{str_idx[""]}</v></c>\n'
    for i, d in enumerate(pivot.columns):
        cl = col_letter(i + 2)
        sheet_xml += f'      <c r="{cl}1" t="s" s="4"><v>{str_idx[d.strftime("%d-%b")]}</v></c>\n'
    # Total header
    total_col = col_letter(len(pivot.columns) + 2)
    sheet_xml += f'      <c r="{total_col}1" t="s" s="4"><v>{str_idx["Total"]}</v></c>\n'
    sheet_xml += '    </row>\n'
    
    # Data rows
    for row_i, group in enumerate(pivot.index):
        r = row_i + 2
        style = "4" if group == "Total" else "0"
        sheet_xml += f'    <row r="{r}">\n'
        sheet_xml += f'      <c r="A{r}" t="s" s="4"><v>{str_idx[group]}</v></c>\n'
        for col_i, d in enumerate(pivot.columns):
            cl = col_letter(col_i + 2)
            val = int(pivot.loc[group, d])
            sheet_xml += f'      <c r="{cl}{r}" s="{style}"><v>{val}</v></c>\n'
        # Total column formula
        first_col = col_letter(2)  # B
        last_col = col_letter(len(pivot.columns) + 1)  # last date column
        total_col = col_letter(len(pivot.columns) + 2)  # Total column
        sheet_xml += f'      <c r="{total_col}{r}" s="{style}"><f>SUM({first_col}{r}:{last_col}{r})</f><v></v></c>\n'
        sheet_xml += f'    </row>\n'
    
    sheet_xml += '  </sheetData>\n'
    sheet_xml += '  <pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>\n'
    sheet_xml += '</worksheet>'
    
    with open(f"{WORK_DIR}/xl/worksheets/sheet1.xml", "w") as f:
        f.write(sheet_xml)
    
    # Update workbook sheet name
    wb_xml = f'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
          xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Rekap Harian" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>'''
    with open(f"{WORK_DIR}/xl/workbook.xml", "w") as f:
        f.write(wb_xml)
    
    # Pack
    import subprocess
    output_path = f"{BASE_DIR}/{month_folder}/Rekap_Harian_{month_code}2026.xlsx"
    result = subprocess.run(
        ['python3', f'{SKILL_DIR}/scripts/xlsx_pack.py', WORK_DIR, output_path],
        capture_output=True, text=True
    )
    print(f"\n  {result.stdout.strip()}")
    print(f"  Output: {output_path}")
    
    return output_path


if __name__ == '__main__':
    if len(sys.argv) < 2:
        # Process all months
        for folder in MONTH_MAP:
            generate_recap(folder)
    else:
        for folder in sys.argv[1:]:
            if folder in MONTH_MAP:
                generate_recap(folder)
            else:
                print(f"Unknown folder: {folder}")
                print(f"Available: {list(MONTH_MAP.keys())}")
