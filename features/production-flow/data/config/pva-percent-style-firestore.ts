import { doc, onSnapshot, setDoc, type Unsubscribe } from "firebase/firestore"

import { db } from "@/lib/firebase/config"

const COLLECTION_NAME = "productionFlowPvaPercentStyle"
const DOC_ID = "latest"

export interface PvaColorStyle {
  bg: string
  text: string
}

export interface PvaRowStyleConfig {
  headerLight: PvaColorStyle
  headerMedium: PvaColorStyle
  subtotal: PvaColorStyle
  total: PvaColorStyle
}

export interface PvaCellStyleConfig {
  period: PvaColorStyle
  ytd: PvaColorStyle
  grand: PvaColorStyle
  pctGood: PvaColorStyle
  pctBad: PvaColorStyle
}

export interface PvaStyleConfig {
  row: PvaRowStyleConfig
  cell: PvaCellStyleConfig
}

export const DEFAULT_PVA_STYLE_CONFIG: PvaStyleConfig = {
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
    pctBad: { bg: "#FEE2E2", text: "#B91C1C" },
  },
}

function docRef(projectId: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, DOC_ID)
}

function isHexColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value.trim())
}

function parseLevel(raw: unknown, fallback: PvaColorStyle): PvaColorStyle {
  if (!raw || typeof raw !== "object") return fallback
  const source = raw as Record<string, unknown>
  return {
    bg: isHexColor(source.bg) ? source.bg.trim().toUpperCase() : fallback.bg,
    text: isHexColor(source.text) ? source.text.trim().toUpperCase() : fallback.text,
  }
}

function parseConfig(raw: unknown): PvaStyleConfig {
  if (!raw || typeof raw !== "object") return DEFAULT_PVA_STYLE_CONFIG
  const source = raw as Record<string, unknown>

  const rowSource = source.row && typeof source.row === "object" ? (source.row as Record<string, unknown>) : {}
  const cellSource = source.cell && typeof source.cell === "object" ? (source.cell as Record<string, unknown>) : {}

  const legacyGood = parseLevel(source.good, DEFAULT_PVA_STYLE_CONFIG.cell.pctGood)
  const legacyBad = parseLevel(source.bad, DEFAULT_PVA_STYLE_CONFIG.cell.pctBad)

  return {
    row: {
      headerLight: parseLevel(rowSource.headerLight, DEFAULT_PVA_STYLE_CONFIG.row.headerLight),
      headerMedium: parseLevel(rowSource.headerMedium, DEFAULT_PVA_STYLE_CONFIG.row.headerMedium),
      subtotal: parseLevel(rowSource.subtotal, DEFAULT_PVA_STYLE_CONFIG.row.subtotal),
      total: parseLevel(rowSource.total, DEFAULT_PVA_STYLE_CONFIG.row.total),
    },
    cell: {
      period: parseLevel(cellSource.period, DEFAULT_PVA_STYLE_CONFIG.cell.period),
      ytd: parseLevel(cellSource.ytd, DEFAULT_PVA_STYLE_CONFIG.cell.ytd),
      grand: parseLevel(cellSource.grand, DEFAULT_PVA_STYLE_CONFIG.cell.grand),
      pctGood: parseLevel(cellSource.pctGood, legacyGood),
      pctBad: parseLevel(cellSource.pctBad, legacyBad),
    },
  }
}

export async function savePvaStyleConfig(
  projectId: string,
  config: PvaStyleConfig,
): Promise<{ error: string | null }> {
  try {
    await setDoc(
      docRef(projectId),
      {
        row: {
          headerLight: config.row.headerLight,
          headerMedium: config.row.headerMedium,
          subtotal: config.row.subtotal,
          total: config.row.total,
        },
        cell: {
          period: config.cell.period,
          ytd: config.cell.ytd,
          grand: config.cell.grand,
          pctGood: config.cell.pctGood,
          pctBad: config.cell.pctBad,
        },
      },
      { merge: true },
    )
    return { error: null }
  } catch (error) {
    console.error("savePvaStyleConfig error:", error)
    return { error: "Gagal menyimpan style PvA." }
  }
}

export function subscribePvaStyleConfig(
  projectId: string,
  callback: (config: PvaStyleConfig) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(docRef(projectId), {
    next: (snap) => {
      if (!snap.exists()) {
        callback(DEFAULT_PVA_STYLE_CONFIG)
        return
      }
      callback(parseConfig(snap.data()))
    },
    error: (error) => {
      console.error("subscribePvaStyleConfig error:", error)
      callback(DEFAULT_PVA_STYLE_CONFIG)
      onError?.(error)
    },
  })
}
