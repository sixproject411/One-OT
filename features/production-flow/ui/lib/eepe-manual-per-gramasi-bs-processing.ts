import type { CellValue } from "@/features/production-flow/ui/lib/dashboard-utils"
import {
  applyBsColumnVisibility,
  applyMonthlyCutoffToAoa,
  type BsColumnVisibility,
} from "@/features/production-flow/ui/lib/monthly-cutoff"

const SOURCE_HEADER_ROW_COUNT = 3
const OUTPUT_HEADER_ROW_COUNT = 6
const PER_GRAMASI_LINE_COL = 0
const PER_GRAMASI_METRIC_COL = 3
export const EEPE_MANUAL_PER_GRAMASI_DATA_START_COL = 5
const MANUAL_DATA_START_COL = 4
const PPIC_DATA_START_COL = 5
const GRAMASI_DATA_START_COL = 5
const DEFAULT_KNOWN_GRAMASI = [4, 15, 35, 100, 110, 240]
const FIXED_PER_GRAMASI_METRICS = [
  "BS Adonan",
  "BS Cream",
  "Co Product 1",
  "BS Oven Basah",
  "Co Product Book",
  "Co Product Cutting",
  "Co Product Baik Cutting",
  "BS Bubuk",
  "Co Product Baik Packing",
  "BS Lantai",
  "BS Uji Bocor",
  "BS Overweight",
] as const
const PER_GRAMASI_MANUAL_SUPPORT_METRICS = ["INPUT", "OUTPUT"] as const
const PINNED_PER_GRAMASI_METRICS = [
  ...FIXED_PER_GRAMASI_METRICS,
  ...PER_GRAMASI_MANUAL_SUPPORT_METRICS,
] as const
const PER_GRAMASI_VALUE_METRIC_ORDER = [
  ...FIXED_PER_GRAMASI_METRICS,
  "TOTAL BS",
  "TOTAL BS (MANUAL)",
  ...PER_GRAMASI_MANUAL_SUPPORT_METRICS,
] as const
const PER_GRAMASI_PERCENT_METRIC_ORDER = [
  ...FIXED_PER_GRAMASI_METRICS,
  "TOTAL BS",
  "TOTAL BS (MANUAL)",
] as const

export type PerGramasiMatchStatus =
  | "matched"
  | "detail-missing"
  | "ppic-missing"
  | "manual-only"
  | "low-confidence"

export type PerGramasiRunMode = "single" | "tandem" | "unknown"
export type PerGramasiConfidence = "exact" | "near" | "low" | "none"

interface ParsedManualEntry {
  key: string
  line: string
  rasa: string
  shift: string
  valueMap: Map<string, CellValue>
}

interface ParsedManualMetricEntry {
  baseKey: string
  line: string
  rasa: string
  shift: string
  metric: string
  valueMap: Map<string, CellValue>
}

interface ParsedGramasiEntry {
  baseKey: string
  line: string
  rasa: string
  gramasi: string
  shift: string
  metric: string
  valueMap: Map<string, CellValue>
}

interface PpicItemMapping {
  rawItem: string
  mappedGramasi: string | null
  distance: number | null
  confidence: PerGramasiConfidence
}

interface ParsedPpicReference {
  key: string
  rawItems: string[]
  satuan: string[]
  mappedGramasis: string[]
  mappingDetails: PpicItemMapping[]
  perSignature: Map<string, SignaturePpicReference>
  runMode: PerGramasiRunMode
  confidence: PerGramasiConfidence
}

interface SignaturePpicReference {
  rawItems: string[]
  satuan: string[]
  mappedGramasis: string[]
  mappingDetails: PpicItemMapping[]
  runMode: PerGramasiRunMode
  confidence: PerGramasiConfidence
}

interface RowPayload {
  line: string
  rasa: string
  gramasi: string
  matchStatus: PerGramasiMatchStatus
  confidence: PerGramasiConfidence
  ppicReference: string
  manualGrand: number | null
  gramasiGrand: number | null
  ratio: number | null
  metric: string
  valueMap: Map<string, CellValue>
}

export interface EepeManualPerGramasiSummary {
  manualKeys: number
  ppicReferenced: number
  tandem: number
  gramasiMatched: number
  lowConfidence: number
}

export interface EepeManualPerGramasiDerivedResult {
  cutoffManualAoa: CellValue[][]
  cutoffPpicAoa: CellValue[][]
  cutoffGramasiAoa: CellValue[][]
  sourceAoa: CellValue[][]
  visibleAoa: CellValue[][]
  filteredAoa: CellValue[][]
  visibleCutoffDayCount: number
  summary: EepeManualPerGramasiSummary
  tandemCellKeys: Set<string>
}

interface OutputColumnDef {
  signature: string
  headerTop: string
  headerDay: string
  headerMiddle: string
  kind: "daily" | "period" | "ytd" | "grand"
}

function buildPerGramasiRowKey(
  line: string,
  rasa: string,
  gramasi: string,
  metric: string,
): string {
  return [line, rasa, gramasi, metric]
    .map((value) => value.trim().toUpperCase())
    .join("|")
}

function buildPerGramasiTandemCellKey(rowKey: string, signature: string): string {
  return `${rowKey}::${signature}`
}

function normalizeText(value: CellValue): string {
  return String(value ?? "").trim().toUpperCase()
}

function isFixedPerGramasiMetric(value: CellValue): boolean {
  const normalized = normalizeText(value)
  return PINNED_PER_GRAMASI_METRICS.some((metric) => normalizeText(metric) === normalized)
}

function isPercentMetricLabel(metric: string): boolean {
  return metric.trim().endsWith("(%)")
}

function formatCalculatedPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return ""
  return `${value}%`
}

function calculatePercent(
  numerator: number | null,
  denominator: number | null,
): number | null {
  if (numerator === null || denominator === null) return null
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator)) return null
  if (Math.abs(denominator) < 1e-9) return null
  return (numerator / denominator) * 100
}

function toNumber(value: CellValue): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null
  }

  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (!trimmed || trimmed === "-") return null
  const normalized = trimmed
    .replaceAll("%", "")
    .replace(/\s+/g, "")
    .replace(/\.(?=\d{3}(?:\D|$))/g, "")
    .replace(",", ".")
  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

function hasMeaningfulNumericValue(valueMap: Map<string, CellValue>): boolean {
  for (const value of valueMap.values()) {
    const numeric = toNumber(value)
    if (numeric !== null && Math.abs(numeric) > 0) return true
  }
  return false
}

function getSignaturePrimaryLabel(signature: string): string {
  return signature.split("|")[0]?.trim() ?? ""
}

function classifySignatureKind(signature: string): OutputColumnDef["kind"] | null {
  const primary = getSignaturePrimaryLabel(signature)
  if (!primary) return null
  if (primary === "GRAND") return "grand"
  if (primary.startsWith("YTD")) return "ytd"
  if (/^P\d+$/i.test(primary)) return "period"
  return primary.includes("/") || /^\d{4}-\d{2}-\d{2}$/.test(primary) ? "daily" : null
}

function isDetailColumnSignature(signature: string): boolean {
  return classifySignatureKind(signature) === "daily"
}

function isGrandColumnSignature(signature: string): boolean {
  return classifySignatureKind(signature) === "grand"
}

function getDayLabelFromPrimary(primary: string): string {
  const slashMatch = primary.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  const isoMatch = primary.match(/^(\d{4})-(\d{2})-(\d{2})$/)

  let day = ""
  let month = ""
  let year = ""

  if (slashMatch) {
    ;[, day, month, year] = slashMatch
  } else if (isoMatch) {
    ;[, year, month, day] = isoMatch
  } else {
    return ""
  }

  const date = new Date(Number(year), Number(month) - 1, Number(day))
  const labels = ["MG", "SN", "SL", "RB", "KM", "JM", "SB"]
  return labels[date.getDay()] ?? ""
}

function buildColumnSignatures(
  aoa: CellValue[][],
  dataStartCol: number,
): { signatures: string[]; byIndex: Map<number, string> } {
  const row0 = aoa[0] ?? []
  const row1 = aoa[1] ?? []
  const row2 = aoa[2] ?? []
  const width = Math.max(row0.length, row1.length, row2.length)
  const signatures: string[] = []
  const byIndex = new Map<number, string>()

  for (let colIndex = dataStartCol; colIndex < width; colIndex += 1) {
    const primaryHeader = String(row0[colIndex] ?? "").trim()
    const signature = primaryHeader
    signatures.push(signature)
    byIndex.set(colIndex, signature)
  }

  return { signatures, byIndex }
}

