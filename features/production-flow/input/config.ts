export type ProductionFlowPresetKey =
  | "none"
  | "rp-wafer"
  | "lhp-input-fg"
  | "eepe"
  | "eepe-manual"
  | "bp-rekap-bs"
  | "oee-entry"
  | "oee-report"
  | "downtime"

export type ProductionFlowPresetModeKey = ProductionFlowPresetKey | "auto"

interface MarkerConfig {
  primary: string
  aliases: string[]
}

interface UploadPolicy {
  accept: string
  multiple: boolean
  browseLabel: string
}

interface PivotSchema {
  headerRowCount: number
  metaColCount: number
}

interface ProductionFlowInputConfig {
  customEndDaysInputDefault: string
  customEndDaysInputPlaceholder: string
  customEndDaysInputHelpText: string
  markers: {
    tgl: MarkerConfig
    hari: MarkerConfig
    item: MarkerConfig
    grand: MarkerConfig
    total: MarkerConfig
  }
  uploadPolicies: Record<ProductionFlowPresetModeKey, UploadPolicy>
  pivotSchemas: Record<ProductionFlowPresetKey, PivotSchema>
}

const DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG: ProductionFlowInputConfig = {
  customEndDaysInputDefault: "8,15,22",
  customEndDaysInputPlaceholder: "8,15,22",
  customEndDaysInputHelpText: "Format: comma separated (contoh 8,15,22). Sisa otomatis akhir bulan.",
  markers: {
    tgl: { primary: "TGL", aliases: ["TGL", "TANGGAL"] },
    hari: { primary: "HARI", aliases: ["HARI", "DAY"] },
    item: { primary: "ITEM", aliases: ["ITEM", "BARANG"] },
    grand: { primary: "GRAND", aliases: ["GRAND", "GRAND TOTAL"] },
    total: { primary: "TOTAL", aliases: ["TOTAL"] },
  },
  uploadPolicies: {
    auto: { accept: ".xls,.xlsx", multiple: true, browseLabel: "Browse .xls/.xlsx" },
    none: { accept: ".xlsx", multiple: false, browseLabel: "Browse .xlsx" },
    "rp-wafer": { accept: ".xlsx", multiple: false, browseLabel: "Browse .xlsx" },
    "lhp-input-fg": { accept: ".xlsx", multiple: false, browseLabel: "Browse .xlsx" },
    eepe: { accept: ".xlsx", multiple: true, browseLabel: "Browse .xlsx" },
    "eepe-manual": { accept: ".xls,.xlsx", multiple: true, browseLabel: "Browse .xls/.xlsx" },
    "bp-rekap-bs": { accept: ".xlsx", multiple: false, browseLabel: "Browse .xlsx" },
    "oee-entry": { accept: ".xlsx", multiple: false, browseLabel: "Browse .xlsx" },
    "oee-report": { accept: ".xls,.xlsx", multiple: false, browseLabel: "Browse .xls/.xlsx" },
    "downtime": { accept: ".xlsx", multiple: false, browseLabel: "Browse .xlsx" },
  },
  pivotSchemas: {
    none: { headerRowCount: 3, metaColCount: 3 },
    "rp-wafer": { headerRowCount: 3, metaColCount: 3 },
    "lhp-input-fg": { headerRowCount: 3, metaColCount: 3 },
    eepe: { headerRowCount: 3, metaColCount: 2 },
    "eepe-manual": { headerRowCount: 3, metaColCount: 2 },
    "bp-rekap-bs": { headerRowCount: 3, metaColCount: 4 },
    "oee-entry": { headerRowCount: 1, metaColCount: 8 },
    "oee-report": { headerRowCount: 1, metaColCount: 10 },
    "downtime": { headerRowCount: 1, metaColCount: 0 },
  },
}

function normalizeMarkerValue(value: unknown): string {
  return typeof value === "string" ? value.trim().toUpperCase() : ""
}

function markerMatches(value: unknown, marker: MarkerConfig): boolean {
  const normalized = normalizeMarkerValue(value)
  if (!normalized) return false
  return marker.aliases.includes(normalized)
}

function resolveUploadPolicy(mode: ProductionFlowPresetModeKey): UploadPolicy {
  return DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.uploadPolicies[mode]
}

function hasMonthlyDataRows(preset: ProductionFlowPresetKey, aoa: Array<Array<unknown>>): boolean {
  const schema = DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.pivotSchemas[preset]
  if (!schema || aoa.length <= schema.headerRowCount) return false

   if (preset === "downtime") {
    for (let rowIndex = schema.headerRowCount; rowIndex < aoa.length; rowIndex += 1) {
      const row = aoa[rowIndex]
      if (!row) continue

      const tanggal = row[0]
      const shift = row[1]
      const line = row[2]
      const mesin = row[4]

      const hasIdentity = [tanggal, shift, line, mesin].some(
        (value) => value !== null && value !== undefined && String(value).trim() !== "",
      )

      if (hasIdentity) {
        return true
      }
    }

    return false
  }

  for (let rowIndex = schema.headerRowCount; rowIndex < aoa.length; rowIndex += 1) {
    const row = aoa[rowIndex]
    if (!row) continue

    let hasMetaIdentity = false
    for (let col = 0; col < Math.min(schema.metaColCount, row.length); col += 1) {
      const value = row[col]
      if (value !== null && value !== undefined && String(value).trim() !== "") {
        hasMetaIdentity = true
        break
      }
    }
    if (!hasMetaIdentity) continue

    for (let col = schema.metaColCount; col < row.length; col += 1) {
      const value = row[col]
      if (typeof value === "number" && Number.isFinite(value) && Math.abs(value) > 1e-9) {
        return true
      }
    }
  }

  return false
}

export {
  DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG,
  markerMatches,
  normalizeMarkerValue,
  resolveUploadPolicy,
  hasMonthlyDataRows,
}
export type { MarkerConfig, UploadPolicy, PivotSchema, ProductionFlowInputConfig }
