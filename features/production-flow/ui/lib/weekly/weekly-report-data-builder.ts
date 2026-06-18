import type { DowntimeSavedDocument } from "@/features/production-flow/data/downtime/downtime-firestore"
import type { OeeEntrySavedDocument } from "@/features/production-flow/data/oee/oee-entry-firestore"
import { aggregateOeeEntrySemanticRows, parseOeeEntrySemanticRows } from "@/features/production-flow/ui/lib/oee/oee-semantic-metrics"
import {
  buildDowntimeProcessingRows,
  filterDowntimeProcessingRows,
} from "@/features/production-flow/ui/lib/downtime/downtime-processing"
import type { WeeklyOeeAutoData, WeeklyOeeSummaryLine } from "@/features/production-flow/ui/lib/weekly/weekly-report-types"

function compareDateKey(dateKey: string, startDateKey: string, endDateKey: string): boolean {
  return dateKey >= startDateKey && dateKey <= endDateKey
}

export function buildWeeklyOeeAutoData(
  oeeDocument: OeeEntrySavedDocument | null,
  downtimeDocuments: DowntimeSavedDocument[],
  startDateKey: string,
  endDateKey: string,
): WeeklyOeeAutoData {
  const semanticRows = oeeDocument ? parseOeeEntrySemanticRows(oeeDocument.aoa) : []
  const filteredRows = semanticRows.filter((row) => compareDateKey(row.dateKey, startDateKey, endDateKey))
  const downtimeRows = filterDowntimeProcessingRows(buildDowntimeProcessingRows(downtimeDocuments), {
    line: "all",
    startDate: startDateKey,
    endDate: endDateKey,
    lineStop: "all",
  })

  const lineNumbers = Array.from(new Set(filteredRows.map((row) => row.lineNumber))).sort((left, right) => left - right)
  const summaryByLine: WeeklyOeeSummaryLine[] = lineNumbers.map((lineNumber) => {
    const lineRows = filteredRows.filter((row) => row.lineNumber === lineNumber)
    const aggregate = aggregateOeeEntrySemanticRows(lineRows)
    const totalDowntimeMinutes = downtimeRows
      .filter((row) => row.line === lineNumber)
      .reduce((sum, row) => sum + row.lineStopMinutes, 0)

    return {
      lineNumber,
      rowCount: lineRows.length,
      scheduleLoss: aggregate.scheduleLoss,
      machinePlannedTime: aggregate.machinePlannedTime,
      plannedDowntime: aggregate.plannedDowntime,
      unplannedDowntime: aggregate.unplannedDowntime,
      availableTime: aggregate.availableTime,
      utilizationRate: aggregate.utilizationRate,
      availabilityRate: aggregate.availabilityRate,
      performanceRate: aggregate.performanceRate,
      qualityRate: aggregate.qualityRate,
      oeePercent: aggregate.oeePercent,
      teepPercent: aggregate.teepPercent,
      calendarTime: aggregate.calendarTime,
      actualOutputKg: aggregate.actualOutputKg,
      goodOutputKg: aggregate.goodOutputKg,
      standardOutputKg: aggregate.standardOutputKg,
      totalDowntimeMinutes,
    }
  })

  return {
    summaryByLine,
    downtimeReferenceRows: downtimeRows,
  }
}
