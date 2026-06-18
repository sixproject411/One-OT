import type { CellValue } from "@/features/production-flow/ui/lib/shared/dashboard-utils"

export interface OeeEntrySemanticColumns {
  headerRowIndex: number
  tanggalCol: number
  lineCol: number
  shiftCol: number
  reguCol: number
  itemCol: number
  rejectsCol: number
  actualOutputCol: number
  goodOutputKgCol: number
  calendarTimeCol: number
  noOrderCol: number
  breakTimeCol: number
  maintenanceCol: number
  trialCol: number
  setUpCol: number
  changeOverCol: number
  shutDownCol: number
  machineDowntimeCol: number
  productionDowntimeCol: number
  materialDowntimeCol: number
  otherDowntimeCol: number
  standardOutputCol: number
  rawOeeCol: number
}

export interface OeeEntrySemanticRow {
  dateKey: string
  lineNumber: number
  shift: number
  regu: string
  item: string
  rejects: number | null
  actualOutputKg: number | null
  goodOutputKg: number | null
  calendarTime: number | null
  noOrder: number | null
  breakTime: number | null
  maintenance: number | null
  trial: number | null
  setUp: number | null
  changeOver: number | null
  shutDown: number | null
  machineDowntime: number | null
  productionDowntime: number | null
  materialDowntime: number | null
  otherDowntime: number | null
  standardOutputKg: number | null
  rawOee: number | null
}

export interface OeeComputedMetrics {
  scheduleLoss: number | null
  machinePlannedTime: number | null
  plannedDowntime: number | null
  unplannedDowntime: number | null
  availableTime: number | null
  utilizationRate: number | null
  availabilityRate: number | null
  performanceRate: number | null
  qualityRate: number | null
  oeePercent: number | null
  teepPercent: number | null
}

function normalizeText(value: CellValue): string {
  return String(value ?? "").trim()
}

function normalizeHeaderToken(value: CellValue): string {
  return normalizeText(value)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .replace(/\s+/g, " ")
}

function selectHeaderColumn(row: CellValue[], expectedTokens: string[]): number {
  const normalizedTokens = row.map((cell) => normalizeHeaderToken(cell))
  for (let index = 0; index < normalizedTokens.length; index += 1) {
    const token = normalizedTokens[index]
    if (!token) continue
    if (expectedTokens.some((expectedToken) => token === expectedToken || token.includes(expectedToken))) {
      return index
    }
  }
  return -1
}

function hasUnitTokenInColumn(
  aoa: CellValue[][],
  headerRowIndex: number,
  columnIndex: number,
  unitTokens: string[],
  lookbackRows: number,
): boolean {
  const startRow = Math.max(0, headerRowIndex - lookbackRows)
  for (let rowIndex = startRow; rowIndex <= headerRowIndex; rowIndex += 1) {
    const token = normalizeHeaderToken(aoa[rowIndex]?.[columnIndex] ?? null)
    if (unitTokens.some((unitToken) => token === unitToken || token.includes(unitToken))) {
      return true
    }
  }
  return false
}

function selectHeaderColumnWithUnit(
  aoa: CellValue[][],
  headerRowIndex: number,
  expectedTokens: string[],
  unitTokens: string[],
  lookbackRows = 3,
): number {
  const row = aoa[headerRowIndex] ?? []
  const matches: number[] = []
  for (let index = 0; index < row.length; index += 1) {
    const token = normalizeHeaderToken(row[index])
    if (!token) continue
    if (expectedTokens.some((expectedToken) => token === expectedToken || token.includes(expectedToken))) {
      matches.push(index)
    }
  }
  if (matches.length === 0) return -1
  const withUnit = matches.find((columnIndex) => hasUnitTokenInColumn(aoa, headerRowIndex, columnIndex, unitTokens, lookbackRows))
  return withUnit ?? matches[0] ?? -1
}

function parseLocalizedNumber(value: CellValue): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null
  }
  if (typeof value !== "string") return null
  const compact = value.trim().replace(/\s+/g, "")
  if (!compact) return null

  const hasDot = compact.includes(".")
  const hasComma = compact.includes(",")
  let normalized = compact
  if (hasDot && hasComma) {
    normalized = compact.replace(/\./g, "").replace(/,/g, ".")
  } else if (hasComma) {
    normalized = compact.replace(/,/g, ".")
  } else {
    normalized = compact.replace(/,/g, "")
  }

  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

