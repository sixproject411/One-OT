import { onValue, ref, remove, set, update } from "firebase/database"

import { rtdb } from "@/lib/firebase/rtdb"

export interface TrayWatcherDeviceInfo {
  line: string
  location: string
}

export type TrayWatcherNodeHardware = "v4" | "v5"

export interface TrayWatcherNodeStatus {
  id: number
  hw?: TrayWatcherNodeHardware
  b: number
  rr?: number
  t: number | null
  h: number | null
  d1: number
  d1Ok: boolean
  d1Err?: string
  d2: number
  d2Ok: boolean
  d2Err?: string
  s1: boolean
  s2: boolean
  s1t: number
  s2t: number
  al: number
  i2c: boolean
  mu?: number
  fh?: number
  mfh?: number
  up: number
  holdMs?: number
  w1?: number
  w2?: number
  w3?: number
  w4?: number
  w5?: number
  sendIvl?: number
  dhtIvl?: number
  detThr?: number
  debMs?: number
  inv1?: boolean
  inv2?: boolean
}

export interface TrayWatcherNodeSnapshot {
  id: string
  status: TrayWatcherNodeStatus | null
  info: TrayWatcherDeviceInfo | null
  receivedAt: number | null
}

export interface TrayWatcherGatewayStatus {
  online: boolean
  up: number
  rssi: number
  fh: number
  mfh: number
  ip: string
  fw: string
  ntp: boolean
  nodes: number
  prefix?: string
  port?: number
  chan?: number
}

export interface TrayWatcherGatewayInfo {
  name: string
  location: string
}

export interface TrayWatcherGatewaySnapshot {
  id: string
  status: TrayWatcherGatewayStatus | null
  info: TrayWatcherGatewayInfo | null
  receivedAt: number | null
}

export interface TrayWatcherGatewayWithDevices {
  gateway: TrayWatcherGatewaySnapshot
  devices: TrayWatcherNodeSnapshot[]
}

export interface TrayWatcherControlPayload {
  holdMs?: number
  w1?: number
  w2?: number
  w3?: number
  w4?: number
  w5?: number
  sendIvl?: number
  dhtIvl?: number
  detThr?: number
  debMs?: number
  inv1?: boolean
  inv2?: boolean
  mute?: number | null
  locate?: number | null
  reboot?: number
  lastRequestedAt: number
  lastAckedAt?: number
}

export interface TrayWatcherBridgeCommandsPayload {
  resetHistoryPrefsRequestedAt?: number
  resetHistoryPrefsAckedAt?: number
  bridgeRebootRequestedAt?: number
  bridgeRebootAckedAt?: number
}

interface RawNodeEntry {
  status?: Partial<TrayWatcherNodeStatus>
  info?: TrayWatcherDeviceInfo
}

interface RawGatewayEntry {
  status?: Partial<TrayWatcherGatewayStatus>
  info?: TrayWatcherGatewayInfo
  devices?: Record<string, RawNodeEntry | Partial<TrayWatcherNodeStatus>>
}

function getGatewaysPath(): string {
  return "/projects/UPATrayWatcher/gateways"
}

function getGatewayPath(gatewayId: string): string {
  return `${getGatewaysPath()}/${gatewayId}`
}

function getDevicesPath(gatewayId: string): string {
  return `${getGatewayPath(gatewayId)}/devices`
}

function getDeviceControlPath(gatewayId: string, deviceId: string): string {
  return `${getDevicesPath(gatewayId)}/${deviceId}/control`
}

function getBridgeCommandsPath(gatewayId: string): string {
  return `${getGatewayPath(gatewayId)}/commands`
}

function toFiniteNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value
  }

  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) {
      return parsed
    }
  }

  return fallback
}

function toNullableFiniteNumber(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    return value
  }

  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) {
      return parsed
    }
  }

  return null
}

function toBoolean(value: unknown): boolean {
  return value === true || value === "true" || value === 1 || value === "1"
}

