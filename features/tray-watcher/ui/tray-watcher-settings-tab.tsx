"use client"

import { useEffect, useRef, useState } from "react"
import { MapPin, RotateCcw, Save, Settings } from "lucide-react"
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
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useRole } from "@/lib/hooks/use-role"
import {
  sendTrayWatcherReboot,
  subscribeTrayWatcherControl,
  updateTrayWatcherInfo,
  type TrayWatcherDeviceInfo,
  type TrayWatcherNodeSnapshot,
} from "@/features/tray-watcher/data/realtime"
import { TrayWatcherConfigDialog } from "@/features/tray-watcher/ui/tray-watcher-config-dialog"
import { formatConfigMs } from "@/features/tray-watcher/ui/tray-watcher-dashboard-utils"

interface TrayWatcherSettingsTabProps {
  node: TrayWatcherNodeSnapshot
  nodeId: string
}

export function TrayWatcherSettingsTab({ node, nodeId }: TrayWatcherSettingsTabProps) {
  const [location, setLocation] = useState(node.info?.location ?? "")
  const [saving, setSaving] = useState(false)
  const [rebooting, setRebooting] = useState(false)
  const [showRebootConfirm, setShowRebootConfirm] = useState(false)
  const [pendingRebootRequestedAt, setPendingRebootRequestedAt] = useState<number | null>(null)
  const { isAdmin } = useRole()
  const status = node.status
  const rebootBootCountRef = useRef<number | null>(null)
  const rebootAckedRef = useRef(false)
  const rebootDoneRef = useRef(false)

  async function handleSave() {
    setSaving(true)
    try {
      const info: TrayWatcherDeviceInfo = { location }
      await updateTrayWatcherInfo(nodeId, info)
      toast.success("Device info saved")
    } catch (err) {
      toast.error("Failed to save device info")
      console.error(err)
    } finally {
      setSaving(false)
    }
  }

  async function handleReboot() {
    let waitingForReboot = false
    setRebooting(true)
    try {
      rebootBootCountRef.current = status?.b ?? null
      rebootAckedRef.current = false
      rebootDoneRef.current = false
      const requestedAt = await sendTrayWatcherReboot(nodeId)
      setPendingRebootRequestedAt(requestedAt)
      waitingForReboot = true
      toast.success("Reset command sent, menunggu ACK node...")
      setShowRebootConfirm(false)
    } catch (err) {
      toast.error("Failed to send reset command")
      console.error(err)
      setPendingRebootRequestedAt(null)
      rebootBootCountRef.current = null
    } finally {
      if (!waitingForReboot) {
        setRebooting(false)
      }
    }
  }

  useEffect(() => {
    if (pendingRebootRequestedAt === null) {
      return
    }

    const unsubscribe = subscribeTrayWatcherControl(
      nodeId,
      (control) => {
        if (!control?.lastAckedAt || rebootAckedRef.current) {
          return
        }

        if (control.lastAckedAt >= pendingRebootRequestedAt) {
          rebootAckedRef.current = true
          toast.success("Node mengonfirmasi reset, menunggu reboot selesai...")
        }
      },
      (error) => {
        console.error(error)
      }
    )

    const timeout = window.setTimeout(() => {
      if (!rebootDoneRef.current) {
        toast.error("Node belum memberi konfirmasi reset")
      }
      setPendingRebootRequestedAt(null)
      setRebooting(false)
    }, 30_000)

    return () => {
      unsubscribe()
      window.clearTimeout(timeout)
    }
  }, [nodeId, pendingRebootRequestedAt])

  useEffect(() => {
    if (pendingRebootRequestedAt === null || rebootDoneRef.current || !status) {
      return
    }

    const previousBootCount = rebootBootCountRef.current
    if (previousBootCount !== null && status.b > previousBootCount) {
      rebootDoneRef.current = true
      toast.success("ESP32 berhasil reboot dan kembali online")
      setPendingRebootRequestedAt(null)
      setRebooting(false)
    }
  }, [pendingRebootRequestedAt, status])

  return (
    <div className="space-y-6">
      <Card className="border-border/60">
        <CardContent className="space-y-5 p-5 sm:p-6">
          <div className="flex items-center gap-2 text-foreground">
            <MapPin className="h-4 w-4 text-primary" />
            <p className="font-medium">Device Location</p>
          </div>

          <div className="grid max-w-sm gap-2.5">
            <Label htmlFor="location" className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
              Location
            </Label>
            <Input
              id="location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Line A - Rack 3"
              disabled={!isAdmin}
              className="h-10"
            />
            <p className="text-xs text-muted-foreground">
              Nama atau posisi tempat device ini dipasang.
            </p>
          </div>

          <Button
            onClick={handleSave}
            disabled={saving || !isAdmin}
            className="h-10"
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

      {status?.holdMs !== undefined && (
        <Card className="border-border/60">
          <CardContent className="space-y-5 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-foreground">
                <Settings className="h-4 w-4 text-primary" />
                <p className="font-medium">Config</p>
              </div>
              {isAdmin && <TrayWatcherConfigDialog nodeId={nodeId} status={status} />}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {[
                { label: "Hold Timer", value: formatConfigMs(status.holdMs) },
                { label: "Warn 1", value: formatConfigMs(status.w1 ?? 0) },
                { label: "Warn 2", value: formatConfigMs(status.w2 ?? 0) },
                { label: "Warn 3", value: formatConfigMs(status.w3 ?? 0) },
                { label: "Warn 4", value: formatConfigMs(status.w4 ?? 0) },
                { label: "Warn 5", value: formatConfigMs(status.w5 ?? 0) },
              ].map((item) => (
                <div key={item.label} className="rounded-2xl bg-muted/30 p-3 sm:p-4">
                  <p className="text-[11px] uppercase tracking-[0.22em] text-muted-foreground">{item.label}</p>
                  <p className="mt-1.5 text-base font-semibold text-foreground">{item.value}</p>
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
        <CardContent className="space-y-5 p-5 sm:p-6">
          <div className="flex items-center gap-2 text-foreground">
            <RotateCcw className="h-4 w-4 text-primary" />
            <p className="font-medium">Device Control</p>
          </div>

          <div className="space-y-2 text-sm text-muted-foreground">
            <p>Reset akan me-restart ESP32 node tray-watcher dari jarak jauh.</p>
            <p>Gunakan hanya saat node perlu reboot untuk recovery koneksi atau sensor.</p>
          </div>

          <AlertDialog open={showRebootConfirm} onOpenChange={setShowRebootConfirm}>
            <AlertDialogTrigger asChild>
                <Button
                  variant="destructive"
                  className="h-10"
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
    </div>
  )
}
