import type { PowerDeviceHistorySubcollectionPath } from "@/features/power-monitoring/lib/device-history-paths"
import { getPowerDeviceHistorySubcollections } from "@/features/power-monitoring/lib/device-history-paths"

export type PowerDeviceDeletionOperations = {
  deleteHistoryCollection: (path: PowerDeviceHistorySubcollectionPath) => Promise<number>
  deleteConfig: () => Promise<void>
  deleteRealtimeData: () => Promise<void>
}

export async function deletePowerDeviceInOrder(
  deviceId: string,
  operations: PowerDeviceDeletionOperations,
): Promise<{ deletedHistoryDocs: number }> {
  const [historyPath, dailyHistoryPath] = getPowerDeviceHistorySubcollections(deviceId)
  const deletedHistoryDocs = await operations.deleteHistoryCollection(historyPath)
  await operations.deleteHistoryCollection(dailyHistoryPath)
  await operations.deleteConfig()
  await operations.deleteRealtimeData()
  return { deletedHistoryDocs }
}