function normalizeNodeStatus(rawStatus: unknown, fallbackId: string): TrayWatcherNodeStatus | null {
  if (!rawStatus || typeof rawStatus !== "object") {
    return null
  }

  const status = rawStatus as Partial<TrayWatcherNodeStatus>

  return {
    id: toFiniteNumber(status.id, Number(fallbackId) || 0),
    hw: status.hw === "v5" ? "v5" : "v4",
    b: toFiniteNumber(status.b),
    rr: status.rr === undefined ? undefined : toFiniteNumber(status.rr),
    t: toNullableFiniteNumber(status.t),
    h: toNullableFiniteNumber(status.h),
    d1: toFiniteNumber(status.d1),
    d1Ok: toBoolean(status.d1Ok),
    d1Err: status.d1Err === undefined ? undefined : String(status.d1Err),
    d2: toFiniteNumber(status.d2),
    d2Ok: toBoolean(status.d2Ok),
    d2Err: status.d2Err === undefined ? undefined : String(status.d2Err),
    s1: toBoolean(status.s1),
    s2: toBoolean(status.s2),
    s1t: toFiniteNumber(status.s1t),
    s2t: toFiniteNumber(status.s2t),
    al: toFiniteNumber(status.al),
    i2c: toBoolean(status.i2c),
    mu: status.mu === undefined ? undefined : toFiniteNumber(status.mu),
    fh: status.fh === undefined ? undefined : toFiniteNumber(status.fh),
    mfh: status.mfh === undefined ? undefined : toFiniteNumber(status.mfh),
    up: toFiniteNumber(status.up),
    holdMs: status.holdMs === undefined ? undefined : toFiniteNumber(status.holdMs),
    w1: status.w1 === undefined ? undefined : toFiniteNumber(status.w1),
    w2: status.w2 === undefined ? undefined : toFiniteNumber(status.w2),
    w3: status.w3 === undefined ? undefined : toFiniteNumber(status.w3),
    w4: status.w4 === undefined ? undefined : toFiniteNumber(status.w4),
    w5: status.w5 === undefined ? undefined : toFiniteNumber(status.w5),
    sendIvl: status.sendIvl === undefined ? undefined : toFiniteNumber(status.sendIvl),
    dhtIvl: status.dhtIvl === undefined ? undefined : toFiniteNumber(status.dhtIvl),
    detThr: status.detThr === undefined ? undefined : toFiniteNumber(status.detThr),
    debMs: status.debMs === undefined ? undefined : toFiniteNumber(status.debMs),
    inv1: status.inv1 === undefined ? undefined : toBoolean(status.inv1),
    inv2: status.inv2 === undefined ? undefined : toBoolean(status.inv2),
  }
}

function normalizeControlPayload(rawControl: unknown): TrayWatcherControlPayload | null {
  if (!rawControl || typeof rawControl !== "object") {
    return null
  }

  const control = rawControl as Partial<TrayWatcherControlPayload>
  const lastRequestedAt = toFiniteNumber(control.lastRequestedAt)

  if (lastRequestedAt <= 0) {
    return null
  }

  return {
    holdMs: control.holdMs === undefined ? undefined : toFiniteNumber(control.holdMs),
    w1: control.w1 === undefined ? undefined : toFiniteNumber(control.w1),
    w2: control.w2 === undefined ? undefined : toFiniteNumber(control.w2),
    w3: control.w3 === undefined ? undefined : toFiniteNumber(control.w3),
    w4: control.w4 === undefined ? undefined : toFiniteNumber(control.w4),
    w5: control.w5 === undefined ? undefined : toFiniteNumber(control.w5),
    sendIvl: control.sendIvl === undefined ? undefined : toFiniteNumber(control.sendIvl),
    dhtIvl: control.dhtIvl === undefined ? undefined : toFiniteNumber(control.dhtIvl),
    detThr: control.detThr === undefined ? undefined : toFiniteNumber(control.detThr),
    debMs: control.debMs === undefined ? undefined : toFiniteNumber(control.debMs),
    inv1: control.inv1 === undefined ? undefined : toBoolean(control.inv1),
    inv2: control.inv2 === undefined ? undefined : toBoolean(control.inv2),
    mute: control.mute === undefined || control.mute === null ? null : toFiniteNumber(control.mute),
    locate:
      control.locate === undefined || control.locate === null ? null : toFiniteNumber(control.locate),
    reboot: control.reboot === undefined ? undefined : toFiniteNumber(control.reboot),
    lastRequestedAt,
    lastAckedAt:
      control.lastAckedAt === undefined ? undefined : toFiniteNumber(control.lastAckedAt),
  }
}

