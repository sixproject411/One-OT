import { doc, onSnapshot, setDoc, type Unsubscribe } from "firebase/firestore"

import { db } from "@/lib/firebase/config"
import { DEFAULT_DT_OVEN_EXCEL_FONT, isDtOvenExcelFont, type DtOvenExcelFont } from "./dt-oven-excel-font"

const COLLECTION_NAME = "productionFlowDtOvenStyle"
const DOC_ID = "latest"

export interface DtOvenColorStyle {
  bg: string
  text: string
}

export interface DtOvenRowStyleConfig {
  headerLight: DtOvenColorStyle
  headerMedium: DtOvenColorStyle
  subtotal: DtOvenColorStyle
  total: DtOvenColorStyle
}

export interface DtOvenStyleConfig {
  font: DtOvenExcelFont
  row: DtOvenRowStyleConfig
  period: DtOvenColorStyle
  ytd: DtOvenColorStyle
  grand: DtOvenColorStyle
  pctZero: DtOvenColorStyle
  pctGood: DtOvenColorStyle
  pctEqual: DtOvenColorStyle
  pctBad: DtOvenColorStyle
}

export const DEFAULT_DT_OVEN_STYLE_CONFIG: DtOvenStyleConfig = {
  font: DEFAULT_DT_OVEN_EXCEL_FONT,
  row: {
    headerLight: { bg: "#EBF5FF", text: "#1E3A5F" },
    headerMedium: { bg: "#DBEAFE", text: "#1E3A5F" },
    subtotal: { bg: "#DBEAFE", text: "#0F172A" },
    total: { bg: "#BFDBFE", text: "#0F172A" },
  },
  period: { bg: "#EFF6FF", text: "#0F172A" },
  ytd: { bg: "#F0FDF4", text: "#0F172A" },
  grand: { bg: "#FFFBEB", text: "#0F172A" },
  pctZero: { bg: "#D1FAE5", text: "#065F46" },
  pctGood: { bg: "#DCFCE7", text: "#15803D" },
  pctEqual: { bg: "#FEF3C7", text: "#B45309" },
  pctBad: { bg: "#FEE2E2", text: "#B91C1C" },
}

function docRef(projectId: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, DOC_ID)
}

function isHexColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9A-Fa-f]{6}$/.test(value.trim())
}

function parseColorStyle(raw: unknown, fallback: DtOvenColorStyle): DtOvenColorStyle {
  if (!raw || typeof raw !== "object") return fallback
  const source = raw as Record<string, unknown>
  return {
    bg: isHexColor(source.bg) ? source.bg.trim().toUpperCase() : fallback.bg,
    text: isHexColor(source.text) ? source.text.trim().toUpperCase() : fallback.text,
  }
}

function parseConfig(raw: unknown): DtOvenStyleConfig {
  if (!raw || typeof raw !== "object") return DEFAULT_DT_OVEN_STYLE_CONFIG
  const source = raw as Record<string, unknown>
  const rowSource = source.row as Record<string, unknown> | undefined
  return {
    font: isDtOvenExcelFont(source.font) ? source.font : DEFAULT_DT_OVEN_EXCEL_FONT,
    row: {
      headerLight: parseColorStyle(rowSource?.headerLight, DEFAULT_DT_OVEN_STYLE_CONFIG.row.headerLight),
      headerMedium: parseColorStyle(rowSource?.headerMedium, DEFAULT_DT_OVEN_STYLE_CONFIG.row.headerMedium),
      subtotal: parseColorStyle(rowSource?.subtotal, DEFAULT_DT_OVEN_STYLE_CONFIG.row.subtotal),
      total: parseColorStyle(rowSource?.total, DEFAULT_DT_OVEN_STYLE_CONFIG.row.total),
    },
    period: parseColorStyle(source.period, DEFAULT_DT_OVEN_STYLE_CONFIG.period),
    ytd: parseColorStyle(source.ytd, DEFAULT_DT_OVEN_STYLE_CONFIG.ytd),
    grand: parseColorStyle(source.grand, DEFAULT_DT_OVEN_STYLE_CONFIG.grand),
    pctZero: parseColorStyle(source.pctZero, DEFAULT_DT_OVEN_STYLE_CONFIG.pctZero),
    pctGood: parseColorStyle(source.pctGood, DEFAULT_DT_OVEN_STYLE_CONFIG.pctGood),
    pctEqual: parseColorStyle(source.pctEqual, DEFAULT_DT_OVEN_STYLE_CONFIG.pctEqual),
    pctBad: parseColorStyle(source.pctBad, DEFAULT_DT_OVEN_STYLE_CONFIG.pctBad),
  }
}

export async function saveDtOvenStyleConfig(
  projectId: string,
  config: DtOvenStyleConfig,
): Promise<{ error: string | null }> {
  try {
    await setDoc(docRef(projectId), config, { merge: true })
    return { error: null }
  } catch (error) {
    console.error("saveDtOvenStyleConfig error:", error)
    return { error: "Gagal menyimpan style Downtime Oven." }
  }
}

export function subscribeDtOvenStyleConfig(
  projectId: string,
  callback: (config: DtOvenStyleConfig) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(docRef(projectId), {
    next: (snapshot) => callback(snapshot.exists() ? parseConfig(snapshot.data()) : DEFAULT_DT_OVEN_STYLE_CONFIG),
    error: (error) => {
      console.error("subscribeDtOvenStyleConfig error:", error)
      callback(DEFAULT_DT_OVEN_STYLE_CONFIG)
      onError?.(error)
    },
  })
}
