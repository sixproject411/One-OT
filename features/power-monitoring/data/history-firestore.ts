import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  Timestamp,
  where,
} from "firebase/firestore"

import { getHistoryIntervalKey, mapPowerHistoryDocument } from "@/features/power-monitoring/lib/history"
import type { PowerHistoryRange, PowerHistoryReading } from "@/features/power-monitoring/model/history-types"
import { db } from "@/lib/firebase/config"

const PROJECT_ID = "power-monitoring"

export function getPowerHistoryCollection(deviceId: string) {
  return collection(db, "projects", PROJECT_ID, "devices", deviceId, "history")
}

export function createPowerHistoryDocumentId(date: Date): string {
  return getHistoryIntervalKey(date)
}

export async function getPowerDeviceHistory(
  deviceId: string,
  range: PowerHistoryRange
): Promise<PowerHistoryReading[]> {
  if (!deviceId.trim()) throw new Error("Device ID is required")
  if (!Number.isFinite(range.from.getTime()) || !Number.isFinite(range.to.getTime()) || range.from >= range.to) {
    throw new Error("History range is invalid")
  }

  const historyQuery = query(
    getPowerHistoryCollection(deviceId),
    where("timestamp", ">=", Timestamp.fromDate(range.from)),
    where("timestamp", "<", Timestamp.fromDate(range.to)),
    orderBy("timestamp", "asc")
  )
  const baselineQuery = query(
    getPowerHistoryCollection(deviceId),
    where("timestamp", "<", Timestamp.fromDate(range.from)),
    orderBy("timestamp", "desc"),
    limit(1)
  )
  const [baselineSnapshot, snapshot] = await Promise.all([getDocs(baselineQuery), getDocs(historyQuery)])

  return [...baselineSnapshot.docs, ...snapshot.docs]
    .map((item) => mapPowerHistoryDocument(item.id, item.data()))
    .filter((reading): reading is PowerHistoryReading => reading !== null)
    .sort((left, right) => left.timestamp.toMillis() - right.timestamp.toMillis())
}