function normalizeGatewayStatus(rawStatus: unknown): TrayWatcherGatewayStatus | null {
  if (!rawStatus || typeof rawStatus !== "object") {
    return null
  }

  const status = rawStatus as Partial<TrayWatcherGatewayStatus>

  return {
    online: toBoolean(status.online),
    up: toFiniteNumber(status.up),
    rssi: toFiniteNumber(status.rssi),
    fh: toFiniteNumber(status.fh),
    mfh: toFiniteNumber(status.mfh),
    ip: typeof status.ip === "string" ? status.ip : "-",
    fw: typeof status.fw === "string" ? status.fw : "-",
    ntp: toBoolean(status.ntp),
    nodes: toFiniteNumber(status.nodes),
    prefix: status.prefix === undefined ? undefined : String(status.prefix),
    port: status.port === undefined ? undefined : toFiniteNumber(status.port),
    chan: status.chan === undefined ? undefined : toFiniteNumber(status.chan),
  }
}

function normalizeGatewayInfo(rawInfo: unknown): TrayWatcherGatewayInfo | null {
  if (!rawInfo || typeof rawInfo !== "object") {
    return null
  }

  const info = rawInfo as Partial<TrayWatcherGatewayInfo>

  return {
    name: typeof info.name === "string" ? info.name : "",
    location: typeof info.location === "string" ? info.location : "",
  }
}

function normalizeBridgeCommandsPayload(rawCommands: unknown): TrayWatcherBridgeCommandsPayload | null {
  if (!rawCommands || typeof rawCommands !== "object") {
    return null
  }

  const commands = rawCommands as Partial<TrayWatcherBridgeCommandsPayload>

  return {
    resetHistoryPrefsRequestedAt:
      commands.resetHistoryPrefsRequestedAt === undefined
        ? undefined
        : toFiniteNumber(commands.resetHistoryPrefsRequestedAt),
    resetHistoryPrefsAckedAt:
      commands.resetHistoryPrefsAckedAt === undefined
        ? undefined
        : toFiniteNumber(commands.resetHistoryPrefsAckedAt),
    bridgeRebootRequestedAt:
      commands.bridgeRebootRequestedAt === undefined
        ? undefined
        : toFiniteNumber(commands.bridgeRebootRequestedAt),
    bridgeRebootAckedAt:
      commands.bridgeRebootAckedAt === undefined
        ? undefined
        : toFiniteNumber(commands.bridgeRebootAckedAt),
  }
}

export function subscribeTrayWatcherNodes(
  gatewayId: string,
  onData: (nodes: TrayWatcherNodeSnapshot[]) => void,
  onError?: (error: Error) => void
): () => void {
  const devicesRef = ref(rtdb, getDevicesPath(gatewayId))

  return onValue(
    devicesRef,
    (snapshot) => {
      const rawData = snapshot.val() as Record<string, RawNodeEntry | Partial<TrayWatcherNodeStatus>> | null

      if (!rawData) {
        onData([])
        return
      }

      const nodes = Object.entries(rawData)
        .map(([id, entry]) => {
          const rawStatus = entry && typeof entry === "object" && "status" in entry ? entry.status : entry

          const rawInfo: TrayWatcherDeviceInfo | null =
            entry && typeof entry === "object" && "info" in entry && entry.info && typeof entry.info === "object"
              ? (entry.info as TrayWatcherDeviceInfo)
              : null

          const nodeReceivedAt = toFiniteNumber(
            rawStatus && typeof rawStatus === "object" ? (rawStatus as Record<string, unknown>).ts : undefined,
            Date.now(),
          )

          return {
            id,
            status: normalizeNodeStatus(rawStatus, id),
            info: rawInfo,
            receivedAt: nodeReceivedAt,
          }
        })
        .sort((left, right) => left.id.localeCompare(right.id, undefined, { numeric: true }))

      onData(nodes)
    },
    (error) => {
      onError?.(error)
    }
  )
}

