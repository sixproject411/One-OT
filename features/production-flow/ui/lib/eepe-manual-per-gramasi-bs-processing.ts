import type { CellValue } from "@/features/production-flow/ui/lib/dashboard-utils"
import {
  applyBsColumnVisibility,
  applyMonthlyCutoffToAoa,
  type BsColumnVisibility,
} from "@/features/production-flow/ui/lib/monthly-cutoff"

const HEADER_ROW_COUNT = 3
export const EEPE_MANUAL_PER_GRAMASI_DATA_START_COL = 12
const MANUAL_DATA_START_COL = 4
const PPIC_DATA_START_COL = 5
const GRAMASI_DATA_START_COL = 5
const DEFAULT_KNOWN_GRAMASI = [4, 15, 35, 100, 110, 240]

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
  shift: string
  runMode: PerGramasiRunMode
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
}

function normalizeText(value: CellValue): string {
  return String(value ?? "").trim().toUpperCase()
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

function isDetailColumnSignature(signature: string): boolean {
  return signature.startsWith("DATE|")
}

function isGrandColumnSignature(signature: string): boolean {
  return signature.endsWith("|GRAND")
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
    const signature = `${String(row0[colIndex] ?? "")}|${String(row1[colIndex] ?? "")}|${String(row2[colIndex] ?? "")}`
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

function normalizeKeyPart(value: CellValue): string {
  return String(value ?? "").trim().toUpperCase()
}

function parseManualTotalRows(aoa: CellValue[][]): Map<string, ParsedManualEntry> {
  const { byIndex } = buildColumnSignatures(aoa, MANUAL_DATA_START_COL)
  const result = new Map<string, ParsedManualEntry>()

  aoa.slice(HEADER_ROW_COUNT).forEach((row) => {
    if (normalizeText(row[3]) !== "TOTAL BS") return

    const line = normalizeKeyPart(row[0])
    const rasa = normalizeKeyPart(row[1])
    const shift = normalizeKeyPart(row[2])
    if (!line || !rasa || !shift) return

    const valueMap = collectRowValues(row, byIndex)
    if (!hasMeaningfulNumericValue(valueMap)) return

    const key = `${line}|${rasa}|${shift}`
    result.set(key, { key, line, rasa, shift, valueMap })
  })

  return result
}

function parseGramasiRows(aoa: CellValue[][]): ParsedGramasiEntry[] {
  const { byIndex } = buildColumnSignatures(aoa, GRAMASI_DATA_START_COL)
  const result: ParsedGramasiEntry[] = []

  aoa.slice(HEADER_ROW_COUNT).forEach((row) => {
    const line = normalizeKeyPart(row[0])
    const rasa = normalizeKeyPart(row[1])
    const gramasi = normalizeKeyPart(row[2])
    const shift = normalizeKeyPart(row[3])
    const metric = String(row[4] ?? "").trim()
    if (!line || !rasa || !gramasi || !shift || !metric) return

    const valueMap = collectRowValues(row, byIndex)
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
  gramasiAoa.slice(HEADER_ROW_COUNT).forEach((row) => {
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
  const numericParts = (preferredPart.match(/\d+(?:\.\d+)?/g) ?? [])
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

  aoa.slice(HEADER_ROW_COUNT).forEach((row) => {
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

function buildHeaders(backboneAoa: CellValue[][]): CellValue[][] {
  const row0 = backboneAoa[0] ?? []
  const row1 = backboneAoa[1] ?? []
  const row2 = backboneAoa[2] ?? []
  const sourceStartCol = normalizeText(row2[4]) === "METRIC" ? 5 : 4
  const dataRow0 = row0.slice(sourceStartCol)
  const dataRow1 = row1.slice(sourceStartCol)
  const dataRow2 = row2.slice(sourceStartCol)

  return [
    Array.from<CellValue>({ length: EEPE_MANUAL_PER_GRAMASI_DATA_START_COL })
      .fill("")
      .concat(dataRow0),
    Array.from<CellValue>({ length: EEPE_MANUAL_PER_GRAMASI_DATA_START_COL })
      .fill("")
      .concat(dataRow1),
    [
      "LINE",
      "RASA",
      "GRAMASI",
      "SHIFT",
      "RUN MODE",
      "MATCH STATUS",
      "CONFIDENCE",
      "ACUAN PPIC",
      "TOTAL BS MANUAL",
      "TOTAL BS GRAMASI",
      "RASIO",
      "METRIC",
      ...dataRow2,
    ],
  ]
}

function formatRunMode(value: PerGramasiRunMode): string {
  switch (value) {
    case "single":
      return "Single"
    case "tandem":
      return "Tandem"
    default:
      return "Unknown"
  }
}

function formatMatchStatus(value: PerGramasiMatchStatus): string {
  switch (value) {
    case "matched":
      return "Gramasi Matched"
    case "detail-missing":
      return "Detail Missing"
    case "ppic-missing":
      return "PPIC Missing"
    case "manual-only":
      return "Manual Only"
    case "low-confidence":
      return "Low Confidence"
  }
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

function formatRatio(ratio: number | null): string {
  if (ratio === null) return ""
  const rounded = Math.round(ratio * 10000) / 100
  return `${rounded}%`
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

function buildOutputRow(payload: RowPayload, signatures: string[]): CellValue[] {
  return [
    payload.line,
    payload.rasa,
    payload.gramasi,
    payload.shift,
    formatRunMode(payload.runMode),
    formatMatchStatus(payload.matchStatus),
    formatConfidence(payload.confidence),
    payload.ppicReference,
    payload.manualGrand ?? "",
    payload.gramasiGrand ?? "",
    formatRatio(payload.ratio),
    payload.metric,
    ...signatures.map((signature) => payload.valueMap.get(signature) ?? ""),
  ]
}

function buildEmptyValueMap(signatures: string[]): Map<string, CellValue> {
  return new Map(signatures.map((signature) => [signature, ""]))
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
    if (Math.abs(nextValue) > 1e-9) {
      residual.set(signature, nextValue)
    }
  })

  return residual
}

function filterEmptyRows(aoa: CellValue[][]): CellValue[][] {
  const headers = aoa.slice(0, HEADER_ROW_COUNT)
  const rows = aoa.slice(HEADER_ROW_COUNT).filter((row) => {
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

    return false
  })

  return [...headers, ...rows]
}

function countVisibleCutoffDays(aoa: CellValue[][]): number {
  if (aoa.length === 0) return 0
  let count = 0
  const header = aoa[2] ?? []
  for (
    let colIndex = EEPE_MANUAL_PER_GRAMASI_DATA_START_COL;
    colIndex < header.length;
    colIndex += 1
  ) {
    if (
      isDetailColumnSignature(
        `${aoa[0]?.[colIndex] ?? ""}|${aoa[1]?.[colIndex] ?? ""}|${header[colIndex] ?? ""}`,
      )
    ) {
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
          headerRowCount: HEADER_ROW_COUNT,
          dataStartCol: MANUAL_DATA_START_COL,
          preferredMonth,
        })
      : []
  const cutoffPpicAoa =
    ppicAoa.length > 0
      ? applyMonthlyCutoffToAoa(ppicAoa, {
          cutoffDay,
          headerRowCount: HEADER_ROW_COUNT,
          dataStartCol: PPIC_DATA_START_COL,
          preferredMonth,
        })
      : []
  const cutoffGramasiAoa =
    gramasiAoa.length > 0
      ? applyMonthlyCutoffToAoa(gramasiAoa, {
          cutoffDay,
          headerRowCount: HEADER_ROW_COUNT,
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
      summary: {
        manualKeys: 0,
        ppicReferenced: 0,
        tandem: 0,
        gramasiMatched: 0,
        lowConfidence: 0,
      },
    }
  }

  const headers = buildHeaders(backboneAoa)
  const signatures = buildColumnSignatures(
    headers,
    EEPE_MANUAL_PER_GRAMASI_DATA_START_COL,
  ).signatures
  const manualByKey = parseManualTotalRows(cutoffManualAoa)
  const gramasiRows = parseGramasiRows(cutoffGramasiAoa)
  const knownGramasi = parseKnownGramasiValues(cutoffGramasiAoa)
  const ppicByKey = parsePpicReferences(cutoffPpicAoa, knownGramasi)
  const gramasiByKey = new Map<string, ParsedGramasiEntry[]>()
  const gramasiGrandByKey = new Map<string, number | null>()

  gramasiRows.forEach((entry) => {
    const existing = gramasiByKey.get(entry.baseKey) ?? []
    existing.push(entry)
    gramasiByKey.set(entry.baseKey, existing)

    if (normalizeText(entry.metric) === "TOTAL BS") {
      gramasiGrandByKey.set(`${entry.baseKey}|${entry.gramasi}`, getGrandValue(entry.valueMap))
    }
  })

  const bodyRows: CellValue[][] = []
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
      const referenceLabel = buildPpicReferenceLabel(reference)

      if (reference) {
        summary.ppicReferenced += 1
        if (reference.runMode === "tandem") {
          summary.tandem += 1
        }
        if (reference.confidence === "low") {
          summary.lowConfidence += 1
        }
      }

      const mappedGramasis = new Set(reference?.mappedGramasis ?? [])
      const matchedDetailRows =
        mappedGramasis.size > 0
          ? detailRows.filter((row) => mappedGramasis.has(row.gramasi))
          : detailRows

      const detailTotalsBySignature = sumValueMaps(matchedDetailRows, signatures, "TOTAL BS")
      const residualManualValueMap = subtractValueMaps(
        manual.valueMap,
        detailTotalsBySignature,
        signatures,
      )
      const hasResidualManualValue = hasMeaningfulNumericValue(residualManualValueMap)
      const detailGramasis = new Set(matchedDetailRows.map((row) => row.gramasi))
      const unresolvedMappedGramasis = (reference?.mappedGramasis ?? []).filter(
        (gramasi) => !detailGramasis.has(gramasi),
      )

      if (matchedDetailRows.length === 0) {
        const matchStatus: PerGramasiMatchStatus = !reference
          ? "ppic-missing"
          : reference.confidence === "low"
            ? "low-confidence"
            : reference.mappedGramasis.length > 0
              ? "detail-missing"
              : "manual-only"

        const fallbackGramasis = reference?.mappedGramasis.length ? reference.mappedGramasis : ["-"]
        const additiveGramasi = fallbackGramasis[0] ?? "-"

        fallbackGramasis.forEach((gramasi) => {
          bodyRows.push(
            buildOutputRow(
              {
                line: manual.line,
                rasa: manual.rasa,
                gramasi,
                shift: manual.shift,
                runMode: reference?.runMode ?? "unknown",
                matchStatus,
                confidence: reference?.confidence ?? "none",
                ppicReference: referenceLabel,
                manualGrand,
                gramasiGrand: null,
                ratio: null,
                metric: "TOTAL BS (MANUAL)",
                valueMap:
                  gramasi === additiveGramasi
                    ? manual.valueMap
                    : buildEmptyValueMap(signatures),
              },
              signatures,
            ),
          )
        })
        return
      }

      summary.gramasiMatched += 1

      matchedDetailRows.forEach((detail) => {
        const gramasiGrand = gramasiGrandByKey.get(`${detail.baseKey}|${detail.gramasi}`) ?? null
        const ratio =
          manualGrand !== null && gramasiGrand !== null && manualGrand !== 0
            ? gramasiGrand / manualGrand
            : null

        bodyRows.push(
          buildOutputRow(
            {
              line: detail.line,
              rasa: detail.rasa,
              gramasi: detail.gramasi,
              shift: detail.shift,
              runMode: reference?.runMode ?? "unknown",
              matchStatus: reference?.confidence === "low" ? "low-confidence" : "matched",
              confidence: reference?.confidence ?? "none",
              ppicReference: referenceLabel,
              manualGrand,
              gramasiGrand,
              ratio,
              metric: detail.metric,
              valueMap: detail.valueMap,
            },
            signatures,
          ),
        )
      })

      if (hasResidualManualValue) {
        const fallbackGramasis =
          unresolvedMappedGramasis.length > 0
            ? unresolvedMappedGramasis
            : reference?.mappedGramasis.length
              ? [reference.mappedGramasis[0]]
              : ["-"]
        const additiveGramasi = fallbackGramasis[0] ?? "-"

        fallbackGramasis.forEach((gramasi) => {
          bodyRows.push(
            buildOutputRow(
              {
                line: manual.line,
                rasa: manual.rasa,
                gramasi,
                shift: manual.shift,
                runMode: reference?.runMode ?? "unknown",
                matchStatus: reference?.confidence === "low" ? "low-confidence" : "detail-missing",
                confidence: reference?.confidence ?? "none",
                ppicReference: referenceLabel,
                manualGrand,
                gramasiGrand: null,
                ratio: null,
                metric: "TOTAL BS (MANUAL)",
                valueMap:
                  gramasi === additiveGramasi
                    ? residualManualValueMap
                    : buildEmptyValueMap(signatures),
              },
              signatures,
            ),
          )
        })
      }
    })

  const sourceAoa = [...headers, ...bodyRows]
  const visibleAoa = applyBsColumnVisibility(sourceAoa, {
    headerRowCount: HEADER_ROW_COUNT,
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
    summary,
  }
}
