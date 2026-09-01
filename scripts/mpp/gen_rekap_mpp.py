#!/usr/bin/env python3
"""Generate horizontal daily recap from MPP (Manpower Planning) xlsx.

Auto-detects data columns and sheet mapping via XML parsing.
Works for both March and April 2026 formats.
"""

import zipfile
import xml.etree.ElementTree as ET
import re
import shutil
import subprocess
import os
import datetime

# === CONFIG ===
SKILL_DIR = "/home/iwandwp/.config/opencode/skills/minimax-xlsx"
WORK_DIR = "/tmp/xlsx_work"

REGU_MAP = {'1/G': 'Regu 1', '2/H': 'Regu 2', '3/I': 'Regu 3'}
NS = {'s': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}


def load_shared_strings(z):
    """Load shared strings from xlsx zip."""
    ss_xml = z.read('xl/sharedStrings.xml').decode()
    ss_root = ET.fromstring(ss_xml)
    return [si.find('s:t', NS).text or '' for si in ss_root.findall('.//s:si', NS)]


def get_sheet_map(z):
    """Map sheet names to XML file paths."""
    wb_xml = z.read('xl/workbook.xml').decode()
    sheets = re.findall(r'<sheet name="([^"]+)"[^>]*r:id="(rId\d+)"', wb_xml)
    rels = z.read('xl/_rels/workbook.xml.rels').decode()
    rmap = dict(re.findall(r'Id="(rId\d+)"[^>]*Target="([^"]+)"', rels))
    return {name: 'xl/' + rmap.get(rid, '') for name, rid in sheets}


def get_cell_value(cell, strings):
    """Extract value from a cell element, handling shared strings."""
    v = cell.find('s:v', NS)
    if v is None or v.text is None:
        return None
    t = cell.get('t', '')
    if t == 's':
        return strings[int(v.text)]
    try:
        return int(v.text)
    except (ValueError, TypeError):
        return v.text


def extract_sheet_data(xml_data, strings):
    """Extract per-regu totals and grand total from a sheet's XML.

    Auto-detects:
    - TOTAL row position
    - Data columns (F-K)
    - Sub-header rows to skip
    """
    root = ET.fromstring(xml_data)
    regu_totals = {'Regu 1': 0, 'Regu 2': 0, 'Regu 3': 0}
    grand_total = 0
    current_regu = None
    total_row_rn = None

    # Pass 1: find TOTAL row
    for row in root.findall('.//s:row', NS):
        rn = int(row.get('r'))
        for c in row.findall('s:c', NS):
            val = get_cell_value(c, strings)
            if val == 'TOTAL':
                total_row_rn = rn
                break
        if total_row_rn:
            break

    if not total_row_rn:
        return regu_totals, 0

    # Pass 2: get grand total from TOTAL row (col L, or sum F-K if L empty)
    for row in root.findall('.//s:row', NS):
        if int(row.get('r')) != total_row_rn:
            continue
        l_val = None
        fk_sum = 0
        for c in row.findall('s:c', NS):
            ref = c.get('r', '')
            col = re.match(r'([A-Z]+)', ref)
            if col:
                col_name = col.group(1)
                val = get_cell_value(c, strings)
                if isinstance(val, int):
                    if col_name == 'L':
                        l_val = val
                    elif col_name in 'FGHIJK':
                        fk_sum += val
        grand_total = l_val if l_val is not None else fk_sum
        break

    # Pass 3: process data rows (skip sub-header and TOTAL)
    for row in root.findall('.//s:row', NS):
        rn = int(row.get('r'))
        if rn >= total_row_rn:
            break
        if rn < 4:  # skip header rows
            continue

        cells = row.findall('s:c', NS)

        # Detect sub-header row: has "HT" or "HK" or "HL" in F-K columns
        is_subheader = False
        for c in cells:
            ref = c.get('r', '')
            col = re.match(r'([A-Z]+)', ref)
            if col and col.group(1) in 'FGHIJK':
                val = get_cell_value(c, strings)
                if val in ('HT', 'HK', 'HL', 'In line', 'Alokasi lain-lain'):
                    is_subheader = True
                    break
        if is_subheader:
            continue

        # Extract Regu from col D
        for c in cells:
            ref = c.get('r', '')
            if ref.startswith('D'):
                val = get_cell_value(c, strings)
                if val and str(val) in REGU_MAP:
                    current_regu = REGU_MAP[str(val)]
                break

        # Sum F-K values (indices 5-10)
        if current_regu:
            for c in cells:
                ref = c.get('r', '')
                col = re.match(r'([A-Z]+)', ref)
                if col and col.group(1) in 'FGHIJK':
                    val = get_cell_value(c, strings)
                    if isinstance(val, int) and val != 0:
                        regu_totals[current_regu] += val

    return regu_totals, grand_total


