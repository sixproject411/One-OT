import type { Timestamp } from "firebase/firestore"

import type { POWER_CAPABILITIES, POWER_METER_FAMILIES } from "@/features/power-monitoring/model/constants"

export type PowerMeterFamily = (typeof POWER_METER_FAMILIES)[number]
export type PowerCapability = (typeof POWER_CAPABILITIES)[number]
export type PowerDeviceStatus = "online" | "offline" | "unknown"

export type PowerReading = Partial<{
  voltage: number
  current: number
  power: number
  energy: number
  frequency: number
  powerFactor: number
  timestamp: number
  quality: string
  error: string
}>

export type PowerDeviceReported = {
  meterFamily?: PowerMeterFamily
  firmware?: string
  capabilities?: PowerCapability[]
}

export type PowerRealtimeDevice = {
  deviceId: string
  latest: PowerReading | null
  reported: PowerDeviceReported | null
}

export type PowerDeviceConfig = {
  deviceId: string
  displayName: string
  location: string
  meterFamily: PowerMeterFamily
  meterModel: string
  description: string
  capabilities: PowerCapability[]
  enabled: boolean
  createdAt?: Timestamp | null
  createdBy?: string | null
  updatedAt?: Timestamp | null
  updatedBy?: string | null
}

export type PowerDevice = PowerRealtimeDevice & {
  config: PowerDeviceConfig | null
  status: PowerDeviceStatus
}