function toFourDigitYear(raw: number): number {
  if (raw >= 1000) return raw
  if (raw >= 70) return 1900 + raw
  return 2000 + raw
}

function toIsoDate(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

function excelSerialToDateKey(value: number): string | null {
  if (!Number.isFinite(value) || value <= 0) return null
  const ms = (value - 25569) * 86400 * 1000
  const date = new Date(ms)
  if (Number.isNaN(date.getTime())) return null
  return toIsoDate(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate())
}

function parseDateKey(value: CellValue, preferredMonth?: number): string | null {
  if (value instanceof Date) {
    return toIsoDate(value.getFullYear(), value.getMonth() + 1, value.getDate())
  }
  if (typeof value === "number") {
    return excelSerialToDateKey(value)
  }
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (!trimmed) return null

  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (isoMatch) {
    return toIsoDate(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]))
  }

  const slashMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/)
  if (slashMatch) {
    const left = Number(slashMatch[1])
    const right = Number(slashMatch[2])
    const year = toFourDigitYear(Number(slashMatch[3]))
    const asDmy = toIsoDate(year, right, left)
    const asMdy = toIsoDate(year, left, right)
    if (!asDmy) return asMdy
    if (!asMdy) return asDmy
    if (preferredMonth) {
      const dmyMonth = Number(asDmy.slice(5, 7))
      const mdyMonth = Number(asMdy.slice(5, 7))
      if (dmyMonth === preferredMonth && mdyMonth !== preferredMonth) return asDmy
      if (mdyMonth === preferredMonth && dmyMonth !== preferredMonth) return asMdy
    }
    return asDmy
  }

  const monthTextMatch = trimmed.match(/^(\d{1,2})[-\s]([A-Za-z\.]+)[-\s](\d{2,4})$/)
  if (!monthTextMatch) return null
  const monthText = monthTextMatch[2].trim().toUpperCase().replace(/\./g, "")
  const monthMap: Record<string, number> = {
    JAN: 1,
    JANUARI: 1,
    FEB: 2,
    FEBRUARI: 2,
    MAR: 3,
    MARET: 3,
    APR: 4,
    APRIL: 4,
    MEI: 5,
    JUN: 6,
    JUNI: 6,
    JUL: 7,
    JULI: 7,
    AGU: 8,
    AGUSTUS: 8,
    AUG: 8,
    SEP: 9,
    SEPT: 9,
    SEPTEMBER: 9,
    OKT: 10,
    OKTOBER: 10,
    OCT: 10,
    NOV: 11,
    NOVEMBER: 11,
    DES: 12,
    DESEMBER: 12,
    DEC: 12,
    DECEMBER: 12,
  }
  const month = monthMap[monthText]
  if (!month) return null
  return toIsoDate(toFourDigitYear(Number(monthTextMatch[3])), month, Number(monthTextMatch[1]))
}

function normalizeLineNumber(value: CellValue): number | null {
  if (typeof value === "number") {
    const rounded = Math.round(value)
    return Number.isFinite(rounded) && rounded > 0 ? rounded : null
  }
  const raw = normalizeText(value).toUpperCase()
  if (!raw) return null
  const match = raw.match(/(\d{1,2})$/)
  if (!match) return null
  const parsed = Number(match[1])
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

function normalizeShiftNumber(value: CellValue): number | null {
  if (typeof value === "number") {
    const rounded = Math.round(value)
    return Number.isFinite(rounded) && rounded > 0 ? rounded : null
  }
  const match = normalizeText(value).match(/(\d{1,2})/)
  if (!match) return null
  const parsed = Number(match[1])
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

function sumNullableAsZero(values: Array<number | null>): number {
  let total = 0
  for (const value of values) {
    if (value === null || !Number.isFinite(value)) continue
    total += value
  }
  return total
}

function nullishToZero(value: number | null): number {
  return value === null || !Number.isFinite(value) ? 0 : value
}

function safeRatioPercent(numerator: number | null, denominator: number | null): number | null {
  if (numerator === null || denominator === null) return null
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator)) return null
  if (Math.abs(denominator) < 1e-12) {
    return Math.abs(numerator) < 1e-12 ? 0 : null
  }
  return (numerator / denominator) * 100
}

