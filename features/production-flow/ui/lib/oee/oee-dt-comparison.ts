import type { DowntimeSavedDocument } from "@/features/production-flow/data/downtime/downtime-firestore"
import type { OeeEntrySavedDocument } from "@/features/production-flow/data/oee/oee-entry-firestore"
import { buildDowntimeProcessingRows, type DowntimeProcessingRow } from "@/features/production-flow/ui/lib/downtime/downtime-processing"
import { parseOeeEntrySemanticRows } from "@/features/production-flow/ui/lib/oee/oee-semantic-metrics"
import type { CellValue } from "@/features/production-flow/ui/lib/shared/dashboard-utils"

export type OeeDtComparisonStatus =
  | "exact_match"
  | "match_total_unplan"
  | "misplaced"
  | "gap"
  | "oee_only"
  | "dt_only"
  | "none"

export type OeeDtComparisonMode = "daily" | "shift"

export interface OeeDtComparisonRow {
  key: string
  mode: OeeDtComparisonMode
  dateKey: string
  lineNumber: number
  lineLabel: string
  shiftNumber: number
  shiftLabel: string
  reguKeys: string[]
  itemCodes: string[]
  oeeMachineDowntime: number
  oeeProductionDowntime: number
  oeeMaterialDowntime: number
  oeeOtherDowntime: number
  oeeTotalUnplannedDowntime: number
  technicalLineStopMinutes: number
  technicalEventCount: number
  technicalSheets: string[]
  technicalEvents: DowntimeProcessingRow[]
  gapMachineVsTechnical: number
  status: OeeDtComparisonStatus
}

export interface OeeDtComparisonSummary {
  totalRows: number
  exactMatchRows: number
  matchTotalUnplanRows: number
  misplacedRows: number
  gapRows: number
  oeeOnlyRows: number
  dtOnlyRows: number
  noneRows: number
  oeeMachineDowntimeTotal: number
  oeeTotalUnplannedDowntimeTotal: number
  technicalLineStopMinutesTotal: number
  totalGapMachineVsTechnical: number
}

export interface OeeDtComparisonResult {
  rows: OeeDtComparisonRow[]
  summary: OeeDtComparisonSummary
}

export interface OeeDtComparisonFilterOptions {
  line: string
  statuses: Set<OeeDtComparisonStatus>
  hideNone: boolean
}

interface OeeAggregate {
  dateKey: string
  lineNumber: number
  shiftNumber: number
  shiftNumbers: Set<number>
  reguKeys: Set<string>
  itemCodes: Set<string>
  machineDowntime: number
  productionDowntime: number
  materialDowntime: number
  otherDowntime: number
}

interface TechnicalAggregate {
  dateKey: string
  lineNumber: number
  shiftNumber: number
  shiftNumbers: Set<number>
  lineStopMinutes: number
  sheets: Set<string>
  events: DowntimeProcessingRow[]
}

const EPSILON = 0.001

function buildKey(dateKey: string, lineNumber: number, shiftNumber: number, mode: OeeDtComparisonMode) {
  if (mode === "daily") return `${dateKey}__${lineNumber}`
  return `${dateKey}__${lineNumber}__${shiftNumber}`
}

function buildShiftLabel(shiftNumbers: Set<number>, mode: OeeDtComparisonMode) {
  const sortedShifts = Array.from(shiftNumbers).sort((a, b) => a - b)
  if (sortedShifts.length === 0) return "-"
  if (mode === "shift") return `Shift ${sortedShifts[0]}`
  return sortedShifts.map((shift) => `S${shift}`).join("-")
}

function isActiveLine(lineNumber: number, activeLineNumbers: Set<number>) {
  return activeLineNumbers.size === 0 || activeLineNumbers.has(lineNumber)
}

function safeNumber(value: number | null) {
  return value === null || !Number.isFinite(value) ? 0 : value
}

function nearlyEqual(left: number, right: number) {
  return Math.abs(left - right) < EPSILON
}

function preferredMonthFromDoc(document: OeeEntrySavedDocument | null) {
  const monthKey = document?.metadata.monthKey
  if (!monthKey) return undefined
  const month = Number(monthKey.slice(5, 7))
  return Number.isInteger(month) && month >= 1 && month <= 12 ? month : undefined
}

