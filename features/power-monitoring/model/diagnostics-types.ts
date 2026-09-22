import type { Timestamp } from "firebase/firestore"

export interface PowerResetHistoryEvent {
  id: string
  deviceId: string
  rr?: number
  raw0?: number
  raw1?: number
  b?: number
  uptimeSeconds?: number
  freeHeap?: number
  minFreeHeap?: number
  maxBlock?: number
  checkpoint?: string
  eventAt?: Timestamp
}

export interface PowerCrashLogEvent {
  id: string
  deviceId: string
  b?: number
  prevB?: number
  rr?: number
  raw0?: number
  raw1?: number
  uptimeMs?: number
  freeHeap?: number
  minFreeHeap?: number
  core?: number
  programCounter?: number
  reason?: string
  backtrace?: string
  backtraceCorrupt?: boolean
  backtraceContinues?: boolean
  checkpoint?: string
  eventAt?: Timestamp
}
