import { doc, onSnapshot, serverTimestamp, setDoc, type Unsubscribe } from "firebase/firestore"

import type { PowerTariffValues } from "@/features/power-monitoring/model/schema"
import { db } from "@/lib/firebase/config"

const PROJECT_ID = "power-monitoring"

function generalSettingsRef() {
  return doc(db, "projects", PROJECT_ID, "settings", "general")
}

export type PowerMonitoringSettings = {
  tariffRpPerKwh: number | null
  updatedBy: string | null
}

function mapSettings(raw: Record<string, unknown>): PowerMonitoringSettings {
  return {
    tariffRpPerKwh: typeof raw.tariffRpPerKwh === "number" ? raw.tariffRpPerKwh : null,
    updatedBy: typeof raw.updatedBy === "string" ? raw.updatedBy : null,
  }
}

export function subscribePowerMonitoringSettings(
  onData: (settings: PowerMonitoringSettings) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    generalSettingsRef(),
    (snapshot) => onData(mapSettings((snapshot.data() ?? {}) as Record<string, unknown>)),
    (error) => onError?.(error)
  )
}

export async function upsertPowerMonitoringTariff(
  values: PowerTariffValues,
  actorEmail: string | null
): Promise<void> {
  await setDoc(
    generalSettingsRef(),
    {
      tariffRpPerKwh: values.tariffRpPerKwh,
      updatedAt: serverTimestamp(),
      updatedBy: actorEmail,
    },
    { merge: true }
  )
}
