import type { MachineHistoryStats } from "./machine-history"

export interface MachineHistoryPrintRow {
  nomor: string
  tanggal: string
  jenis: string
  line: string
  tim: string
  kategori: string
  deskripsi: string
  spareParts: string
  tindakan: string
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

function renderRows(rows: MachineHistoryPrintRow[]) {
  if (rows.length === 0) return '<tr><td colspan="10" class="empty">Tidak ada laporan untuk ditampilkan.</td></tr>'
  return rows.map((row) => `<tr>
    <td>${escapeHtml(row.nomor)}</td>
    <td>${escapeHtml(row.tanggal)}</td>
    <td>${escapeHtml(row.jenis)}</td>
    <td>${escapeHtml(row.line || "-")}</td>
    <td>${escapeHtml(row.tim || "-")}</td>
    <td class="num">${escapeHtml(row.downtime)}</td>
    <td>${escapeHtml(row.status)}</td>
    <td>${escapeHtml(row.deskripsi || "-")}</td>
    <td>${escapeHtml(row.tindakan || "-")}</td>
    <td>${escapeHtml(row.spareParts || "-")}</td>
  </tr>`).join("")
}

export function buildMachineHistoryPrintHtml(input: MachineHistoryPrintInput): string {
  const { stats } = input
  const generated = escapeHtml(input.generatedLabel)

  return `<!doctype html><html lang="id"><head><meta charset="utf-8"/><title>Riwayat Mesin ${escapeHtml(input.machineLabel || "Semua mesin")}</title><style>
  @page{size:A5 landscape;margin:8mm}
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;background:#fff;color:#111;font-size:7pt}
  .header-rule{border:none;border-top:0.6mm solid #111;margin:0 0 2.5mm 0}
  .kpis{display:grid;grid-template-columns:repeat(5,1fr);gap:1.5mm;margin-bottom:2.5mm}
  .kpi{border:0.25mm solid #bbb;border-radius:1mm;padding:1.5mm}
  .kpi span{display:block;font-size:6.5pt;color:#555}
  .kpi b{display:block;font-size:10pt;margin-top:0.5mm}
  .section-title{font-size:8pt;font-weight:700;margin:2.5mm 0 1.5mm;color:#111}
  .bars{display:grid;gap:1mm;margin-bottom:2mm}
  .bar-row{display:grid;grid-template-columns:26mm 1fr 12mm;gap:1.5mm;align-items:center}
  .bar-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .bar-track{height:2.5mm;background:#eee;border-radius:1mm}
  .bar-fill{display:block;height:2.5mm;background:#334155;border-radius:1mm}
  .bar-value{text-align:right;font-variant-numeric:tabular-nums}
  table{width:100%;border-collapse:collapse;table-layout:fixed}
  col:nth-child(1){width:20mm}col:nth-child(2){width:15mm}col:nth-child(3){width:15mm}col:nth-child(4){width:14mm}
  col:nth-child(5){width:18mm}col:nth-child(6){width:13mm}col:nth-child(7){width:15mm}col:nth-child(8){width:24mm}
  col:nth-child(9){width:24mm}col:nth-child(10){width:22mm}
  th,td{border:0.25mm solid #bbb;padding:0.9mm;vertical-align:top;overflow-wrap:anywhere}
  th{background:#eee;text-align:left;font-size:6.5pt}
  td.num{text-align:right;font-variant-numeric:tabular-nums}
  tr{break-inside:avoid;page-break-inside:avoid}
  .empty{text-align:center;color:#666;padding:3mm}
  footer{margin-top:2.5mm;font-size:6.5pt;color:#555;border-top:0.25mm solid #ddd;padding-top:1.5mm}
  .header-title{text-align:center;margin-bottom:2mm}
  .header-title h1{font-size:14pt;font-weight:800;text-transform:uppercase;letter-spacing:0.5px;margin:0 0 0.5mm 0;color:#111}
  .header-title .subtitle{font-size:7pt;color:#555;margin:0}
  .header-info{font-size:7pt;color:#333;line-height:1.7;margin-bottom:1.5mm}
  .info-row{margin-bottom:0.6mm}
  .info-label{font-weight:700;color:#111;display:inline-block;min-width:24mm}
  .header-rule{border:none;border-top:0.6mm solid #111;margin:0 0 2.5mm 0}
  @media print{body{margin:0;print-color-adjust:exact;-webkit-print-color-adjust:exact}}
  </style></head><body>
  <header>
    <div class="header-title">
      <h1>Daftar Riwayat Mesin</h1>
      <div class="subtitle">Dashboard Efektivitas Mesin</div>
    </div>
    <div class="header-info">
      <div class="info-row"><span class="info-label">Mesin:</span> <b>${escapeHtml(input.machineLabel || "Semua mesin")}</b>${input.machineNumberLabel ? ` · No. mesin: ${escapeHtml(input.machineNumberLabel)}` : ""}</div>
      <div class="info-row"><span class="info-label">Line:</span> ${escapeHtml(input.lineLabel || "-")}</div>
      <div class="info-row"><span class="info-label">Periode:</span> ${escapeHtml(input.periodLabel)}</div>
      <div class="info-row"><span class="info-label">Tanggal:</span> ${escapeHtml(input.dateLabel || "Seluruh tanggal dalam periode")}</div>
    </div>
    <div class="header-rule"></div>
  </header>
  <div class="kpis">
    ${renderKpi("Total laporan", stats.total)}
    ${renderKpi("Total downtime WO", `${stats.downtimeMenit} menit`)}
    ${renderKpi("Rata-rata/WO", `${stats.rataRataDowntime} menit`)}
    ${renderKpi("LKM/PM selesai", `${stats.selesai}/${stats.workOrders}`)}
    ${renderKpi("% LKM/PM selesai", `${stats.persentaseSelesai}%`)}
  </div>
  <div class="section-title">Detail laporan</div>
  <table>
    <colgroup><col/><col/><col/><col/><col/><col/><col/><col/></colgroup>
    <thead><tr><th>Nomor</th><th>Tanggal</th><th>Jenis</th><th>Line</th><th>Tim</th><th>Downtime</th><th>Status</th><th>Uraian kendala</th><th>Tindakan / Perbaikan</th><th>Spare parts</th></tr></thead>
    <tbody>${renderRows(input.rows)}</tbody>
  </table>
  <footer>Dicetak pada ${generated} · ${escapeHtml(stats.total)} laporan pada periode ini.</footer>
  <script>window.onload=function(){setTimeout(function(){window.print()},200)}<\/script>
  </body></html>`
}
