"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"

import { subscribePowerDeviceControlStatus, writePowerDeviceControl } from "@/features/power-monitoring/data/device-control"
import { getControlStatusForRequest } from "@/features/power-monitoring/lib/control-status"
import type { PowerDevice, PowerDeviceControl, PowerDeviceControlStatus, PowerMeterProfile, PowerSerialConfig } from "@/features/power-monitoring/model/types"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

type RuntimeValues = Omit<PowerDeviceControl, "requestId" | "requestedAt" | "otaRequestId" | "otaVersion" | "otaPath" | "rebootRequestId">

const defaultValues: RuntimeValues = { meterProfile: "PM5500", modbusSlaveId: 1, baudRate: 19200, serialConfig: "8E1", pollIntervalMs: 10000 }

function getDefaults(device: PowerDevice | null): RuntimeValues {
  const control = device?.control
  if (control) {
    const { requestId: _requestId, requestedAt: _requestedAt, otaRequestId: _otaRequestId, otaVersion: _otaVersion, otaPath: _otaPath, rebootRequestId: _rebootRequestId, ...values } = control
    return values
  }
  return { ...defaultValues, meterProfile: device?.config?.meterModel === "PM5330" ? "PM5330" : "PM5500" }
}

export function DeviceRuntimeConfigDialog({ device, open, onOpenChange }: { device: PowerDevice | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  const [values, setValues] = useState<RuntimeValues>(defaultValues)
  const [status, setStatus] = useState<PowerDeviceControlStatus | null>(null)
  const [submittedRequestId, setSubmittedRequestId] = useState<string | null>(null)
  const [initializedDeviceId, setInitializedDeviceId] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!open) {
      setInitializedDeviceId(null)
      return
    }
    if (!device) return
    if (initializedDeviceId !== device.deviceId) {
      setValues(getDefaults(device))
      setStatus(null)
      setSubmittedRequestId(null)
      setInitializedDeviceId(device.deviceId)
    }
    return subscribePowerDeviceControlStatus(device.deviceId, setStatus, (error) => console.error("Gagal membaca status kontrol daya:", error))
  }, [device, initializedDeviceId, open])

  async function submit() {
    if (!device) return
    const control: PowerDeviceControl = { ...values, requestId: crypto.randomUUID(), requestedAt: Date.now() }
    setSubmittedRequestId(control.requestId)
    setStatus(null)
    setSubmitting(true)
    try {
      await writePowerDeviceControl(device.deviceId, control)
      toast.success(`Konfigurasi runtime dikirim. ID: ${control.requestId}`)
    } catch (error) {
      console.error("Gagal mengirim konfigurasi runtime daya:", error)
      toast.error(`Gagal mengirim konfigurasi runtime. ID: ${control.requestId}`)
    } finally {
      setSubmitting(false)
    }
  }

  const submittedStatus = getControlStatusForRequest(status, submittedRequestId)
  const statusText = submittedStatus?.state === "applied"
    ? `ID ${submittedStatus.requestId}: diterapkan ${new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "medium" }).format(submittedStatus.appliedAt)}`
    : submittedStatus?.state === "error" ? `ID ${submittedStatus.requestId}: ${submittedStatus.error || "Perangkat menolak konfigurasi."}` : submittedRequestId ? `Menunggu status perangkat untuk ID ${submittedRequestId}.` : "Kirim konfigurasi untuk melihat status perangkat."

  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="sm:max-w-lg"><DialogHeader><DialogTitle>Konfigurasi runtime meter</DialogTitle><DialogDescription>{device?.deviceId}. Perubahan komunikasi Modbus diterapkan setelah reboot perangkat.</DialogDescription></DialogHeader><div className="grid gap-4"><div className="grid gap-2"><Label>Profil meter</Label><Select value={values.meterProfile} onValueChange={(meterProfile) => setValues((current) => ({ ...current, meterProfile: meterProfile as PowerMeterProfile }))}><SelectTrigger className="min-h-11"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="PM5330">PM5330</SelectItem><SelectItem value="PM5500">PM5500</SelectItem></SelectContent></Select></div><div className="grid gap-2"><Label htmlFor="modbus-slave-id">Modbus slave ID</Label><Input id="modbus-slave-id" type="number" min={1} max={247} value={values.modbusSlaveId} onChange={(event) => setValues((current) => ({ ...current, modbusSlaveId: Number(event.target.value) }))} /></div><div className="grid gap-2"><Label>Baud rate</Label><Select value={String(values.baudRate)} onValueChange={(baudRate) => setValues((current) => ({ ...current, baudRate: Number(baudRate) as RuntimeValues["baudRate"] }))}><SelectTrigger className="min-h-11"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="9600">9600</SelectItem><SelectItem value="19200">19200</SelectItem><SelectItem value="38400">38400</SelectItem></SelectContent></Select></div><div className="grid gap-2"><Label>Serial config</Label><Select value={values.serialConfig} onValueChange={(serialConfig) => setValues((current) => ({ ...current, serialConfig: serialConfig as PowerSerialConfig }))}><SelectTrigger className="min-h-11"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="8N1">8N1</SelectItem><SelectItem value="8E1">8E1</SelectItem></SelectContent></Select></div><div className="grid gap-2"><Label htmlFor="poll-interval">Interval polling (ms)</Label><Input id="poll-interval" type="number" min={5000} max={60000} step={1000} value={values.pollIntervalMs} onChange={(event) => setValues((current) => ({ ...current, pollIntervalMs: Number(event.target.value) }))} /></div><p className={status?.state === "error" ? "rounded-md bg-destructive/10 p-3 text-sm text-destructive" : "rounded-md bg-muted p-3 text-sm text-muted-foreground"}>{statusText}</p></div><DialogFooter><Button type="button" onClick={submit} disabled={submitting} aria-busy={submitting}>{submitting ? "Mengirim..." : "Terapkan dan reboot"}</Button></DialogFooter></DialogContent></Dialog>
}
