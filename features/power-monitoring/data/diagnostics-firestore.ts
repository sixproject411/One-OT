import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  where,
  type DocumentSnapshot,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"
import { normalizePowerCrashLogEvent, normalizePowerResetHistoryEvent } from "@/features/power-monitoring/lib/diagnostics"
import type { PowerCrashLogEvent, PowerResetHistoryEvent } from "@/features/power-monitoring/model/diagnostics-types"

const PROJECT_ID = "power-monitoring"

type DiagnosticPage<T> = {
  events: T[]
  lastDoc: DocumentSnapshot | null
}

function getDiagnosticsCollection(name: "resetHistory" | "crashLog") {
  return collection(db, "projects", PROJECT_ID, name)
}

export async function getPowerResetHistoryPage(
  deviceId: string,
  pageSize: number,
  cursor?: DocumentSnapshot,
): Promise<DiagnosticPage<PowerResetHistoryEvent>> {
  const constraints = [
    where("deviceId", "==", deviceId),
    orderBy("eventAt", "desc"),
    ...(cursor ? [startAfter(cursor)] : []),
    limit(pageSize),
  ] as const
  const snapshot = await getDocs(query(getDiagnosticsCollection("resetHistory"), ...constraints))
  return {
    events: snapshot.docs.map((item) => normalizePowerResetHistoryEvent(item.id, item.data())),
    lastDoc: snapshot.docs[snapshot.docs.length - 1] ?? null,
  }
}

export async function getPowerCrashLogPage(
  deviceId: string,
  pageSize: number,
  cursor?: DocumentSnapshot,
): Promise<DiagnosticPage<PowerCrashLogEvent>> {
  const constraints = [
    where("deviceId", "==", deviceId),
    orderBy("eventAt", "desc"),
    ...(cursor ? [startAfter(cursor)] : []),
    limit(pageSize),
  ] as const
  const snapshot = await getDocs(query(getDiagnosticsCollection("crashLog"), ...constraints))
  return {
    events: snapshot.docs.map((item) => normalizePowerCrashLogEvent(item.id, item.data())),
    lastDoc: snapshot.docs[snapshot.docs.length - 1] ?? null,
  }
}
