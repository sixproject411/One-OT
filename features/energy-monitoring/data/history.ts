import {
  addDoc,
  collection,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  Timestamp,
  type Unsubscribe,
  where,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"

export interface EnergyMonitoringHistoryEvent {
  id: string
  deviceId: string
  eventAt: Timestamp
  voltage: number
  current: number
  power: number
  energy: number
  frequency: number
  powerFactor: number
  cost: number
  location?: string
  firmware?: string
}

export async function getAllEnergyMonitoringHistory(
  projectId: string
): Promise<EnergyMonitoringHistoryEvent[]> {
  const historyQuery = query(
    collection(db, "projects", projectId, "history"),
    orderBy("eventAt", "desc")
  )

  const snapshot = await getDocs(historyQuery)
  return snapshot.docs.map((doc) => ({
    ...(doc.data() as Omit<EnergyMonitoringHistoryEvent, "id">),
    id: doc.id,
  }))
}

export function subscribeEnergyMonitoringHistory(
  projectId: string,
  onData: (events: EnergyMonitoringHistoryEvent[]) => void,
  onError: ((error: Error) => void) | undefined,
  dateRange?: { from: Date; to: Date }
): Unsubscribe {
  let historyQuery = query(
    collection(db, "projects", projectId, "history"),
    orderBy("eventAt", "desc")
  )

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
        ...(doc.data() as Omit<EnergyMonitoringHistoryEvent, "id">),
        id: doc.id,
      }))
      onData(events)
    },
    error: (error) => {
      onError?.(error)
    },
  })
}

export async function createEnergyMonitoringHistoryEvent(
  projectId: string,
  data: Omit<EnergyMonitoringHistoryEvent, "id" | "eventAt">
) {
  const historyRef = collection(db, "projects", projectId, "history")
  await addDoc(historyRef, {
    ...data,
    eventAt: Timestamp.now(),
  })
}
