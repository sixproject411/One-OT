export type ProductionFlowPresetKey =
  | "none"
  | "attendance"
  | "attendance-manual"
  | "employee-database"
  | "rp-wafer"
  | "lhp-input-fg"
  | "eepe"
  | "eepe-per-gramasi"
  | "eepe-manual"
  | "bp-rekap-bs"
  | "estimasi-bs"
  | "oee-entry"
  | "oee-report"
  | "oee-master-capacity"
  | "downtime"
  | "mpp"
  | "mpp-tk"

export type ProductionFlowPresetId = Exclude<ProductionFlowPresetKey, "none">

export type ProductionFlowPresetModeKey = ProductionFlowPresetKey | "auto"

export type ProductionFlowBundleSlotId =
  | "attendance"
  | "attendance-manual"
  | "employee-database"
  | "rp-wafer-awal"
  | "rp-wafer-update"
  | "lhp-oracle"
  | "eepe"
  | "eepe-per-gramasi"
  | "eepe-manual"
  | "bp-rekap-bs"
  | "estimasi-bs"
  | "oee-entry"
  | "oee-report"
  | "oee-master-capacity"
  | "downtime"
  | "mpp"
  | "mpp-tk"


export const MPP_ITEM_SOURCE_LABELS = {
  rencana: "MPP Rencana",
  real: "MPP Real",
} as const

export type MppItemSourceKey = keyof typeof MPP_ITEM_SOURCE_LABELS
export type MppItemSourceLabel = (typeof MPP_ITEM_SOURCE_LABELS)[MppItemSourceKey]

export const MPP_ITEM_SOURCE_DEFAULT: MppItemSourceKey = "rencana"
export const MPP_ITEM_SOURCE_FALLBACK: MppItemSourceKey = "real"

export const MPP_ITEM_ADDON_VISIBILITY_CONTRACT = {
  autoVisibleWhenPersistedSourcesExist: true,
  sourceDefault: MPP_ITEM_SOURCE_DEFAULT,
  sourceFallback: MPP_ITEM_SOURCE_FALLBACK,
  sourceLabels: MPP_ITEM_SOURCE_LABELS,
} as const

interface MarkerConfig {
  primary: string
  aliases: string[]
}

export interface PvaVariantMappingConfig {
  name: string
  keywords: string[]
}

export const DEFAULT_PVA_ALLOWED_GRAMASIS = ["4 g", "15 g", "33 g", "35 g", "37 g", "100 g"] as const

export const DEFAULT_PVA_VARIANT_MAPPINGS: ReadonlyArray<PvaVariantMappingConfig> = [
  { name: "Long Size", keywords: ["LONG", "Long Size", "LS"] },
  { name: "Bitesize", keywords: ["BITE", "Bitesize", "BS"] },
  { name: "Refill", keywords: ["REFILL", "Refill"] },
  { name: "Sealware", keywords: ["SEALWARE", "Sealware", "SW"] },
] as const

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

