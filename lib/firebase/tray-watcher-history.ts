import {
  collection,
  onSnapshot,
  orderBy,
  query,
  type Timestamp,
  type Unsubscribe,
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

export function subscribeTrayWatcherHistory(
  projectId: string,
  onData: (events: TrayWatcherHistoryEvent[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const historyQuery = query(
    collection(db, "projects", projectId, "history"),
    orderBy("eventAt", "desc")
  )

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
