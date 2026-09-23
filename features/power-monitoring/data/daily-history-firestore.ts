import { collection, getDocs, limit, orderBy, query, where } from "firebase/firestore"

import { getFactoryDateKey, mapPowerDailyHistoryDocument, mergeDailyHistoryWithBaseline } from "@/features/power-monitoring/lib/history"
import type { PowerHistoryRange, PowerDailyHistoryReading } from "@/features/power-monitoring/model/history-types"
import { db } from "@/lib/firebase/config"

const PROJECT_ID = "power-monitoring"

export function getPowerDailyHistoryCollection(deviceId: string) {
  return collection(db, "projects", PROJECT_ID, "devices", deviceId, "dailyHistory")
}

export async function getPowerDeviceDailyHistory(
  deviceId: string,
  range: PowerHistoryRange,
): Promise<PowerDailyHistoryReading[]> {
  if (!deviceId.trim()) throw new Error("Device ID is required")
  if (!Number.isFinite(range.from.getTime()) || !Number.isFinite(range.to.getTime()) || range.from >= range.to) {
    throw new Error("History range is invalid")
  }

  const dailyQuery = query(
    getPowerDailyHistoryCollection(deviceId),
    where("factoryDate", ">=", getFactoryDateKey(range.from)),
    where("factoryDate", "<", getFactoryDateKey(range.to)),
    orderBy("factoryDate", "asc"),
  )
  const baselineQuery = query(
    getPowerDailyHistoryCollection(deviceId),
    where("factoryDate", "<", getFactoryDateKey(range.from)),
    orderBy("factoryDate", "desc"),
    limit(1),
  )
  const [baselineSnapshot, snapshot] = await Promise.all([getDocs(baselineQuery), getDocs(dailyQuery)])
  const baseline = baselineSnapshot.docs
    .map((item) => mapPowerDailyHistoryDocument(item.id, item.data()))
    .filter((reading): reading is PowerDailyHistoryReading => reading !== null)
  const readings = snapshot.docs
    .map((item) => mapPowerDailyHistoryDocument(item.id, item.data()))
    .filter((reading): reading is PowerDailyHistoryReading => reading !== null)
  return mergeDailyHistoryWithBaseline(baseline, readings)
}
