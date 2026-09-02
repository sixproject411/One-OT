"use client"

import * as React from "react"
import { Html5Qrcode } from "html5-qrcode"

export function AparScanner({ onScanned, onError }: { onScanned: (text: string) => void; onError?: (msg: string) => void }) {
  const scannerRef = React.useRef<Html5Qrcode | null>(null)
  const runningRef = React.useRef(false)
  const [starting, setStarting] = React.useState(false)

  const stopCamera = React.useCallback(async () => {
    if (scannerRef.current && runningRef.current) {
      runningRef.current = false
      try {
        await scannerRef.current.stop()
        scannerRef.current.clear()
      } catch {}
    }
  }, [])

  const startCamera = React.useCallback(async () => {
    if (runningRef.current) return
    setStarting(true)
    try {
      const id = "apar-scanner"
      if (!scannerRef.current) scannerRef.current = new Html5Qrcode(id, { verbose: false })
      runningRef.current = true
      await scannerRef.current.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 250, height: 250 } },
        (decodedText) => {
          if (!runningRef.current) return
          runningRef.current = false
          scannerRef
            .current!.stop()
            .then(() => scannerRef.current!.clear())
            .then(() => onScanned(decodedText))
            .catch(() => {})
        },
        () => {}
      )
    } catch (error: unknown) {
      runningRef.current = false
      const name = (error as { name?: string })?.name
      if (name === "NotAllowedError") onError?.("Izin kamera ditolak. Aktifkan di Pengaturan > Kamera.")
      else if (name === "NotFoundError") onError?.("Perangkat tanpa kamera.")
      else if (name === "NotReadableError") onError?.("Kamera tidak dapat dibaca.")
      else onError?.("Gagal memulai kamera.")
    } finally {
      setStarting(false)
    }
  }, [onScanned, onError])

  React.useEffect(
    () => () => {
      if (runningRef.current) {
        runningRef.current = false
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
    } catch {
      onError?.("QR tidak valid pada gambar.")
    } finally {
      e.target.value = ""
    }
  }

  return (
    <div className="space-y-3">
      <div id="apar-scanner" className="mx-auto aspect-square w-full max-w-[320px] overflow-hidden rounded-lg border bg-black" />
      <div id="apar-scanner-hidden" className="hidden" />
      <div className="flex gap-2">
        <button
          type="button"
          onClick={startCamera}
          disabled={starting || runningRef.current}
          className="min-h-11 flex-1 rounded-md border bg-white px-3 text-sm"
        >
          Mulai Kamera
        </button>
        <button type="button" onClick={stopCamera} className="min-h-11 rounded-md border px-3 text-sm">
          Stop
        </button>
      </div>
      <div className="flex items-center gap-2">
        <div className="h-px flex-1 bg-border" />
        <span className="text-xs text-muted-foreground">atau</span>
        <div className="h-px flex-1 bg-border" />
      </div>
      <label className="flex min-h-11 cursor-pointer items-center justify-center rounded-md border px-3 text-sm">
        Upload gambar
        <input type="file" accept="image/*" className="hidden" onChange={onFile} />
      </label>
    </div>
  )
}
