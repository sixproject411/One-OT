"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { MapPin, MoreHorizontal, Pencil, RotateCcw, Save, Settings, Trash2 } from "lucide-react"
import { type DocumentSnapshot } from "firebase/firestore"
import { toast } from "sonner"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Switch } from "@/components/ui/switch"
import { useRole } from "@/lib/hooks/use-role"
import {
  deleteTrayWatcherResetEvent,
  getResetHistoryPage,
  getResetHistoryPageCount,
  updateTrayWatcherResetEvent,
  type TrayWatcherResetEvent,
} from "@/features/tray-watcher/data/history"
import {
  sendTrayWatcherConfig,
  sendTrayWatcherMute,
  sendTrayWatcherReboot,
  subscribeTrayWatcherControl,
  updateTrayWatcherInfo,
  type TrayWatcherDeviceInfo,
  type TrayWatcherNodeSnapshot,
} from "@/features/tray-watcher/data/realtime"
import { TrayWatcherConfigDialog } from "@/features/tray-watcher/ui/tray-watcher-config-dialog"
import {
  formatConfigMs,
  formatTimer,
  getNodeHardware,
  getResetReasonLabel,
  isNodeOnline,
} from "@/features/tray-watcher/ui/tray-watcher-dashboard-utils"

interface TrayWatcherSettingsTabProps {
  gatewayId: string
  node: TrayWatcherNodeSnapshot
  nodeId: string
  projectId: string
}

