import type { CellValue } from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import type { OeeComparisonTableRow } from "@/features/production-flow/ui/lib/oee/oee-comparison"

export type OeeDowntimeSortKey = "date-desc" | "date-asc" | "planned-desc" | "unplanned-desc" | "total-desc"

export interface OeeDowntimeRow {
  key: string
  dateKey: string
  lineLabel: string
  lineNumber: number
  shiftLabel: string
  shiftNumber: number
  reguKey: string
  entryItemDescription: string
  reportItemDescription: string
  entryPlannedDt: number | null
  reportPlannedDt: number | null
  gapPlannedDt: number | null
  entrySetUp: number | null
  entryChangeOver: number | null
  entryShutDown: number | null
  plannedBreakdownTotal: number
  plannedBreakdownStatus: "ok" | "issue" | "empty"
  entryUnplannedDt: number | null
  reportUnplannedDt: number | null
  gapUnplannedDt: number | null
  entryMachineDowntime: number | null
  entryProductionDowntime: number | null
  entryMaterialDowntime: number | null
  entryOtherDowntime: number | null
  unplannedBreakdownTotal: number
  unplannedBreakdownStatus: "ok" | "issue" | "empty"
  entryCalendarTime: number | null
  reportCalendarTime: number | null
  entryScheduleLoss: number | null
  reportScheduleLoss: number | null
  entryNoOrder: number | null
  reportNoOrder: number | null
  entryBreakTime: number | null
  reportBreakTime: number | null
  entryMaintenance: number | null
  reportMaintenance: number | null
  entryTrial: number | null
  reportTrial: number | null
  totalDowntimeEntry: number
  totalDowntimeReport: number
  rowStatus: OeeComparisonTableRow["status"]
}

export interface OeeDowntimeSummary {
  totalRows: number
  activeRows: number
  plannedEntryTotal: number
  plannedReportTotal: number
  unplannedEntryTotal: number
  unplannedReportTotal: number
  checksumIssueCount: number
  topPlannedCategory: { label: string; value: number }
  topUnplannedCategory: { label: string; value: number }
}

export interface FilterOeeDowntimeRowsOptions {
  line: string
  shift: string
  regu: string
  hideZero: boolean
  onlyChecksumIssue: boolean
  sortBy: OeeDowntimeSortKey
}

const plannedCategoryLabels = {
  setUp: "SET UP",
  changeOver: "CHANGE OVER",
  shutDown: "SHUT DOWN",
} as const

const unplannedCategoryLabels = {
  machine: "Machine DT",
  production: "Production DT",
  material: "Material DT",
  other: "Other DT",
} as const

function safeNumber(value: number | null): number {
  return value ?? 0
}

function resolveBreakdownStatus(total: number | null, breakdown: number): "ok" | "issue" | "empty" {
  const hasAnyValue = (total ?? 0) !== 0 || breakdown !== 0
  if (!hasAnyValue) return "empty"
  return Math.abs((total ?? 0) - breakdown) < 0.001 ? "ok" : "issue"
}