function classifyRow(oeeMachine: number, oeeTotalUnplanned: number, technicalLineStop: number): OeeDtComparisonStatus {
  if (technicalLineStop > 0 && nearlyEqual(oeeMachine, technicalLineStop)) return "exact_match"
  if (technicalLineStop > 0 && nearlyEqual(oeeTotalUnplanned, technicalLineStop)) return "match_total_unplan"
  if (technicalLineStop > 0 && nearlyEqual(oeeMachine, 0) && oeeTotalUnplanned > 0) return "misplaced"
  if (technicalLineStop > 0 && oeeMachine > 0) return "gap"
  if (nearlyEqual(technicalLineStop, 0) && oeeMachine > 0) return "oee_only"
  if (technicalLineStop > 0 && nearlyEqual(oeeTotalUnplanned, 0)) return "dt_only"
  return "none"
}

function compareRows(left: OeeDtComparisonRow, right: OeeDtComparisonRow) {
  return left.dateKey.localeCompare(right.dateKey) || left.lineNumber - right.lineNumber || left.shiftNumber - right.shiftNumber
}

function buildSummary(rows: OeeDtComparisonRow[]): OeeDtComparisonSummary {
  const summary: OeeDtComparisonSummary = {
    totalRows: rows.length,
    exactMatchRows: 0,
    matchTotalUnplanRows: 0,
    misplacedRows: 0,
    gapRows: 0,
    oeeOnlyRows: 0,
    dtOnlyRows: 0,
    noneRows: 0,
    oeeMachineDowntimeTotal: 0,
    oeeTotalUnplannedDowntimeTotal: 0,
    technicalLineStopMinutesTotal: 0,
    totalGapMachineVsTechnical: 0,
  }

  for (const row of rows) {
    if (row.status === "exact_match") summary.exactMatchRows += 1
    if (row.status === "match_total_unplan") summary.matchTotalUnplanRows += 1
    if (row.status === "misplaced") summary.misplacedRows += 1
    if (row.status === "gap") summary.gapRows += 1
    if (row.status === "oee_only") summary.oeeOnlyRows += 1
    if (row.status === "dt_only") summary.dtOnlyRows += 1
    if (row.status === "none") summary.noneRows += 1
    summary.oeeMachineDowntimeTotal += row.oeeMachineDowntime
    summary.oeeTotalUnplannedDowntimeTotal += row.oeeTotalUnplannedDowntime
    summary.technicalLineStopMinutesTotal += row.technicalLineStopMinutes
    summary.totalGapMachineVsTechnical += row.gapMachineVsTechnical
  }

  return summary
}