export function subscribeTrayWatcherGateways(
  onData: (gateways: TrayWatcherGatewayWithDevices[]) => void,
  onError?: (error: Error) => void
): () => void {
  const gatewaysRef = ref(rtdb, getGatewaysPath())

  return onValue(
    gatewaysRef,
    (snapshot) => {
      const rawData = snapshot.val() as Record<string, RawGatewayEntry> | null

      if (!rawData) {
        onData([])
        return
      }

      const gateways = Object.entries(rawData)
        .map(([gatewayId, entry]) => {
          const rawStatus = entry && typeof entry === "object" ? entry.status : null
          const gatewayReceivedAt = toFiniteNumber(
            rawStatus && typeof rawStatus === "object" ? (rawStatus as Record<string, unknown>).ts : undefined,
            Date.now(),
          )

          const devices = Object.entries(entry.devices ?? {})
            .map(([id, deviceEntry]) => normalizeNodeEntry(id, deviceEntry))
            .sort((left, right) => left.id.localeCompare(right.id, undefined, { numeric: true }))

          return {
            gateway: {
              id: gatewayId,
              status: normalizeGatewayStatus(rawStatus),
              info: normalizeGatewayInfo(entry.info),
              receivedAt: gatewayReceivedAt,
            },
            devices,
          }
        })
        .sort((left, right) => left.gateway.id.localeCompare(right.gateway.id, undefined, { numeric: true }))

      onData(gateways)
    },
    (error) => {
      onError?.(error)
    }
  )
}

export function subscribeTrayWatcherGateway(
  gatewayId: string,
  onData: (gateway: TrayWatcherGatewayWithDevices) => void,
  onError?: (error: Error) => void
): () => void {
  const gatewayRef = ref(rtdb, getGatewayPath(gatewayId))

  return onValue(
    gatewayRef,
    (snapshot) => {
      const raw = snapshot.val() as RawGatewayEntry | null
      const rawStatus = raw?.status ?? null
      const gatewayReceivedAt = toFiniteNumber(
        rawStatus && typeof rawStatus === "object" ? (rawStatus as Record<string, unknown>).ts : undefined,
        Date.now(),
      )

      const devices = Object.entries(raw?.devices ?? {})
        .map(([id, deviceEntry]) => normalizeNodeEntry(id, deviceEntry))
        .sort((left, right) => left.id.localeCompare(right.id, undefined, { numeric: true }))

      onData({
        gateway: {
          id: gatewayId,
          status: normalizeGatewayStatus(rawStatus),
          info: normalizeGatewayInfo(raw?.info),
          receivedAt: raw ? gatewayReceivedAt : null,
        },
        devices,
      })
    },
    (error) => {
      onError?.(error)
    }
  )
}

function normalizeNodeEntry(
  id: string,
  entry: RawNodeEntry | Partial<TrayWatcherNodeStatus>
): TrayWatcherNodeSnapshot {
  const rawStatus = entry && typeof entry === "object" && "status" in entry ? entry.status : entry

  const rawInfo: TrayWatcherDeviceInfo | null =
    entry && typeof entry === "object" && "info" in entry && entry.info && typeof entry.info === "object"
      ? (entry.info as TrayWatcherDeviceInfo)
      : null

  const nodeReceivedAt = toFiniteNumber(
    rawStatus && typeof rawStatus === "object" ? (rawStatus as Record<string, unknown>).ts : undefined,
    Date.now(),
  )

  return {
    id,
    status: normalizeNodeStatus(rawStatus, id),
    info: rawInfo,
    receivedAt: nodeReceivedAt,
  }
}

export function subscribeTrayWatcherNode(
  gatewayId: string,
  nodeId: string,
  onData: (node: TrayWatcherNodeSnapshot) => void,
  onError?: (error: Error) => void
): () => void {
  const deviceRef = ref(rtdb, `${getDevicesPath(gatewayId)}/${nodeId}`)

  return onValue(
    deviceRef,
    (snapshot) => {
      const raw = snapshot.val() as Record<string, unknown> | null
      if (!raw) {
        onData({ id: nodeId, status: null, info: null, receivedAt: null })
        return
      }

      const rawStatus = raw.status ?? null
      const rawInfo: TrayWatcherDeviceInfo | null =
        raw.info && typeof raw.info === "object" ? (raw.info as TrayWatcherDeviceInfo) : null

      const nodeReceivedAt = toFiniteNumber(
        rawStatus && typeof rawStatus === "object" ? (rawStatus as Record<string, unknown>).ts : undefined,
        Date.now(),
      )

      onData({
        id: nodeId,
        status: normalizeNodeStatus(rawStatus, nodeId),
        info: rawInfo,
        receivedAt: nodeReceivedAt,
      })
    },
    (error) => {
      onError?.(error)
    }
  )
}