export function normalizeOeePercentValue(value: number | null): number | null {
  if (value === null || !Number.isFinite(value)) return null
  return Math.abs(value) <= 1.5 ? value * 100 : value
}

export function findOeeEntrySemanticColumns(aoa: CellValue[][]): OeeEntrySemanticColumns | null {
  const maxRows = Math.min(aoa.length, 60)
  for (let rowIndex = 0; rowIndex < maxRows; rowIndex += 1) {
    const row = aoa[rowIndex] ?? []
    const tanggalCol = selectHeaderColumn(row, ["TANGGAL"])
    const lineCol = selectHeaderColumn(row, ["LINE"])
    const shiftCol = selectHeaderColumn(row, ["SHIFT"])
    const reguCol = selectHeaderColumn(row, ["REGU"])
    const itemCol = selectHeaderColumn(row, ["ITEM NO", "ITEM"])
    const calendarTimeCol = selectHeaderColumn(row, ["CALENDAR TIME"])
    const noOrderCol = selectHeaderColumn(row, ["NO ORDER", "TIDAK ADA ORDER"])
    const breakTimeCol = selectHeaderColumn(row, ["BREAK TIME", "ISTIRAHAT"])
    const maintenanceCol = selectHeaderColumn(row, ["MAINTENANCE OVERHAUL", "MAINTE NANCE OVERHAUL", "MAINTENANCE"])
    const trialCol = selectHeaderColumn(row, ["TRIAL"])
    const setUpCol = selectHeaderColumn(row, ["SET UP", "SETUP"])
    const changeOverCol = selectHeaderColumn(row, ["CHANGE OVER", "CHANGEOVER"])
    const shutDownCol = selectHeaderColumn(row, ["SHUT DOWN", "SHUTDOWN"])
    const machineDowntimeCol = selectHeaderColumn(row, ["MACHINE DOWNTIME"])
    const productionDowntimeCol = selectHeaderColumn(row, ["PRODUCTION DOWNTIME"])
    const materialDowntimeCol = selectHeaderColumn(row, ["MATERIAL DOWNTIME"])
    const otherDowntimeCol = selectHeaderColumn(row, ["OTHER DOWNTIME"])
    const standardOutputCol = selectHeaderColumn(row, ["STANDARD OUPUT", "STANDARD OUTPUT"])
    const actualOutputCol = selectHeaderColumn(row, ["ACTUAL OUTPUT"])
    const goodOutputKgCol = selectHeaderColumnWithUnit(aoa, rowIndex, ["GOOD OUTPUT KG", "GOOD OUTPUT"], ["KG"], 3)
    const rejectsCol = selectHeaderColumn(row, ["REJECTS", "REJECT"])
    const rawOeeCol = selectHeaderColumn(row, ["OEE"])
    if (
      tanggalCol >= 0 &&
      lineCol >= 0 &&
      shiftCol >= 0 &&
      reguCol >= 0 &&
      itemCol >= 0 &&
      calendarTimeCol >= 0 &&
      noOrderCol >= 0 &&
      breakTimeCol >= 0 &&
      maintenanceCol >= 0 &&
      trialCol >= 0 &&
      setUpCol >= 0 &&
      changeOverCol >= 0 &&
      shutDownCol >= 0 &&
      machineDowntimeCol >= 0 &&
      productionDowntimeCol >= 0 &&
      materialDowntimeCol >= 0 &&
      otherDowntimeCol >= 0 &&
      standardOutputCol >= 0 &&
      actualOutputCol >= 0 &&
      goodOutputKgCol >= 0
    ) {
      return {
        headerRowIndex: rowIndex,
        tanggalCol,
        lineCol,
        shiftCol,
        reguCol,
        itemCol,
        rejectsCol,
        actualOutputCol,
        goodOutputKgCol,
        calendarTimeCol,
        noOrderCol,
        breakTimeCol,
        maintenanceCol,
        trialCol,
        setUpCol,
        changeOverCol,
        shutDownCol,
        machineDowntimeCol,
        productionDowntimeCol,
        materialDowntimeCol,
        otherDowntimeCol,
        standardOutputCol,
        rawOeeCol,
      }
    }
  }
  return null
}