export function buildOeeDowntimeRows(rows: OeeComparisonTableRow[]): OeeDowntimeRow[] {
  return rows.map((row) => {
    const plannedBreakdownTotal = safeNumber(row.entrySetUp) + safeNumber(row.entryChangeOver) + safeNumber(row.entryShutDown)
    const unplannedBreakdownTotal =
      safeNumber(row.entryMachineDowntime) +
      safeNumber(row.entryProductionDowntime) +
      safeNumber(row.entryMaterialDowntime) +
      safeNumber(row.entryOtherDowntime)

    return {
      key: row.key,
      dateKey: row.dateKey,
      lineLabel: row.lineLabel,
      lineNumber: row.lineNumber,
      shiftLabel: row.shiftLabel,
      shiftNumber: row.shiftNumber,
      reguKey: row.reguKey,
      entryItemDescription: row.entryItemDescription,
      reportItemDescription: row.reportItemDescription,
      entryPlannedDt: row.entryPlannedDt,
      reportPlannedDt: row.reportPlannedDt,
      gapPlannedDt: row.gapPlannedDt,
      entrySetUp: row.entrySetUp,
      entryChangeOver: row.entryChangeOver,
      entryShutDown: row.entryShutDown,
      plannedBreakdownTotal,
      plannedBreakdownStatus: resolveBreakdownStatus(row.entryPlannedDt, plannedBreakdownTotal),
      entryUnplannedDt: row.entryUnplannedDt,
      reportUnplannedDt: row.reportUnplannedDt,
      gapUnplannedDt: row.gapUnplannedDt,
      entryMachineDowntime: row.entryMachineDowntime,
      entryProductionDowntime: row.entryProductionDowntime,
      entryMaterialDowntime: row.entryMaterialDowntime,
      entryOtherDowntime: row.entryOtherDowntime,
      unplannedBreakdownTotal,
      unplannedBreakdownStatus: resolveBreakdownStatus(row.entryUnplannedDt, unplannedBreakdownTotal),
      entryCalendarTime: row.entryCalendarTime,
      reportCalendarTime: row.reportCalendarTime,
      entryScheduleLoss: row.entryScheduleLoss,
      reportScheduleLoss: row.reportScheduleLoss,
      entryNoOrder: row.entryNoOrder,
      reportNoOrder: row.reportNoOrder,
      entryBreakTime: row.entryBreakTime,
      reportBreakTime: row.reportBreakTime,
      entryMaintenance: row.entryMaintenance,
      reportMaintenance: row.reportMaintenance,
      entryTrial: row.entryTrial,
      reportTrial: row.reportTrial,
      totalDowntimeEntry: safeNumber(row.entryPlannedDt) + safeNumber(row.entryUnplannedDt),
      totalDowntimeReport: safeNumber(row.reportPlannedDt) + safeNumber(row.reportUnplannedDt),
      rowStatus: row.status,
    }
  })
}

export function summarizeOeeDowntimeRows(rows: OeeDowntimeRow[]): OeeDowntimeSummary {
  const plannedTotals = {
    setUp: rows.reduce((sum, row) => sum + safeNumber(row.entrySetUp), 0),
    changeOver: rows.reduce((sum, row) => sum + safeNumber(row.entryChangeOver), 0),
    shutDown: rows.reduce((sum, row) => sum + safeNumber(row.entryShutDown), 0),
  }
  const unplannedTotals = {
    machine: rows.reduce((sum, row) => sum + safeNumber(row.entryMachineDowntime), 0),
    production: rows.reduce((sum, row) => sum + safeNumber(row.entryProductionDowntime), 0),
    material: rows.reduce((sum, row) => sum + safeNumber(row.entryMaterialDowntime), 0),
    other: rows.reduce((sum, row) => sum + safeNumber(row.entryOtherDowntime), 0),
  }

  const topPlannedEntry = Object.entries(plannedTotals).sort((left, right) => right[1] - left[1])[0]
  const topUnplannedEntry = Object.entries(unplannedTotals).sort((left, right) => right[1] - left[1])[0]

  return {
    totalRows: rows.length,
    activeRows: rows.filter((row) => row.totalDowntimeEntry > 0 || row.totalDowntimeReport > 0).length,
    plannedEntryTotal: rows.reduce((sum, row) => sum + safeNumber(row.entryPlannedDt), 0),
    plannedReportTotal: rows.reduce((sum, row) => sum + safeNumber(row.reportPlannedDt), 0),
    unplannedEntryTotal: rows.reduce((sum, row) => sum + safeNumber(row.entryUnplannedDt), 0),
    unplannedReportTotal: rows.reduce((sum, row) => sum + safeNumber(row.reportUnplannedDt), 0),
    checksumIssueCount: rows.filter(
      (row) => row.plannedBreakdownStatus === "issue" || row.unplannedBreakdownStatus === "issue",
    ).length,
    topPlannedCategory: {
      label: plannedCategoryLabels[(topPlannedEntry?.[0] as keyof typeof plannedCategoryLabels) ?? "setUp"],
      value: topPlannedEntry?.[1] ?? 0,
    },
    topUnplannedCategory: {
      label: unplannedCategoryLabels[(topUnplannedEntry?.[0] as keyof typeof unplannedCategoryLabels) ?? "machine"],
      value: topUnplannedEntry?.[1] ?? 0,
    },
  }
}

