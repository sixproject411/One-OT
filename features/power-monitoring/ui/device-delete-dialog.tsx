"use client"

import { useState } from "react"
import { toast } from "sonner"

import { deletePowerDevice } from "@/features/power-monitoring/data/devices-firestore"
import type { PowerDevice } from "@/features/power-monitoring/model/types"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

type DeviceDeleteDialogProps = {
  device: PowerDevice | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onDeleted: () => void
}

export function DeviceDeleteDialog({ device, open, onOpenChange, onDeleted }: DeviceDeleteDialogProps) {
  const [confirmation, setConfirmation] = useState("")
  const [deleting, setDeleting] = useState(false)
  const matched = device !== null && confirmation.trim() === device.deviceId

  function close(nextOpen: boolean) {
    if (!nextOpen) setConfirmation("")
    onOpenChange(nextOpen)
  }

  async function handleDelete() {
    if (!device || !matched || deleting) return
    setDeleting(true)
    try {
      await deletePowerDevice(device.deviceId)
      toast.success(`Perangkat ${device.deviceId} dihapus`)
      close(false)
      onDeleted()
    } catch (error) {
      console.error("Gagal menghapus perangkat daya:", error)
      toast.error("Gagal menghapus perangkat")
    } finally {
      setDeleting(false)
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={close}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus perangkat {device?.deviceId ?? ""}?</AlertDialogTitle>
          <AlertDialogDescription>
            Konfigurasi Firestore dan node RTDB perangkat ini akan dihapus permanen dan tidak dapat
            dikembalikan. Perangkat yang masih mengirim telemetry akan muncul lagi sebagai Unconfigured.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-2">
          <Label htmlFor="delete-device-confirmation">
            Ketik <span className="font-mono font-semibold select-all">{device?.deviceId ?? ""}</span> untuk konfirmasi
          </Label>
          <Input
            id="delete-device-confirmation"
            autoComplete="off"
            spellCheck={false}
            placeholder={device?.deviceId ?? ""}
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            className="min-h-11 font-mono"
            disabled={deleting}
          />
          {!matched && confirmation.length > 0 ? (
            <p className="text-sm text-destructive" role="status">ID perangkat belum cocok.</p>
          ) : null}
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel className="min-h-11" disabled={deleting}>Batal</AlertDialogCancel>
          <AlertDialogAction
            className="min-h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90"
            disabled={!matched || deleting}
            onClick={(event) => {
              event.preventDefault()
              void handleDelete()
            }}
          >
            {deleting ? "Menghapus…" : "Ya, hapus perangkat"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
