import type { MachineHistoryLinePoint, MachineHistoryStats } from "./machine-history"

export interface MachineHistoryPrintRow {
  nomor: string
  tanggal: string
  jenis: string
  line: string
  tim: string
  kategori: string
  deskripsi: string
  downtime: number
  status: string
}

export interface MachineHistoryPrintInput {
  machineLabel: string
  machineNumberLabel?: string
  lineLabel?: string
  periodLabel: string
  dateLabel: string
  generatedLabel: string
  stats: MachineHistoryStats
  rows: MachineHistoryPrintRow[]
  lineComparison: MachineHistoryLinePoint[]
}

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

function renderKpi(label: string, value: string | number) {
  return `<div class="kpi"><span>${escapeHtml(label)}</span><b>${escapeHtml(value)}</b></div>`
}

function renderLineBars(lines: MachineHistoryLinePoint[]) {
  if (lines.length === 0) return '<p class="empty">Tidak ada data line pada periode ini.</p>'
  const max = Math.max(...lines.map((line) => line.downtime), 1)
  return lines.map((line) => {
    const width = Math.round((line.downtime / max) * 100)
    return `<div class="bar-row"><span class="bar-label">${escapeHtml(line.line)}</span><span class="bar-track"><span class="bar-fill" style="width:${width}%"></span></span><span class="bar-value">${escapeHtml(line.downtime)}</span></div>`
  }).join("")
}

function renderRows(rows: MachineHistoryPrintRow[]) {
  if (rows.length === 0) return '<tr><td colspan="8" class="empty">Tidak ada laporan untuk ditampilkan.</td></tr>'
  return rows.map((row) => `<tr>
    <td>${escapeHtml(row.nomor)}</td>
    <td>${escapeHtml(row.tanggal)}</td>
    <td>${escapeHtml(row.jenis)}</td>
    <td>${escapeHtml(row.line || "-")}</td>
    <td>${escapeHtml(row.tim || "-")}</td>
    <td class="num">${escapeHtml(row.downtime)}</td>
    <td>${escapeHtml(row.status)}</td>
    <td>${escapeHtml(row.deskripsi || "-")}</td>
  </tr>`).join("")
}

export function buildMachineHistoryPrintHtml(input: MachineHistoryPrintInput): string {
  const { stats } = input
  const machine = escapeHtml(input.machineLabel || "Semua mesin")
  const period = escapeHtml(input.periodLabel)
  const date = escapeHtml(input.dateLabel || "Seluruh tanggal dalam periode")
  const generated = escapeHtml(input.generatedLabel)
  const line = input.lineLabel ? `<br/>Line: ${escapeHtml(input.lineLabel)}` : ""
  const machineNumber = input.machineNumberLabel ? `<br/>No. mesin: ${escapeHtml(input.machineNumberLabel)}` : ""

  return `<!doctype html><html lang="id"><head><meta charset="utf-8"/><title>Riwayat Mesin ${machine}</title><style>
  @page{size:A5 landscape;margin:8mm}
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;background:#fff;color:#111;font-size:7pt}
  header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:0.4mm solid #111;padding-bottom:2mm;margin-bottom:2.5mm}
  h1{font-size:12pt;line-height:1.2}
  .meta{font-size:7pt;color:#444;text-align:right;line-height:1.5}
  .kpis{display:grid;grid-template-columns:repeat(5,1fr);gap:1.5mm;margin-bottom:2.5mm}
  .kpi{border:0.25mm solid #bbb;border-radius:1mm;padding:1.5mm}
  .kpi span{display:block;font-size:6.5pt;color:#555}
  .kpi b{display:block;font-size:10pt;margin-top:0.5mm}
  .section-title{font-size:8pt;font-weight:700;margin:2.5mm 0 1.5mm}
  .bars{display:grid;gap:1mm;margin-bottom:2mm}
  .bar-row{display:grid;grid-template-columns:26mm 1fr 12mm;gap:1.5mm;align-items:center}
  .bar-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .bar-track{height:2.5mm;background:#eee;border-radius:1mm}
  .bar-fill{display:block;height:2.5mm;background:#334155;border-radius:1mm}
  .bar-value{text-align:right;font-variant-numeric:tabular-nums}
  table{width:100%;border-collapse:collapse;table-layout:fixed}
  col:nth-child(1){width:24mm}col:nth-child(2){width:17mm}col:nth-child(3){width:18mm}col:nth-child(4){width:20mm}
  col:nth-child(5){width:24mm}col:nth-child(6){width:16mm}col:nth-child(7){width:18mm}
  th,td{border:0.25mm solid #bbb;padding:0.9mm;vertical-align:top;overflow-wrap:anywhere}
  th{background:#eee;text-align:left;font-size:6.5pt}
  td.num{text-align:right;font-variant-numeric:tabular-nums}
  tr{break-inside:avoid;page-break-inside:avoid}
  .empty{text-align:center;color:#666;padding:3mm}
  footer{margin-top:2.5mm;font-size:6.5pt;color:#555;border-top:0.25mm solid #ddd;padding-top:1.5mm}
  @media print{body{margin:0;print-color-adjust:exact;-webkit-print-color-adjust:exact}}
  </style></head><body>
  <header>
    <div><h1>Daftar Riwayat Mesin</h1><div class="meta">Dashboard efektivitas mesin</div></div>
    <div class="meta">Mesin: <b>${machine}</b>${machineNumber}${line}<br/>Periode: ${period}<br/>Tanggal: ${date}</div>
  </header>
  <div class="kpis">
    ${renderKpi("Total laporan", stats.total)}
    ${renderKpi("Total downtime WO", `${stats.downtimeMenit} menit`)}
    ${renderKpi("Rata-rata/WO", `${stats.rataRataDowntime} menit`)}
    ${renderKpi("LKM/PM selesai", `${stats.selesai}/${stats.workOrders}`)}
    ${renderKpi("% LKM/PM selesai", `${stats.persentaseSelesai}%`)}
  </div>
  <div class="section-title">Perbandingan downtime antar line (menit)</div>
  <div class="bars">${renderLineBars(input.lineComparison)}</div>
  <div class="section-title">Detail laporan</div>
  <table>
    <colgroup><col/><col/><col/><col/><col/><col/><col/><col/></colgroup>
    <thead><tr><th>Nomor</th><th>Tanggal</th><th>Jenis</th><th>Line</th><th>Tim</th><th>Downtime</th><th>Status</th><th>Uraian kendala</th></tr></thead>
    <tbody>${renderRows(input.rows)}</tbody>
  </table>
  <footer>Dicetak pada ${generated} · ${escapeHtml(stats.total)} laporan pada periode ini.</footer>
  <script>window.onload=function(){setTimeout(function(){window.print()},200)}<\/script>
  </body></html>`
}
