"use client"

import * as React from "react"
import dynamic from "next/dynamic"

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { parseScannedAparId } from "@/features/apar-management/lib/parse-scanned"

const AparScanner = dynamic(() => import("./apar-scanner").then((m) => m.AparScanner), { ssr: false })

export function AparScannerDialog({
  open,
  onOpenChange,
  onScanned,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  onScanned: (aparId: string) => void
}) {
  const [error, setError] = React.useState<string | null>(null)
  const scannerStopRef = React.useRef<(() => Promise<void>) | null>(null)
  React.useEffect(() => {
    if (open) setError(null)
  }, [open])
  React.useEffect(() => {
    if (!open) scannerStopRef.current?.()
  }, [open])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg overflow-hidden p-6 max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Scan QR APAR</DialogTitle>
          <DialogDescription className="sr-only">Kamera atau upload gambar QR APAR-001</DialogDescription>
        </DialogHeader>
        {error ? <p className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error}</p> : null}
        {/* container always mounted, dialog controls visibility via open prop; AparScanner internally hidden when not running */}
        <div className={open ? "block" : "hidden"}>
          <AparScanner
            onScanned={(t) => {
              const id = parseScannedAparId(t)
              if (id) {
                setError(null)
                onScanned(id)
              } else setError("QR tidak valid.")
            }}
            onError={setError}
            onMountStop={(fn) => {
              scannerStopRef.current = fn
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}
