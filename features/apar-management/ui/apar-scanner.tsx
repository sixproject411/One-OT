"use client"

import * as React from "react"
import { Html5Qrcode } from "html5-qrcode"
import { Loader2 } from "lucide-react"

export function getErrName(err: unknown): string {
  if (typeof err === "string") {
    const m = err.match(
      /(NotAllowedError|PermissionDeniedError|PermissionDismissedError|NotFoundError|DevicesNotFoundError|NotReadableError|TrackStartError|OverconstrainedError|ConstraintNotSatisfiedError|SecurityError|AbortError|NotSupportedError|TypeError)/
    )
    if (m)
      return m[1]
        .replace("DevicesNotFoundError", "NotFoundError")
        .replace("PermissionDeniedError", "NotAllowedError")
        .replace("TrackStartError", "NotReadableError")
        .replace("ConstraintNotSatisfiedError", "OverconstrainedError")
    return "UnknownError"
  }
  return ((err as unknown as { name?: string })?.name as string) ?? "UnknownError"
}
export function getErrMessage(err: unknown): string {
  if (typeof err === "string") return err
  return ((err as unknown as { message?: string })?.message as string) ?? String(err)
}
export function getScannerErrorMessage(err: unknown): string {
  const nameRaw = getErrName(err)
  const msg = getErrMessage(err)
  const name = nameRaw.replace("PermissionsPolicyError", "NotAllowedError")
  const n = name
  if (typeof window !== "undefined" && !(window as unknown as { isSecureContext?: boolean }).isSecureContext)
    return `Kamera butuh HTTPS atau localhost. Buka via https:// \u00b7 SecurityError`
  if (
    typeof window !== "undefined" &&
    typeof navigator !== "undefined" &&
    !(navigator as unknown as { mediaDevices?: { getUserMedia?: unknown } }).mediaDevices?.getUserMedia
  )
    return `Perangkat/browser tidak mendukung kamera. \u00b7 NotSupportedError`
  if (n === "NotAllowedError" || n === "PermissionDeniedError" || n === "PermissionDismissedError")
    return `Izin kamera ditolak atau diblokir. Aktifkan di Pengaturan > Privasi > Kamera. \u00b7 NotAllowedError`
  if (n === "NotFoundError" || n === "DevicesNotFoundError")
    return `Tidak ada kamera ditemukan. Gunakan Upload gambar. \u00b7 NotFoundError`
  if (n === "NotReadableError" || n === "TrackStartError")
    return `Kamera sedang dipakai aplikasi lain. Tutup aplikasi kamera lain. \u00b7 NotReadableError`
  if (n === "OverconstrainedError" || n === "ConstraintNotSatisfiedError") {
    const constraint = (err as unknown as { constraint?: string })?.constraint ?? "facingMode"
    return `Kamera belakang tidak cocok (${constraint}). Mencoba kamera lain... \u00b7 OverconstrainedError`
  }
  if (n === "SecurityError") return `Kamera butuh HTTPS atau localhost. Buka via https:// \u00b7 SecurityError`
  if (n === "AbortError") return `Kamera dibatalkan. Coba lagi. \u00b7 AbortError`
  if (n === "NotSupportedError") return `Browser tidak mendukung kamera. \u00b7 NotSupportedError`
  if (n === "TypeError") return `Browser tidak mendukung kamera. \u00b7 TypeError`
  return `Gagal memulai kamera \u00b7 ${n}: ${msg}`
}

export async function getCameraPermissionState(): Promise<'granted'|'denied'|'prompt'|'unsupported'> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const nav = (globalThis as any).navigator
    if (!nav?.permissions?.query) return "unsupported"
    const r = await nav.permissions.query({ name: "camera" as PermissionName })
    const s = r.state as string
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if (s === "granted" || s === "denied" || s === "prompt") return s as any
    return "prompt"
  } catch { return "unsupported" }
}

export async function retryCameraStart(startCamera: (() => Promise<void>) | null): Promise<boolean> {
  if (!startCamera) return false
  await startCamera()
  return true
}

export function getScannerControlState(starting: boolean, running: boolean) {
  return {
    canStart: !starting && !running,
    canStop: !starting && running,
    canUpload: !starting,
  }
}