function collectRowValues(
  row: CellValue[],
  byIndex: Map<number, string>,
): Map<string, CellValue> {
  const map = new Map<string, CellValue>()
  byIndex.forEach((signature, colIndex) => {
    map.set(signature, row[colIndex] ?? "")
  })
  return map
}

function stripNegativeNumericValues(valueMap: Map<string, CellValue>): Map<string, CellValue> {
  const sanitized = new Map<string, CellValue>()
  valueMap.forEach((value, signature) => {
    const numeric = toNumber(value)
    if (numeric !== null && numeric < 0) {
      sanitized.set(signature, "")
      return
    }
    sanitized.set(signature, value)
  })
  return sanitized
}

function normalizeKeyPart(value: CellValue): string {
  return String(value ?? "").trim().toUpperCase()
}

function parseManualTotalRows(aoa: CellValue[][]): Map<string, ParsedManualEntry> {
  const { byIndex } = buildColumnSignatures(aoa, MANUAL_DATA_START_COL)
  const result = new Map<string, ParsedManualEntry>()

  aoa.slice(SOURCE_HEADER_ROW_COUNT).forEach((row) => {
    if (normalizeText(row[3]) !== "TOTAL BS") return

    const line = normalizeKeyPart(row[0])
    const rasa = normalizeKeyPart(row[1])
    const shift = normalizeKeyPart(row[2])
    if (!line || !rasa || !shift) return

    const valueMap = stripNegativeNumericValues(collectRowValues(row, byIndex))
    if (!hasMeaningfulNumericValue(valueMap)) return

    const key = `${line}|${rasa}|${shift}`
    result.set(key, { key, line, rasa, shift, valueMap })
  })

  return result
}

function parseManualMetricRows(aoa: CellValue[][]): ParsedManualMetricEntry[] {
  const { byIndex } = buildColumnSignatures(aoa, MANUAL_DATA_START_COL)
  const result: ParsedManualMetricEntry[] = []

  aoa.slice(SOURCE_HEADER_ROW_COUNT).forEach((row) => {
    const line = normalizeKeyPart(row[0])
    const rasa = normalizeKeyPart(row[1])
    const shift = normalizeKeyPart(row[2])
    const metric = String(row[3] ?? "").trim()
    if (!line || !rasa || !shift || !isFixedPerGramasiMetric(metric)) return

    const valueMap = stripNegativeNumericValues(collectRowValues(row, byIndex))
    if (!hasMeaningfulNumericValue(valueMap)) return

    result.push({
      baseKey: `${line}|${rasa}|${shift}`,
      line,
      rasa,
      shift,
      metric,
      valueMap,
    })
  })

  return result
}

function parseGramasiRows(aoa: CellValue[][]): ParsedGramasiEntry[] {
  const { byIndex } = buildColumnSignatures(aoa, GRAMASI_DATA_START_COL)
  const result: ParsedGramasiEntry[] = []

  aoa.slice(SOURCE_HEADER_ROW_COUNT).forEach((row) => {
    const line = normalizeKeyPart(row[0])
    const rasa = normalizeKeyPart(row[1])
    const gramasi = normalizeKeyPart(row[2])
    const shift = normalizeKeyPart(row[3])
    const metric = String(row[4] ?? "").trim()
    if (!line || !rasa || !gramasi || !shift || !metric) return

    const valueMap = stripNegativeNumericValues(collectRowValues(row, byIndex))
    if (!hasMeaningfulNumericValue(valueMap)) return

    result.push({
      baseKey: `${line}|${rasa}|${shift}`,
      line,
      rasa,
      gramasi,
      shift,
      metric,
      valueMap,
    })
  })

  return result
}

function parseKnownGramasiValues(gramasiAoa: CellValue[][]): number[] {
  const values = new Set<number>(DEFAULT_KNOWN_GRAMASI)
  gramasiAoa.slice(SOURCE_HEADER_ROW_COUNT).forEach((row) => {
    const raw = String(row[2] ?? "").trim().toUpperCase()
    const match = raw.match(/\d+(?:\.\d+)?/)
    if (!match) return
    const parsed = Number(match[0])
    if (Number.isFinite(parsed) && parsed > 0) {
      values.add(parsed)
    }
  })

  return Array.from(values).sort((a, b) => a - b)
}

function formatGramasiLabel(value: number): string {
  const normalized = Number.isInteger(value) ? String(value) : String(value)
  return `${normalized.toUpperCase()}GR`
}

function resolveConfidence(distance: number | null): PerGramasiConfidence {
  if (distance === null) return "none"
  if (distance === 0) return "exact"
  if (distance <= 1.5) return "near"
  return "low"
}

function pickNearestGramasi(item: string, knownGramasi: number[]): PpicItemMapping {
  const trimmed = item.trim()
  if (!trimmed) {
    return { rawItem: item, mappedGramasi: null, distance: null, confidence: "none" }
  }

  const preferredPart = trimmed.split("@")[0] ?? trimmed
  const primaryNumericMatch = preferredPart.match(/\d+(?:\.\d+)?/)
  const numericParts = (primaryNumericMatch ? [primaryNumericMatch[0]] : [])
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value) && value > 0)

  if (numericParts.length === 0) {
    return { rawItem: item, mappedGramasi: null, distance: null, confidence: "none" }
  }

  let bestGramasi: number | null = null
  let bestDistance: number | null = null

  knownGramasi.forEach((candidate) => {
    numericParts.forEach((netto) => {
      const distance = Math.abs(candidate - netto)
      if (bestDistance === null || distance < bestDistance) {
        bestDistance = distance
        bestGramasi = candidate
      }
    })
  })

  return {
    rawItem: item,
    mappedGramasi: bestGramasi !== null ? formatGramasiLabel(bestGramasi) : null,
    distance: bestDistance,
    confidence: resolveConfidence(bestDistance),
  }
}

