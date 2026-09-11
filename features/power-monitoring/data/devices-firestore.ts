import { collection, doc, onSnapshot, serverTimestamp, setDoc, type Unsubscribe } from "firebase/firestore"

import type { PowerDeviceConfigValues } from "@/features/power-monitoring/model/schema"
import type { PowerDeviceConfig } from "@/features/power-monitoring/model/types"
import { db } from "@/lib/firebase/config"

const PROJECT_ID = "power-monitoring"
const DEVICES_COLLECTION = "devices"

function devicesCollection() {
  return collection(db, "projects", PROJECT_ID, DEVICES_COLLECTION)
}

function mapPowerDeviceConfig(deviceId: string, raw: Record<string, unknown>): PowerDeviceConfig {
  return {
    deviceId,
    displayName: typeof raw.displayName === "string" ? raw.displayName : deviceId,
    location: typeof raw.location === "string" ? raw.location : "",
    meterFamily: raw.meterFamily === "pzem-016" || raw.meterFamily === "sdm120" || raw.meterFamily === "custom" ? raw.meterFamily : "pzem-004t",
    capabilities: Array.isArray(raw.capabilities) ? raw.capabilities.filter((capability): capability is PowerDeviceConfig["capabilities"][number] => typeof capability === "string" && ["voltage", "current", "power", "energy", "frequency", "powerFactor"].includes(capability)) : [],
    enabled: raw.enabled !== false,
    createdAt: raw.createdAt as PowerDeviceConfig["createdAt"],
    updatedAt: raw.updatedAt as PowerDeviceConfig["updatedAt"],
  }
}

export function subscribePowerDeviceConfigs(
  onData: (configs: PowerDeviceConfig[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    devicesCollection(),
    (snapshot) => onData(snapshot.docs.map((device) => mapPowerDeviceConfig(device.id, device.data()))),
    (error) => onError?.(error)
  )
}

export async function upsertPowerDeviceConfig(
  deviceId: string,
  values: PowerDeviceConfigValues
): Promise<void> {
  await setDoc(
    doc(devicesCollection(), deviceId),
    {
      ...values,
      deviceId,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  )
}
