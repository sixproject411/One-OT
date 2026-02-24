import * as XLSX from "xlsx"

import type { SanitizedSheetPreview } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { isEepeWorkbook } from "@/features/production-flow/model/presets/eepe-preset"
import { isLhpInputFgWorkbook } from "@/features/production-flow/model/presets/lhp-input-fg-preset"
import { applyRpWaferPreset, isRpWaferWorkbook } from "@/features/production-flow/model/presets/rp-wafer-preset"

export type MonthlyPlanPresetMode = "auto" | "none" | "rp-wafer" | "lhp-input-fg" | "eepe"
export type MonthlyPlanPresetId = "none" | "rp-wafer" | "lhp-input-fg" | "eepe"

interface ApplyPresetParams {
  workbook: XLSX.WorkBook
  previewsBySheet: Record<string, SanitizedSheetPreview>
  defaultSheetName: string
  mode: MonthlyPlanPresetMode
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
}: ApplyPresetParams): ApplyPresetResult {
  const detectedPreset: MonthlyPlanPresetId = mode === "auto" ? detectPreset(workbook) : mode

  if (detectedPreset === "rp-wafer") {
    const rpWaferResult = applyRpWaferPreset(workbook, previewsBySheet, defaultSheetName)
    return {
      previewsBySheet: rpWaferResult.previewsBySheet,
      defaultSheetName: rpWaferResult.defaultSheetName,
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
  if (isLhpInputFgWorkbook(workbook)) {
    return "lhp-input-fg"
  }

  if (isEepeWorkbook(workbook)) {
    return "eepe"
  }

  if (isRpWaferWorkbook(workbook)) {
    return "rp-wafer"
  }

  return "none"
}
