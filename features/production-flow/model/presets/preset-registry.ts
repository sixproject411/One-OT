import * as XLSX from "xlsx-js-style"

import type { SanitizedSheetPreview } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import {
  applyAttendancePreset,
  isAttendanceWorkbook,
} from "@/features/production-flow/model/presets/attendance-preset"
import { isAttendanceManualWorkbook } from "@/features/production-flow/model/presets/attendance-manual-preset"
import {
  applyBpRekapBsPreset,
  isBpRekapBsWorkbook,
} from "@/features/production-flow/model/presets/bp-rekap-bs-preset"
import {
  applyEstimasiBsPreset,
  isEstimasiBsWorkbook,
} from "@/features/production-flow/model/presets/estimasi-bs-preset"
import {
  applyDowntimePreset,
  isDowntimeWorkbook,
} from "@/features/production-flow/model/presets/downtime-preset"
import { isEepePerGramasiWorkbook } from "@/features/production-flow/model/presets/eepe-per-gramasi-extractor"
import { isEepeManualWorkbook } from "@/features/production-flow/model/presets/eepe-manual-rekap-extractor"
import { isEepeWorkbook } from "@/features/production-flow/model/presets/eepe-preset"
import {
  isEmployeeDatabaseWorkbook,
} from "@/features/production-flow/model/presets/employee-database-preset"
import { isLhpInputFgWorkbook } from "@/features/production-flow/model/presets/lhp-input-fg-preset"
import {
  applyOeeEntryPreset,
  isOeeEntryWorkbook,
} from "@/features/production-flow/model/presets/oee-entry-preset"
import {
  applyOeeReportPreset,
  isOeeReportWorkbook,
} from "@/features/production-flow/model/presets/oee-report-preset"
import {
  applyOeeMasterCapacityPreset,
  isOeeMasterCapacityWorkbook,
} from "@/features/production-flow/model/presets/oee-master-capacity-preset"
import { isMppWorkbook } from "@/features/production-flow/model/presets/mpp-preset"
import { isMppTkWorkbook } from "@/features/production-flow/model/presets/mpp-tk-preset"
import {
  applyRpWaferPreset,
  DEFAULT_RP_WAFER_WEEKLY_OPTIONS,
  isRpWaferWorkbook,
  type RpWaferWeeklyOptions,
} from "@/features/production-flow/model/presets/rp-wafer-preset"

export type MonthlyPlanPresetMode =
  | "auto"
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
export type MonthlyPlanPresetId =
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

interface ApplyPresetParams {
  workbook: XLSX.WorkBook
  previewsBySheet: Record<string, SanitizedSheetPreview>
  defaultSheetName: string
  mode: MonthlyPlanPresetMode
  rpWaferWeeklyOptions?: RpWaferWeeklyOptions
}

interface ApplyPresetResult {
  previewsBySheet: Record<string, SanitizedSheetPreview>
  defaultSheetName: string
  detectedPreset: MonthlyPlanPresetId
}