interface ProductionFlowBundleSlotConfig {
  id: ProductionFlowBundleSlotId
  label: string
  description: string
  expectedPreset: ProductionFlowPresetKey
  uploadModeKey: ProductionFlowPresetModeKey
  saveTargetLabel: string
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
    attendance: { accept: ".xlsx", multiple: true, browseLabel: "Browse .xlsx" },
    "attendance-manual": { accept: ".xlsx", multiple: false, browseLabel: "Browse .xlsx" },
    "employee-database": { accept: ".xlsx", multiple: true, browseLabel: "Browse .xlsx" },
    "rp-wafer": { accept: ".xlsx", multiple: false, browseLabel: "Browse .xlsx" },
    "lhp-input-fg": { accept: ".xlsx", multiple: false, browseLabel: "Browse .xlsx" },
    eepe: { accept: ".xlsx", multiple: true, browseLabel: "Browse .xlsx" },
    "eepe-per-gramasi": { accept: ".xlsx", multiple: false, browseLabel: "Browse .xlsx" },
    "eepe-manual": { accept: ".xls,.xlsx", multiple: true, browseLabel: "Browse .xls/.xlsx" },
    "bp-rekap-bs": { accept: ".xlsx", multiple: false, browseLabel: "Browse .xlsx" },
    "estimasi-bs": { accept: ".xlsx", multiple: false, browseLabel: "Browse .xlsx" },
    "oee-entry": { accept: ".xlsx", multiple: false, browseLabel: "Browse .xlsx" },
    "oee-report": { accept: ".xls,.xlsx", multiple: false, browseLabel: "Browse .xls/.xlsx" },
    "oee-master-capacity": { accept: ".xlsx", multiple: false, browseLabel: "Browse .xlsx" },
    "downtime": { accept: ".xlsx", multiple: false, browseLabel: "Browse .xlsx" },
    mpp: { accept: ".xlsx", multiple: true, browseLabel: "Browse .xlsx" },
    "mpp-tk": { accept: ".xlsx", multiple: false, browseLabel: "Browse .xlsx" },
  },
  pivotSchemas: {
    none: { headerRowCount: 3, metaColCount: 3 },
    attendance: { headerRowCount: 1, metaColCount: 0 },
    "attendance-manual": { headerRowCount: 1, metaColCount: 0 },
    "employee-database": { headerRowCount: 1, metaColCount: 0 },
    "rp-wafer": { headerRowCount: 3, metaColCount: 3 },
    "lhp-input-fg": { headerRowCount: 3, metaColCount: 3 },
    eepe: { headerRowCount: 3, metaColCount: 2 },
    "eepe-per-gramasi": { headerRowCount: 3, metaColCount: 5 },
    "eepe-manual": { headerRowCount: 3, metaColCount: 2 },
    "bp-rekap-bs": { headerRowCount: 3, metaColCount: 4 },
    "estimasi-bs": { headerRowCount: 1, metaColCount: 4 },
    "oee-entry": { headerRowCount: 1, metaColCount: 8 },
    "oee-report": { headerRowCount: 1, metaColCount: 10 },
    "oee-master-capacity": { headerRowCount: 1, metaColCount: 2 },
    "downtime": { headerRowCount: 1, metaColCount: 0 },
    mpp: { headerRowCount: 3, metaColCount: 2 },
    "mpp-tk": { headerRowCount: 3, metaColCount: 2 },
  },
}

