import { doc, onSnapshot, setDoc, type Unsubscribe } from "firebase/firestore"

import { db } from "@/lib/firebase/config"

const COLLECTION_NAME = "productionFlowDtOvenStyle"
const DOC_ID = "latest"

export interface DtOvenColorStyle {
  bg: string
  text: string
}

export interface DtOvenStyleConfig {
  pctGood: DtOvenColorStyle
  pctBad: DtOvenColorStyle
}

export const DEFAULT_DT_OVEN_STYLE_CONFIG: DtOvenStyleConfig = {
  pctGood: { bg: "#DCFCE7", text: "#15803D" },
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
  return {
    pctGood: parseColorStyle(source.pctGood, DEFAULT_DT_OVEN_STYLE_CONFIG.pctGood),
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
