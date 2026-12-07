"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"

import { subscribeLatestPowerFirmwareRelease, uploadPowerFirmwareRelease } from "@/features/power-monitoring/data/firmware-ota"
import { subscribePowerDeviceControlStatus, writePowerDeviceControl } from "@/features/power-monitoring/data/device-control"
import type { PowerDevice, PowerDeviceControlStatus, PowerFirmwareRelease } from "@/features/power-monitoring/model/types"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export function FirmwareOtaPanel({ device, isAdmin }: { device: PowerDevice | undefined; isAdmin: boolean }) {
  const [file, setFile] = useState<File | null>(null)
  const [version, setVersion] = useState("")
  const [release, setRelease] = useState<PowerFirmwareRelease | null>(null)
  const [status, setStatus] = useState<PowerDeviceControlStatus | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => subscribeLatestPowerFirmwareRelease(setRelease, (error) => console.error("Gagal membaca rilis firmware daya:", error)), [])
  useEffect(() => device ? subscribePowerDeviceControlStatus(device.deviceId, setStatus, (error) => console.error("Gagal membaca status OTA daya:", error)) : undefined, [device])

  async function upload() {
    if (!file) return toast.error("Pilih file firmware .bin.")
    setBusy(true)
    try {
      const uploaded = await uploadPowerFirmwareRelease(file, version, setProgress)
      setRelease(uploaded)
      toast.success(`Firmware ${uploaded.version} diunggah.`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal mengunggah firmware.")
    } finally {
      setBusy(false)
    }
  }

  async function requestOta() {
    if (!device || !release) return
    const control = device.control
    if (!control) return toast.error("Kirim konfigurasi runtime terlebih dahulu agar parameter kontrol tersedia.")
    const requestId = crypto.randomUUID()
    const { rebootRequestId: _rebootRequestId, ...baseControl } = control
    setBusy(true)
    try {
      await writePowerDeviceControl(device.deviceId, { ...baseControl, requestId, requestedAt: Date.now(), otaRequestId: requestId, otaVersion: release.version, otaPath: release.path })
      toast.success(`OTA ${release.version} dikirim ke ${device.deviceId}.`)
    } catch (error) {
      console.error("Gagal mengirim perintah OTA daya:", error)
      toast.error("Gagal mengirim perintah OTA.")
    } finally {
      setBusy(false)
    }
  }

  if (!device || !isAdmin) return null
  const otaCapable = device.reported?.otaReady === true
  const otaText = status?.otaState ? `${status.otaState}${typeof status.otaProgress === "number" ? ` (${status.otaProgress}%)` : ""}${status.otaError ? `: ${status.otaError}` : ""}` : "Belum ada status OTA."
  return <Card className="mt-6 border-border/60"><CardHeader><CardTitle>Cloud OTA firmware</CardTitle><CardDescription>Upload dibatasi file .bin 5 MB. Perangkat reboot hanya setelah unduhan OTA berhasil. Tidak ada klaim rollback.</CardDescription></CardHeader><CardContent className="grid gap-4"><p className="text-sm text-muted-foreground">Firmware perangkat: {device.reported?.firmwareVersion ?? device.reported?.firmware ?? "tidak diketahui"}. Kapabilitas OTA: {otaCapable ? "tersedia" : "belum dilaporkan"}.</p><div className="grid gap-2 sm:grid-cols-2"><div className="grid gap-2"><Label htmlFor="firmware-version">Versi rilis</Label><Input id="firmware-version" placeholder="1.2.3" value={version} onChange={(event) => setVersion(event.target.value)} /></div><div className="grid gap-2"><Label htmlFor="firmware-file">Firmware .bin</Label><Input id="firmware-file" type="file" accept=".bin,application/octet-stream" onChange={(event) => setFile(event.target.files?.[0] ?? null)} /></div></div><div className="flex flex-wrap gap-2"><Button type="button" onClick={upload} disabled={busy}>{progress !== null && progress < 100 ? `Upload ${Math.round(progress)}%` : "Upload firmware"}</Button><Button type="button" variant="outline" onClick={requestOta} disabled={busy || !release || !otaCapable}>Kirim OTA {release?.version ?? ""}</Button></div><p className="text-sm text-muted-foreground">Rilis aktif: {release ? `${release.version} (${Math.ceil(release.size / 1024)} KB)` : "belum ada"}. Status perangkat: {otaText}</p></CardContent></Card>
}