const DEFAULT_PRODUCTION_FLOW_BUNDLE_SLOT_CONFIGS: ProductionFlowBundleSlotConfig[] = [
  {
    id: "attendance",
    label: "Attendance",
    description: "Upload file absensi karyawan (Regular & Harian Lepas). Bisa upload lebih dari satu file.",
    expectedPreset: "attendance",
    uploadModeKey: "attendance",
    saveTargetLabel: "Rekap Data > Attendance",
  },
  {
    id: "attendance-manual",
    label: "Attendance Manual",
    description: "Upload file absensi manual produksi (ABSENSI MANUAL TK PRODUKSI). Satu file per bulan.",
    expectedPreset: "attendance-manual",
    uploadModeKey: "attendance-manual",
    saveTargetLabel: "Rekap Data > Attendance Manual",
  },
  {
    id: "employee-database",
    label: "Employee Database",
    description: "Upload file Work Group Members HKHT & HL untuk database karyawan.",
    expectedPreset: "employee-database",
    uploadModeKey: "employee-database",
    saveTargetLabel: "Rekap Data > Employee Database",
  },
  {
    id: "rp-wafer-awal",
    label: "RP Wafer Awal",
    description: "Upload file RP Awal untuk rekap monthly plan awal.",
    expectedPreset: "rp-wafer",
    uploadModeKey: "rp-wafer",
    saveTargetLabel: "Rekap Data > RP Wafer Awal",
  },
  {
    id: "rp-wafer-update",
    label: "RP Wafer Update",
    description: "Upload file RP Update untuk rekap monthly plan terbaru.",
    expectedPreset: "rp-wafer",
    uploadModeKey: "rp-wafer",
    saveTargetLabel: "Rekap Data > RP Wafer Update",
  },
  {
    id: "lhp-oracle",
    label: "LHP Oracle",
    description: "Upload file LHP Oracle / Input FG.",
    expectedPreset: "lhp-input-fg",
    uploadModeKey: "lhp-input-fg",
    saveTargetLabel: "Rekap Data > LHP Input FG",
  },
  {
    id: "eepe",
    label: "EEPE",
    description: "Upload banyak file EEPE per shift untuk dibangun jadi pivot bulanan.",
    expectedPreset: "eepe",
    uploadModeKey: "eepe",
    saveTargetLabel: "Rekap Data > EEPE Monthly",
  },
  {
    id: "eepe-per-gramasi",
    label: "EEPE Per Gramasi",
    description: "Upload file workbook gramasi untuk dibangun jadi pivot bulanan per gramasi.",
    expectedPreset: "eepe-per-gramasi",
    uploadModeKey: "eepe-per-gramasi",
    saveTargetLabel: "Rekap Data > EEPE Per Gramasi",
  },
  {
    id: "eepe-manual",
    label: "EEPE Manual",
    description: "Upload banyak file EEPE Manual REKAP.",
    expectedPreset: "eepe-manual",
    uploadModeKey: "eepe-manual",
    saveTargetLabel: "Rekap Data > EEPE Manual Monthly",
  },
  {
    id: "bp-rekap-bs",
    label: "BP Rekap BS",
    description: "Upload file BP Packing REKAP_BS.",
    expectedPreset: "bp-rekap-bs",
    uploadModeKey: "bp-rekap-bs",
    saveTargetLabel: "Rekap Data > BP Rekap BS",
  },
  {
    id: "estimasi-bs",
    label: "Estimasi BS",
    description: "Upload file Estimasi BS (sheet Estimasi BS ISI).",
    expectedPreset: "estimasi-bs",
    uploadModeKey: "estimasi-bs",
    saveTargetLabel: "Rekap Data > Estimasi BS",
  },
  {
    id: "oee-entry",
    label: "OEE Entry",
    description: "Upload file OEE Entry. Data Capacity akan otomatis tersimpan jika sheet Capacity tersedia.",
    expectedPreset: "oee-entry",
    uploadModeKey: "oee-entry",
    saveTargetLabel: "Rekap Data > OEE Entry / Capacity",
  },
  {
    id: "oee-report",
    label: "OEE Report",
    description: "Upload file OEE Report.",
    expectedPreset: "oee-report",
    uploadModeKey: "oee-report",
    saveTargetLabel: "Rekap Data > OEE Report",
  },
  {
    id: "oee-master-capacity",
    label: "Master OEE Capacity",
    description: "Upload file Master Data OEE UPA (sheet Kapasitas WF).",
    expectedPreset: "oee-master-capacity",
    uploadModeKey: "oee-master-capacity",
    saveTargetLabel: "Rekap Data > OEE Master Capacity",
  },
  {
    id: "downtime",
    label: "Downtime",
    description: "Upload file downtime per bulan.",
    expectedPreset: "downtime",
    uploadModeKey: "downtime",
    saveTargetLabel: "Rekap Data > Downtime",
  },
  {
    id: "mpp",
    label: "MPP",
    description: "Upload satu file MPP untuk menghasilkan MPP Rencana dan MPP Real.",
    expectedPreset: "mpp",
    uploadModeKey: "mpp",
    saveTargetLabel: "Rekap Data > MPP",
  },
  {
    id: "mpp-tk",
    label: "MPP TK",
    description: "Upload satu file MPP TK untuk menghasilkan pivot bulanan HT/HK/HL inline per line.",
    expectedPreset: "mpp-tk",
    uploadModeKey: "mpp-tk",
    saveTargetLabel: "Rekap Data > MPP TK",
  },
]

interface PresetDisplayInfo {
  label: string
  description: string
}