export function TrayWatcherSettingsTab({ gatewayId, node, nodeId, projectId }: TrayWatcherSettingsTabProps) {
  const [line, setLine] = useState(node.info?.line ?? "")
  const [location, setLocation] = useState(node.info?.location ?? "")
  const [saving, setSaving] = useState(false)
  const [rebooting, setRebooting] = useState(false)
  const [showRebootConfirm, setShowRebootConfirm] = useState(false)
  const [resetEvents, setResetEvents] = useState<TrayWatcherResetEvent[]>([])
  const [resetHistoryLoading, setResetHistoryLoading] = useState(true)
  const [resetHistoryError, setResetHistoryError] = useState<string | null>(null)
  const [resetHistoryPage, setResetHistoryPage] = useState(0)
  const [resetHistoryTotalCount, setResetHistoryTotalCount] = useState<number | null>(null)
  const cursorsRef = useRef<DocumentSnapshot[]>([])
  const [showMuteConfirm, setShowMuteConfirm] = useState(false)
  const [pendingMuteDuration, setPendingMuteDuration] = useState<number | null>(null)
  const [editingResetEvent, setEditingResetEvent] = useState<TrayWatcherResetEvent | null>(null)
  const [editResetNotes, setEditResetNotes] = useState("")
  const [deletingResetEvent, setDeletingResetEvent] = useState<TrayWatcherResetEvent | null>(null)
  const [showDeleteAllReset, setShowDeleteAllReset] = useState(false)
  const [deletingAllReset, setDeletingAllReset] = useState(false)
  const { isAdmin } = useRole()
  const status = node.status
  const isV5Node = getNodeHardware(status) === "v5"
  const thresholdMin = isV5Node ? 0 : 50
  const thresholdMax = isV5Node ? 4095 : 1000
  const thresholdLabel = isV5Node ? "Tray Detect Threshold (ADC)" : "Tray Detect Threshold (mm)"
  const thresholdHint = isV5Node ? "0 - 4.095 raw ADC" : "50 - 1.000 mm"
  const [sendIntervalMs, setSendIntervalMs] = useState(String(status?.sendIvl ?? ""))
  const [dhtReadIntervalMs, setDhtReadIntervalMs] = useState(String(status?.dhtIvl ?? ""))
  const [detectThresholdMm, setDetectThresholdMm] = useState(String(status?.detThr ?? ""))
  const [sensorDebounceMs, setSensorDebounceMs] = useState(String(status?.debMs ?? ""))
  const [sensorInvert1, setSensorInvert1] = useState(status?.inv1 ?? true)
  const [sensorInvert2, setSensorInvert2] = useState(status?.inv2 ?? true)
  const [sensorSaving, setSensorSaving] = useState(false)
  const [pendingSensorRequestedAt, setPendingSensorRequestedAt] = useState<number | null>(null)
  const pendingRebootBootCountRef = useRef<number | null>(null)
  const rebootConfirmedRef = useRef(false)
  const rebootWentOfflineRef = useRef(false)
  const rebootWasOnlineRef = useRef(false)

  useEffect(() => {
    setSendIntervalMs(String(status?.sendIvl ?? ""))
    setDhtReadIntervalMs(String(status?.dhtIvl ?? ""))
    setDetectThresholdMm(String(status?.detThr ?? ""))
    setSensorDebounceMs(String(status?.debMs ?? ""))
    setSensorInvert1(status?.inv1 ?? true)
    setSensorInvert2(status?.inv2 ?? true)
  }, [nodeId, status?.sendIvl, status?.dhtIvl, status?.detThr, status?.debMs, status?.inv1, status?.inv2])

  useEffect(() => {
    if (pendingSensorRequestedAt === null) {
      return
    }

    const unsubscribe = subscribeTrayWatcherControl(
      gatewayId,
      nodeId,
      (control) => {
        if (!control?.lastAckedAt) {
          return
        }

        if (control.lastAckedAt >= pendingSensorRequestedAt) {
          toast.success("Sensor config berhasil di-apply ke node")
          setPendingSensorRequestedAt(null)
          setSensorSaving(false)
        }
      },
      (error) => {
        console.error(error)
      }
    )

    const timeout = window.setTimeout(() => {
      toast.error("Node belum memberi konfirmasi sensor config")
      setPendingSensorRequestedAt(null)
      setSensorSaving(false)
    }, 15_000)

    return () => {
      unsubscribe()
      window.clearTimeout(timeout)
    }
  }, [gatewayId, nodeId, pendingSensorRequestedAt])

  const totalResetHistoryPages = resetHistoryTotalCount !== null
    ? Math.max(1, Math.ceil(resetHistoryTotalCount / 20))
    : 0

  const loadResetHistoryPage = useCallback(async (page: number) => {
    setResetHistoryLoading(true)
    setResetHistoryError(null)
    try {
      const cursor = page > 0 ? cursorsRef.current[page - 1] : undefined
      const result = await getResetHistoryPage(projectId, nodeId, 20, cursor)
      setResetEvents(result.events)

      if (result.lastDoc) {
        cursorsRef.current[page] = result.lastDoc
      }

      setResetHistoryPage(page)
    } catch (err) {
      setResetHistoryError(err instanceof Error ? err.message : "Gagal memuat history reset")
    } finally {
      setResetHistoryLoading(false)
    }
  }, [projectId, nodeId])

  useEffect(() => {
    cursorsRef.current = []
    setResetHistoryPage(0)
    setResetHistoryTotalCount(null)
    loadResetHistoryPage(0)
    getResetHistoryPageCount(projectId, nodeId).then(setResetHistoryTotalCount)
  }, [nodeId, projectId, loadResetHistoryPage])

  const hasNextPage = resetEvents.length === 20
  const hasPrevPage = resetHistoryPage > 0

  async function handleSave() {
    setSaving(true)
    try {
      const info: TrayWatcherDeviceInfo = { line, location }
      await updateTrayWatcherInfo(gatewayId, nodeId, info)
      toast.success("Device info saved")
    } catch (err) {
      toast.error("Failed to save device info")
      console.error(err)
    } finally {
      setSaving(false)
    }
  }

  async function handleSensorSave() {
    let waitingForAck = false
    try {
      setSensorSaving(true)

      const sendIvl = Number(sendIntervalMs)
      const dhtIvl = Number(dhtReadIntervalMs)
      const detThr = Number(detectThresholdMm)
      const debMs = Number(sensorDebounceMs)

      if (!Number.isFinite(sendIvl) || sendIvl < 500 || sendIvl > 60000) {
        throw new Error("Send interval harus 500-60000 ms")
      }
      if (!Number.isFinite(dhtIvl) || dhtIvl < 1000 || dhtIvl > 60000) {
        throw new Error("DHT read interval harus 1000-60000 ms")
      }
      if (!Number.isFinite(detThr) || detThr < thresholdMin || detThr > thresholdMax) {
        throw new Error(isV5Node ? "Detect threshold harus 0-4095 ADC raw" : "Detect threshold harus 50-1000 mm")
      }
      if (!Number.isFinite(debMs) || debMs < 10 || debMs > 5000) {
        throw new Error("Sensor debounce harus 10-5000 ms")
      }

      const requestedAt = await sendTrayWatcherConfig(gatewayId, nodeId, {
        sendIvl,
        dhtIvl,
        detThr,
        debMs,
        ...(isV5Node ? { inv1: sensorInvert1, inv2: sensorInvert2 } : {}),
      })
      setPendingSensorRequestedAt(requestedAt)
      waitingForAck = true
      toast.success("Sensor config dikirim, menunggu konfirmasi node...")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menyimpan sensor config")
      setPendingSensorRequestedAt(null)
    } finally {
      if (!waitingForAck) {
        setSensorSaving(false)
      }
    }
  }

  async function handleUpdateResetEvent() {
    if (!editingResetEvent) return
    try {
      await updateTrayWatcherResetEvent(projectId, editingResetEvent.id, { notes: editResetNotes })
      toast.success("Reset event berhasil diperbarui")
      setEditingResetEvent(null)
      setEditResetNotes("")
    } catch (err) {
      toast.error("Gagal memperbarui event")
      console.error(err)
    }
  }

  async function handleDeleteResetEvent() {
    if (!deletingResetEvent) return
    try {
      await deleteTrayWatcherResetEvent(projectId, deletingResetEvent.id)
      toast.success("Event berhasil dihapus")
      setDeletingResetEvent(null)
      const prevPage = resetEvents.length <= 1 && resetHistoryPage > 0
        ? resetHistoryPage - 1
        : resetHistoryPage
      cursorsRef.current = cursorsRef.current.slice(0, prevPage)
      setResetHistoryTotalCount((prev) => (prev !== null ? prev - 1 : null))
      loadResetHistoryPage(prevPage)
    } catch (err) {
      toast.error("Gagal menghapus event")
      console.error(err)
    }
  }

  async function handleMute(durationMs: number) {
    try {
      await sendTrayWatcherMute(gatewayId, nodeId, durationMs)
      toast.success(durationMs > 0 ? "Mute command sent" : "Outputs unmuted")
    } catch (err) {
      toast.error("Failed to update mute state")
      console.error(err)
    }
  }

  function openMuteConfirm(durationMs: number) {
    setPendingMuteDuration(durationMs)
    setShowMuteConfirm(true)
  }

  function getMuteDurationLabel(durationMs: number | null): string {
    if (durationMs === null || durationMs <= 0) {
      return ""
    }

    if (durationMs === 5 * 60_000) return "5 menit"
    if (durationMs === 15 * 60_000) return "15 menit"
    if (durationMs === 30 * 60_000) return "30 menit"
    if (durationMs === 60 * 60_000) return "1 jam"
    if (durationMs >= 2_147_483_647) return "permanen (sampai unmute manual)"
    return formatTimer(Math.round(durationMs / 1000))
  }

  async function handleReboot() {
    setRebooting(true)
    try {
      const currentlyOnline = isNodeOnline(node, Date.now())
      pendingRebootBootCountRef.current = status?.b ?? null
      rebootConfirmedRef.current = false
      rebootWentOfflineRef.current = false
      rebootWasOnlineRef.current = currentlyOnline
      await sendTrayWatcherReboot(gatewayId, nodeId)
      toast.success("Reset command sent, menunggu node reboot...")
      setShowRebootConfirm(false)
    } catch (err) {
      toast.error("Failed to send reset command")
      console.error(err)
      pendingRebootBootCountRef.current = null
      rebootWentOfflineRef.current = false
      rebootWasOnlineRef.current = false
    } finally {
      if (pendingRebootBootCountRef.current === null) {
        setRebooting(false)
      }
    }
  }

  useEffect(() => {
    if (!rebooting || rebootConfirmedRef.current || !status) {
      return
    }

    const currentlyOnline = isNodeOnline(node, Date.now())

    if (rebootWasOnlineRef.current && !currentlyOnline) {
      rebootWentOfflineRef.current = true
    }

    const previousBootCount = pendingRebootBootCountRef.current
    const bootCountIncreased = previousBootCount !== null && status.b > previousBootCount
    const cameBackAfterOffline = rebootWentOfflineRef.current && currentlyOnline

    if (bootCountIncreased || cameBackAfterOffline) {
      rebootConfirmedRef.current = true
      pendingRebootBootCountRef.current = null
      rebootWentOfflineRef.current = false
      rebootWasOnlineRef.current = false
      setRebooting(false)
      toast.success("ESP32 berhasil reboot")
    }
  }, [node, rebooting, status])

  useEffect(() => {
    if (!rebooting) {
      return
    }

    const timeout = window.setTimeout(() => {
        if (!rebootConfirmedRef.current) {
          pendingRebootBootCountRef.current = null
          rebootWentOfflineRef.current = false
          rebootWasOnlineRef.current = false
          setRebooting(false)
          toast.error("Reboot belum terkonfirmasi dari boot counter")
        }
    }, 60_000)

    return () => window.clearTimeout(timeout)
  }, [rebooting])

  return (
    <div className="space-y-6">
      <Card className="border-border/60">
        <CardContent className="space-y-2 py-2 px-3">
          <div className="flex items-center gap-2 text-foreground">
            <MapPin className="h-4 w-4 text-primary" />
            <p className="font-medium">Device Location</p>
          </div>

          <div className="grid max-w-sm gap-2">
            <Label htmlFor="line" className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
              Line
            </Label>
            <Input
              id="line"
              value={line}
              onChange={(e) => setLine(e.target.value)}
              placeholder="Line A"
              disabled={!isAdmin}
              className="h-9"
            />
          </div>

          <div className="grid max-w-sm gap-2">
            <Label htmlFor="location" className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
              Location
            </Label>
            <Input
              id="location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Rack 3"
              disabled={!isAdmin}
              className="h-9"
            />
            <p className="text-xs text-muted-foreground">
              Nama atau posisi tempat device ini dipasang.
            </p>
          </div>

          <Button
            onClick={handleSave}
            disabled={saving || !isAdmin}
            className="h-9"
          >
            <Save className="mr-2 h-4 w-4" />
            {saving ? "Saving..." : "Save"}
          </Button>

          {!isAdmin && (
            <p className="text-xs text-muted-foreground">
              Hanya admin yang bisa mengubah lokasi device.
            </p>
          )}
        </CardContent>
      </Card>

      {(status?.sendIvl !== undefined || status?.dhtIvl !== undefined) && (
        <Card className="border-border/60">
          <CardContent className="space-y-2 py-2 px-3">
            <div className="flex items-center gap-2 text-foreground">
              <Settings className="h-4 w-4 text-primary" />
              <p className="font-medium">Sensor Configuration</p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="sendIntervalMs" className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                  Node Send Interval (ms)
                </Label>
                <Input
                  id="sendIntervalMs"
                  type="number"
                  min={500}
                  max={60000}
                  value={sendIntervalMs}
                  onChange={(e) => setSendIntervalMs(e.target.value)}
                  disabled={!isAdmin || sensorSaving}
                  className="h-9"
                />
                <p className="text-xs text-muted-foreground">500 - 60.000 ms</p>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="dhtReadIntervalMs" className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                  DHT Read Interval (ms)
                </Label>
                <Input
                  id="dhtReadIntervalMs"
                  type="number"
                  min={1000}
                  max={60000}
                  value={dhtReadIntervalMs}
                  onChange={(e) => setDhtReadIntervalMs(e.target.value)}
                  disabled={!isAdmin || sensorSaving}
                  className="h-9"
                />
                <p className="text-xs text-muted-foreground">1.000 - 60.000 ms</p>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="detectThresholdMm" className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                  {thresholdLabel}
                </Label>
                <Input
                  id="detectThresholdMm"
                  type="number"
                  min={thresholdMin}
                  max={thresholdMax}
                  value={detectThresholdMm}
                  onChange={(e) => setDetectThresholdMm(e.target.value)}
                  disabled={!isAdmin || sensorSaving}
                  className="h-9"
                />
                <p className="text-xs text-muted-foreground">{thresholdHint}</p>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="sensorDebounceMs" className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                  Sensor Debounce (ms)
                </Label>
                <Input
                  id="sensorDebounceMs"
                  type="number"
                  min={10}
                  max={5000}
                  value={sensorDebounceMs}
                  onChange={(e) => setSensorDebounceMs(e.target.value)}
                  disabled={!isAdmin || sensorSaving}
                  className="h-9"
                />
                <p className="text-xs text-muted-foreground">10 - 5.000 ms</p>
              </div>
              {isV5Node && (
                <div className="rounded-2xl border border-border/60 bg-muted/20 px-3 py-2 sm:col-span-2">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-background/70 px-3 py-2">
                      <div>
                        <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Sensor 1 Invert</p>
                        <p className="text-xs text-muted-foreground">ON: tray terdeteksi saat ADC di atas threshold</p>
                      </div>
                      <Switch
                        checked={sensorInvert1}
                        onCheckedChange={setSensorInvert1}
                        disabled={!isAdmin || sensorSaving}
                        aria-label="Toggle sensor 1 invert"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-background/70 px-3 py-2">
                      <div>
                        <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Sensor 2 Invert</p>
                        <p className="text-xs text-muted-foreground">ON: tray terdeteksi saat ADC di atas threshold</p>
                      </div>
                      <Switch
                        checked={sensorInvert2}
                        onCheckedChange={setSensorInvert2}
                        disabled={!isAdmin || sensorSaving}
                        aria-label="Toggle sensor 2 invert"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            <Button
              onClick={handleSensorSave}
              disabled={sensorSaving || !isAdmin}
              className="h-9"
            >
              <Save className="mr-2 h-4 w-4" />
              {sensorSaving ? "Menunggu ACK..." : "Save Sensor Config"}
            </Button>

            {!isAdmin && (
              <p className="text-xs text-muted-foreground">
                Hanya admin yang bisa mengubah konfigurasi sensor.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {status?.holdMs !== undefined && (
        <Card className="border-border/60">
          <CardContent className="space-y-2 py-2 px-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-foreground">
                <Settings className="h-4 w-4 text-primary" />
                <p className="font-medium">Config</p>
              </div>
              {isAdmin && <TrayWatcherConfigDialog gatewayId={gatewayId} nodeId={nodeId} status={status} />}
            </div>

            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {[
                { label: "Hold Timer", value: formatConfigMs(status.holdMs) },
                { label: "Warn 1", value: formatConfigMs(status.w1 ?? 0) },
                { label: "Warn 2", value: formatConfigMs(status.w2 ?? 0) },
                { label: "Warn 3", value: formatConfigMs(status.w3 ?? 0) },
                { label: "Warn 4", value: formatConfigMs(status.w4 ?? 0) },
                { label: "Warn 5", value: formatConfigMs(status.w5 ?? 0) },
              ].map((item) => (
                <div key={item.label} className="rounded-2xl bg-muted/30 p-2">
                  <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">{item.label}</p>
                  <p className="mt-1 text-sm font-semibold text-foreground">{item.value}</p>
                </div>
              ))}
            </div>

            <p className="text-xs text-muted-foreground">
              Periode waktu sebelum alarm menyala. Nilai dikirim lewat Bridge ke Node dan disimpan di Preferences.
            </p>

            {!isAdmin && (
              <p className="text-xs text-muted-foreground">Hanya admin yang bisa mengubah konfigurasi.</p>
            )}
          </CardContent>
        </Card>
      )}

      <Card className="border-border/60">
        <CardContent className="space-y-2 py-2 px-3">
          <div className="flex items-center gap-2 text-foreground">
            <RotateCcw className="h-4 w-4 text-primary" />
            <p className="font-medium">Output Mute Control</p>
          </div>

          <p className="text-sm text-muted-foreground">
            Semua output fisik (buzzer, indikator, lampu) dimatikan sementara. Sensor, alarm logic, dan web tetap berjalan.
          </p>

          <div className="rounded-2xl bg-muted/30 p-3">
            <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">Status</p>
            <p className="mt-1 text-sm font-semibold text-foreground">
              {(status?.mu ?? 0) >= 999999
                ? "Permanently muted"
                : (status?.mu ?? 0) > 0
                  ? `Muted · sisa ${formatTimer(status?.mu ?? 0)}`
                  : "Active"}
            </p>
          </div>

          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-6">
            {[
              { label: "5 menit", value: 5 * 60_000 },
              { label: "15 menit", value: 15 * 60_000 },
              { label: "30 menit", value: 30 * 60_000 },
              { label: "1 jam", value: 60 * 60_000 },
              { label: "Forever", value: 2_147_483_647 },
              { label: "Unmute", value: 0 },
            ].map((option) => (
              <Button
                key={option.label}
                variant={option.value === 0 ? "outline" : "secondary"}
                className="h-9"
                disabled={!isAdmin}
                onClick={() => {
                  if (option.value === 0) {
                    void handleMute(0)
                    return
                  }

                  openMuteConfirm(option.value)
                }}
              >
                {option.label}
              </Button>
            ))}
          </div>

          {!isAdmin && (
            <p className="text-xs text-muted-foreground">Hanya admin yang bisa mengubah mute output.</p>
          )}
        </CardContent>
      </Card>

      <Card className="border-border/60">
        <CardContent className="space-y-2 py-2 px-3">
          <div className="flex items-center gap-2 text-foreground">
            <RotateCcw className="h-4 w-4 text-primary" />
            <p className="font-medium">Device Control</p>
          </div>

          <p className="text-sm text-muted-foreground">
            Reset akan me-restart ESP32 node jarak jauh. Gunakan saat perlu recovery koneksi atau sensor.
          </p>

          <AlertDialog open={showRebootConfirm} onOpenChange={setShowRebootConfirm}>
            <AlertDialogTrigger asChild>
                <Button
                  variant="destructive"
                  className="h-9"
                  disabled={!isAdmin || rebooting}
                >
                  <RotateCcw className="mr-2 h-4 w-4" />
                  {rebooting ? "Menunggu Reboot..." : "Reset ESP32"}
                </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Reset device ini?</AlertDialogTitle>
                <AlertDialogDescription>
                  Node <code className="rounded bg-muted px-1.5 py-0.5 text-xs font-semibold text-foreground">{nodeId}</code> akan
                  menerima perintah reboot dari bridge. Koneksi live akan terputus sementara selama boot ulang.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={rebooting}>Batal</AlertDialogCancel>
                <AlertDialogAction
                  onClick={(e) => {
                    e.preventDefault()
                    handleReboot()
                  }}
                  disabled={rebooting}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  {rebooting ? "Mengirim..." : "Ya, Reset"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          {!isAdmin && (
            <p className="text-xs text-muted-foreground">Hanya admin yang bisa mereset device.</p>
          )}
        </CardContent>
      </Card>

      <Card className="border-border/60">
        <CardContent className="space-y-2 py-2 px-3">
          <div className="flex items-center gap-2 text-foreground">
            <RotateCcw className="h-4 w-4 text-primary" />
            <p className="font-medium">Device Reset Log</p>
          </div>

          {resetHistoryError ? (
            <p className="text-sm text-destructive">Error: {resetHistoryError}</p>
          ) : resetHistoryLoading ? (
            <p className="text-sm text-muted-foreground">Loading reset history...</p>
          ) : resetEvents.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada history reset untuk node ini.</p>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-muted-foreground">
                  {resetHistoryTotalCount !== null
                    ? `${resetHistoryTotalCount} event tercatat`
                    : "Memuat..."}
                </p>
                {isAdmin && (
                  <AlertDialog open={showDeleteAllReset} onOpenChange={setShowDeleteAllReset}>
                    <AlertDialogTrigger asChild>
                      <Button variant="outline" size="sm" className="text-destructive">
                        <Trash2 className="mr-1.5 h-4 w-4" />
                        Delete All
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Hapus semua history reset?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Seluruh history reset untuk node ini akan dihapus permanen. Tindakan ini tidak bisa dibatalkan.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel disabled={deletingAllReset}>Batal</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={async (e) => {
                            e.preventDefault()
                            setDeletingAllReset(true)
                            try {
                              await Promise.all(resetEvents.map((ev) => deleteTrayWatcherResetEvent(projectId, ev.id)))
                              toast.success("Semua history reset berhasil dihapus")
                              setShowDeleteAllReset(false)
                              cursorsRef.current = []
                              setResetHistoryPage(0)
                              setResetHistoryTotalCount(null)
                              loadResetHistoryPage(0)
                            } catch (err) {
                              toast.error("Gagal menghapus history reset")
                              console.error(err)
                            } finally {
                              setDeletingAllReset(false)
                            }
                          }}
                          disabled={deletingAllReset}
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                          {deletingAllReset ? "Menghapus..." : "Ya, Hapus Semua"}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                )}
              </div>
              <div className="overflow-x-auto">
                <Table className="min-w-[520px]">
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Waktu</TableHead>
                      <TableHead>Reset Reason</TableHead>
                      <TableHead>Boot</TableHead>
                      <TableHead>Uptime</TableHead>
                      {isAdmin && <TableHead className="w-[50px]"></TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {resetEvents.map((event) => (
                      <TableRow key={event.id}>
                        <TableCell className="text-muted-foreground">
                          {event.eventAt?.toDate().toLocaleString() ?? "-"}
                        </TableCell>
                        <TableCell className="font-medium text-foreground">
                          {getResetReasonLabel(event.rr)}
                        </TableCell>
                        <TableCell className="text-foreground">#{event.b}</TableCell>
                        <TableCell className="text-muted-foreground">
                          {event.uptimeSeconds !== undefined ? formatTimer(event.uptimeSeconds) : "-"}
                        </TableCell>
                        {isAdmin && (
                          <TableCell>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" className="h-8 w-8 p-0">
                                  <span className="sr-only">Open menu</span>
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                  onClick={() => {
                                    setEditingResetEvent(event)
                                    setEditResetNotes(event.notes ?? "")
                                  }}
                                >
                                  <Pencil className="mr-2 h-4 w-4" />
                                  Edit
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => setDeletingResetEvent(event)}
                                  className="text-destructive focus:text-destructive"
                                >
                                  <Trash2 className="mr-2 h-4 w-4" />
                                  Delete
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {resetHistoryTotalCount !== null && resetHistoryTotalCount > 20 && (
                <Pagination className="justify-end">
                  <PaginationContent>
                    <PaginationItem>
                      <PaginationPrevious
                        href="#"
                        onClick={(e) => {
                          e.preventDefault()
                          if (hasPrevPage) loadResetHistoryPage(resetHistoryPage - 1)
                        }}
                        className={!hasPrevPage ? "pointer-events-none opacity-50" : ""}
                      />
                    </PaginationItem>
                    <PaginationItem>
                      <span className="flex h-9 items-center px-4 text-sm text-muted-foreground whitespace-nowrap">
                        Page {resetHistoryPage + 1} of {totalResetHistoryPages}
                      </span>
                    </PaginationItem>
                    <PaginationItem>
                      <PaginationNext
                        href="#"
                        onClick={(e) => {
                          e.preventDefault()
                          if (hasNextPage) loadResetHistoryPage(resetHistoryPage + 1)
                        }}
                        className={!hasNextPage ? "pointer-events-none opacity-50" : ""}
                      />
                    </PaginationItem>
                  </PaginationContent>
                </Pagination>
              )}
            </div>
          )}

          <p className="text-xs text-muted-foreground">
            Log ini disimpan ke Firestore saat bridge mendeteksi boot count node bertambah. Admin bisa menghapus atau menambahkan catatan per event.
          </p>
        </CardContent>
      </Card>
      <Dialog open={!!editingResetEvent} onOpenChange={(open) => { if (!open) { setEditingResetEvent(null); setEditResetNotes("") } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Reset Event</DialogTitle>
            <DialogDescription>Tambahkan catatan untuk event reset ini.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="resetNotes">Catatan</Label>
              <Input
                id="resetNotes"
                value={editResetNotes}
                onChange={(e) => setEditResetNotes(e.target.value)}
                placeholder="Misal: power cycle, test reboot"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setEditingResetEvent(null); setEditResetNotes("") }}>
              Batal
            </Button>
            <Button onClick={handleUpdateResetEvent}>Simpan</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deletingResetEvent} onOpenChange={(open) => { if (!open) setDeletingResetEvent(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus event reset ini?</AlertDialogTitle>
            <AlertDialogDescription>Tindakan ini tidak bisa dibatalkan. Event akan dihapus permanen.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); handleDeleteResetEvent() }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Ya, Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={showMuteConfirm}
        onOpenChange={(open) => {
          setShowMuteConfirm(open)
          if (!open) {
            setPendingMuteDuration(null)
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Mute semua output node ini?</AlertDialogTitle>
            <AlertDialogDescription>
              Semua output fisik node <code className="rounded bg-muted px-1.5 py-0.5 text-xs font-semibold text-foreground">{nodeId}</code> seperti buzzer,
              lampu indikator, dan lampu meja akan dimatikan selama <span className="font-semibold text-foreground"> {getMuteDurationLabel(pendingMuteDuration)}</span>.
              Sensor, timer, alarm logic, dan web tetap berjalan normal.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                if (pendingMuteDuration !== null) {
                  void handleMute(pendingMuteDuration)
                }
                setShowMuteConfirm(false)
                setPendingMuteDuration(null)
              }}
            >
              Ya, Mute
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
