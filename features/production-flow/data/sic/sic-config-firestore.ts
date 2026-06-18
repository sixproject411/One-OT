import { doc, getDoc, onSnapshot, setDoc, Unsubscribe } from 'firebase/firestore'

import {
  DEFAULT_SIC_CONFIG,
  type SicConfig,
  type SicShiftConfig,
} from '@/features/production-flow/data/shared/sic-types'
import { db } from '@/lib/firebase/config'

const COLLECTION_NAME = 'productionFlowSicConfig'
const DOC_ID = 'latest'

function docRef(projectId: string) {
  return doc(db, 'projects', projectId, COLLECTION_NAME, DOC_ID)
}

function parseShift(raw: unknown, fallback: SicShiftConfig): SicShiftConfig {
  if (!raw || typeof raw !== 'object') return fallback
  const source = raw as Record<string, unknown>
  return {
    id: fallback.id,
    label: typeof source.label === 'string' && source.label.trim() ? source.label : fallback.label,
    startHHmm: typeof source.startHHmm === 'string' && source.startHHmm.trim() ? source.startHHmm : fallback.startHHmm,
    endHHmm: typeof source.endHHmm === 'string' && source.endHHmm.trim() ? source.endHHmm : fallback.endHHmm,
  }
}

function parseConfig(data: Record<string, unknown> | null): SicConfig {
  if (!data) return DEFAULT_SIC_CONFIG

  const intervalMinutes =
    typeof data.intervalMinutes === 'number' && data.intervalMinutes > 0
      ? data.intervalMinutes
      : DEFAULT_SIC_CONFIG.intervalMinutes

  const rawShifts = Array.isArray(data.shifts) ? data.shifts : []
  const shifts = DEFAULT_SIC_CONFIG.shifts.map((fallback, index) => parseShift(rawShifts[index], fallback))

  const reasonCodes = Array.isArray(data.reasonCodes)
    ? data.reasonCodes
        .map((value) => (typeof value === 'string' ? value.trim() : ''))
        .filter(Boolean)
    : DEFAULT_SIC_CONFIG.reasonCodes

  const thresholdSource =
    data.thresholds && typeof data.thresholds === 'object'
      ? (data.thresholds as Record<string, unknown>)
      : {}

  const greenPct =
    typeof thresholdSource.greenPct === 'number' ? thresholdSource.greenPct : DEFAULT_SIC_CONFIG.thresholds.greenPct
  const yellowPct =
    typeof thresholdSource.yellowPct === 'number' ? thresholdSource.yellowPct : DEFAULT_SIC_CONFIG.thresholds.yellowPct

  return {
    intervalMinutes,
    shifts,
    reasonCodes: reasonCodes.length > 0 ? reasonCodes : DEFAULT_SIC_CONFIG.reasonCodes,
    thresholds: { greenPct, yellowPct },
  }
}

export async function getSicConfig(projectId: string): Promise<SicConfig> {
  const snap = await getDoc(docRef(projectId))
  if (!snap.exists()) return DEFAULT_SIC_CONFIG
  return parseConfig(snap.data() as Record<string, unknown>)
}

export async function saveSicConfig(projectId: string, config: SicConfig): Promise<{ error: string | null }> {
  try {
    await setDoc(docRef(projectId), {
      intervalMinutes: config.intervalMinutes,
      shifts: config.shifts,
      reasonCodes: config.reasonCodes,
      thresholds: config.thresholds,
    }, { merge: true })
    return { error: null }
  } catch (error) {
    console.error('saveSicConfig error:', error)
    return { error: 'Gagal menyimpan konfigurasi SIC.' }
  }
}

export function subscribeSicConfig(
  projectId: string,
  callback: (config: SicConfig) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(docRef(projectId), {
    next: (snap) => {
      if (!snap.exists()) {
        callback(DEFAULT_SIC_CONFIG)
        return
      }
      callback(parseConfig(snap.data() as Record<string, unknown>))
    },
    error: (error) => {
      console.error('subscribeSicConfig error:', error)
      callback(DEFAULT_SIC_CONFIG)
      onError?.(error)
    },
  })
}
