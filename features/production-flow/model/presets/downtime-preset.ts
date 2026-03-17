import * as XLSX from "xlsx-js-style"

import type { SanitizedSheetPreview } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import {
  extractAllDowntimeData,
  getAvailableDowntimeSheets,
  getDowntimeRecordCount,
  isDowntimeWorkbook,
  type DowntimeSheetName,
} from "./downtime-utils"

export { isDowntimeWorkbook, getAvailableDowntimeSheets, extractAllDowntimeData, getDowntimeRecordCount }

export interface DowntimePresetResult {
  previewsBySheet: Record<string, SanitizedSheetPreview>
  defaultSheetName: string
  detectedPreset: "downtime"
}

export interface DowntimeApplyOptions {
  selectedSheet?: DowntimeSheetName
  monthKey?: string
}

export const DEFAULT_DOWNTIME_OPTIONS: DowntimeApplyOptions = {
  selectedSheet: undefined,
  monthKey: undefined,
}

export function applyDowntimePreset(
  workbook: XLSX.WorkBook,
  previewsBySheet: Record<string, SanitizedSheetPreview>,
  defaultSheetName: string,
  options: DowntimeApplyOptions = DEFAULT_DOWNTIME_OPTIONS
): DowntimePresetResult {
  const availableSheets = getAvailableDowntimeSheets(workbook)

  if (availableSheets.length === 0) {
    return {
      previewsBySheet,
      defaultSheetName,
      detectedPreset: "downtime",
    }
  }

  const targetSheet = options.selectedSheet ?? availableSheets[0]
  const filteredPreviewsBySheet = availableSheets.reduce<Record<string, SanitizedSheetPreview>>((acc, sheetName) => {
    const preview = previewsBySheet[sheetName]
    if (preview) {
      acc[sheetName] = preview
    }
    return acc
  }, {})
  const targetPreview = filteredPreviewsBySheet[targetSheet]

  if (!targetPreview) {
    return {
      previewsBySheet: filteredPreviewsBySheet,
      defaultSheetName: availableSheets[0],
      detectedPreset: "downtime",
    }
  }

  return {
    previewsBySheet: filteredPreviewsBySheet,
    defaultSheetName: targetSheet,
    detectedPreset: "downtime",
  }
}

export function getDowntimePresetLabel(sheetName: DowntimeSheetName): string {
  const labels: Record<DowntimeSheetName, string> = {
    Oven: "Downtime Oven",
    ATM: "Downtime ATM",
    "Cooler dan Cutting": "Downtime Cooler & Cutting",
    "MP dan Coding": "Downtime MP & Coding",
    Ballmill: "Downtime Ballmill",
  }
  return labels[sheetName] || sheetName
}

export function getDowntimePresetShortLabel(sheetName: DowntimeSheetName): string {
  const labels: Record<DowntimeSheetName, string> = {
    Oven: "Oven",
    ATM: "ATM",
    "Cooler dan Cutting": "Cooler/Cutting",
    "MP dan Coding": "MP/Coding",
    Ballmill: "Ballmill",
  }
  return labels[sheetName] || sheetName
}
