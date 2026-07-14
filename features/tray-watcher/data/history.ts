import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  type DocumentSnapshot,
  type Unsubscribe,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"

export interface TrayWatcherAlarmEvent {
  id: string
  gatewayId?: string
  deviceId: string
  al: number
  s1t: number
  s2t: number
  t?: number | null
  h?: number | null
  wifiRSSI?: number
  uptimeSeconds?: number
  notes?: string
  eventAt: Timestamp
}

export interface TrayWatcherResetEvent {
  id: string
  gatewayId?: string
  deviceId: string
  rr: number
  b: number
  uptimeSeconds?: number
  notes?: string
  eventAt: Timestamp
}

interface TrayWatcherHistoryDateRange {
  from: Date
  to: Date
}

export function subscribeTrayWatcherAlarmHistory(
  projectId: string,
  deviceId: string,
  onData: (events: TrayWatcherAlarmEvent[]) => void,
  onError?: (error: Error) => void,
  dateRange?: TrayWatcherHistoryDateRange
): Unsubscribe {
  const historyQuery = query(
    collection(db, "projects", projectId, "alarmHistory"),
    orderBy("eventAt", "desc")
  )

  return onSnapshot(historyQuery, {
    next: (snapshot) => {
      const endOfDay = dateRange ? new Date(dateRange.to) : null
      if (endOfDay) {
        endOfDay.setHours(23, 59, 59, 999)
      }

      const events = snapshot.docs
        .map((docSnapshot) => ({
          ...(docSnapshot.data() as Omit<TrayWatcherAlarmEvent, "id">),
          id: docSnapshot.id,
        }))
        .filter((event) => event.deviceId === deviceId)
        .filter((event) => {
          if (!dateRange) {
            return true
          }

          const eventDate = event.eventAt?.toDate()
          if (!eventDate || !endOfDay) {
            return false
          }

          return eventDate >= dateRange.from && eventDate <= endOfDay
        })

      onData(events)
    },
    error: (error) => {
      onError?.(error)
    },
  })
}

export async function deleteAllTrayWatcherAlarmHistory(
  projectId: string,
  deviceId: string
): Promise<void> {
  const snap = await getDocs(collection(db, "projects", projectId, "alarmHistory"))
  const deletes = snap.docs
    .filter((d) => d.data().deviceId === deviceId)
    .map((d) => deleteDoc(doc(db, "projects", projectId, "alarmHistory", d.id)))
  await Promise.all(deletes)
}

export async function getTrayWatcherGatewayAlarmHistory(
  projectId: string,
  gatewayId: string,
  pageSize = 50
): Promise<TrayWatcherAlarmEvent[]> {
  const q = query(
    collection(db, "projects", projectId, "alarmHistory"),
    where("gatewayId", "==", gatewayId),
    orderBy("eventAt", "desc"),
    limit(pageSize),
  )
  const snapshot = await getDocs(q)
  return snapshot.docs
    .map((docSnapshot) => ({
      ...(docSnapshot.data() as Omit<TrayWatcherAlarmEvent, "id">),
      id: docSnapshot.id,
    }))
}

export async function deleteTrayWatcherAlarmEvent(
  projectId: string,
  eventId: string
): Promise<void> {
  await deleteDoc(doc(db, "projects", projectId, "alarmHistory", eventId))
}

export async function updateTrayWatcherAlarmEvent(
  projectId: string,
  eventId: string,
  data: Partial<Pick<TrayWatcherAlarmEvent, "notes">>
): Promise<void> {
  await updateDoc(doc(db, "projects", projectId, "alarmHistory", eventId), data)
}

export async function getResetHistoryPageCount(
  projectId: string,
  deviceId: string
): Promise<number> {
  const countQuery = query(
    collection(db, "projects", projectId, "resetHistory"),
    where("deviceId", "==", deviceId),
  )
  const snapshot = await getCountFromServer(countQuery)
  return snapshot.data().count
}

export async function getResetHistoryPage(
  projectId: string,
  deviceId: string,
  pageSize: number,
  cursor?: DocumentSnapshot
): Promise<{
  events: TrayWatcherResetEvent[]
  lastDoc: DocumentSnapshot | null
}> {
  const constraints = [
    where("deviceId", "==", deviceId),
    orderBy("eventAt", "desc"),
    ...(cursor ? [startAfter(cursor)] : []),
    limit(pageSize),
  ] as const

  const q = query(
    collection(db, "projects", projectId, "resetHistory"),
    ...constraints,
  )

  const snapshot = await getDocs(q)
  const events = snapshot.docs.map((docSnapshot) => ({
    ...(docSnapshot.data() as Omit<TrayWatcherResetEvent, "id">),
    id: docSnapshot.id,
  }))

  return {
    events,
    lastDoc: snapshot.docs[snapshot.docs.length - 1] ?? null,
  }
}

export async function deleteTrayWatcherResetEvent(
  projectId: string,
  eventId: string
): Promise<void> {
  await deleteDoc(doc(db, "projects", projectId, "resetHistory", eventId))
}

export async function updateTrayWatcherResetEvent(
  projectId: string,
  eventId: string,
  data: Partial<Pick<TrayWatcherResetEvent, "notes">>
): Promise<void> {
  await updateDoc(doc(db, "projects", projectId, "resetHistory", eventId), data)
}

export function subscribeTrayWatcherResetHistory(
  projectId: string,
  deviceId: string,
  onData: (events: TrayWatcherResetEvent[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const historyQuery = query(
    collection(db, "projects", projectId, "resetHistory"),
    orderBy("eventAt", "desc")
  )

  return onSnapshot(historyQuery, {
    next: (snapshot) => {
      const events = snapshot.docs
        .map((docSnapshot) => ({
          ...(docSnapshot.data() as Omit<TrayWatcherResetEvent, "id">),
          id: docSnapshot.id,
        }))
        .filter((event) => event.deviceId === deviceId)

      onData(events)
    },
    error: (error) => {
      onError?.(error)
    },
  })
}

export async function getTrayWatcherGatewayResetHistory(
  projectId: string,
  gatewayId: string,
  pageSize = 50
): Promise<TrayWatcherResetEvent[]> {
  const q = query(
    collection(db, "projects", projectId, "resetHistory"),
    where("gatewayId", "==", gatewayId),
    orderBy("eventAt", "desc"),
    limit(pageSize),
  )
  const snapshot = await getDocs(q)
  return snapshot.docs
    .map((docSnapshot) => ({
      ...(docSnapshot.data() as Omit<TrayWatcherResetEvent, "id">),
      id: docSnapshot.id,
    }))
}
