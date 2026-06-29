"use client"

import { useEffect, useState } from "react"
import { Settings } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  sendTrayWatcherConfig,
  subscribeTrayWatcherControl,
  type TrayWatcherNodeSnapshot,
} from "@/features/tray-watcher/data/realtime"

interface TrayWatcherConfigDialogProps {
  gatewayId: string
  nodeId: string
  status: NonNullable<TrayWatcherNodeSnapshot["status"]>
}

interface ConfigFormState {
  holdMinutes: string
  warn1Minutes: string
  warn2Minutes: string
  warn3Minutes: string
  warn4Minutes: string
  warn5Minutes: string
}

const MS_PER_MINUTE = 60_000

function msToMinutes(ms: number | undefined): string {
  if (!ms || ms <= 0) {
    return "0"
  }

  return String(Math.round(ms / MS_PER_MINUTE))
}

function buildFormState(status: NonNullable<TrayWatcherNodeSnapshot["status"]>): ConfigFormState {
  return {
    holdMinutes: msToMinutes(status.holdMs),
    warn1Minutes: msToMinutes(status.w1),
    warn2Minutes: msToMinutes(status.w2),
    warn3Minutes: msToMinutes(status.w3),
    warn4Minutes: msToMinutes(status.w4),
    warn5Minutes: msToMinutes(status.w5),
  }
}

function parsePositiveMinutes(value: string, label: string): number {
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`${label} harus lebih besar dari 0`)
  }

  return Math.round(parsed * MS_PER_MINUTE)
}

export function TrayWatcherConfigDialog({ gatewayId, nodeId, status }: TrayWatcherConfigDialogProps) {
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState<ConfigFormState>(() => buildFormState(status))
  const [pendingRequestedAt, setPendingRequestedAt] = useState<number | null>(null)

  useEffect(() => {
    if (!open || pendingRequestedAt === null) {
      return
    }

    const unsubscribe = subscribeTrayWatcherControl(
      gatewayId,
      nodeId,
      (control) => {
        if (!control?.lastAckedAt) {
          return
        }

        if (control.lastAckedAt >= pendingRequestedAt) {
          toast.success("Config berhasil di-apply ke node")
          setPendingRequestedAt(null)
          setSaving(false)
          setOpen(false)
        }
      },
      (error) => {
        console.error(error)
      }
    )

    const timeout = window.setTimeout(() => {
      toast.error("Node belum memberi konfirmasi config")
      setPendingRequestedAt(null)
      setSaving(false)
    }, 15_000)

    return () => {
      unsubscribe()
      window.clearTimeout(timeout)
    }
  }, [gatewayId, nodeId, open, pendingRequestedAt])

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      setForm(buildFormState(status))
    } else {
      setPendingRequestedAt(null)
      setSaving(false)
    }
    setOpen(nextOpen)
  }

  function updateField(key: keyof ConfigFormState, value: string) {
    setForm((current) => ({
      ...current,
      [key]: value,
    }))
  }

  async function handleSave() {
    let waitingForAck = false
    try {
      setSaving(true)

      const holdMs = parsePositiveMinutes(form.holdMinutes, "Hold Timer")
      const w1 = parsePositiveMinutes(form.warn1Minutes, "Warn 1")
      const w2 = parsePositiveMinutes(form.warn2Minutes, "Warn 2")
      const w3 = parsePositiveMinutes(form.warn3Minutes, "Warn 3")
      const w4 = parsePositiveMinutes(form.warn4Minutes, "Warn 4")
      const w5 = parsePositiveMinutes(form.warn5Minutes, "Warn 5")

      if (w2 <= w1 || w3 <= w2 || w4 <= w3 || w5 <= w4) {
        throw new Error("Warn 1-5 harus berurutan naik")
      }

      if (holdMs <= w5) {
        throw new Error("Hold Timer harus lebih besar dari Warn 5")
      }

      const requestedAt = await sendTrayWatcherConfig(gatewayId, nodeId, { holdMs, w1, w2, w3, w4, w5 })
      setPendingRequestedAt(requestedAt)
      waitingForAck = true
      toast.success("Config dikirim, menunggu konfirmasi node...")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menyimpan config")
      setPendingRequestedAt(null)
    } finally {
      if (!waitingForAck) {
        setSaving(false)
      }
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="h-8 rounded-full px-3">
          <Settings className="mr-1.5 h-3.5 w-3.5" />
          Edit
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Config Node {nodeId}</DialogTitle>
          <DialogDescription>
            Ubah Hold Timer dan threshold warning. Nilai dikirim lewat Firebase ke bridge lalu disimpan ke Preferences node.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-2 sm:grid-cols-2">
          <ConfigInput label="Hold Timer" value={form.holdMinutes} onChange={(value) => updateField("holdMinutes", value)} />
          <ConfigInput label="Warn 1" value={form.warn1Minutes} onChange={(value) => updateField("warn1Minutes", value)} />
          <ConfigInput label="Warn 2" value={form.warn2Minutes} onChange={(value) => updateField("warn2Minutes", value)} />
          <ConfigInput label="Warn 3" value={form.warn3Minutes} onChange={(value) => updateField("warn3Minutes", value)} />
          <ConfigInput label="Warn 4" value={form.warn4Minutes} onChange={(value) => updateField("warn4Minutes", value)} />
          <ConfigInput label="Warn 5" value={form.warn5Minutes} onChange={(value) => updateField("warn5Minutes", value)} />
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
            Batal
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? "Menunggu ACK..." : "Simpan Config"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ConfigInput({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div className="flex items-center gap-2">
        <Input type="number" min="1" step="1" value={value} onChange={(event) => onChange(event.target.value)} />
        <span className="text-sm text-muted-foreground">min</span>
      </div>
    </div>
  )
}
