import type { Timestamp } from "firebase/firestore"

import type { PowerCrashLogEvent, PowerResetHistoryEvent } from "@/features/power-monitoring/model/diagnostics-types"

const resetReasonLabels: Record<number, string> = {
  0: "UNKNOWN",
  1: "POWERON",
  3: "SW_RESET",
  4: "PANIC",
  5: "INT_WDT",
  6: "TASK_WDT",
  7: "HW_WDT",
  8: "DEEPSLEEP",
  9: "BROWNOUT",
  10: "SDIO",
  11: "USB",
  12: "JTAG",
  13: "EFUSE",
  14: "PWR_GLITCH",
  15: "CPU_LOCKUP",
}

export function getPowerResetReasonLabel(reason?: number): string {
  if (typeof reason !== "number" || !Number.isFinite(reason)) return "Pending"
  return resetReasonLabels[reason] ?? `CODE ${reason}`
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? value as Record<string, unknown> : {}
}

function asFiniteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined
}

function asBoolean(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined
}

function asTimestamp(value: unknown): Timestamp | undefined {
  try {
    if (typeof value !== "object" || value === null || !("toDate" in value) || typeof value.toDate !== "function") return undefined
    const date = value.toDate()
    return date instanceof Date && !Number.isNaN(date.getTime()) ? value as Timestamp : undefined
  } catch {
    return undefined
  }
}

export function normalizePowerResetHistoryEvent(id: string, data: unknown): PowerResetHistoryEvent {
  const record = asRecord(data)
  return {
    id,
    deviceId: asString(record.deviceId) ?? "",
    rr: asFiniteNumber(record.rr),
    raw0: asFiniteNumber(record.raw0),
    raw1: asFiniteNumber(record.raw1),
    b: asFiniteNumber(record.b),
    uptimeSeconds: asFiniteNumber(record.uptimeSeconds),
    freeHeap: asFiniteNumber(record.freeHeap),
    minFreeHeap: asFiniteNumber(record.minFreeHeap),
    maxBlock: asFiniteNumber(record.maxBlock),
    checkpoint: asString(record.checkpoint),
    eventAt: asTimestamp(record.eventAt),
  }
}

export function normalizePowerCrashLogEvent(id: string, data: unknown): PowerCrashLogEvent {
  const record = asRecord(data)
  return {
    id,
    deviceId: asString(record.deviceId) ?? "",
    b: asFiniteNumber(record.b),
    prevB: asFiniteNumber(record.prevB),
    rr: asFiniteNumber(record.rr),
    raw0: asFiniteNumber(record.raw0),
    raw1: asFiniteNumber(record.raw1),
    uptimeMs: asFiniteNumber(record.uptimeMs),
    freeHeap: asFiniteNumber(record.freeHeap),
    minFreeHeap: asFiniteNumber(record.minFreeHeap),
    core: asFiniteNumber(record.core),
    programCounter: asFiniteNumber(record.programCounter),
    reason: asString(record.reason),
    backtrace: asString(record.backtrace),
    backtraceCorrupt: asBoolean(record.backtraceCorrupt),
    backtraceContinues: asBoolean(record.backtraceContinues),
    checkpoint: asString(record.checkpoint),
    eventAt: asTimestamp(record.eventAt),
  }
}

export function formatPowerDiagnosticTimestamp(eventAt: unknown): string {
  try {
    const date = eventAt instanceof Date
      ? eventAt
      : typeof eventAt === "object" && eventAt !== null && "toDate" in eventAt && typeof eventAt.toDate === "function"
        ? eventAt.toDate()
        : null
    return date instanceof Date && !Number.isNaN(date.getTime()) ? date.toLocaleString("id-ID") : "-"
  } catch {
    return "-"
  }
}

export function formatPowerDiagnosticBytes(value: unknown): string {
  const number = asFiniteNumber(value)
  return number === undefined ? "-" : `${number.toLocaleString("id-ID")} B`
}

export function formatPowerDiagnosticAddress(value: unknown): string {
  const number = asFiniteNumber(value)
  return number === undefined ? "-" : `0x${Math.max(0, Math.floor(number)).toString(16).padStart(8, "0")}`
}