export function AparScanner({
  onScanned,
  onError,
  onMountStop,
  onMountStart,
}: {
  onScanned: (text: string) => void
  onError?: (msg: string) => void
  onMountStop?: (fn: () => Promise<void>) => void
  onMountStart?: (fn: () => Promise<void>) => void
}) {
  const scannerRef = React.useRef<Html5Qrcode | null>(null)
  const runningRef = React.useRef(false)
  const cancelledRef = React.useRef(false)
  const [starting, setStarting] = React.useState(false)
  const [running, setRunning] = React.useState(false)

  const stopCamera = React.useCallback(async () => {
    cancelledRef.current = true
    if (scannerRef.current && runningRef.current) {
      runningRef.current = false
      setRunning(false)
      try {
        await scannerRef.current.stop()
        scannerRef.current.clear()
      } catch {}
    }
  }, [])

  React.useEffect(() => {
    onMountStop?.(stopCamera)
  }, [onMountStop, stopCamera])

  const startCamera = React.useCallback(async () => {
    if (runningRef.current) return
    cancelledRef.current = false
    setStarting(true)
    let scanner: Html5Qrcode | null = null
    try {
      if (typeof window !== "undefined" && !(window as unknown as { isSecureContext?: boolean }).isSecureContext) {
        onError?.(getScannerErrorMessage(Object.assign(new Error("secure"), { name: "SecurityError" })))
        console.error("[APAR scanner] insecure context")
        return
      }
      if (
        typeof navigator !== "undefined" &&
        !(navigator as unknown as { mediaDevices?: { getUserMedia?: unknown } }).mediaDevices?.getUserMedia
      ) {
        onError?.(getScannerErrorMessage(Object.assign(new Error("unsupported"), { name: "NotSupportedError" })))
        console.error("[APAR scanner] no mediaDevices")
        return
      }
      if (!scannerRef.current) scannerRef.current = new Html5Qrcode("apar-scanner", { verbose: false })
      scanner = scannerRef.current
      runningRef.current = true
      await scanner.start(
        { facingMode: "environment" } as unknown as { facingMode: string },
        { fps: 10, qrbox: { width: 250, height: 250 } },
        (decodedText) => {
          if (!runningRef.current) return
          runningRef.current = false
          setRunning(false)
          scannerRef
            .current!.stop()
            .then(() => scannerRef.current!.clear())
            .then(() => onScanned(decodedText))
            .catch(() => {})
        },
        () => {}
      )
      if (cancelledRef.current) {
        runningRef.current = false
        try {
          await scanner.stop()
          scanner.clear()
        } catch {}
        return
      }
      setRunning(true)
    } catch (error: unknown) {
      runningRef.current = false
      setRunning(false)
      console.error("[APAR scanner] start failed", error)
      const name = getErrName(error)
      if (
        (name === "OverconstrainedError" ||
          name === "ConstraintNotSatisfiedError" ||
          name === "NotFoundError" ||
          name === "DevicesNotFoundError") &&
        !(error as unknown as { __retried?: boolean }).__retried
      ) {
        try {
          const cameras = await Html5Qrcode.getCameras()
          if (cameras.length && scanner) {
            const lastId = cameras[cameras.length - 1].id
            ;(error as unknown as { __retried?: boolean }).__retried = true
            runningRef.current = true
            await scanner.start(
              { deviceId: { exact: lastId } } as unknown as { facingMode: string },
              { fps: 10, qrbox: { width: 250, height: 250 } },
              (decodedText) => {
                if (!runningRef.current) return
                runningRef.current = false
                setRunning(false)
                scannerRef
                  .current!.stop()
                  .then(() => scannerRef.current!.clear())
                  .then(() => onScanned(decodedText))
                  .catch(() => {})
              },
              () => {}
            )
            if (cancelledRef.current) {
              runningRef.current = false
              try {
                await scanner.stop()
                scanner.clear()
              } catch {}
              return
            }
            setRunning(true)
            return
          }
        } catch {}
      }
      onError?.(getScannerErrorMessage(error))
    } finally {
      setStarting(false)
    }
  }, [onScanned, onError])

  React.useEffect(() => {
    onMountStart?.(startCamera)
  }, [onMountStart, startCamera])

  React.useEffect(
    () => () => {
      cancelledRef.current = true
      if (runningRef.current) {
        runningRef.current = false
        setRunning(false)
        scannerRef.current?.stop().then(() => scannerRef.current?.clear()).catch(() => {})
      }
    },
    []
  )

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const id2 = "apar-scanner-hidden"
      if (!document.getElementById(id2)) return
      const html5 = new Html5Qrcode(id2, { verbose: false })
      const text = await html5.scanFile(file, true)
      onScanned(text)
      html5.clear()
    } catch (err: unknown) {
      console.error("[APAR scanner] scanFile failed", err)
      const m = getScannerErrorMessage(err)
      if (m.includes("Gagal memulai kamera")) onError?.(`QR tidak valid pada gambar \u00b7 ${getErrName(err)}: ${getErrMessage(err)}`)
      else onError?.(`QR tidak valid pada gambar \u00b7 ${getErrName(err)}`)
    } finally {
      e.target.value = ""
    }
  }

  const controls = getScannerControlState(starting, running)

  return (
    <div className="space-y-3">
      <div className="relative mx-auto aspect-square w-full max-w-[320px] overflow-hidden rounded-lg border bg-black">
        <div id="apar-scanner" className="size-full" />
        {starting ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/65 text-center text-white" role="status">
            <Loader2 className="size-8 animate-spin" />
            <p className="text-sm font-medium">Menyalakan kamera...</p>
          </div>
        ) : null}
      </div>
      <div id="apar-scanner-hidden" className="hidden" />
      <div className="flex gap-2">
        <button
          type="button"
          onClick={startCamera}
          disabled={!controls.canStart}
          className="min-h-11 flex-1 rounded-md border bg-white px-3 text-sm"
        >
          {starting ? <><Loader2 className="mr-2 inline size-4 animate-spin" />Menyalakan kamera...</> : "Mulai Kamera"}
        </button>
        <button type="button" onClick={stopCamera} disabled={!controls.canStop} className="min-h-11 rounded-md border px-3 text-sm disabled:cursor-not-allowed disabled:opacity-50">
          Stop
        </button>
      </div>
      <div className="flex items-center gap-2">
        <div className="h-px flex-1 bg-border" />
        <span className="text-xs text-muted-foreground">atau</span>
        <div className="h-px flex-1 bg-border" />
      </div>
      <label className="flex min-h-11 cursor-pointer items-center justify-center rounded-md border px-3 text-sm has-disabled:cursor-not-allowed has-disabled:opacity-50">
        Upload gambar
        <input type="file" accept="image/*" className="hidden" disabled={!controls.canUpload} onChange={onFile} />
      </label>
    </div>
  )
}