export function filterOeeDowntimeRows(rows: OeeDowntimeRow[], options: FilterOeeDowntimeRowsOptions): OeeDowntimeRow[] {
  const filtered = rows.filter((row) => {
    if (options.line !== "all" && row.lineLabel !== options.line) return false
    if (options.shift !== "all" && row.shiftLabel !== options.shift) return false
    if (options.regu !== "all" && `Regu ${row.reguKey}` !== options.regu) return false
    if (options.hideZero && row.totalDowntimeEntry === 0 && row.totalDowntimeReport === 0) return false
    if (
      options.onlyChecksumIssue &&
      row.plannedBreakdownStatus !== "issue" &&
      row.unplannedBreakdownStatus !== "issue"
    ) {
      return false
    }
    return true
  })

  filtered.sort((left, right) => {
    switch (options.sortBy) {
      case "date-asc":
        return left.dateKey.localeCompare(right.dateKey) || left.lineNumber - right.lineNumber || left.shiftNumber - right.shiftNumber
      case "planned-desc":
        return safeNumber(right.entryPlannedDt) - safeNumber(left.entryPlannedDt)
      case "unplanned-desc":
        return safeNumber(right.entryUnplannedDt) - safeNumber(left.entryUnplannedDt)
      case "total-desc":
        return right.totalDowntimeEntry - left.totalDowntimeEntry
      case "date-desc":
      default:
        return right.dateKey.localeCompare(left.dateKey) || left.lineNumber - right.lineNumber || left.shiftNumber - right.shiftNumber
    }
  })

  return filtered
}

export function buildOeeDowntimeExportAoA(rows: OeeDowntimeRow[]): CellValue[][] {
  return [
    [
      "Tanggal",
      "Line",
      "Shift",
      "Regu",
      "Item Entry",
      "Item Report",
      "Planned DT (Entry)",
      "Planned DT (Report)",
      "Gap Planned DT",
      "SET UP",
      "CHANGE OVER",
      "SHUT DOWN",
      "Total Breakdown Planned",
      "Status Breakdown Planned",
      "Unplanned DT (Entry)",
      "Unplanned DT (Report)",
      "Gap Unplanned DT",
      "Machine DT",
      "Production DT",
      "Material DT",
      "Other DT",
      "Total Breakdown Unplanned",
      "Status Breakdown Unplanned",
      "Calendar Time (Entry)",
      "Calendar Time (Report)",
      "Schedule Loss (Entry)",
      "Schedule Loss (Report)",
      "No Order (Entry)",
      "No Order (Report)",
      "Break Time (Entry)",
      "Break Time (Report)",
      "Maintenance (Entry)",
      "Maintenance (Report)",
      "Trial (Entry)",
      "Trial (Report)",
      "Row Status",
    ],
    ...rows.map((row) => [
      row.dateKey,
      row.lineLabel,
      row.shiftLabel,
      `Regu ${row.reguKey}`,
      row.entryItemDescription,
      row.reportItemDescription,
      row.entryPlannedDt,
      row.reportPlannedDt,
      row.gapPlannedDt,
      row.entrySetUp,
      row.entryChangeOver,
      row.entryShutDown,
      row.plannedBreakdownTotal,
      row.plannedBreakdownStatus,
      row.entryUnplannedDt,
      row.reportUnplannedDt,
      row.gapUnplannedDt,
      row.entryMachineDowntime,
      row.entryProductionDowntime,
      row.entryMaterialDowntime,
      row.entryOtherDowntime,
      row.unplannedBreakdownTotal,
      row.unplannedBreakdownStatus,
      row.entryCalendarTime,
      row.reportCalendarTime,
      row.entryScheduleLoss,
      row.reportScheduleLoss,
      row.entryNoOrder,
      row.reportNoOrder,
      row.entryBreakTime,
      row.reportBreakTime,
      row.entryMaintenance,
      row.reportMaintenance,
      row.entryTrial,
      row.reportTrial,
      row.rowStatus,
    ]),
  ]
}