export function buildOeeDtComparison(
  oeeDocument: OeeEntrySavedDocument | null,
  downtimeDocuments: DowntimeSavedDocument[],
  activeLineNumbers: Set<number>,
  mode: OeeDtComparisonMode = "daily",
): OeeDtComparisonResult {
  const oeeGroups = new Map<string, OeeAggregate>()
  const technicalGroups = new Map<string, TechnicalAggregate>()

  if (oeeDocument) {
    const preferredMonth = preferredMonthFromDoc(oeeDocument)
    for (const row of parseOeeEntrySemanticRows(oeeDocument.aoa, preferredMonth)) {
      if (!isActiveLine(row.lineNumber, activeLineNumbers)) continue
      const key = buildKey(row.dateKey, row.lineNumber, row.shift, mode)
      const aggregate = oeeGroups.get(key) ?? {
        dateKey: row.dateKey,
        lineNumber: row.lineNumber,
        shiftNumber: mode === "daily" ? 0 : row.shift,
        shiftNumbers: new Set<number>(),
        reguKeys: new Set<string>(),
        itemCodes: new Set<string>(),
        machineDowntime: 0,
        productionDowntime: 0,
        materialDowntime: 0,
        otherDowntime: 0,
      }
      aggregate.shiftNumbers.add(row.shift)
      if (row.regu) aggregate.reguKeys.add(row.regu)
      if (row.item) aggregate.itemCodes.add(row.item)
      aggregate.machineDowntime += safeNumber(row.machineDowntime)
      aggregate.productionDowntime += safeNumber(row.productionDowntime)
      aggregate.materialDowntime += safeNumber(row.materialDowntime)
      aggregate.otherDowntime += safeNumber(row.otherDowntime)
      oeeGroups.set(key, aggregate)
    }
  }

  for (const row of buildDowntimeProcessingRows(downtimeDocuments)) {
    if (!isActiveLine(row.line, activeLineNumbers)) continue
    const key = buildKey(row.dateKey, row.line, row.shift, mode)
    const aggregate = technicalGroups.get(key) ?? {
      dateKey: row.dateKey,
      lineNumber: row.line,
      shiftNumber: mode === "daily" ? 0 : row.shift,
      shiftNumbers: new Set<number>(),
      lineStopMinutes: 0,
      sheets: new Set<string>(),
      events: [],
    }
    aggregate.shiftNumbers.add(row.shift)
    aggregate.lineStopMinutes += row.lineStopMinutes
    aggregate.sheets.add(row.sheetName)
    aggregate.events.push(row)
    technicalGroups.set(key, aggregate)
  }

  const keys = Array.from(new Set([...oeeGroups.keys(), ...technicalGroups.keys()]))
  const rows = keys.flatMap((key) => {
    const oee = oeeGroups.get(key)
    const technical = technicalGroups.get(key)
    const dateKey = oee?.dateKey ?? technical?.dateKey
    const lineNumber = oee?.lineNumber ?? technical?.lineNumber
    const shiftNumber = oee?.shiftNumber ?? technical?.shiftNumber
    if (!dateKey || lineNumber === undefined || shiftNumber === undefined) return []
    const shiftNumbers = new Set<number>([...Array.from(oee?.shiftNumbers ?? []), ...Array.from(technical?.shiftNumbers ?? [])])

    const oeeMachineDowntime = oee?.machineDowntime ?? 0
    const oeeProductionDowntime = oee?.productionDowntime ?? 0
    const oeeMaterialDowntime = oee?.materialDowntime ?? 0
    const oeeOtherDowntime = oee?.otherDowntime ?? 0
    const oeeTotalUnplannedDowntime = oeeMachineDowntime + oeeProductionDowntime + oeeMaterialDowntime + oeeOtherDowntime
    const technicalLineStopMinutes = technical?.lineStopMinutes ?? 0
    const status = classifyRow(oeeMachineDowntime, oeeTotalUnplannedDowntime, technicalLineStopMinutes)

    return [{
      key,
      mode,
      dateKey,
      lineNumber,
      lineLabel: `LINE${String(lineNumber).padStart(2, "0")}`,
      shiftNumber,
      shiftLabel: buildShiftLabel(shiftNumbers, mode),
      reguKeys: Array.from(oee?.reguKeys ?? []).sort(),
      itemCodes: Array.from(oee?.itemCodes ?? []).sort(),
      oeeMachineDowntime,
      oeeProductionDowntime,
      oeeMaterialDowntime,
      oeeOtherDowntime,
      oeeTotalUnplannedDowntime,
      technicalLineStopMinutes,
      technicalEventCount: technical?.events.length ?? 0,
      technicalSheets: Array.from(technical?.sheets ?? []).sort(),
      technicalEvents: technical?.events ?? [],
      gapMachineVsTechnical: oeeMachineDowntime - technicalLineStopMinutes,
      status,
    } satisfies OeeDtComparisonRow]
  }).sort(compareRows)

  return { rows, summary: buildSummary(rows) }
}

export function filterOeeDtComparisonRows(rows: OeeDtComparisonRow[], options: OeeDtComparisonFilterOptions) {
  return rows.filter((row) => {
    if (options.hideNone && row.status === "none") return false
    if (options.line !== "all" && String(row.lineNumber) !== options.line) return false
    if (options.statuses.size > 0 && !options.statuses.has(row.status)) return false
    return true
  })
}

export function buildOeeDtComparisonExportAoA(rows: OeeDtComparisonRow[]): CellValue[][] {
  return [
    [
      "Mode",
      "Tanggal",
      "Line",
      "Shift",
      "Regu",
      "Item",
      "OEE Machine DT",
      "OEE Production DT",
      "OEE Material DT",
      "OEE Other DT",
      "OEE Total Unplanned",
      "DT Teknik Line Stop",
      "Gap Machine vs DT Teknik",
      "Event Teknik",
      "Sheet Teknik",
      "Status",
    ],
    ...rows.map((row) => [
      row.mode === "daily" ? "Harian" : "Per Shift",
      row.dateKey,
      row.lineLabel,
      row.shiftLabel,
      row.reguKeys.join(", "),
      row.itemCodes.join(", "),
      row.oeeMachineDowntime,
      row.oeeProductionDowntime,
      row.oeeMaterialDowntime,
      row.oeeOtherDowntime,
      row.oeeTotalUnplannedDowntime,
      row.technicalLineStopMinutes,
      row.gapMachineVsTechnical,
      row.technicalEventCount,
      row.technicalSheets.join(", "),
      row.status,
    ]),
  ]
}
