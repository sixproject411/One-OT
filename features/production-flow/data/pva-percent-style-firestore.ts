import { doc, onSnapshot, setDoc, type Unsubscribe } from "firebase/firestore"

import { db } from "@/lib/firebase/config"

const COLLECTION_NAME = "productionFlowPvaPercentStyle"
const DOC_ID = "latest"

export interface PvaPercentLevelStyle {
  bg: string
  text: string
}

export interface PvaPercentStyleConfig {
  good: PvaPercentLevelStyle
  bad: PvaPercentLevelStyle
}

export const DEFAULT_PVA_PERCENT_STYLE_CONFIG: PvaPercentStyleConfig = {
  good: { bg: "#DCFCE7", text: "#15803D" },
  bad: { bg: "#FEE2E2", text: "#B91C1C" },
}

function docRef(projectId: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, DOC_ID)
}

function isHexColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value.trim())
}

function parseLevel(raw: unknown, fallback: PvaPercentLevelStyle): PvaPercentLevelStyle {
  if (!raw || typeof raw !== "object") return fallback
  const source = raw as Record<string, unknown>
  return {
    bg: isHexColor(source.bg) ? source.bg.trim().toUpperCase() : fallback.bg,
    text: isHexColor(source.text) ? source.text.trim().toUpperCase() : fallback.text,
  }
}

function parseConfig(raw: unknown): PvaPercentStyleConfig {
  if (!raw || typeof raw !== "object") return DEFAULT_PVA_PERCENT_STYLE_CONFIG
  const source = raw as Record<string, unknown>
  return {
    good: parseLevel(source.good, DEFAULT_PVA_PERCENT_STYLE_CONFIG.good),
    bad: parseLevel(source.bad, DEFAULT_PVA_PERCENT_STYLE_CONFIG.bad),
  }
}

export async function savePvaPercentStyleConfig(
  projectId: string,
  config: PvaPercentStyleConfig,
): Promise<{ error: string | null }> {
  try {
    await setDoc(
      docRef(projectId),
      {
        good: {
          bg: config.good.bg,
          text: config.good.text,
        },
        bad: {
          bg: config.bad.bg,
          text: config.bad.text,
        },
      },
      { merge: true },
    )
    return { error: null }
  } catch (error) {
    console.error("savePvaPercentStyleConfig error:", error)
    return { error: "Gagal menyimpan warna persentase PvA." }
  }
}

export function subscribePvaPercentStyleConfig(
  projectId: string,
  callback: (config: PvaPercentStyleConfig) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(docRef(projectId), {
    next: (snap) => {
      if (!snap.exists()) {
        callback(DEFAULT_PVA_PERCENT_STYLE_CONFIG)
        return
      }
      callback(parseConfig(snap.data()))
    },
    error: (error) => {
      console.error("subscribePvaPercentStyleConfig error:", error)
      callback(DEFAULT_PVA_PERCENT_STYLE_CONFIG)
      onError?.(error)
    },
  })
}