export function subscribeTrayWatcherControl(
  gatewayId: string,
  deviceId: string,
  onData: (control: TrayWatcherControlPayload | null) => void,
  onError?: (error: Error) => void
): () => void {
  const controlRef = ref(rtdb, getDeviceControlPath(gatewayId, deviceId))

  return onValue(
    controlRef,
    (snapshot) => {
      onData(normalizeControlPayload(snapshot.val()))
    },
    (error) => {
      onError?.(error)
    }
  )
}

export function subscribeTrayWatcherBridgeCommands(
  gatewayId: string,
  onData: (commands: TrayWatcherBridgeCommandsPayload | null) => void,
  onError?: (error: Error) => void
): () => void {
  const bridgeCommandsRef = ref(rtdb, getBridgeCommandsPath(gatewayId))

  return onValue(
    bridgeCommandsRef,
    (snapshot) => {
      onData(normalizeBridgeCommandsPayload(snapshot.val()))
    },
    (error) => {
      onError?.(error)
    }
  )
}

export async function updateTrayWatcherInfo(
  gatewayId: string,
  deviceId: string,
  info: TrayWatcherDeviceInfo
): Promise<void> {
  const infoRef = ref(rtdb, `${getDevicesPath(gatewayId)}/${deviceId}/info`)
  await set(infoRef, info)
}

export async function updateTrayWatcherGatewayInfo(
  gatewayId: string,
  info: TrayWatcherGatewayInfo
): Promise<void> {
  const infoRef = ref(rtdb, `${getGatewayPath(gatewayId)}/info`)
  await set(infoRef, info)
}

export async function deleteTrayWatcherDevice(gatewayId: string, nodeId: string): Promise<void> {
  const deviceRef = ref(rtdb, `${getDevicesPath(gatewayId)}/${nodeId}`)
  await remove(deviceRef)
}

export async function deleteTrayWatcherGateway(gatewayId: string): Promise<void> {
  const gatewayRef = ref(rtdb, getGatewayPath(gatewayId))
  await remove(gatewayRef)
}

async function sendWithRetry(
  gatewayId: string,
  deviceId: string,
  payload: Record<string, unknown>,
  retries = 3,
  delayMs = 1000
): Promise<number> {
  const controlRef = ref(rtdb, getDeviceControlPath(gatewayId, deviceId))
  const lastRequestedAt = Date.now()

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await update(controlRef, { ...payload, lastRequestedAt })
      return lastRequestedAt
    } catch (error) {
      if (attempt === retries) throw error
      await new Promise((resolve) => setTimeout(resolve, delayMs))
    }
  }

  throw new Error("sendWithRetry exhausted")
}

export async function sendTrayWatcherConfig(
  gatewayId: string,
  deviceId: string,
  config: Omit<TrayWatcherControlPayload, "lastRequestedAt" | "lastAckedAt">
): Promise<number> {
  return sendWithRetry(gatewayId, deviceId, { ...config, mute: null, locate: null, reboot: null })
}

export async function sendTrayWatcherReboot(gatewayId: string, deviceId: string): Promise<number> {
  return sendWithRetry(gatewayId, deviceId, { mute: null, locate: null, reboot: 1 })
}

export async function sendTrayWatcherMute(
  gatewayId: string,
  deviceId: string,
  durationMs: number
): Promise<number> {
  return sendWithRetry(gatewayId, deviceId, { mute: durationMs, locate: null, reboot: null })
}

export async function sendTrayWatcherLocate(gatewayId: string, deviceId: string): Promise<number> {
  return sendWithRetry(gatewayId, deviceId, { mute: null, locate: 1, reboot: null })
}

export async function sendTrayWatcherResetBridgeHistoryPrefs(gatewayId: string): Promise<number> {
  const bridgeCommandsRef = ref(rtdb, getBridgeCommandsPath(gatewayId))
  const requestedAt = Date.now()
  await update(bridgeCommandsRef, {
    resetHistoryPrefsRequestedAt: requestedAt,
  })
  return requestedAt
}

export async function sendTrayWatcherBridgeReboot(gatewayId: string): Promise<number> {
  const bridgeCommandsRef = ref(rtdb, getBridgeCommandsPath(gatewayId))
  const requestedAt = Date.now()
  await update(bridgeCommandsRef, {
    bridgeRebootRequestedAt: requestedAt,
  })
  return requestedAt
}
