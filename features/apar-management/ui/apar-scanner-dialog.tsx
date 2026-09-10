"use client"

import * as React from "react"
import dynamic from "next/dynamic"
import { Camera, Lock } from "lucide-react"

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { parseScannedSerialNumber } from "@/features/apar-management/lib/parse-scanned"
import { getCameraPermissionState, retryCameraStart } from "./apar-scanner"

const AparScanner = dynamic(() => import("./apar-scanner").then((m) => m.AparScanner), { ssr: false })

export function AparScannerDialog({
  open,
  onOpenChange,
  onScanned,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  onScanned: (serialNumber: string) => void
}) {
  const [error, setError] = React.useState<string | null>(null)
  const [perm, setPerm] = React.useState<'granted' | 'denied' | 'prompt' | 'unsupported'>('prompt')
  const [showDenied, setShowDenied] = React.useState(false)
  const scannerStopRef = React.useRef<(() => Promise<void>) | null>(null)
  const scannerStartRef = React.useRef<(() => Promise<void>) | null>(null)
  React.useEffect(() => {
    if (open) getCameraPermissionState().then(setPerm).catch(() => setPerm('prompt'))
  }, [open])
  React.useEffect(() => {
    if (open) {
      setError(null)
      setShowDenied(false)
    }
  }, [open])
  React.useEffect(() => {
    if (!open) scannerStopRef.current?.()
  }, [open])
  React.useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let r: any
    ;(async () => {
      try {
        r = await (navigator as unknown as { permissions?: { query: (opts: { name: string }) => Promise<{ state: string; onchange: ((() => void) | null) }> } })?.permissions?.query({ name: 'camera' })
        if (r) r.onchange = () => setPerm(r.state as 'granted' | 'denied' | 'prompt')
      } catch {}
    })()
    return () => {
      if (r) r.onchange = null
    }
  }, [])

  const handleError = React.useCallback((msg: string) => {
    setError(msg)
    if (msg.includes("diblokir")) setShowDenied(true)
  }, [])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg overflow-hidden p-6 max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Scan QR APAR</DialogTitle>
          <DialogDescription className="sr-only">Kamera atau upload gambar QR WFPDN-CO-001</DialogDescription>
        </DialogHeader>
        {perm !== 'granted' && !showDenied ? (
          <Card className="p-3 bg-amber-500/5 border-amber-200 flex gap-3">
            <Camera className="h-5 w-5 text-amber-700 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm font-medium">Izinkan akses kamera untuk scan QR APAR?</p>
              <p className="text-xs text-muted-foreground">Aplikasi hanya pakai kamera saat scan.</p>
            </div>
          </Card>
        ) : null}
        {showDenied || perm === 'denied' ? (
          <Card className="p-3 border-destructive/30 bg-destructive/5">
            <p className="text-sm font-medium flex gap-2"><Lock className="h-4 w-4" /> Izin kamera diblokir</p>
            <ol className="text-xs list-decimal pl-5 mt-1">
              <li>Klik ikon gembok di kiri URL</li>
              <li>Setelan situs</li>
              <li>Kamera → Izinkan</li>
              <li>Muat ulang halaman</li>
            </ol>
            <Button
              className="mt-2 min-h-11 w-full"
              variant="outline"
              onClick={async () => {
                setError(null)
                setShowDenied(false)
                // Only getUserMedia (inside startCamera) can request camera access.
                const started = await retryCameraStart(scannerStartRef.current)
                if (!started) setError("Pemindai belum siap. Coba lagi beberapa saat.")
              }}
            >
              Coba lagi
            </Button>
          </Card>
        ) : null}
        {error ? <p className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error}</p> : null}
        {/* container always mounted, dialog controls visibility via open prop; AparScanner internally hidden when not running */}
        <div className={open ? "block" : "hidden"}>
          <AparScanner
            onScanned={(t) => {
              const serialNumber = parseScannedSerialNumber(t)
              if (serialNumber) {
                setError(null)
                onScanned(serialNumber)
              } else setError("QR tidak valid.")
            }}
            onError={handleError}
            onMountStart={(fn) => {
              scannerStartRef.current = fn
            }}
            onMountStop={(fn) => {
              scannerStopRef.current = fn
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}
