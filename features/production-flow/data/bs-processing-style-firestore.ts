import { doc, onSnapshot, setDoc, type Unsubscribe } from "firebase/firestore"

import { db } from "@/lib/firebase/config"

const COLLECTION_NAME = "productionFlowBsProcessingStyle"
const DOC_ID = "latest"

export interface BsColorStyle {
  bg: string
  text: string
}

export interface BsProcessingTableRowStyleConfig {
  headerLight: BsColorStyle
  headerMedium: BsColorStyle
  subtotal: BsColorStyle
  total: BsColorStyle
}

export interface BsProcessingTableCellStyleConfig {
  period: BsColorStyle
  ytd: BsColorStyle
  grand: BsColorStyle
  pctGood: BsColorStyle
  pctEqual: BsColorStyle
  pctBad: BsColorStyle
}

export interface BsProcessingTableStyleConfig {
  row: BsProcessingTableRowStyleConfig
  cell: BsProcessingTableCellStyleConfig
}

export interface BsProcessingStyleConfig {
  bp: BsProcessingTableStyleConfig
  eepeManual: BsProcessingTableStyleConfig
  eepeManualTotalPlacement: EepeManualTotalPlacement
}

export type EepeManualTotalPlacement = "top" | "bottom"

const DEFAULT_TABLE_STYLE: BsProcessingTableStyleConfig = {
  row: {
    headerLight: { bg: "#EBF5FF", text: "#1E3A5F" },
    headerMedium: { bg: "#DBEAFE", text: "#1E3A5F" },
    subtotal: { bg: "#DBEAFE", text: "#0F172A" },
    total: { bg: "#BFDBFE", text: "#0F172A" },
  },
  cell: {
    period: { bg: "#EFF6FF", text: "#0F172A" },
    ytd: { bg: "#F0FDF4", text: "#0F172A" },
    grand: { bg: "#FFFBEB", text: "#0F172A" },
    pctGood: { bg: "#DCFCE7", text: "#15803D" },
    pctEqual: { bg: "#FEF3C7", text: "#B45309" },
    pctBad: { bg: "#FEE2E2", text: "#B91C1C" },
  },
}

export const DEFAULT_BS_PROCESSING_STYLE_CONFIG: BsProcessingStyleConfig = {
  bp: {
    row: {
      headerLight: { ...DEFAULT_TABLE_STYLE.row.headerLight },
      headerMedium: { ...DEFAULT_TABLE_STYLE.row.headerMedium },
      subtotal: { ...DEFAULT_TABLE_STYLE.row.subtotal },
      total: { ...DEFAULT_TABLE_STYLE.row.total },
    },
      cell: {
        period: { ...DEFAULT_TABLE_STYLE.cell.period },
        ytd: { ...DEFAULT_TABLE_STYLE.cell.ytd },
        grand: { ...DEFAULT_TABLE_STYLE.cell.grand },
        pctGood: { ...DEFAULT_TABLE_STYLE.cell.pctGood },
        pctEqual: { ...DEFAULT_TABLE_STYLE.cell.pctEqual },
        pctBad: { ...DEFAULT_TABLE_STYLE.cell.pctBad },
      },
    },
  eepeManual: {
    row: {
      headerLight: { ...DEFAULT_TABLE_STYLE.row.headerLight },
      headerMedium: { ...DEFAULT_TABLE_STYLE.row.headerMedium },
      subtotal: { ...DEFAULT_TABLE_STYLE.row.subtotal },
      total: { ...DEFAULT_TABLE_STYLE.row.total },
    },
      cell: {
        period: { ...DEFAULT_TABLE_STYLE.cell.period },
        ytd: { ...DEFAULT_TABLE_STYLE.cell.ytd },
        grand: { ...DEFAULT_TABLE_STYLE.cell.grand },
        pctGood: { ...DEFAULT_TABLE_STYLE.cell.pctGood },
        pctEqual: { ...DEFAULT_TABLE_STYLE.cell.pctEqual },
        pctBad: { ...DEFAULT_TABLE_STYLE.cell.pctBad },
      },
    },
  eepeManualTotalPlacement: "bottom",
}

