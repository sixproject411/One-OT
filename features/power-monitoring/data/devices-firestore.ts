import { ref as rtdbRef, remove as rtdbRemove } from "firebase/database"
import { collection, deleteDoc, doc, getDoc, getDocs, limit, onSnapshot, query, serverTimestamp, setDoc, writeBatch, type Unsubscribe } from "firebase/firestore"

import { rtdb } from "@/lib/firebase/rtdb"
import { POWER_METER_FAMILIES } from "@/features/power-monitoring/model/constants"
import type { PowerDeviceConfigValues } from "@/features/power-monitoring/model/schema"
import type { PowerDeviceConfig } from "@/features/power-monitoring/model/types"
<<<<<<< HEAD
import { deletePowerDeviceInOrder } from "@/features/power-monitoring/lib/device-deletion"
=======
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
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
    meterFamily: POWER_METER_FAMILIES.some((family) => family === raw.meterFamily) ? (raw.meterFamily as PowerDeviceConfig["meterFamily"]) : "UNKNOWN",
    meterModel: typeof raw.meterModel === "string" ? raw.meterModel : "",
    description: typeof raw.description === "string" ? raw.description : "",
    capabilities: Array.isArray(raw.capabilities) ? raw.capabilities.filter((capability): capability is PowerDeviceConfig["capabilities"][number] => typeof capability === "string" && ["voltage", "current", "power", "energy", "frequency", "powerFactor"].includes(capability)) : [],
    enabled: raw.enabled !== false,
    createdAt: raw.createdAt as PowerDeviceConfig["createdAt"],
    createdBy: typeof raw.createdBy === "string" ? raw.createdBy : null,
    updatedAt: raw.updatedAt as PowerDeviceConfig["updatedAt"],
    updatedBy: typeof raw.updatedBy === "string" ? raw.updatedBy : null,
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
  values: PowerDeviceConfigValues,
  actorEmail: string | null
): Promise<void> {
  const existing = await getDoc(doc(devicesCollection(), deviceId))
  const createdBy = (existing.data()?.createdBy as string | undefined) ?? actorEmail
  await setDoc(
    doc(devicesCollection(), deviceId),
    {
      ...values,
      deviceId,
      createdBy,
      updatedAt: serverTimestamp(),
      updatedBy: actorEmail,
    },
    { merge: true }
  )
}

export async function deleteFirestoreCollectionInChunks(
  collectionPath: [string, ...string[]],
  chunkSize: number = 450
): Promise<number> {
  let deleted = 0
  for (;;) {
    const snapshot = await getDocs(query(collection(db, ...collectionPath), limit(chunkSize)))
    if (snapshot.empty) return deleted
    const batch = writeBatch(db)
    snapshot.docs.forEach((item) => batch.delete(item.ref))
    await batch.commit()
    deleted += snapshot.size
    if (snapshot.size < chunkSize) return deleted
  }
}

export async function deletePowerDevice(deviceId: string): Promise<{ deletedHistoryDocs: number }> {
<<<<<<< HEAD
  return deletePowerDeviceInOrder(deviceId, {
    deleteHistoryCollection: deleteFirestoreCollectionInChunks,
    deleteConfig: async () => deleteDoc(doc(devicesCollection(), deviceId)),
    deleteRealtimeData: async () => rtdbRemove(rtdbRef(rtdb, `/projects/power-monitoring/devices/${deviceId}`)),
  })
=======
  const deletedHistoryDocs = await deleteFirestoreCollectionInChunks(["projects", PROJECT_ID, "history", deviceId, "points"])
  await deleteDoc(doc(devicesCollection(), deviceId))
  await rtdbRemove(rtdbRef(rtdb, `/projects/power-monitoring/devices/${deviceId}`))
  return { deletedHistoryDocs }
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
}