function parsePpicReferences(
  aoa: CellValue[][],
  knownGramasi: number[],
): Map<string, ParsedPpicReference> {
  const { byIndex } = buildColumnSignatures(aoa, PPIC_DATA_START_COL)
  const result = new Map<string, ParsedPpicReference>()

  aoa.slice(SOURCE_HEADER_ROW_COUNT).forEach((row) => {
    const line = normalizeKeyPart(row[0])
    const rasa = normalizeKeyPart(row[1])
    const shift = normalizeKeyPart(row[2])
    const item = String(row[3] ?? "").trim()
    const satuan = String(row[4] ?? "").trim()
    if (!line || !rasa || !shift || !item) return

    const valueMap = collectRowValues(row, byIndex)
    if (!hasMeaningfulNumericValue(valueMap)) return

    const key = `${line}|${rasa}|${shift}`
    const mapping = pickNearestGramasi(item, knownGramasi)
    const existing = result.get(key) ?? {
      key,
      rawItems: [],
      satuan: [],
      mappedGramasis: [],
      mappingDetails: [],
      perSignature: new Map<string, SignaturePpicReference>(),
      runMode: "unknown" as PerGramasiRunMode,
      confidence: "none" as PerGramasiConfidence,
    }

    valueMap.forEach((value, signature) => {
      const numeric = toNumber(value)
      if (numeric === null || Math.abs(numeric) === 0) return

      const bySignature = existing.perSignature.get(signature) ?? {
        rawItems: [],
        satuan: [],
        mappedGramasis: [],
        mappingDetails: [],
        runMode: "unknown" as PerGramasiRunMode,
        confidence: "none" as PerGramasiConfidence,
      }

      if (!bySignature.rawItems.includes(item)) {
        bySignature.rawItems.push(item)
      }
      if (satuan && !bySignature.satuan.includes(satuan)) {
        bySignature.satuan.push(satuan)
      }
      if (!bySignature.mappingDetails.some((detail) => detail.rawItem === mapping.rawItem)) {
        bySignature.mappingDetails.push(mapping)
      }
      if (mapping.mappedGramasi && !bySignature.mappedGramasis.includes(mapping.mappedGramasi)) {
        bySignature.mappedGramasis.push(mapping.mappedGramasi)
      }

      const signatureDistinctGramasiCount = bySignature.mappedGramasis.length
      bySignature.runMode =
        signatureDistinctGramasiCount > 1
          ? "tandem"
          : signatureDistinctGramasiCount === 1
            ? "single"
            : "unknown"

      if (bySignature.mappingDetails.some((detail) => detail.confidence === "low")) {
        bySignature.confidence = "low"
      } else if (bySignature.mappingDetails.some((detail) => detail.confidence === "near")) {
        bySignature.confidence = "near"
      } else if (bySignature.mappingDetails.some((detail) => detail.confidence === "exact")) {
        bySignature.confidence = "exact"
      } else {
        bySignature.confidence = "none"
      }

      existing.perSignature.set(signature, bySignature)
    })

    const aggregateRawItems = new Set<string>()
    const aggregateSatuan = new Set<string>()
    const aggregateMappedGramasis = new Set<string>()
    const aggregateMappings = new Map<string, PpicItemMapping>()
    let hasTandemSignature = false
    let hasSingleSignature = false

    existing.perSignature.forEach((bySignature) => {
      bySignature.rawItems.forEach((rawItem) => aggregateRawItems.add(rawItem))
      bySignature.satuan.forEach((unit) => aggregateSatuan.add(unit))
      bySignature.mappedGramasis.forEach((gramasi) => aggregateMappedGramasis.add(gramasi))
      bySignature.mappingDetails.forEach((detail) => {
        if (!aggregateMappings.has(detail.rawItem)) {
          aggregateMappings.set(detail.rawItem, detail)
        }
      })
      if (bySignature.runMode === "tandem") hasTandemSignature = true
      if (bySignature.runMode === "single") hasSingleSignature = true
    })

    existing.rawItems = Array.from(aggregateRawItems)
    existing.satuan = Array.from(aggregateSatuan)
    existing.mappedGramasis = Array.from(aggregateMappedGramasis)
    existing.mappingDetails = Array.from(aggregateMappings.values())
    existing.runMode = hasTandemSignature ? "tandem" : hasSingleSignature ? "single" : "unknown"

    const allMappingDetails = Array.from(existing.perSignature.values()).flatMap(
      (bySignature) => bySignature.mappingDetails,
    )
    if (allMappingDetails.some((detail) => detail.confidence === "low")) {
      existing.confidence = "low"
    } else if (allMappingDetails.some((detail) => detail.confidence === "near")) {
      existing.confidence = "near"
    } else if (allMappingDetails.some((detail) => detail.confidence === "exact")) {
      existing.confidence = "exact"
    } else {
      existing.confidence = "none"
    }

    result.set(key, existing)
  })

  return result
}

function getGrandValue(valueMap: Map<string, CellValue>): number | null {
  for (const [signature, value] of valueMap.entries()) {
    if (!isGrandColumnSignature(signature)) continue
    return toNumber(value)
  }
  return null
}

function buildDynamicOutputColumnDefs(
  sourceSignatures: string[],
): OutputColumnDef[] {
  const out: OutputColumnDef[] = []

  sourceSignatures.forEach((signature) => {
    const primary = getSignaturePrimaryLabel(signature)
    const kind = classifySignatureKind(signature)
    if (!primary || !kind) return

    if (kind === "daily") {
      ;(["I", "II", "III"] as const).forEach((shift) => {
        out.push({
          signature: `${primary}|${shift}`,
          headerTop: primary,
          headerDay: getDayLabelFromPrimary(primary),
          headerMiddle: shift,
          kind,
        })
      })
      out.push({
        signature: `${primary}|TOTAL`,
        headerTop: primary,
        headerDay: getDayLabelFromPrimary(primary),
        headerMiddle: "TOTAL",
        kind,
      })
      return
    }

    out.push({
      signature: `${primary}|TOTAL`,
      headerTop: primary,
      headerDay: primary === "GRAND" ? "TOTAL" : "",
      headerMiddle: "",
      kind,
    })
  })

  return out
}

function buildHeaders(outputColumnDefs: OutputColumnDef[]): CellValue[][] {
  const topRow = Array.from<CellValue>({ length: EEPE_MANUAL_PER_GRAMASI_DATA_START_COL }).fill("")
  topRow[PER_GRAMASI_LINE_COL] = "TGL"

  const dayRow = Array.from<CellValue>({ length: EEPE_MANUAL_PER_GRAMASI_DATA_START_COL }).fill("")
  dayRow[PER_GRAMASI_LINE_COL] = "HARI"

  const shiftRow = Array.from<CellValue>({ length: EEPE_MANUAL_PER_GRAMASI_DATA_START_COL }).fill("")

  const titleRow = Array.from<CellValue>({ length: EEPE_MANUAL_PER_GRAMASI_DATA_START_COL }).fill("")
  titleRow[PER_GRAMASI_METRIC_COL] = "UPA WAFER"

  const siteRow = Array.from<CellValue>({ length: EEPE_MANUAL_PER_GRAMASI_DATA_START_COL }).fill("")
  siteRow[PER_GRAMASI_METRIC_COL] = "SITE: PANDAAN"

  return [
    topRow.concat(outputColumnDefs.map((column) => column.headerTop)),
    dayRow.concat(outputColumnDefs.map((column) => column.headerDay)),
    shiftRow.concat(outputColumnDefs.map((column) => column.headerMiddle)),
    titleRow.concat(outputColumnDefs.map(() => "")),
    siteRow.concat(outputColumnDefs.map(() => "")),
    [
      "LINE",
      "RASA",
      "GRAMASI",
      "METRIC",
      "SATUAN",
      ...outputColumnDefs.map(() => ""),
    ],
  ]
}

function formatConfidence(value: PerGramasiConfidence): string {
  switch (value) {
    case "exact":
      return "Exact"
    case "near":
      return "Near"
    case "low":
      return "Low Confidence"
    default:
      return "None"
  }
}

function normalizeCombinedPpicReferences(values: Iterable<string>): string {
  const parts = Array.from(
    new Set(
      Array.from(values)
        .flatMap((value) =>
          String(value)
            .split(",")
            .map((part) => part.trim())
            .filter(Boolean),
        )
        .sort((left, right) => left.localeCompare(right)),
    ),
  )

  return parts.join(", ")
}

function summarizeRowLevelPpicReferences(values: Iterable<string>): string {
  const normalized = normalizeCombinedPpicReferences(values)
  if (!normalized) return ""

  const parts = normalized
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)

  if (parts.length <= 1) return normalized
  return "Per tanggal/shift"
}

function buildPpicReferenceLabel(reference: ParsedPpicReference | undefined): string {
  if (!reference) return ""
  return reference.mappingDetails
    .map((detail) => {
      const mapped = detail.mappedGramasi ?? "?"
      return `${detail.rawItem} -> ${mapped} (${formatConfidence(detail.confidence)})`
    })
    .join(", ")
}

function getActiveSignatures(
  valueMap: Map<string, CellValue>,
  signatures: string[],
): string[] {
  return signatures.filter((signature) => {
    if (!isDetailColumnSignature(signature)) return false
    const numeric = toNumber(valueMap.get(signature) ?? null)
    return numeric !== null && Math.abs(numeric) > 0
  })
}

