import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  Timestamp,
  type Unsubscribe,
  updateDoc,
  where,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"

export interface CoolerMonitorHistoryEvent {
  id: string
  deviceId: string
  ledState: "on" | "off" | "blink"
  eventAt: Timestamp
  location?: string
  firmware?: string
  wifiRSSI?: number
  uptimeSeconds?: number
}

export async function updateCoolerMonitorHistoryEvent(
  projectId: string,
  eventId: string,
  data: Partial<Omit<CoolerMonitorHistoryEvent, "id" | "eventAt">>
) {
  const docRef = doc(db, "projects", projectId, "history", eventId)
  await updateDoc(docRef, data)
}

export async function deleteCoolerMonitorHistoryEvent(projectId: string, eventId: string) {
  const docRef = doc(db, "projects", projectId, "history", eventId)
  await deleteDoc(docRef)
}

export async function getAllCoolerMonitorHistory(
  projectId: string
): Promise<CoolerMonitorHistoryEvent[]> {
  const historyQuery = query(collection(db, "projects", projectId, "history"), orderBy("eventAt", "desc"))

  const snapshot = await getDocs(historyQuery)
  return snapshot.docs.map((doc) => ({
    ...(doc.data() as Omit<CoolerMonitorHistoryEvent, "id">),
    id: doc.id,
  }))
}

export function subscribeCoolerMonitorHistory(
  projectId: string,
  onData: (events: CoolerMonitorHistoryEvent[]) => void,
  onError: ((error: Error) => void) | undefined,
  dateRange?: { from: Date; to: Date }
): Unsubscribe {
  let historyQuery = query(collection(db, "projects", projectId, "history"), orderBy("eventAt", "desc"))

  if (dateRange) {
    const endOfDay = new Date(dateRange.to)
    endOfDay.setHours(23, 59, 59, 999)

    historyQuery = query(
      collection(db, "projects", projectId, "history"),
      where("eventAt", ">=", Timestamp.fromDate(dateRange.from)),
      where("eventAt", "<=", Timestamp.fromDate(endOfDay)),
      orderBy("eventAt", "desc")
    )
  }

  return onSnapshot(historyQuery, {
    next: (snapshot) => {
      const events = snapshot.docs.map((doc) => ({
        ...(doc.data() as Omit<CoolerMonitorHistoryEvent, "id">),
        id: doc.id,
      }))
      onData(events)
    },
    error: (error) => {
      onError?.(error)
    },
  })
}
