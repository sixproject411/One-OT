export type PowerDeviceHistorySubcollectionPath = [string, ...string[]]

const PROJECT_ID = "power-monitoring"
const DEVICES_COLLECTION = "devices"

export function getPowerDeviceHistorySubcollections(deviceId: string): PowerDeviceHistorySubcollectionPath[] {
  const devicePath: [string, string, string, string] = ["projects", PROJECT_ID, DEVICES_COLLECTION, deviceId]
  const historyPath: PowerDeviceHistorySubcollectionPath = [...devicePath, "history"]
  const dailyHistoryPath: PowerDeviceHistorySubcollectionPath = [...devicePath, "dailyHistory"]
  return [
    historyPath,
    dailyHistoryPath,
  ]
}
