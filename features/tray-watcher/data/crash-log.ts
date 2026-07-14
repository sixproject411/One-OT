import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  type DocumentSnapshot,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"

export interface TrayWatcherCrashLogEvent {
  id: string
  gatewayId?: string
  deviceId: string
  b?: number
  prevB?: number
  rr?: number
  uptimeMs?: number
  freeHeap?: number
  minFreeHeap?: number
  core?: number
  programCounter?: number
  backtrace?: string
  backtraceCorrupt?: boolean
  backtraceContinues?: boolean
  reason?: string
  bridgeUptimeSeconds?: number
  notes?: string
  eventAt: Timestamp
}

export function formatCrashAddress(address?: number): string {
  if (address === undefined || !Number.isFinite(address)) {
    return "-"
  }

  return `0x${Math.max(0, Math.floor(address)).toString(16).padStart(8, "0")}`
}

export function getCrashDecodeCommand(event: TrayWatcherCrashLogEvent): string {
  const addresses = [formatCrashAddress(event.programCounter), event.backtrace]
    .filter((value) => value && value !== "-")
    .join(" ")
    .trim()

  return `xtensa-esp32-elf-addr2line -pfiaC -e firmware.elf ${addresses}`.trim()
}

export async function getCrashLogPageCount(projectId: string, deviceId: string): Promise<number> {
  const countQuery = query(
    collection(db, "projects", projectId, "crashLog"),
    where("deviceId", "==", deviceId),
  )
  const snapshot = await getCountFromServer(countQuery)
  return snapshot.data().count
}

export async function getCrashLogPage(
  projectId: string,
  deviceId: string,
  pageSize: number,
  cursor?: DocumentSnapshot
): Promise<{
  events: TrayWatcherCrashLogEvent[]
  lastDoc: DocumentSnapshot | null
}> {
  const constraints = [
    where("deviceId", "==", deviceId),
    orderBy("eventAt", "desc"),
    ...(cursor ? [startAfter(cursor)] : []),
    limit(pageSize),
  ] as const

  const q = query(collection(db, "projects", projectId, "crashLog"), ...constraints)
  const snapshot = await getDocs(q)
  const events = snapshot.docs.map((docSnapshot) => ({
    ...(docSnapshot.data() as Omit<TrayWatcherCrashLogEvent, "id">),
    id: docSnapshot.id,
  }))

  return {
    events,
    lastDoc: snapshot.docs[snapshot.docs.length - 1] ?? null,
  }
}

export async function deleteTrayWatcherCrashLogEvent(projectId: string, eventId: string): Promise<void> {
  await deleteDoc(doc(db, "projects", projectId, "crashLog", eventId))
}

export async function updateTrayWatcherCrashLogEvent(
  projectId: string,
  eventId: string,
  data: Partial<Pick<TrayWatcherCrashLogEvent, "notes">>
): Promise<void> {
  await updateDoc(doc(db, "projects", projectId, "crashLog", eventId), data)
}

export async function getTrayWatcherGatewayCrashLog(
  projectId: string,
  gatewayId: string,
  pageSize = 50
): Promise<TrayWatcherCrashLogEvent[]> {
  const q = query(
    collection(db, "projects", projectId, "crashLog"),
    where("gatewayId", "==", gatewayId),
    orderBy("eventAt", "desc"),
    limit(pageSize),
  )
  const snapshot = await getDocs(q)
  return snapshot.docs
    .map((docSnapshot) => ({
      ...(docSnapshot.data() as Omit<TrayWatcherCrashLogEvent, "id">),
      id: docSnapshot.id,
    }))
}
