import { collection, getDocs, query, where, writeBatch } from "firebase/firestore"

import { db } from "@/lib/firebase/config"

const HISTORY_COLLECTIONS = ["alarmHistory", "resetHistory", "crashLog"] as const
const FIRESTORE_BATCH_LIMIT = 500

async function deleteHistoryCollectionByField(
  projectId: string,
  collectionName: (typeof HISTORY_COLLECTIONS)[number],
  fieldName: "deviceId" | "gatewayId",
  fieldValue: string
): Promise<void> {
  const snapshot = await getDocs(
    query(
      collection(db, "projects", projectId, collectionName),
      where(fieldName, "==", fieldValue),
    )
  )

  for (let offset = 0; offset < snapshot.docs.length; offset += FIRESTORE_BATCH_LIMIT) {
    const batch = writeBatch(db)
    for (const documentSnapshot of snapshot.docs.slice(offset, offset + FIRESTORE_BATCH_LIMIT)) {
      batch.delete(documentSnapshot.ref)
    }
    await batch.commit()
  }
}

export async function deleteTrayWatcherAlarmHistoryByDevice(projectId: string, deviceId: string): Promise<void> {
  await deleteHistoryCollectionByField(projectId, "alarmHistory", "deviceId", deviceId)
}

export async function deleteTrayWatcherHistoryByDevice(projectId: string, deviceId: string): Promise<void> {
  await Promise.all(
    HISTORY_COLLECTIONS.map((collectionName) =>
      deleteHistoryCollectionByField(projectId, collectionName, "deviceId", deviceId)
    )
  )
}

export async function deleteTrayWatcherHistoryByGateway(projectId: string, gatewayId: string): Promise<void> {
  await Promise.all(
    HISTORY_COLLECTIONS.map((collectionName) =>
      deleteHistoryCollectionByField(projectId, collectionName, "gatewayId", gatewayId)
    )
  )
}