function docRef(projectId: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, DOC_ID)
}

function isHexColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9A-Fa-f]{6}$/.test(value.trim())
}

function parseColorStyle(raw: unknown, fallback: BsColorStyle): BsColorStyle {
  if (!raw || typeof raw !== "object") return fallback
  const source = raw as Record<string, unknown>
  return {
    bg: isHexColor(source.bg) ? source.bg.trim().toUpperCase() : fallback.bg,
    text: isHexColor(source.text) ? source.text.trim().toUpperCase() : fallback.text,
  }
}

function parseTableStyle(raw: unknown, fallback: BsProcessingTableStyleConfig): BsProcessingTableStyleConfig {
  if (!raw || typeof raw !== "object") return fallback
  const source = raw as Record<string, unknown>
  const row = source.row && typeof source.row === "object" ? (source.row as Record<string, unknown>) : {}
  const cell = source.cell && typeof source.cell === "object" ? (source.cell as Record<string, unknown>) : {}
  return {
    row: {
      headerLight: parseColorStyle(row.headerLight, fallback.row.headerLight),
      headerMedium: parseColorStyle(row.headerMedium, fallback.row.headerMedium),
      subtotal: parseColorStyle(row.subtotal, fallback.row.subtotal),
      total: parseColorStyle(row.total, fallback.row.total),
    },
    cell: {
      period: parseColorStyle(cell.period, fallback.cell.period),
      ytd: parseColorStyle(cell.ytd, fallback.cell.ytd),
      grand: parseColorStyle(cell.grand, fallback.cell.grand),
      pctGood: parseColorStyle(cell.pctGood, fallback.cell.pctGood),
      pctEqual: parseColorStyle(cell.pctEqual, fallback.cell.pctEqual),
      pctBad: parseColorStyle(cell.pctBad, fallback.cell.pctBad),
    },
  }
}

function parseConfig(raw: unknown): BsProcessingStyleConfig {
  if (!raw || typeof raw !== "object") return DEFAULT_BS_PROCESSING_STYLE_CONFIG
  const source = raw as Record<string, unknown>
  return {
    bp: parseTableStyle(source.bp, DEFAULT_BS_PROCESSING_STYLE_CONFIG.bp),
    eepeManual: parseTableStyle(source.eepeManual, DEFAULT_BS_PROCESSING_STYLE_CONFIG.eepeManual),
    eepeManualTotalPlacement:
      source.eepeManualTotalPlacement === "top" || source.eepeManualTotalPlacement === "bottom"
        ? source.eepeManualTotalPlacement
        : DEFAULT_BS_PROCESSING_STYLE_CONFIG.eepeManualTotalPlacement,
  }
}

export async function saveBsProcessingStyleConfig(
  projectId: string,
  config: BsProcessingStyleConfig,
): Promise<{ error: string | null }> {
  try {
    await setDoc(docRef(projectId), config, { merge: true })
    return { error: null }
  } catch (error) {
    console.error("saveBsProcessingStyleConfig error:", error)
    return { error: "Gagal menyimpan style Pengolahan BS." }
  }
}

export function subscribeBsProcessingStyleConfig(
  projectId: string,
  callback: (config: BsProcessingStyleConfig) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(docRef(projectId), {
    next: (snap) => {
      if (!snap.exists()) {
        callback(DEFAULT_BS_PROCESSING_STYLE_CONFIG)
        return
      }
      callback(parseConfig(snap.data()))
    },
    error: (error) => {
      console.error("subscribeBsProcessingStyleConfig error:", error)
      callback(DEFAULT_BS_PROCESSING_STYLE_CONFIG)
      onError?.(error)
    },
  })
}