function resolveReferenceForValueMap(
  reference: ParsedPpicReference | undefined,
  valueMap: Map<string, CellValue>,
  signatures: string[],
): {
  mappedGramasis: string[]
  runMode: PerGramasiRunMode
  confidence: PerGramasiConfidence
  label: string
} {
  if (!reference) {
    return {
      mappedGramasis: [],
      runMode: "unknown",
      confidence: "none",
      label: "",
    }
  }

  const activeSignatures = getActiveSignatures(valueMap, signatures)
  const activeReferences = activeSignatures
    .map((signature) => reference.perSignature.get(signature))
    .filter((item): item is SignaturePpicReference => Boolean(item))

  if (activeSignatures.length > 0 && activeReferences.length === 0) {
    return {
      mappedGramasis: [],
      runMode: "unknown",
      confidence: "none",
      label: "",
    }
  }

  if (activeReferences.length === 0) {
    return {
      mappedGramasis: reference.mappedGramasis,
      runMode: reference.runMode,
      confidence: reference.confidence,
      label: buildPpicReferenceLabel(reference),
    }
  }

  const mappedGramasis = Array.from(
    new Set(activeReferences.flatMap((item) => item.mappedGramasis)),
  )
  const mappingDetails = Array.from(
    new Map(
      activeReferences
        .flatMap((item) => item.mappingDetails)
        .map((detail) => [detail.rawItem, detail] as const),
    ).values(),
  )

  const runMode = activeReferences.some((item) => item.runMode === "tandem")
    ? "tandem"
    : activeReferences.some((item) => item.runMode === "single")
      ? "single"
      : "unknown"

  const confidence = mappingDetails.some((detail) => detail.confidence === "low")
    ? "low"
    : mappingDetails.some((detail) => detail.confidence === "near")
      ? "near"
      : mappingDetails.some((detail) => detail.confidence === "exact")
        ? "exact"
        : "none"

  const label = mappingDetails
    .map((detail) => {
      const mapped = detail.mappedGramasi ?? "?"
      return `${detail.rawItem} -> ${mapped} (${formatConfidence(detail.confidence)})`
    })
    .join(", ")

  return {
    mappedGramasis,
    runMode,
    confidence,
    label,
  }
}

function buildOutputRow(payload: RowPayload, signatures: string[]): CellValue[] {
  return [
    payload.line,
    payload.rasa,
    payload.gramasi,
    payload.metric.toUpperCase(),
    isPercentMetricLabel(payload.metric) ? "%" : "KG",
    ...signatures.map((signature) => payload.valueMap.get(signature) ?? ""),
  ]
}

function buildEmptyValueMap(signatures: string[]): Map<string, CellValue> {
  return new Map(signatures.map((signature) => [signature, ""]))
}

interface OutputRowAccumulator {
  line: string
  rasa: string
  gramasi: string
  matchStatus: PerGramasiMatchStatus
  confidence: PerGramasiConfidence
  ppicReferences: Set<string>
  manualGrandTotal: number
  gramasiGrandTotal: number
  metric: string
  valueMap: Map<string, CellValue>
}

function buildOutputSignatureForSourceShift(
  signature: string,
  shift: string,
): string {
  const primary = getSignaturePrimaryLabel(signature)
  const kind = classifySignatureKind(signature)
  if (kind !== "daily") {
    return `${primary}|TOTAL`
  }

  return `${primary}|${shift}`
}

function buildOutputSignatureForPrimaryTotal(primary: string): string {
  return `${primary}|TOTAL`
}

function mergeMatchStatus(
  current: PerGramasiMatchStatus,
  next: PerGramasiMatchStatus,
): PerGramasiMatchStatus {
  const weight: Record<PerGramasiMatchStatus, number> = {
    matched: 0,
    "manual-only": 1,
    "ppic-missing": 2,
    "detail-missing": 3,
    "low-confidence": 4,
  }
  return weight[next] > weight[current] ? next : current
}

function mergeConfidence(
  current: PerGramasiConfidence,
  next: PerGramasiConfidence,
): PerGramasiConfidence {
  const weight: Record<PerGramasiConfidence, number> = {
    none: 0,
    exact: 1,
    near: 2,
    low: 3,
  }
  return weight[next] > weight[current] ? next : current
}

function projectValueMapToOutput(
  sourceValueMap: Map<string, CellValue>,
  sourceSignatures: string[],
  shift: string,
  outputSignatures: string[],
  shouldProjectSignature?: (signature: string) => boolean,
): Map<string, CellValue> {
  const out = buildEmptyValueMap(outputSignatures)

  sourceSignatures.forEach((signature) => {
    const value = sourceValueMap.get(signature)
    if (value === undefined || value === null || value === "") return
    const numericValue = toNumber(value)
    if (numericValue !== null && numericValue < 0) return
    if (shouldProjectSignature && isDetailColumnSignature(signature) && !shouldProjectSignature(signature)) {
      return
    }
    out.set(
      buildOutputSignatureForSourceShift(signature, shift),
      numericValue ?? value,
    )
  })

  return out
}

function fillDailyTotalValues(
  valueMap: Map<string, CellValue>,
  outputSignatures: string[],
): Map<string, CellValue> {
  const next = new Map(valueMap)
  const processedPrimaries = new Set<string>()

  outputSignatures.forEach((signature) => {
    if (!isDetailColumnSignature(signature)) return

    const primary = getSignaturePrimaryLabel(signature)
    if (!primary || processedPrimaries.has(primary)) return
    processedPrimaries.add(primary)

    const totalValue = (["I", "II", "III"] as const).reduce((sum, shift) => {
      const numeric = toNumber(next.get(`${primary}|${shift}`) ?? null)
      return numeric === null ? sum : sum + numeric
    }, 0)

    next.set(
      buildOutputSignatureForPrimaryTotal(primary),
      Math.abs(totalValue) > 1e-9 ? totalValue : "",
    )
  })

  return next
}

function addProjectedValues(
  target: Map<string, CellValue>,
  projected: Map<string, CellValue>,
  outputSignatures: string[],
): void {
  outputSignatures.forEach((signature) => {
    const nextValue = toNumber(projected.get(signature) ?? null)
    if (nextValue === null) return
    const currentValue = toNumber(target.get(signature) ?? null) ?? 0
    target.set(signature, currentValue + nextValue)
  })
}

function recomputeAllDailyTotalValues(
  rows: Map<string, OutputRowAccumulator>,
  outputSignatures: string[],
): void {
  rows.forEach((row) => {
    row.valueMap = fillDailyTotalValues(row.valueMap, outputSignatures)
  })
}

function upsertOutputRow(
  rows: Map<string, OutputRowAccumulator>,
  payload: Omit<RowPayload, "valueMap"> & { valueMap: Map<string, CellValue> },
  outputSignatures: string[],
): void {
  const rowKey = buildPerGramasiRowKey(
    payload.line,
    payload.rasa,
    payload.gramasi,
    payload.metric,
  )
  const existing = rows.get(rowKey)

  if (!existing) {
    rows.set(rowKey, {
      line: payload.line,
      rasa: payload.rasa,
      gramasi: payload.gramasi,
      matchStatus: payload.matchStatus,
      confidence: payload.confidence,
      ppicReferences: payload.ppicReference ? new Set([payload.ppicReference]) : new Set<string>(),
      manualGrandTotal: payload.manualGrand ?? 0,
      gramasiGrandTotal: payload.gramasiGrand ?? 0,
      metric: payload.metric,
      valueMap: new Map(payload.valueMap),
    })
    return
  }

  existing.matchStatus = mergeMatchStatus(existing.matchStatus, payload.matchStatus)
  existing.confidence = mergeConfidence(existing.confidence, payload.confidence)
  if (payload.ppicReference) existing.ppicReferences.add(payload.ppicReference)
  if (payload.manualGrand !== null) {
    existing.manualGrandTotal = Math.max(existing.manualGrandTotal, payload.manualGrand)
  }
  if (payload.gramasiGrand !== null) existing.gramasiGrandTotal += payload.gramasiGrand
  addProjectedValues(existing.valueMap, payload.valueMap, outputSignatures)
}

function ensureFixedMetricRows(
  rows: Map<string, OutputRowAccumulator>,
  payload: Omit<RowPayload, "metric" | "valueMap">,
  outputSignatures: string[],
  fallbackValueMaps?: Map<string, Map<string, CellValue>>,
): void {
  PINNED_PER_GRAMASI_METRICS.forEach((metric) => {
    const rowKey = buildPerGramasiRowKey(
      payload.line,
      payload.rasa,
      payload.gramasi,
      metric,
    )
    const normalizedMetric = normalizeText(metric)
    const fallbackValueMap = fallbackValueMaps?.get(normalizedMetric) ?? buildEmptyValueMap(outputSignatures)

    const existing = rows.get(rowKey)
    if (existing) {
      existing.matchStatus = mergeMatchStatus(existing.matchStatus, payload.matchStatus)
      existing.confidence = mergeConfidence(existing.confidence, payload.confidence)
      if (payload.ppicReference) existing.ppicReferences.add(payload.ppicReference)
      if (payload.manualGrand !== null) {
        existing.manualGrandTotal = Math.max(existing.manualGrandTotal, payload.manualGrand)
      }
      if (payload.gramasiGrand !== null) existing.gramasiGrandTotal += payload.gramasiGrand
      addProjectedValues(existing.valueMap, fallbackValueMap, outputSignatures)
      return
    }

    rows.set(rowKey, {
      line: payload.line,
      rasa: payload.rasa,
      gramasi: payload.gramasi,
      matchStatus: payload.matchStatus,
      confidence: payload.confidence,
      ppicReferences: payload.ppicReference ? new Set([payload.ppicReference]) : new Set<string>(),
      manualGrandTotal: payload.manualGrand ?? 0,
      gramasiGrandTotal: payload.gramasiGrand ?? 0,
      metric,
      valueMap: new Map(fallbackValueMap),
    })
  })
}

