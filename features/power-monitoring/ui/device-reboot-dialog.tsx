"use client"

import { useEffect, useState } from "react"
import { RotateCcw } from "lucide-react"
import { toast } from "sonner"

import { requestPowerDeviceReboot, subscribePowerDeviceControlStatus } from "@/features/power-monitoring/data/device-control"
import { getControlStatusForRequest } from "@/features/power-monitoring/lib/control-status"
import type { PowerDevice, PowerDeviceControlStatus } from "@/features/power-monitoring/model/types"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

type DeviceRebootDialogProps = {
  device: PowerDevice | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function DeviceRebootDialog({ device, open, onOpenChange }: DeviceRebootDialogProps) {
  const [status, setStatus] = useState<PowerDeviceControlStatus | null>(null)
  const [submittedRequestId, setSubmittedRequestId] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!open || !device) {
      setStatus(null)
      setSubmittedRequestId(null)
      return
    }
    return subscribePowerDeviceControlStatus(device.deviceId, setStatus, (error) => {
      console.error("Gagal membaca status reboot perangkat daya:", error)
    })
  }, [device, open])

  async function handleReboot() {
    if (!device || submitting) return
    setSubmitting(true)
    setStatus(null)
    try {
      const requestId = await requestPowerDeviceReboot(device)
      setSubmittedRequestId(requestId)
      toast.success(`Perintah reboot dikirim ke ${device.deviceId}.`)
    } catch (error) {
      console.error("Gagal mengirim perintah reboot perangkat daya:", error)
      toast.error("Gagal mengirim perintah reboot.")
    } finally {
      setSubmitting(false)
    }
  }

  const submittedStatus = getControlStatusForRequest(status, submittedRequestId)
  const label = device?.config?.displayName ?? device?.deviceId ?? ""

  let statusText = "ESP32 akan melakukan restart jarak jauh dalam beberapa detik setelah menerima perintah (memerlukan firmware v1.0.3+)."
  let statusClass = "rounded-md bg-muted p-3 text-sm text-muted-foreground"

  if (submittedStatus?.state === "rebooting") {
    statusText = `Perintah diterima (${new Intl.DateTimeFormat("id-ID", { timeStyle: "medium" }).format(submittedStatus.appliedAt)}). ESP32 sedang reboot (~10–20 detik).`
    statusClass = "rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-400"
  } else if (submittedStatus?.state === "error") {
    statusText = submittedStatus.error || "Perangkat menolak perintah reboot."
    statusClass = "rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
  } else if (submittedRequestId) {
    statusText = `Perintah dikirim (ID ${submittedRequestId.slice(0, 8)}…). Menunggu konfirmasi dari ESP32.`
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reboot perangkat {label}?</DialogTitle>
          <DialogDescription>
            <span className="font-mono">{device?.deviceId ?? ""}</span> akan restart secara jarak jauh tanpa mengubah konfigurasi WiFi atau Modbus.
          </DialogDescription>
        </DialogHeader>
        <p className={statusClass} role="status">{statusText}</p>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" className="min-h-11" onClick={() => onOpenChange(false)} disabled={submitting}>
            Tutup
          </Button>
          <Button
            type="button"
            variant="destructive"
            className="min-h-11"
            onClick={handleReboot}
            disabled={submitting || submittedStatus?.state === "rebooting"}
            aria-busy={submitting}
          >
            <RotateCcw className="h-4 w-4" />
            {submitting ? "Mengirim…" : submittedStatus?.state === "rebooting" ? "Sedang reboot…" : "Reboot sekarang"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