export function parseOeeEntrySemanticRows(aoa: CellValue[][], preferredMonth?: number): OeeEntrySemanticRow[] {
  const columns = findOeeEntrySemanticColumns(aoa)
  if (!columns) return []

  const rows: OeeEntrySemanticRow[] = []
  for (let rowIndex = columns.headerRowIndex + 1; rowIndex < aoa.length; rowIndex += 1) {
    const row = aoa[rowIndex] ?? []
    const dateKey = parseDateKey(row[columns.tanggalCol] ?? null, preferredMonth)
    if (!dateKey) continue
    const lineNumber = normalizeLineNumber(row[columns.lineCol] ?? null)
    const shift = normalizeShiftNumber(row[columns.shiftCol] ?? null)
    if (lineNumber === null || shift === null) continue
    rows.push({
      dateKey,
      lineNumber,
      shift,
      regu: normalizeText(row[columns.reguCol] ?? null),
      item: normalizeText(row[columns.itemCol] ?? null),
      rejects: columns.rejectsCol >= 0 ? parseLocalizedNumber(row[columns.rejectsCol] ?? null) : null,
      actualOutputKg: parseLocalizedNumber(row[columns.actualOutputCol] ?? null),
      goodOutputKg: parseLocalizedNumber(row[columns.goodOutputKgCol] ?? null),
      calendarTime: parseLocalizedNumber(row[columns.calendarTimeCol] ?? null),
      noOrder: parseLocalizedNumber(row[columns.noOrderCol] ?? null),
      breakTime: parseLocalizedNumber(row[columns.breakTimeCol] ?? null),
      maintenance: parseLocalizedNumber(row[columns.maintenanceCol] ?? null),
      trial: parseLocalizedNumber(row[columns.trialCol] ?? null),
      setUp: parseLocalizedNumber(row[columns.setUpCol] ?? null),
      changeOver: parseLocalizedNumber(row[columns.changeOverCol] ?? null),
      shutDown: parseLocalizedNumber(row[columns.shutDownCol] ?? null),
      machineDowntime: parseLocalizedNumber(row[columns.machineDowntimeCol] ?? null),
      productionDowntime: parseLocalizedNumber(row[columns.productionDowntimeCol] ?? null),
      materialDowntime: parseLocalizedNumber(row[columns.materialDowntimeCol] ?? null),
      otherDowntime: parseLocalizedNumber(row[columns.otherDowntimeCol] ?? null),
      standardOutputKg: parseLocalizedNumber(row[columns.standardOutputCol] ?? null),
      rawOee: columns.rawOeeCol >= 0 ? normalizeOeePercentValue(parseLocalizedNumber(row[columns.rawOeeCol] ?? null)) : null,
    })
  }
  return rows
}

