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

export interface TrayWatcherHistoryEvent {
  id: string
  deviceId: string
  alarmLevel: number
  eventAt: Timestamp
  location?: string
  firmware?: string
  wifiRSSI?: number
  uptimeSeconds?: number
  sensorPressed?: boolean
}

export async function updateTrayWatcherHistoryEvent(
  projectId: string,
  eventId: string,
  data: Partial<Omit<TrayWatcherHistoryEvent, "id" | "eventAt">>
) {
  const docRef = doc(db, "projects", projectId, "history", eventId)
  await updateDoc(docRef, data)
}

export async function deleteTrayWatcherHistoryEvent(projectId: string, eventId: string) {
  const docRef = doc(db, "projects", projectId, "history", eventId)
  await deleteDoc(docRef)
}

export async function getAllTrayWatcherHistory(projectId: string): Promise<TrayWatcherHistoryEvent[]> {
  const historyQuery = query(
    collection(db, "projects", projectId, "history"),
    orderBy("eventAt", "desc")
  )

  const snapshot = await getDocs(historyQuery)
  return snapshot.docs.map((doc) => ({
    ...(doc.data() as Omit<TrayWatcherHistoryEvent, "id">),
    id: doc.id,
  }))
}

export function subscribeTrayWatcherHistory(
  projectId: string,
  onData: (events: TrayWatcherHistoryEvent[]) => void,
  onError: ((error: Error) => void) | undefined,
  dateRange?: { from: Date; to: Date }
): Unsubscribe {
  let historyQuery = query(
    collection(db, "projects", projectId, "history"),
    orderBy("eventAt", "desc")
  )

  if (dateRange) {
    // Ensure we cover the full day for 'to' date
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
      const events = snapshot.docs.map((doc) => {
        return {
          ...(doc.data() as Omit<TrayWatcherHistoryEvent, "id">),
          id: doc.id,
        }
      })
      onData(events)
    },
    error: (error) => {
      onError?.(error)
    },
  })
}