const PRESET_DISPLAY_CONFIG: Record<ProductionFlowPresetId, PresetDisplayInfo> = {
  attendance: {
    label: "Attendance",
    description: "Attendance — upload file absensi karyawan (Regular & Harian Lepas) untuk analisis manpower.",
  },
  "attendance-manual": {
    label: "Attendance Manual",
    description: "Attendance Manual — upload file absensi manual produksi untuk rekap per bulan, regu, dan line.",
  },
  "employee-database": {
    label: "Employee Database",
    description: "Employee Database — upload file Work Group Members HKHT & HL untuk master data karyawan.",
  },
  "rp-wafer": {
    label: "RP Wafer",
    description: "Rencana Produksi Wafer — upload file RP Awal & Update untuk rekap monthly plan.",
  },
  "lhp-input-fg": {
    label: "LHP Oracle - Input FG",
    description: "Laporan Hasil Produksi Oracle — upload file LHP untuk data aktual per shift.",
  },
  eepe: {
    label: "EEPE",
    description: "EEPE per shift — upload banyak file EEPE untuk dibangun menjadi pivot bulanan.",
  },
  "eepe-per-gramasi": {
    label: "EEPE Per Gramasi",
    description: "EEPE Per Gramasi — upload file workbook gramasi untuk pivot bulanan per gramasi.",
  },
  "eepe-manual": {
    label: "EEPE Manual",
    description: "EEPE Manual REKAP — upload banyak file EEPE Manual untuk rekap bulanan.",
  },
  "bp-rekap-bs": {
    label: "BP Packing - REKAP_BS",
    description: "BP Rekap Bad Stock — upload file BP Packing untuk analisa BS bulanan.",
  },
  "estimasi-bs": {
    label: "Estimasi BS",
    description: "Estimasi Bad Stock — upload file Estimasi BS untuk data estimasi per plant, line, dan kategori.",
  },
  "oee-entry": {
    label: "OEE Entry",
    description: "OEE Entry — upload file data entry OEE untuk perhitungan bulanan.",
  },
  "oee-report": {
    label: "OEE Report",
    description: "OEE Report — upload file laporan OEE untuk analisa performa mesin.",
  },
  "oee-master-capacity": {
    label: "OEE Master Capacity",
    description: "OEE Master Capacity — upload file Master Data OEE UPA (sheet Kapasitas WF).",
  },
  downtime: {
    label: "Downtime",
    description: "Downtime — upload file downtime per bulan untuk analisa stop mesin.",
  },
  mpp: {
    label: "MPP",
    description: "MPP — upload satu file untuk menghasilkan pivot bulanan dengan meta kolom LINE dan ITEM.",
  },
  "mpp-tk": {
    label: "MPP TK",
    description: "MPP TK — upload satu file untuk menghasilkan pivot bulanan HT, HK, dan HL inline per line.",
  },
}

const ORDERED_PRESET_IDS: ProductionFlowPresetId[] = [
  "attendance",
  "attendance-manual",
  "employee-database",
  "rp-wafer",
  "lhp-input-fg",
  "eepe",
  "eepe-per-gramasi",
  "eepe-manual",
  "bp-rekap-bs",
  "estimasi-bs",
  "oee-entry",
  "oee-report",
  "oee-master-capacity",
  "downtime",
  "mpp",
  "mpp-tk",
]

const DEFAULT_PRODUCTION_FLOW_BUNDLE_SLOT_CONFIG_BY_ID = Object.fromEntries(
  DEFAULT_PRODUCTION_FLOW_BUNDLE_SLOT_CONFIGS.map((config) => [config.id, config]),
) as Record<ProductionFlowBundleSlotId, ProductionFlowBundleSlotConfig>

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

  if (preset === "attendance-manual") {
    for (let rowIndex = schema.headerRowCount; rowIndex < aoa.length; rowIndex += 1) {
      const row = aoa[rowIndex]
      if (!row) continue

      const employeeName = row[3]
      const attendanceDate = row[4]
      const section = row[5]
      const valueRaw = row[10]

      const hasIdentity = [employeeName, attendanceDate, section, valueRaw].some(
        (value) => value !== null && value !== undefined && String(value).trim() !== "",
      )

      if (hasIdentity) {
        return true
      }
    }

    return false
  }

  if (preset === "employee-database") {
    for (let rowIndex = schema.headerRowCount; rowIndex < aoa.length; rowIndex += 1) {
      const row = aoa[rowIndex]
      if (!row) continue

      const employeeName = row[0]
      const employeeId = row[1]

      const hasIdentity = [employeeName, employeeId].some(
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
  DEFAULT_PRODUCTION_FLOW_BUNDLE_SLOT_CONFIG_BY_ID,
  DEFAULT_PRODUCTION_FLOW_BUNDLE_SLOT_CONFIGS,
  DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG,
  ORDERED_PRESET_IDS,
  PRESET_DISPLAY_CONFIG,
  markerMatches,
  normalizeMarkerValue,
  resolveUploadPolicy,
  hasMonthlyDataRows,
}
export type {
  MarkerConfig,
  PresetDisplayInfo,
  ProductionFlowBundleSlotConfig,
  PivotSchema,
  ProductionFlowInputConfig,
  UploadPolicy,
}
