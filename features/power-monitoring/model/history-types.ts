import type { Timestamp } from "firebase/firestore"

export type PowerHistoryReading = {
  id: string
  timestamp: Timestamp
  energyKwhDelivered: number
  energyLwbpKwh?: number
  energyWbpKwh?: number
  activePowerKw: number
  voltageAvg: number
  currentAvg: number
  powerFactor: number
  frequencyHz: number
  voltageThd?: number
  currentThd?: number
  voltageUnbalance?: number
  currentUnbalance?: number
}

export type PowerDailyHistoryReading = PowerHistoryReading & {
  factoryDate: string
}

export type PowerHistoryRange = {
  from: Date
  to: Date
}

export type PowerHistoryInput = Omit<PowerHistoryReading, "id" | "timestamp"> & {
  timestamp: Timestamp | number
}

export type PowerDailyHistoryInput = Omit<PowerDailyHistoryReading, "id" | "timestamp"> & {
  timestamp: Timestamp | number
}
