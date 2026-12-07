import { POWER_CAPABILITIES, POWER_METER_FAMILIES } from "@/features/power-monitoring/model/constants"
import type { PowerCapability, PowerDeviceControl, PowerDeviceControlStatus, PowerDeviceReported } from "@/features/power-monitoring/model/types"

export function normalizeReported(raw: unknown): PowerDeviceReported | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null
  const source = raw as Record<string, unknown>
  const meterFamily = POWER_METER_FAMILIES.find((family) => family === source.meterFamily)
  const meterModel = source.meterModel === "PM5330" || source.meterModel === "PM5500" ? source.meterModel : undefined
  const capabilities = Array.isArray(source.capabilities) ? source.capabilities.filter((capability): capability is PowerCapability => POWER_CAPABILITIES.some((knownCapability) => knownCapability === capability)) : []
  const firmware = typeof source.firmware === "string" ? source.firmware : undefined
  const firmwareVersion = typeof source.firmwareVersion === "string" ? source.firmwareVersion : undefined
  const schemaVersion = typeof source.schemaVersion === "string" ? source.schemaVersion : undefined
  const deviceId = typeof source.deviceId === "string" ? source.deviceId : undefined
  const otaReady = typeof source.otaReady === "boolean" ? source.otaReady : undefined
  if (!meterFamily && !meterModel && !firmware && !firmwareVersion && !schemaVersion && !deviceId && capabilities.length === 0 && otaReady === undefined) return null
  return { meterFamily, ...(meterModel ? { meterModel } : {}), firmware, ...(firmwareVersion ? { firmwareVersion } : {}), ...(schemaVersion ? { schemaVersion } : {}), ...(deviceId ? { deviceId } : {}), capabilities, ...(otaReady === undefined ? {} : { otaReady }) }
}

export function normalizePowerDeviceControl(raw: unknown): PowerDeviceControl | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null
  const source = raw as Record<string, unknown>
  const meterProfile = source.meterProfile === "PM5330" || source.meterProfile === "PM5500" ? source.meterProfile : null
  const baudRate = source.baudRate === 9600 || source.baudRate === 19200 || source.baudRate === 38400 ? source.baudRate : null
  const serialConfig = source.serialConfig === "8N1" || source.serialConfig === "8E1" ? source.serialConfig : null
  if (typeof source.requestId !== "string" || !source.requestId || typeof source.requestedAt !== "number" || !Number.isFinite(source.requestedAt) || !meterProfile || !baudRate || !serialConfig || typeof source.modbusSlaveId !== "number" || !Number.isInteger(source.modbusSlaveId) || source.modbusSlaveId < 1 || source.modbusSlaveId > 247 || typeof source.pollIntervalMs !== "number" || !Number.isInteger(source.pollIntervalMs) || source.pollIntervalMs < 5000 || source.pollIntervalMs > 60000) return null
  const hasOta = source.otaRequestId !== undefined || source.otaVersion !== undefined || source.otaPath !== undefined
  const hasReboot = source.rebootRequestId !== undefined
  if (hasOta && hasReboot) return null
  if (hasOta && (typeof source.otaRequestId !== "string" || source.otaRequestId !== source.requestId || typeof source.otaVersion !== "string" || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(source.otaVersion) || typeof source.otaPath !== "string" || source.otaPath !== `firmware/power-monitoring/UPAPowerMonitorV1/${source.otaVersion}.bin`)) return null
  if (hasReboot && (typeof source.rebootRequestId !== "string" || source.rebootRequestId !== source.requestId)) return null
  return { requestId: source.requestId, requestedAt: source.requestedAt, meterProfile, modbusSlaveId: source.modbusSlaveId, baudRate, serialConfig, pollIntervalMs: source.pollIntervalMs, ...(hasOta ? { otaRequestId: source.otaRequestId as string, otaVersion: source.otaVersion as string, otaPath: source.otaPath as string } : {}), ...(hasReboot ? { rebootRequestId: source.rebootRequestId as string } : {}) }
}

export function normalizePowerDeviceControlStatus(raw: unknown): PowerDeviceControlStatus | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null
  const source = raw as Record<string, unknown>
  const isState = source.state === "applied" || source.state === "rebooting" || source.state === "queued" || source.state === "downloading" || source.state === "success" || source.state === "error"
  const otaState = source.otaState === "queued" || source.otaState === "downloading" || source.otaState === "success" || source.otaState === "error" ? source.otaState : undefined
  if (typeof source.requestId !== "string" || !source.requestId || !isState || typeof source.appliedAt !== "number" || !Number.isFinite(source.appliedAt) || (typeof source.error !== "string" && source.error !== null) || (source.otaProgress !== undefined && (typeof source.otaProgress !== "number" || !Number.isFinite(source.otaProgress) || source.otaProgress < 0 || source.otaProgress > 100)) || (source.otaError !== undefined && typeof source.otaError !== "string" && source.otaError !== null)) return null
  return { requestId: source.requestId, state: source.state as PowerDeviceControlStatus["state"], appliedAt: source.appliedAt, error: source.error, ...(otaState ? { otaState } : {}), ...(typeof source.otaProgress === "number" ? { otaProgress: source.otaProgress } : {}), ...(source.otaError !== undefined ? { otaError: source.otaError as string | null } : {}) }
}
