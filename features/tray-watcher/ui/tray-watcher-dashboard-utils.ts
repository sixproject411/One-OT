import type {
  TrayWatcherNodeHardware,
  TrayWatcherNodeSnapshot,
  TrayWatcherNodeStatus,
} from "@/features/tray-watcher/data/realtime"

export const NODE_ONLINE_THRESHOLD_MS = 20_000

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

const alarmPatternLabels: Record<number, string> = {
  0: "Idle",
  1: "Slot 1 Alarm",
  2: "Slot 2 Alarm",
  3: "Dual Alarm",
  4: "Warning",
}

export function isNodeOnline(node: TrayWatcherNodeSnapshot, now: number): boolean {
  if (!node.receivedAt) {
    return false
  }

  return now - node.receivedAt <= NODE_ONLINE_THRESHOLD_MS
}

export function formatTimer(seconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(seconds))
  const hours = Math.floor(safeSeconds / 3600)
  const minutes = Math.floor((safeSeconds % 3600) / 60)
  const remainingSeconds = safeSeconds % 60

  if (hours > 0) {
    return `${hours}h ${minutes}m ${remainingSeconds}s`
  }

  if (minutes > 0) {
    return `${minutes}m ${remainingSeconds}s`
  }

  return `${remainingSeconds}s`
}

export function getNodeHardware(status: Pick<TrayWatcherNodeStatus, "hw"> | null | undefined): TrayWatcherNodeHardware {
  return status?.hw === "v5" ? "v5" : "v4"
}

export function getSensorValueLabel(status: Pick<TrayWatcherNodeStatus, "hw"> | null | undefined): string {
  return getNodeHardware(status) === "v5" ? "ADC Raw" : "Distance"
}

export function getSystemHealthLabel(status: Pick<TrayWatcherNodeStatus, "hw"> | null | undefined): string {
  return getNodeHardware(status) === "v5" ? "ADC Input" : "I2C Bus"
}

export function getSystemHealthValue(status: TrayWatcherNodeStatus | null | undefined): string {
  if (getNodeHardware(status) === "v5") {
    return "Direct Read"
  }

  return status?.i2c ? "Warning" : "Healthy"
}

export function formatDistance(
  status: Pick<TrayWatcherNodeStatus, "hw"> | null | undefined,
  distance: number,
  ok: boolean,
  err?: string
): string {
  if (getNodeHardware(status) === "v5") {
    if (!ok) {
      if (err === "SENSOR" || err === "ERROR") return "ERROR"
      return "--"
    }

    return `${distance} ADC`
  }

  if (ok) return `${distance} mm`
  if (err === "OOL") return "NO TRAY"
  if (err === "TIMEOUT") return "TIMEOUT"
  if (err === "SENSOR" || err === "ERROR") return "ERROR"
  return "NO TRAY"
}

export function formatMetric(value: number | null, suffix: string, digits = 0): string {
  if (value === null || !Number.isFinite(value)) {
    return "--"
  }

  return `${value.toFixed(digits)}${suffix}`
}

export function getResetReasonLabel(reason?: number): string {
  if (reason === undefined) {
    return "Pending"
  }

  return resetReasonLabels[reason] ?? `CODE ${reason}`
}

export function getAlarmPatternLabel(alarmPattern: number): string {
  return alarmPatternLabels[alarmPattern] ?? `Pattern ${alarmPattern}`
}

export function getAlarmToneClasses(alarmPattern: number): string {
  if (alarmPattern === 3) {
    return "border-destructive/40 bg-destructive/10 text-destructive"
  }

  if (alarmPattern === 4) {
    return "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300"
  }

  if (alarmPattern > 0) {
    return "border-primary/40 bg-primary/10 text-primary"
  }

  return "border-border/60 bg-muted/40 text-muted-foreground"
}

export function getJourneyProgress(status: TrayWatcherNodeStatus | null): number {
  if (!status) {
    return 0
  }

  if (status.s2) {
    return 82
  }

  if (status.s1) {
    return 46
  }

  return 8
}

export function getJourneyHeadline(status: TrayWatcherNodeStatus | null): string {
  if (!status) {
    return "Waiting for first mesh packet"
  }

  if (status.s2) {
    return "Tray sedang berada di Slot 2 dan siap keluar dari meja produksi"
  }

  if (status.s1) {
    return "Tray sedang berada di Slot 1 dan menunggu dipindahkan ke Slot 2"
  }

  return "Tidak ada tray aktif di meja. Sistem siap menerima tray berikutnya"
}

export function getJourneyCaption(status: TrayWatcherNodeStatus | null): string {
  if (!status) {
    return "Bridge belum menerima status dari node"
  }

  if (status.s1 && status.s2) {
    return "Kedua slot terdeteksi aktif. Cek urutan transfer manual di lapangan"
  }

  if (getNodeHardware(status) === "v4" && status.i2c) {
    return "I2C bus dilaporkan bermasalah. Validasi sensor sebelum melanjutkan produksi"
  }

  if (status.al > 0) {
    return `Alarm ${getAlarmPatternLabel(status.al)} sedang aktif pada node`
  }

  return "Semua sensor utama merespons normal"
}

export function formatConfigMs(ms: number): string {
  if (ms < 60000) return `${Math.round(ms / 1000)}s`
  return `${Math.round(ms / 60000)}m`
}

export function getJourneyStage(status: TrayWatcherNodeStatus | null): number {
  if (!status) {
    return 0
  }

  if (status.s2) {
    return 3
  }

  if (status.s1) {
    return 2
  }

  return 1
}