function buildManualMetricFallbackMaps(
  rows: ParsedManualMetricEntry[],
  sourceSignatures: string[],
  _outputSignatures: string[],
  reference: ParsedPpicReference | undefined,
  gramasi: string,
  mode: "exact" | "primary",
  candidateGramasis: string[],
): Map<string, Map<string, CellValue>> {
  const result = new Map<string, Map<string, CellValue>>()

  rows.forEach((row) => {
    const normalizedMetric = normalizeText(row.metric)
    const shouldUsePrimaryProjection =
      normalizedMetric === "INPUT" || normalizedMetric === "OUTPUT"

    result.set(
      normalizedMetric,
      projectValueMapToOutput(
        row.valueMap,
        sourceSignatures,
        row.shift,
        _outputSignatures,
        (signature) =>
          shouldUsePrimaryProjection
            ? isPrimaryGramasiForSignature(reference, signature, gramasi, candidateGramasis)
            : mode === "exact"
            ? isGramasiActiveForSignature(reference, signature, gramasi)
            : isPrimaryGramasiForSignature(reference, signature, gramasi, candidateGramasis),
      ),
    )
  })

  return result
}

function isGramasiActiveForSignature(
  reference: ParsedPpicReference | undefined,
  signature: string,
  gramasi: string,
): boolean {
  if (!isDetailColumnSignature(signature)) return true
  if (gramasi === "-") return true
  if (!reference) return false
  const bySignature = reference.perSignature.get(signature)
  if (!bySignature) return false
  return bySignature.mappedGramasis.includes(gramasi)
}

function isPrimaryGramasiForSignature(
  reference: ParsedPpicReference | undefined,
  signature: string,
  gramasi: string,
  candidateGramasis: string[],
): boolean {
  if (!isDetailColumnSignature(signature)) return true
  if (gramasi === "-") return true
  if (!reference) return false
  const bySignature = reference.perSignature.get(signature)
  if (!bySignature) return false
  const allowed = bySignature.mappedGramasis.filter((value) => candidateGramasis.includes(value))
  if (allowed.length === 0) return false
  return allowed[0] === gramasi
}

function collectTandemOutputSignaturesForValueMap(
  reference: ParsedPpicReference | undefined,
  valueMap: Map<string, CellValue>,
  signatures: string[],
  shift: string,
  gramasi: string,
): Set<string> {
  if (!reference) return new Set<string>()

  const activeSignatures = getActiveSignatures(valueMap, signatures)
  const tandemOutputSignatures = activeSignatures.flatMap((signature) => {
    const bySignature = reference.perSignature.get(signature)
    if (!bySignature || bySignature.runMode !== "tandem") return []
    if (!isGramasiActiveForSignature(reference, signature, gramasi)) return []
    return [buildOutputSignatureForSourceShift(signature, shift)]
  })

  return new Set(tandemOutputSignatures)
}

function sumValueMaps(
  rows: ParsedGramasiEntry[],
  signatures: string[],
  metricFilter?: string,
): Map<string, CellValue> {
  const totals = buildEmptyValueMap(signatures)

  rows.forEach((row) => {
    if (metricFilter && normalizeText(row.metric) !== normalizeText(metricFilter)) return

    signatures.forEach((signature) => {
      const nextValue = toNumber(row.valueMap.get(signature) ?? null)
      if (nextValue === null) return

      const currentValue = toNumber(totals.get(signature) ?? null) ?? 0
      totals.set(signature, currentValue + nextValue)
    })
  })

  return totals
}

function subtractValueMaps(
  minuend: Map<string, CellValue>,
  subtrahend: Map<string, CellValue>,
  signatures: string[],
): Map<string, CellValue> {
  const residual = buildEmptyValueMap(signatures)

  signatures.forEach((signature) => {
    const left = toNumber(minuend.get(signature) ?? null)
    const right = toNumber(subtrahend.get(signature) ?? null) ?? 0

    if (left === null) return

    const nextValue = left - right
    if (nextValue > 1e-9) {
      residual.set(signature, nextValue)
    }
  })

  return residual
}

function filterEmptyRows(aoa: CellValue[][]): CellValue[][] {
  const headers = aoa.slice(0, OUTPUT_HEADER_ROW_COUNT)
  const rows = aoa.slice(OUTPUT_HEADER_ROW_COUNT).filter((row) => {
    const hasMeta = row
      .slice(0, EEPE_MANUAL_PER_GRAMASI_DATA_START_COL)
      .some((cell) => String(cell ?? "").trim() !== "")
    if (!hasMeta) return false

    for (
      let colIndex = EEPE_MANUAL_PER_GRAMASI_DATA_START_COL;
      colIndex < row.length;
      colIndex += 1
    ) {
      const numeric = toNumber(row[colIndex] ?? null)
      if (numeric !== null && Math.abs(numeric) > 0) return true
    }

    return isFixedPerGramasiMetric(row[PER_GRAMASI_METRIC_COL])
  })

  return [...headers, ...rows]
}

function buildPerGramasiPercentRow(
  sourceRow: CellValue[],
  inputRow: CellValue[] | undefined,
  metric: string,
): CellValue[] {
  const rowLength = Math.max(sourceRow.length, inputRow?.length ?? 0)
  const percentRow = Array.from<CellValue>({ length: rowLength }).fill("")
  percentRow[0] = sourceRow[0] ?? ""
  percentRow[1] = sourceRow[1] ?? ""
  percentRow[2] = sourceRow[2] ?? ""
  percentRow[3] = `${metric} (%)`
  percentRow[4] = "%"

  for (
    let colIndex = EEPE_MANUAL_PER_GRAMASI_DATA_START_COL;
    colIndex < rowLength;
    colIndex += 1
  ) {
    const numerator = toNumber(sourceRow[colIndex] ?? null)
    const denominator = toNumber(inputRow?.[colIndex] ?? null)
    percentRow[colIndex] = formatCalculatedPercent(
      calculatePercent(numerator, denominator),
    )
  }

  return percentRow
}

function recomputeDailyTotalPercentCells(
  percentRow: CellValue[],
  sourceRow: CellValue[],
  inputRow: CellValue[] | undefined,
  headers: CellValue[][],
): void {
  const row0 = headers[0] ?? []
  const row2 = headers[2] ?? []
  const processedPrimaries = new Set<string>()

  for (
    let colIndex = EEPE_MANUAL_PER_GRAMASI_DATA_START_COL;
    colIndex < percentRow.length;
    colIndex += 1
  ) {
    const primary = String(row0[colIndex] ?? "").trim()
    const secondary = String(row2[colIndex] ?? "").trim().toUpperCase()
    if (!primary || secondary !== "TOTAL") continue
    if (processedPrimaries.has(primary)) continue
    processedPrimaries.add(primary)

    percentRow[colIndex] = formatCalculatedPercent(
      calculatePercent(
        toNumber(sourceRow[colIndex] ?? null),
        toNumber(inputRow?.[colIndex] ?? null),
      ),
    )
  }
}