def find_sheet_name(sheet_map, day, month_abbr, year):
    """Find the correct sheet name for a given date."""
    # Try exact match first: "1 Apr", "2 Mar", etc.
    exact = f'{day} {month_abbr}'
    if exact in sheet_map:
        return exact
    # Try with leading zero: "01 Apr"
    padded = f'{day:02d} {month_abbr}'
    if padded in sheet_map:
        return padded
    # Try full month name variants, but only if no year or matching year
    for name in sheet_map:
        if name.startswith(f'{day} ') and month_abbr.lower() in name.lower():
            # Skip sheets with a different year (e.g. "31 mei 2023" when we want 2026)
            year_match = re.search(r'\b(20\d{2})\b', name)
            if year_match and int(year_match.group(1)) != year:
                continue
            return name
    return None


def generate_recap(mpp_file, output_file, month_abbr, month_num, year, num_days):
    """Generate the MPP recap xlsx."""
    print(f"Reading {mpp_file}...")
    dates = []
    data = {}

    with zipfile.ZipFile(mpp_file) as z:
        strings = load_shared_strings(z)
        sheet_map = get_sheet_map(z)

        print(f"  Total sheets: {len(sheet_map)}")

        for day in range(1, num_days + 1):
            d = datetime.date(year, month_num, day)
            dates.append(d)

            sname = find_sheet_name(sheet_map, day, month_abbr, year)
            if sname:
                xml_data = z.read(sheet_map[sname]).decode()
                regu_totals, grand_total = extract_sheet_data(xml_data, strings)
                regu_totals['grand'] = grand_total
                data[d] = regu_totals
                print(f"  {sname}: R1={regu_totals['Regu 1']}, R2={regu_totals['Regu 2']}, R3={regu_totals['Regu 3']}, Total={grand_total}")
            else:
                data[d] = {'Regu 1': 0, 'Regu 2': 0, 'Regu 3': 0, 'grand': 0}
                print(f"  {day} {month_abbr}: NOT FOUND - using 0")

    # === Generate XML ===
    if os.path.exists(WORK_DIR):
        shutil.rmtree(WORK_DIR)
    shutil.copytree(f"{SKILL_DIR}/templates/minimal_xlsx", WORK_DIR)

    # Build sharedStrings
    strings_out = [""]  # index 0
    for d in dates:
        strings_out.append(d.strftime("%d-%b"))
    for label in ['Regu 1', 'Regu 2', 'Regu 3', 'Total']:
        strings_out.append(label)

    count = len(strings_out)
    ss_xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
    ss_xml += f'<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="{count}" uniqueCount="{count}">\n'
    for s in strings_out:
        escaped = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
        ss_xml += f'  <si><t>{escaped}</t></si>\n'
    ss_xml += '</sst>'
    with open(f"{WORK_DIR}/xl/sharedStrings.xml", "w") as f:
        f.write(ss_xml)

    str_idx = {s: i for i, s in enumerate(strings_out)}

    def col_letter(n):
        result = ""
        while n > 0:
            n, rem = divmod(n - 1, 26)
            result = chr(65 + rem) + result
        return result

    # Worksheet
    ncols = len(dates)
    groups = ['Regu 1', 'Regu 2', 'Regu 3', 'Total']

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
    for i, d in enumerate(dates):
        cl = col_letter(i + 2)
        sheet_xml += f'      <c r="{cl}1" t="s" s="4"><v>{str_idx[d.strftime("%d-%b")]}</v></c>\n'
    # Total header
    total_col = col_letter(len(dates) + 2)
    sheet_xml += f'      <c r="{total_col}1" t="s" s="4"><v>{str_idx["Total"]}</v></c>\n'
    sheet_xml += '    </row>\n'

    # Data rows
    for row_i, group in enumerate(groups):
        r = row_i + 2
        style = "4" if group == "Total" else "0"
        sheet_xml += f'    <row r="{r}">\n'
        sheet_xml += f'      <c r="A{r}" t="s" s="4"><v>{str_idx[group]}</v></c>\n'
        for col_i, d in enumerate(dates):
            cl = col_letter(col_i + 2)
            if group == "Total":
                val = data[d]['grand']
            else:
                val = data[d][group]
            sheet_xml += f'      <c r="{cl}{r}" s="{style}"><v>{val}</v></c>\n'
        # Total column formula
        first_col = col_letter(2)  # B
        last_col = col_letter(len(dates) + 1)  # last date column
        total_col = col_letter(len(dates) + 2)  # Total column
        sheet_xml += f'      <c r="{total_col}{r}" s="{style}"><f>SUM({first_col}{r}:{last_col}{r})</f><v></v></c>\n'
        sheet_xml += f'    </row>\n'

    sheet_xml += '  </sheetData>\n'
    sheet_xml += '  <pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>\n'
    sheet_xml += '</worksheet>'

    with open(f"{WORK_DIR}/xl/worksheets/sheet1.xml", "w") as f:
        f.write(sheet_xml)

    # Update workbook
    wb_xml = f'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
          xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Rekap MPP" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>'''
    with open(f"{WORK_DIR}/xl/workbook.xml", "w") as f:
        f.write(wb_xml)

    # Pack
    result = subprocess.run(
        ['python3', f'{SKILL_DIR}/scripts/xlsx_pack.py', WORK_DIR, output_file],
        capture_output=True, text=True
    )
    print(f"\n{result.stdout.strip()}")
    print(f"Output: {output_file}")