export function computeOeeMetricsFromRowLike(row: {
  calendarTime: number | null
  noOrder: number | null
  breakTime: number | null
  maintenance: number | null
  trial: number | null
  setUp: number | null
  changeOver: number | null
  shutDown: number | null
  machineDowntime: number | null
  productionDowntime: number | null
  materialDowntime: number | null
  otherDowntime: number | null
  standardOutputKg: number | null
  actualOutputKg: number | null
  goodOutputKg: number | null
}): OeeComputedMetrics {
  const calendarTime = nullishToZero(row.calendarTime)
  const noOrder = nullishToZero(row.noOrder)
  const breakTime = nullishToZero(row.breakTime)
  const maintenance = nullishToZero(row.maintenance)
  const trial = nullishToZero(row.trial)
  const setUp = nullishToZero(row.setUp)
  const changeOver = nullishToZero(row.changeOver)
  const shutDown = nullishToZero(row.shutDown)
  const machineDowntime = nullishToZero(row.machineDowntime)
  const productionDowntime = nullishToZero(row.productionDowntime)
  const materialDowntime = nullishToZero(row.materialDowntime)
  const otherDowntime = nullishToZero(row.otherDowntime)
  const standardOutputKg = nullishToZero(row.standardOutputKg)
  const actualOutputKg = nullishToZero(row.actualOutputKg)
  const goodOutputKg = nullishToZero(row.goodOutputKg)

  const scheduleLoss = noOrder + breakTime + maintenance + trial
  const machinePlannedTime = calendarTime - scheduleLoss
  const plannedDowntime = setUp + changeOver + shutDown
  const unplannedDowntime = machineDowntime + productionDowntime + materialDowntime + otherDowntime
  const availableTime = machinePlannedTime - plannedDowntime - unplannedDowntime

  const utilizationRate = safeRatioPercent(machinePlannedTime, calendarTime)
  const availabilityRate = safeRatioPercent(availableTime, machinePlannedTime)

  let performanceRate: number | null = null
  if (Math.abs(standardOutputKg) < 1e-12) {
    performanceRate = Math.abs(actualOutputKg) < 1e-12 ? 0 : null
  } else {
    performanceRate = Math.min((actualOutputKg / standardOutputKg) * 100, 100)
  }

  const qualityRate = safeRatioPercent(goodOutputKg, actualOutputKg)

  const arRatio = availabilityRate === null ? null : availabilityRate / 100
  const prRatio = performanceRate === null ? null : performanceRate / 100
  const qrRatio = qualityRate === null ? null : qualityRate / 100
  const oeePercent =
    arRatio === null || prRatio === null || qrRatio === null ? null : arRatio * prRatio * qrRatio * 100
  const urRatio = utilizationRate === null ? null : utilizationRate / 100
  const teepPercent = oeePercent === null || urRatio === null ? null : (oeePercent / 100) * urRatio * 100

  return {
    scheduleLoss,
    machinePlannedTime,
    plannedDowntime,
    unplannedDowntime,
    availableTime,
    utilizationRate,
    availabilityRate,
    performanceRate,
    qualityRate,
    oeePercent,
    teepPercent,
  }
}

export function aggregateOeeEntrySemanticRows(rows: OeeEntrySemanticRow[]): OeeComputedMetrics & {
  rejects: number | null
  actualOutputKg: number | null
  goodOutputKg: number | null
  standardOutputKg: number | null
  calendarTime: number | null
  noOrder: number | null
  breakTime: number | null
  maintenance: number | null
  trial: number | null
  setUp: number | null
  changeOver: number | null
  shutDown: number | null
  machineDowntime: number | null
  productionDowntime: number | null
  materialDowntime: number | null
  otherDowntime: number | null
} {
  const aggregateBase = {
    rejects: sumNullableAsZero(rows.map((row) => row.rejects)),
    actualOutputKg: sumNullableAsZero(rows.map((row) => row.actualOutputKg)),
    goodOutputKg: sumNullableAsZero(rows.map((row) => row.goodOutputKg)),
    standardOutputKg: sumNullableAsZero(rows.map((row) => row.standardOutputKg)),
    calendarTime: sumNullableAsZero(rows.map((row) => row.calendarTime)),
    noOrder: sumNullableAsZero(rows.map((row) => row.noOrder)),
    breakTime: sumNullableAsZero(rows.map((row) => row.breakTime)),
    maintenance: sumNullableAsZero(rows.map((row) => row.maintenance)),
    trial: sumNullableAsZero(rows.map((row) => row.trial)),
    setUp: sumNullableAsZero(rows.map((row) => row.setUp)),
    changeOver: sumNullableAsZero(rows.map((row) => row.changeOver)),
    shutDown: sumNullableAsZero(rows.map((row) => row.shutDown)),
    machineDowntime: sumNullableAsZero(rows.map((row) => row.machineDowntime)),
    productionDowntime: sumNullableAsZero(rows.map((row) => row.productionDowntime)),
    materialDowntime: sumNullableAsZero(rows.map((row) => row.materialDowntime)),
    otherDowntime: sumNullableAsZero(rows.map((row) => row.otherDowntime)),
  }

  return {
    ...aggregateBase,
    ...computeOeeMetricsFromRowLike(aggregateBase),
  }
}
