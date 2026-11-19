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
<<<<<<< HEAD
  quality: string
  error: string
=======
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
}>

export type PowerDeviceReported = {
  meterFamily?: PowerMeterFamily
<<<<<<< HEAD
  meterModel?: PowerMeterProfile
  firmware?: string
  firmwareVersion?: string
  schemaVersion?: string
  deviceId?: string
  capabilities?: PowerCapability[]
  otaReady?: boolean
}

export type PowerMeterProfile = "PM5330" | "PM5500"
export type PowerSerialConfig = "8N1" | "8E1"

export type PowerDeviceControl = {
  requestId: string
  requestedAt: number
  meterProfile: PowerMeterProfile
  modbusSlaveId: number
  baudRate: 9600 | 19200 | 38400
  serialConfig: PowerSerialConfig
  pollIntervalMs: number
  otaRequestId?: string
  otaVersion?: string
  otaPath?: string
}

export type PowerDeviceControlStatus = {
  requestId: string
  state: "applied" | "queued" | "downloading" | "success" | "error"
  appliedAt: number
  error: string | null
  otaState?: "queued" | "downloading" | "success" | "error"
  otaProgress?: number
  otaError?: string | null
}

export type PowerFirmwareRelease = {
  version: string
  path: string
  size: number
  uploadedAt: number
=======
  firmware?: string
  capabilities?: PowerCapability[]
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
}

export type PowerRealtimeDevice = {
  deviceId: string
  latest: PowerReading | null
  reported: PowerDeviceReported | null
<<<<<<< HEAD
  control?: PowerDeviceControl | null
  controlStatus?: PowerDeviceControlStatus | null
=======
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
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