function flushPerGramasiGroupWithPercent(
  out: CellValue[][],
  groupRows: CellValue[][],
  headers: CellValue[][],
): void {
  if (groupRows.length === 0) return

  const metricRowMap = new Map<string, CellValue[]>()
  const fallbackRows: CellValue[][] = []

  groupRows.forEach((row) => {
    const metric = String(row[PER_GRAMASI_METRIC_COL] ?? "").trim()
    if (!metric || isPercentMetricLabel(metric)) return

    if (
      PER_GRAMASI_VALUE_METRIC_ORDER.some(
        (candidate) => normalizeText(candidate) === normalizeText(metric),
      ) &&
      !metricRowMap.has(normalizeText(metric))
    ) {
      metricRowMap.set(normalizeText(metric), row)
      return
    }

    fallbackRows.push(row)
  })

  PER_GRAMASI_VALUE_METRIC_ORDER.forEach((metric) => {
    const row = metricRowMap.get(normalizeText(metric))
    if (row) out.push(row)
  })

  fallbackRows.forEach((row) => {
    out.push(row)
  })

  const inputRow = metricRowMap.get("INPUT")
  PER_GRAMASI_PERCENT_METRIC_ORDER.forEach((metric) => {
    const sourceRow = metricRowMap.get(normalizeText(metric))
    if (!sourceRow) return
    const percentRow = buildPerGramasiPercentRow(sourceRow, inputRow, metric)
    recomputeDailyTotalPercentCells(percentRow, sourceRow, inputRow, headers)
    out.push(percentRow)
  })
}

// Injects synthetic RASA='TOTAL' rows for Per Gramasi:
//   1. Per-gramasi total: RASA='TOTAL', GRAMASI=specific  (sum across all rasa for that gramasi)
//   2. Cross-gramasi total: RASA='TOTAL', GRAMASI='TOTAL' (sum across all rasa + all gramasi)
// Only VALUE metric rows are injected here; percent rows will be added by injectPerGramasiPercentRows.
// Idempotent: skips injection if any RASA='TOTAL' row already exists.
function injectPerGramasiRasaTotalRows(bodyRows: CellValue[][]): CellValue[][] {
  if (bodyRows.length === 0) return []

  const rasa_col = 1
  const gramasi_col = 2

  // Idempotent guard: skip if RASA='TOTAL' rows already exist
  const alreadyHasTotal = bodyRows.some(
    (row) => String(row[rasa_col] ?? "").trim().toUpperCase() === "TOTAL",
  )
  if (alreadyHasTotal) return bodyRows

  // Only sum VALUE metric rows (exclude percent rows)
  const valueRows = bodyRows.filter(
    (row) => !isPercentMetricLabel(String(row[PER_GRAMASI_METRIC_COL] ?? "").trim()),
  )

  if (valueRows.length === 0) return bodyRows

  const rowLength = bodyRows[0]?.length ?? 0

  // Helper: aggregate numeric values across a set of rows, keyed by metric
  // Returns Map<metric, CellValue[]> where each value is a row of summed data values
  function aggregateRows(
    rows: CellValue[][],
    fixedLine: string,
    fixedRasa: string,
    fixedGramasi: string,
  ): CellValue[][] {
    const metricSums = new Map<string, number[]>()

    rows.forEach((row) => {
      const metric = String(row[PER_GRAMASI_METRIC_COL] ?? "").trim()
      if (!metric) return

      if (!metricSums.has(metric)) {
        metricSums.set(metric, Array.from({ length: rowLength }, () => 0))
      }
      const sums = metricSums.get(metric)!
      for (let c = EEPE_MANUAL_PER_GRAMASI_DATA_START_COL; c < rowLength; c++) {
        const val = toNumber(row[c] ?? null)
        if (val !== null) {
          sums[c] += val
        }
      }
    })

    const result: CellValue[][] = []

    PER_GRAMASI_VALUE_METRIC_ORDER.forEach((metric) => {
      const sums = metricSums.get(metric)
      if (!sums) return
      const newRow: CellValue[] = Array.from({ length: rowLength }, () => "")
      newRow[PER_GRAMASI_LINE_COL] = fixedLine
      newRow[rasa_col] = fixedRasa
      newRow[gramasi_col] = fixedGramasi
      newRow[PER_GRAMASI_METRIC_COL] = metric.toUpperCase()
      newRow[4] = isPercentMetricLabel(metric) ? "%" : "KG"
      for (let c = EEPE_MANUAL_PER_GRAMASI_DATA_START_COL; c < rowLength; c++) {
        const s = sums[c]
        newRow[c] = s !== 0 ? s : ""
      }
      result.push(newRow)
    })

    return result
  }

  // Collect unique lines in original order
  const lineOrder: string[] = []
  const seenLines = new Set<string>()
  valueRows.forEach((row) => {
    const line = String(row[PER_GRAMASI_LINE_COL] ?? "").trim()
    if (line && !seenLines.has(line)) {
      seenLines.add(line)
      lineOrder.push(line)
    }
  })

  // Collect unique gramasi per line in original order
  const gramasiOrderPerLine = new Map<string, string[]>()
  const seenGramasiPerLine = new Map<string, Set<string>>()
  valueRows.forEach((row) => {
    const line = String(row[PER_GRAMASI_LINE_COL] ?? "").trim()
    const gramasi = String(row[gramasi_col] ?? "").trim()
    if (!line || !gramasi) return
    if (!gramasiOrderPerLine.has(line)) {
      gramasiOrderPerLine.set(line, [])
      seenGramasiPerLine.set(line, new Set())
    }
    if (!seenGramasiPerLine.get(line)!.has(gramasi)) {
      seenGramasiPerLine.get(line)!.add(gramasi)
      gramasiOrderPerLine.get(line)!.push(gramasi)
    }
  })

  // Build result: original rows interleaved with TOTAL rows
  // Group bodyRows by (line, gramasi) preserving original order, then append RASA=TOTAL groups at end
  const totalRowsByLineGramasi = new Map<string, CellValue[][]>()
  const totalRowsByLine = new Map<string, CellValue[]>()

  lineOrder.forEach((line) => {
    const gramasis = gramasiOrderPerLine.get(line) ?? []
    gramasis.forEach((gramasi) => {
      const key = `${line}|${gramasi}`
      const gramasiRows = valueRows.filter(
        (row) =>
          String(row[PER_GRAMASI_LINE_COL] ?? "").trim() === line &&
          String(row[gramasi_col] ?? "").trim() === gramasi,
      )
      const aggregated = aggregateRows(gramasiRows, line, "TOTAL", gramasi)
      totalRowsByLineGramasi.set(key, aggregated)
    })

    const allLineRows = valueRows.filter(
      (row) => String(row[PER_GRAMASI_LINE_COL] ?? "").trim() === line,
    )
    const aggregated = aggregateRows(allLineRows, line, "TOTAL", "TOTAL")
    // Only keep first occurrence of each metric in cross-gramasi total
    const metricSeen = new Set<string>()
    const deduped = aggregated.filter((row) => {
      const metric = String(row[PER_GRAMASI_METRIC_COL] ?? "").trim()
      if (metricSeen.has(metric)) return false
      metricSeen.add(metric)
      return true
    })
    if (deduped.length > 0) {
      // For cross-gramasi total, merge all gramasi aggregates into a single TOTAL
      // Use a fresh aggregation directly across all value rows for this line
      const freshRows = aggregateRows(allLineRows, line, "TOTAL", "TOTAL")
      totalRowsByLine.set(line, freshRows[0] ?? deduped[0]!) // will be replaced below
      // Store all metric rows
      totalRowsByLine.set(line, freshRows[0]!)
    }
  })

  // Re-aggregate cross-gramasi total properly (single pass)
  const crossGramasiTotals = new Map<string, CellValue[][]>()
  lineOrder.forEach((line) => {
    const allLineRows = valueRows.filter(
      (row) => String(row[PER_GRAMASI_LINE_COL] ?? "").trim() === line,
    )
    crossGramasiTotals.set(line, aggregateRows(allLineRows, line, "TOTAL", "TOTAL"))
  })

  // Build output: original rows + per-gramasi TOTAL rows + cross-gramasi TOTAL rows
  const totalAppended: CellValue[][] = []

  lineOrder.forEach((line) => {
    const gramasis = gramasiOrderPerLine.get(line) ?? []

    // Per-gramasi TOTAL rows
    gramasis.forEach((gramasi) => {
      const key = `${line}|${gramasi}`
      const rows = totalRowsByLineGramasi.get(key) ?? []
      totalAppended.push(...rows)
    })

    // Cross-gramasi TOTAL rows
    const crossRows = crossGramasiTotals.get(line) ?? []
    totalAppended.push(...crossRows)
  })

  return [...bodyRows, ...totalAppended]
}