if __name__ == '__main__':
    BASE = "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/mpp"

    generate_recap(
        mpp_file=f"{BASE}/03_MARET/MPP MARET 2026.xlsx",
        output_file=f"{BASE}/03_MARET/Rekap_MPP_Mar2026.xlsx",
        month_abbr='Mar', month_num=3, year=2026, num_days=31
    )

    print("\n" + "=" * 50)

    generate_recap(
        mpp_file=f"{BASE}/04_APRIL/MPP APRIL 2026.xlsx",
        output_file=f"{BASE}/04_APRIL/Rekap_MPP_Apr2026.xlsx",
        month_abbr='Apr', month_num=4, year=2026, num_days=30
    )

    print("\n" + "=" * 50)

    generate_recap(
        mpp_file=f"{BASE}/05_MEI/MPP MEI 2026.xlsx",
        output_file=f"{BASE}/05_MEI/Rekap_MPP_Mei2026.xlsx",
        month_abbr='Mei', month_num=5, year=2026, num_days=31
    )

    print("\n" + "=" * 50)

    generate_recap(
        mpp_file=f"{BASE}/06_JUNI/MPP JUNI 2026.xlsx",
        output_file=f"{BASE}/06_JUNI/Rekap_MPP_Jun2026.xlsx",
        month_abbr='Juni', month_num=6, year=2026, num_days=30
    )

    print("\n" + "=" * 50)

    generate_recap(
        mpp_file=f"{BASE}/07_JULI/MPP JULI 2026.xlsx",
        output_file=f"{BASE}/07_JULI/Rekap_MPP_Jul2026.xlsx",
        month_abbr='Juli', month_num=7, year=2026, num_days=31
    )

    print("\n" + "=" * 50)

    generate_recap(
        mpp_file=f"{BASE}/08_AGUSTUS/MPP AGUSTUS 2026.xlsx",
        output_file=f"{BASE}/08_AGUSTUS/Rekap_MPP_Agu2026.xlsx",
        month_abbr='Agustus', month_num=8, year=2026, num_days=31
    )
