#!/usr/bin/env python3
"""Generate Rekap_Selisih = MPP - Harian for all months with both files."""

import os
import shutil
import subprocess
import zipfile
import xml.etree.ElementTree as ET

SKILL_DIR = "/home/iwandwp/.config/opencode/skills/minimax-xlsx"
WORK_DIR = "/tmp/xlsx_selisih_work"
BASE = "/home/iwandwp/catkin_ws/otgroup-dev/OT-UPA-Insight/scripts/mpp"

NS = {'s': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}

MONTHS = [
    ('03_MARET', 'Mar', 2026, 31),
    ('04_APRIL', 'Apr', 2026, 30),
    ('05_MEI', 'Mei', 2026, 31),
    ('06_JUNI', 'Jun', 2026, 30),
    ('07_JULI', 'Jul', 2026, 31),
    ('08_AGUSTUS', 'Agu', 2026, 31),
]


def read_recap(path):
    """Read recap xlsx via XML parsing. Returns (dates, {group: [values]})."""
    with zipfile.ZipFile(path) as z:
        ss = [si.find('s:t', NS).text or '' for si in ET.parse(z.open('xl/sharedStrings.xml')).findall('.//s:si', NS)]
        ws = ET.parse(z.open('xl/worksheets/sheet1.xml'))
        dates = []
        rows = {}
        for i, row in enumerate(ws.findall('.//s:row', NS)):
            cells = row.findall('s:c', NS)
            vals = []
            for c in cells:
                v = c.find('s:v', NS)
                if v is not None and v.text is not None:
                    vals.append(ss[int(v.text)] if c.get('t') == 's' else int(v.text))
                else:
                    vals.append('')
            if i == 0:
                dates = vals  # First row = dates
            elif vals and vals[0] in ['Regu 1', 'Regu 2', 'Regu 3', 'Total']:
                rows[vals[0]] = vals[1:]
        return dates, rows


def generate_selisih(folder, abbr, year, ndays):
    """Generate Rekap_Selisih for a month."""
    harian_path = f"{BASE}/{folder}/Rekap_Harian_{abbr}{year}.xlsx"
    mpp_path = f"{BASE}/{folder}/Rekap_MPP_{abbr}{year}.xlsx"
    output_path = f"{BASE}/{folder}/Rekap_Selisih_{abbr}{year}.xlsx"

    if not os.path.exists(harian_path):
        print(f"  SKIP: {harian_path} not found")
        return
    if not os.path.exists(mpp_path):
        print(f"  SKIP: {mpp_path} not found")
        return

    print(f"\n{'='*50}")
    print(f"Rekap Selisih {folder}")
    print(f"{'='*50}")

    dates_h, rows_h = read_recap(harian_path)
    dates_m, rows_m = read_recap(mpp_path)

    # Use dates from MPP (or Harian, they should match)
    raw_dates = dates_m if dates_m else dates_h
    # Filter out non-date strings (e.g. "Total" from source files with Total column)
    dates = [d for d in raw_dates if isinstance(d, str) and '-' in d]

    groups = ['Regu 1', 'Regu 2', 'Regu 3', 'Total']
    diff = {}
    for g in groups:
        h_vals = rows_h.get(g, [0] * ndays)
        m_vals = rows_m.get(g, [0] * ndays)
        while len(h_vals) < ndays:
            h_vals.append(0)
        while len(m_vals) < ndays:
            m_vals.append(0)
        diff[g] = [h_vals[i] - m_vals[i] for i in range(ndays)]

    # Build XML
    if os.path.exists(WORK_DIR):
        shutil.rmtree(WORK_DIR)
    shutil.copytree(f"{SKILL_DIR}/templates/minimal_xlsx", WORK_DIR)

    # Shared strings
    strings_out = ['']
    for d in dates:
        if isinstance(d, str) and d:
            strings_out.append(d)
        else:
            strings_out.append('')
    for g in groups:
        strings_out.append(g)

    count = len(strings_out)
    ss_xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
    ss_xml += f'<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="{count}" uniqueCount="{count}">\n'
    for s in strings_out:
        escaped = s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
        ss_xml += f'  <si><t>{escaped}</t></si>\n'
    ss_xml += '</sst>'
    with open(f"{WORK_DIR}/xl/sharedStrings.xml", 'w') as f:
        f.write(ss_xml)

    str_idx = {s: i for i, s in enumerate(strings_out)}

    def col_letter(n):
        result = ''
        while n > 0:
            n, rem = divmod(n - 1, 26)
            result = chr(65 + rem) + result
        return result

    ncols = len(dates)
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
        if isinstance(d, str) and d:
            cl = col_letter(i + 2)
            sheet_xml += f'      <c r="{cl}1" t="s" s="4"><v>{str_idx[d]}</v></c>\n'
    # Total header
    total_col = col_letter(len(dates) + 2)
    sheet_xml += f'      <c r="{total_col}1" t="s" s="4"><v>{str_idx["Total"]}</v></c>\n'
    sheet_xml += '    </row>\n'

    # Data rows
    for row_i, group in enumerate(groups):
        r = row_i + 2
        style = '4' if group == 'Total' else '0'
        sheet_xml += f'    <row r="{r}">\n'
        sheet_xml += f'      <c r="A{r}" t="s" s="4"><v>{str_idx[group]}</v></c>\n'
        for col_i in range(ndays):
            cl = col_letter(col_i + 2)
            val = diff[group][col_i]
            sheet_xml += f'      <c r="{cl}{r}" s="{style}"><v>{val}</v></c>\n'
        # Total column formula
        first_col = col_letter(2)  # B
        last_col = col_letter(ndays + 1)  # last date column
        total_col = col_letter(ndays + 2)  # Total column
        sheet_xml += f'      <c r="{total_col}{r}" s="{style}"><f>SUM({first_col}{r}:{last_col}{r})</f><v></v></c>\n'
        sheet_xml += f'    </row>\n'

    sheet_xml += '  </sheetData>\n'
    sheet_xml += '  <pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>\n'
    sheet_xml += '</worksheet>'

    with open(f"{WORK_DIR}/xl/worksheets/sheet1.xml", 'w') as f:
        f.write(sheet_xml)

    wb_xml = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
          xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Rekap Selisih" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>'''
    with open(f"{WORK_DIR}/xl/workbook.xml", 'w') as f:
        f.write(wb_xml)

    result = subprocess.run(
        ['python3', f'{SKILL_DIR}/scripts/xlsx_pack.py', WORK_DIR, output_path],
        capture_output=True, text=True
    )
    print(f"\n{result.stdout.strip()}")
    print(f"Output: {output_path}")

    # Print summary
    for g in groups:
        vals = diff[g]
        print(f"  {g}: {vals[:5]}... (total sum: {sum(vals)})")


if __name__ == '__main__':
    for folder, abbr, year, ndays in MONTHS:
        generate_selisih(folder, abbr, year, ndays)