function injectPerGramasiPercentRows(
  bodyRows: CellValue[][],
  headers: CellValue[][],
): CellValue[][] {
  if (bodyRows.length === 0) return []

  const out: CellValue[][] = []
  let currentGroupKey: string | null = null
  let currentGroupRows: CellValue[][] = []

  bodyRows.forEach((row) => {
    const groupKey = [row[0] ?? "", row[1] ?? "", row[2] ?? ""]
      .map((value) => String(value).trim().toUpperCase())
      .join("|")

    if (currentGroupKey === null) {
      currentGroupKey = groupKey
    }

    if (groupKey !== currentGroupKey) {
      flushPerGramasiGroupWithPercent(out, currentGroupRows, headers)
      currentGroupRows = []
      currentGroupKey = groupKey
    }

    currentGroupRows.push(row)
  })

  flushPerGramasiGroupWithPercent(out, currentGroupRows, headers)
  return out
}

function countVisibleCutoffDays(aoa: CellValue[][]): number {
  if (aoa.length === 0) return 0
  let count = 0
  const topHeader = aoa[0] ?? []
  for (
    let colIndex = EEPE_MANUAL_PER_GRAMASI_DATA_START_COL;
    colIndex < topHeader.length;
    colIndex += 1
  ) {
    if (isDetailColumnSignature(String(topHeader[colIndex] ?? "").trim())) {
      count += 1
    }
  }
  return count
}