export function applyPresetPostFilter({
  workbook,
  previewsBySheet,
  defaultSheetName,
  mode,
  rpWaferWeeklyOptions,
}: ApplyPresetParams): ApplyPresetResult {
  const detectedPreset: MonthlyPlanPresetId = mode === "auto" ? detectPreset(workbook) : mode

  if (detectedPreset === "attendance") {
    const attendanceResult = applyAttendancePreset(workbook, previewsBySheet, defaultSheetName)
    return {
      previewsBySheet: attendanceResult.previewsBySheet,
      defaultSheetName: attendanceResult.defaultSheetName,
      detectedPreset,
    }
  }

  if (detectedPreset === "rp-wafer") {
    const rpWaferResult = applyRpWaferPreset(
      workbook,
      previewsBySheet,
      defaultSheetName,
      rpWaferWeeklyOptions ?? DEFAULT_RP_WAFER_WEEKLY_OPTIONS
    )
    return {
      previewsBySheet: rpWaferResult.previewsBySheet,
      defaultSheetName: rpWaferResult.defaultSheetName,
      detectedPreset,
    }
  }

  if (detectedPreset === "bp-rekap-bs") {
    const bpRekapBsResult = applyBpRekapBsPreset(workbook, previewsBySheet, defaultSheetName)
    return {
      previewsBySheet: bpRekapBsResult.previewsBySheet,
      defaultSheetName: bpRekapBsResult.defaultSheetName,
      detectedPreset,
    }
  }

  if (detectedPreset === "estimasi-bs") {
    const estimasiBsResult = applyEstimasiBsPreset(workbook, previewsBySheet, defaultSheetName)
    return {
      previewsBySheet: estimasiBsResult.previewsBySheet,
      defaultSheetName: estimasiBsResult.defaultSheetName,
      detectedPreset,
    }
  }

  if (detectedPreset === "oee-entry") {
    const oeeEntryResult = applyOeeEntryPreset(workbook, previewsBySheet, defaultSheetName)
    return {
      previewsBySheet: oeeEntryResult.previewsBySheet,
      defaultSheetName: oeeEntryResult.defaultSheetName,
      detectedPreset,
    }
  }

  if (detectedPreset === "oee-report") {
    const oeeReportResult = applyOeeReportPreset(workbook, previewsBySheet, defaultSheetName)
    return {
      previewsBySheet: oeeReportResult.previewsBySheet,
      defaultSheetName: oeeReportResult.defaultSheetName,
      detectedPreset,
    }
  }

  if (detectedPreset === "oee-master-capacity") {
    const masterCapResult = applyOeeMasterCapacityPreset(workbook, previewsBySheet, defaultSheetName)
    return {
      previewsBySheet: masterCapResult.previewsBySheet,
      defaultSheetName: masterCapResult.defaultSheetName,
      detectedPreset,
    }
  }

  if (detectedPreset === "downtime") {
    const downtimeResult = applyDowntimePreset(workbook, previewsBySheet, defaultSheetName)
    return {
      previewsBySheet: downtimeResult.previewsBySheet,
      defaultSheetName: downtimeResult.defaultSheetName,
      detectedPreset,
    }
  }

  return {
    previewsBySheet,
    defaultSheetName,
    detectedPreset,
  }
}

export function detectPreset(workbook: XLSX.WorkBook): MonthlyPlanPresetId {
  if (isAttendanceWorkbook(workbook)) {
    return "attendance"
  }

  if (isAttendanceManualWorkbook(workbook)) {
    return "attendance-manual"
  }

  if (isEmployeeDatabaseWorkbook(workbook)) {
    return "employee-database"
  }

  if (isDowntimeWorkbook(workbook)) {
    return "downtime"
  }

  if (isMppTkWorkbook(workbook)) {
    return "mpp-tk"
  }

  if (isMppWorkbook(workbook)) {
    return "mpp"
  }

  if (isLhpInputFgWorkbook(workbook)) {
    return "lhp-input-fg"
  }

  if (isEstimasiBsWorkbook(workbook)) {
    return "estimasi-bs"
  }

  if (isBpRekapBsWorkbook(workbook)) {
    return "bp-rekap-bs"
  }

  if (isOeeEntryWorkbook(workbook)) {
    return "oee-entry"
  }

  if (isOeeReportWorkbook(workbook)) {
    return "oee-report"
  }

  if (isOeeMasterCapacityWorkbook(workbook)) {
    return "oee-master-capacity"
  }

  if (isEepeManualWorkbook(workbook)) {
    return "eepe-manual"
  }

  if (isEepePerGramasiWorkbook(workbook)) {
    return "eepe-per-gramasi"
  }

  if (isEepeWorkbook(workbook)) {
    return "eepe"
  }

  if (isRpWaferWorkbook(workbook)) {
    return "rp-wafer"
  }

  return "none"
}

export function isSlotPresetWorkbook(
  workbook: XLSX.WorkBook,
  preset: "lhp-input-fg" | "oee-entry" | "rp-wafer",
): boolean {
  if (preset === "lhp-input-fg") {
    return isLhpInputFgWorkbook(workbook)
  }

  if (preset === "oee-entry") {
    return isOeeEntryWorkbook(workbook)
  }

  return isRpWaferWorkbook(workbook)
}