export function buildEepeManualPerGramasiDerivedResult({
  manualAoa,
  ppicAoa,
  gramasiAoa,
  cutoffDay,
  preferredMonth,
  columnVisibility,
  hideEmptyRows,
}: {
  manualAoa: CellValue[][]
  ppicAoa: CellValue[][]
  gramasiAoa: CellValue[][]
  cutoffDay: number | null
  preferredMonth?: number
  columnVisibility: BsColumnVisibility
  hideEmptyRows: boolean
}): EepeManualPerGramasiDerivedResult {
  const cutoffManualAoa =
    manualAoa.length > 0
      ? applyMonthlyCutoffToAoa(manualAoa, {
          cutoffDay,
          headerRowCount: SOURCE_HEADER_ROW_COUNT,
          dataStartCol: MANUAL_DATA_START_COL,
          preferredMonth,
        })
      : []
  const cutoffPpicAoa =
    ppicAoa.length > 0
      ? applyMonthlyCutoffToAoa(ppicAoa, {
          cutoffDay,
          headerRowCount: SOURCE_HEADER_ROW_COUNT,
          dataStartCol: PPIC_DATA_START_COL,
          preferredMonth,
        })
      : []
  const cutoffGramasiAoa =
    gramasiAoa.length > 0
      ? applyMonthlyCutoffToAoa(gramasiAoa, {
          cutoffDay,
          headerRowCount: SOURCE_HEADER_ROW_COUNT,
          dataStartCol: GRAMASI_DATA_START_COL,
          preferredMonth,
        })
      : []

  const backboneAoa =
    cutoffManualAoa.length > 0
      ? cutoffManualAoa
      : cutoffGramasiAoa.length > 0
        ? cutoffGramasiAoa
        : cutoffPpicAoa

  if (backboneAoa.length === 0) {
    return {
      cutoffManualAoa,
      cutoffPpicAoa,
      cutoffGramasiAoa,
      sourceAoa: [],
      visibleAoa: [],
      filteredAoa: [],
      visibleCutoffDayCount: 0,
      tandemCellKeys: new Set<string>(),
      summary: {
        manualKeys: 0,
        ppicReferenced: 0,
        tandem: 0,
        gramasiMatched: 0,
        lowConfidence: 0,
      },
    }
  }

  const sourceSignatures = buildColumnSignatures(backboneAoa, MANUAL_DATA_START_COL).signatures
  const manualByKey = parseManualTotalRows(cutoffManualAoa)
  const manualMetricRows = parseManualMetricRows(cutoffManualAoa)
  const gramasiRows = parseGramasiRows(cutoffGramasiAoa)
  const knownGramasi = parseKnownGramasiValues(cutoffGramasiAoa)
  const ppicByKey = parsePpicReferences(cutoffPpicAoa, knownGramasi)
  const outputColumnDefs = buildDynamicOutputColumnDefs(sourceSignatures)
  const outputSignatures = outputColumnDefs.map((column) => column.signature)
  const headers = buildHeaders(outputColumnDefs)
  const gramasiByKey = new Map<string, ParsedGramasiEntry[]>()
  const gramasiGrandByKey = new Map<string, number | null>()
  const manualMetricsByKey = new Map<string, ParsedManualMetricEntry[]>()

  manualMetricRows.forEach((entry) => {
    const existing = manualMetricsByKey.get(entry.baseKey) ?? []
    existing.push(entry)
    manualMetricsByKey.set(entry.baseKey, existing)
  })

  gramasiRows.forEach((entry) => {
    const existing = gramasiByKey.get(entry.baseKey) ?? []
    existing.push(entry)
    gramasiByKey.set(entry.baseKey, existing)

    if (normalizeText(entry.metric) === "TOTAL BS") {
      gramasiGrandByKey.set(`${entry.baseKey}|${entry.gramasi}`, getGrandValue(entry.valueMap))
    }
  })

  const outputRows = new Map<string, OutputRowAccumulator>()
  const tandemCellKeys = new Set<string>()
  const summary: EepeManualPerGramasiSummary = {
    manualKeys: manualByKey.size,
    ppicReferenced: 0,
    tandem: 0,
    gramasiMatched: 0,
    lowConfidence: 0,
  }

  Array.from(manualByKey.entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .forEach(([key, manual]) => {
      const reference = ppicByKey.get(key)
      const detailRows = gramasiByKey.get(key) ?? []
      const manualGrand = getGrandValue(manual.valueMap)
      const resolvedManualReference = resolveReferenceForValueMap(
        reference,
        manual.valueMap,
        sourceSignatures,
      )
      if (reference) {
        summary.ppicReferenced += 1
        if (resolvedManualReference.runMode === "tandem") {
          summary.tandem += 1
        }
        if (resolvedManualReference.confidence === "low") {
          summary.lowConfidence += 1
        }
      }

      const mappedGramasis = new Set(resolvedManualReference.mappedGramasis)
      const matchedDetailRows =
        mappedGramasis.size > 0
          ? detailRows.filter((row) => mappedGramasis.has(row.gramasi))
          : detailRows

      const detailTotalsBySignature = sumValueMaps(
        matchedDetailRows,
        sourceSignatures,
        "TOTAL BS",
      )
      const residualManualValueMap = subtractValueMaps(
        manual.valueMap,
        detailTotalsBySignature,
        sourceSignatures,
      )
      const hasResidualManualValue = hasMeaningfulNumericValue(residualManualValueMap)
      const detailGramasis = new Set(matchedDetailRows.map((row) => row.gramasi))
      const unresolvedMappedGramasis = resolvedManualReference.mappedGramasis.filter(
        (gramasi) => !detailGramasis.has(gramasi),
      )

      if (matchedDetailRows.length === 0) {
        const matchStatus: PerGramasiMatchStatus = !reference
          ? "ppic-missing"
          : resolvedManualReference.confidence === "low"
            ? "low-confidence"
            : resolvedManualReference.mappedGramasis.length > 0
              ? "detail-missing"
              : "manual-only"

        const fallbackGramasis = resolvedManualReference.mappedGramasis.length
          ? resolvedManualReference.mappedGramasis
          : ["-"]
        fallbackGramasis.forEach((gramasi) => {
          const projectedManualValueMap = projectValueMapToOutput(
            manual.valueMap,
            sourceSignatures,
            manual.shift,
            outputSignatures,
            (signature) =>
              isPrimaryGramasiForSignature(reference, signature, gramasi, fallbackGramasis),
          )
          upsertOutputRow(
            outputRows,
            {
              line: manual.line,
              rasa: manual.rasa,
              gramasi,
              matchStatus,
              confidence: resolvedManualReference.confidence,
              ppicReference: resolvedManualReference.label,
              manualGrand,
              gramasiGrand: null,
              ratio: null,
              metric: "TOTAL BS (MANUAL)",
              valueMap: projectedManualValueMap,
            },
            outputSignatures,
          )

          const rowKey = buildPerGramasiRowKey(
            manual.line,
            manual.rasa,
            gramasi,
            "TOTAL BS (MANUAL)",
          )
          collectTandemOutputSignaturesForValueMap(
            reference,
            projectedManualValueMap,
            sourceSignatures,
            manual.shift,
            gramasi,
          ).forEach((signature) => {
            tandemCellKeys.add(
              buildPerGramasiTandemCellKey(rowKey, signature),
            )
          })

          ensureFixedMetricRows(
            outputRows,
            {
              line: manual.line,
              rasa: manual.rasa,
              gramasi,
              matchStatus,
              confidence: resolvedManualReference.confidence,
              ppicReference: resolvedManualReference.label,
              manualGrand,
              gramasiGrand: null,
              ratio: null,
            },
            outputSignatures,
            buildManualMetricFallbackMaps(
              manualMetricsByKey.get(key) ?? [],
              sourceSignatures,
              outputSignatures,
              reference,
              gramasi,
              "primary",
              fallbackGramasis,
            ),
          )
        })
        return
      }

      summary.gramasiMatched += 1

      matchedDetailRows.forEach((detail) => {
        const resolvedDetailReference = resolveReferenceForValueMap(
          reference,
          detail.valueMap,
          sourceSignatures,
        )
        const gramasiGrand = gramasiGrandByKey.get(`${detail.baseKey}|${detail.gramasi}`) ?? null
        const ratio =
          manualGrand !== null && gramasiGrand !== null && manualGrand !== 0
            ? gramasiGrand / manualGrand
            : null

        upsertOutputRow(
          outputRows,
          {
            line: detail.line,
            rasa: detail.rasa,
            gramasi: detail.gramasi,
            matchStatus:
              resolvedDetailReference.confidence === "low" ? "low-confidence" : "matched",
            confidence: resolvedDetailReference.confidence,
            ppicReference: resolvedDetailReference.label,
            manualGrand,
            gramasiGrand,
            ratio,
            metric: detail.metric,
            valueMap: projectValueMapToOutput(
            detail.valueMap,
            sourceSignatures,
            detail.shift,
            outputSignatures,
            (signature) => isGramasiActiveForSignature(reference, signature, detail.gramasi),
          ),
          },
          outputSignatures,
        )

        const rowKey = buildPerGramasiRowKey(
          detail.line,
          detail.rasa,
          detail.gramasi,
          detail.metric,
        )
        collectTandemOutputSignaturesForValueMap(
          reference,
          detail.valueMap,
          sourceSignatures,
          detail.shift,
          detail.gramasi,
        ).forEach((signature) => {
          tandemCellKeys.add(
            buildPerGramasiTandemCellKey(rowKey, signature),
          )
        })
      })

      const matchedGramasiRows = new Map<string, ParsedGramasiEntry[]>()
      matchedDetailRows.forEach((detail) => {
        const existing = matchedGramasiRows.get(detail.gramasi) ?? []
        existing.push(detail)
        matchedGramasiRows.set(detail.gramasi, existing)
      })

      matchedGramasiRows.forEach((rowsForGramasi, gramasi) => {
        const referenceRow = rowsForGramasi[0]
        if (!referenceRow) return
        const resolvedDetailReference = resolveReferenceForValueMap(
          reference,
          referenceRow.valueMap,
          sourceSignatures,
        )
        const gramasiGrand = gramasiGrandByKey.get(`${referenceRow.baseKey}|${gramasi}`) ?? null
        const ratio =
          manualGrand !== null && gramasiGrand !== null && manualGrand !== 0
            ? gramasiGrand / manualGrand
            : null

        ensureFixedMetricRows(
          outputRows,
          {
            line: referenceRow.line,
            rasa: referenceRow.rasa,
            gramasi,
            matchStatus:
              resolvedDetailReference.confidence === "low" ? "low-confidence" : "matched",
            confidence: resolvedDetailReference.confidence,
            ppicReference: resolvedDetailReference.label,
            manualGrand,
            gramasiGrand,
            ratio,
            },
            outputSignatures,
            buildManualMetricFallbackMaps(
              manualMetricsByKey.get(key) ?? [],
              sourceSignatures,
              outputSignatures,
              reference,
              gramasi,
              "exact",
              [gramasi],
            ),
          )
      })

      if (hasResidualManualValue) {
        const fallbackGramasis =
          unresolvedMappedGramasis.length > 0
            ? unresolvedMappedGramasis
            : resolvedManualReference.mappedGramasis.length
              ? [resolvedManualReference.mappedGramasis[0]]
              : ["-"]
        fallbackGramasis.forEach((gramasi) => {
          const projectedResidualValueMap = projectValueMapToOutput(
            residualManualValueMap,
            sourceSignatures,
            manual.shift,
            outputSignatures,
            (signature) =>
              isPrimaryGramasiForSignature(reference, signature, gramasi, fallbackGramasis),
          )
          upsertOutputRow(
            outputRows,
            {
              line: manual.line,
              rasa: manual.rasa,
              gramasi,
              matchStatus:
                resolvedManualReference.confidence === "low"
                  ? "low-confidence"
                  : "detail-missing",
              confidence: resolvedManualReference.confidence,
              ppicReference: resolvedManualReference.label,
              manualGrand,
              gramasiGrand: null,
              ratio: null,
              metric: "TOTAL BS (MANUAL)",
              valueMap: projectedResidualValueMap,
            },
            outputSignatures,
          )

          const rowKey = buildPerGramasiRowKey(
            manual.line,
            manual.rasa,
            gramasi,
            "TOTAL BS (MANUAL)",
          )
          collectTandemOutputSignaturesForValueMap(
            reference,
            projectedResidualValueMap,
            sourceSignatures,
            manual.shift,
            gramasi,
          ).forEach((signature) => {
            tandemCellKeys.add(
              buildPerGramasiTandemCellKey(rowKey, signature),
            )
          })

          ensureFixedMetricRows(
            outputRows,
            {
              line: manual.line,
              rasa: manual.rasa,
              gramasi,
              matchStatus:
                resolvedManualReference.confidence === "low"
                  ? "low-confidence"
                  : "detail-missing",
              confidence: resolvedManualReference.confidence,
              ppicReference: resolvedManualReference.label,
              manualGrand,
              gramasiGrand: null,
              ratio: null,
            },
            outputSignatures,
            buildManualMetricFallbackMaps(
              manualMetricsByKey.get(key) ?? [],
              sourceSignatures,
              outputSignatures,
              reference,
              gramasi,
              "primary",
              fallbackGramasis,
            ),
          )
        })
      }
    })

  recomputeAllDailyTotalValues(outputRows, outputSignatures)

  const sortedOutputRows = Array.from(outputRows.values())
    .sort((left, right) =>
      [left.line, left.rasa, left.gramasi]
        .join("|")
        .localeCompare([right.line, right.rasa, right.gramasi].join("|")) ||
      left.metric.localeCompare(right.metric),
    )
    .map((row) =>
      buildOutputRow(
        {
          line: row.line,
          rasa: row.rasa,
          gramasi: row.gramasi,
          matchStatus: row.matchStatus,
          confidence: row.confidence,
          ppicReference: summarizeRowLevelPpicReferences(row.ppicReferences),
          manualGrand: row.manualGrandTotal || null,
          gramasiGrand: row.gramasiGrandTotal || null,
          ratio:
            row.manualGrandTotal !== 0 && row.gramasiGrandTotal !== 0
              ? row.gramasiGrandTotal / row.manualGrandTotal
              : null,
          metric: row.metric,
          valueMap: row.valueMap,
        },
        outputSignatures,
      ),
    )

  const bodyRows = injectPerGramasiPercentRows(
    injectPerGramasiRasaTotalRows(sortedOutputRows),
    headers,
  )

  const sourceAoa = [...headers, ...bodyRows]
  const visibleAoa = applyBsColumnVisibility(sourceAoa, {
    headerRowCount: OUTPUT_HEADER_ROW_COUNT,
    dataStartCol: EEPE_MANUAL_PER_GRAMASI_DATA_START_COL,
    visibility: columnVisibility,
    preferredMonth,
  })
  const filteredAoa = hideEmptyRows ? filterEmptyRows(visibleAoa) : visibleAoa

  return {
    cutoffManualAoa,
    cutoffPpicAoa,
    cutoffGramasiAoa,
    sourceAoa,
    visibleAoa,
    filteredAoa,
    visibleCutoffDayCount: countVisibleCutoffDays(sourceAoa),
    tandemCellKeys,
    summary,
  }
}
