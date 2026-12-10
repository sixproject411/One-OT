"use client"

import * as React from "react"
import { Download, Printer, Settings2 } from "lucide-react"
import { QRCodeCanvas, QRCodeSVG } from "qrcode.react"
import { toast } from "sonner"

import { buildAparQrUrl, buildQrPrintHtml, downloadQrSvg } from "@/features/apar-management/data/qr"
import { DEFAULT_QR_PRINT_SETTINGS } from "@/features/apar-management/model/qr-print-settings"
import { QrPrintSettingsDialog } from "@/features/apar-management/ui/qr-print-settings-dialog"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useLocalStorage } from "@/hooks/use-local-storage"

type QrLabelDialogProps = {
  serialNumber: string
  locationId?: string
  location?: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function QrLabelDialog({ serialNumber, locationId, location, open, onOpenChange }: QrLabelDialogProps) {
  const svgRef = React.useRef<SVGSVGElement>(null)
  const pngCanvasRef = React.useRef<HTMLCanvasElement>(null)
  const [origin, setOrigin] = React.useState("")
  const [settingsOpen, setSettingsOpen] = React.useState(false)
  const [pngDownloading, setPngDownloading] = React.useState(false)
  const [printSettings, setPrintSettings] = useLocalStorage("apar-qr-print-settings-v2", DEFAULT_QR_PRINT_SETTINGS)

  React.useEffect(() => {
    setOrigin(window.location.origin)
  }, [])

  const qrValue = React.useMemo(() => {
    if (!origin) return ""
    return buildAparQrUrl(serialNumber, origin)
  }, [serialNumber, origin])

  function handleDownload() {
    const svg = svgRef.current
    if (!svg) return
    downloadQrSvg(svg, serialNumber)
    toast.success("QR SVG diunduh")
  }

  async function handleDownloadPng() {
    const canvas = pngCanvasRef.current
    if (!canvas) return

    setPngDownloading(true)
    try {
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((png) => {
          if (png) resolve(png)
          else reject(new Error("PNG tidak dapat dibuat"))
        }, "image/png")
      })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement("a")
      anchor.href = url
      anchor.download = `${serialNumber}-qr.png`
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
      toast.success("QR PNG diunduh")
    } catch (error) {
      console.error("APAR QR PNG download error:", error)
      toast.error("PNG tidak dapat diunduh. Coba lagi.")
    } finally {
      setPngDownloading(false)
    }
  }

  function handlePrintSingle() {
    if (!origin) return
    const html = buildQrPrintHtml([{ serialNumber, locationId, location }], origin, printSettings)
    const win = window.open("", "_blank")
    if (!win) {
      toast.error("Popup diblokir. Izinkan popup untuk cetak label.")
      return
    }
    win.document.open()
    win.document.write(html)
    win.document.close()
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[calc(100vw-1rem)] sm:max-w-md">
        <DialogHeader>
          <DialogTitle>QR {locationId || serialNumber}</DialogTitle>
          <DialogDescription>{location || "Label siap cetak untuk identifikasi APAR."}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col items-center gap-4 py-2">
          <div className="w-full max-w-[252px] rounded-lg border bg-white p-4">
            {qrValue ? (
              <QRCodeSVG
                ref={svgRef}
                value={qrValue}
                level="Q"
                marginSize={4}
                bgColor="#FFFFFF"
                fgColor="#000000"
                title={`QR ${serialNumber}`}
                size={220}
                className="h-auto w-full max-w-[220px]"
              />
            ) : (
              <div className="aspect-square w-full max-w-[220px] animate-pulse bg-muted motion-reduce:animate-none" />
            )}
          </div>
          {qrValue ? <QRCodeCanvas ref={pngCanvasRef} value={qrValue} level="Q" marginSize={4} bgColor="#FFFFFF" fgColor="#000000" size={2048} className="hidden" aria-hidden /> : null}
          <div className="text-center">
            <p className="font-mono text-lg font-bold">{locationId || serialNumber}</p>
            {location ? <p className="mt-0.5 text-sm font-medium">{location}</p> : null}
            <p className="mt-1 text-xs text-muted-foreground">Scan untuk inspeksi / cara pakai APAR</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button className="min-h-11 w-full" variant="outline" onClick={() => setSettingsOpen(true)}>
            <Settings2 className="h-4 w-4" />Pengaturan
          </Button>
          <Button className="min-h-11 w-full" variant="outline" onClick={handlePrintSingle} disabled={!qrValue}>
            <Printer className="h-4 w-4" />
            Cetak
          </Button>
          <Button className="min-h-11 w-full" onClick={handleDownload} disabled={!qrValue}>
            <Download className="h-4 w-4" />
            Download SVG
          </Button>
          <Button className="min-h-11 w-full" onClick={handleDownloadPng} disabled={!qrValue || pngDownloading}>
            <Download className="h-4 w-4" />
            {pngDownloading ? "Membuat PNG..." : "Download PNG"}
          </Button>
          <Button className="col-span-2 min-h-11 w-full" variant="outline" onClick={() => onOpenChange(false)}>
            Tutup
          </Button>
        </div>
      </DialogContent>
      </Dialog>
      <QrPrintSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} settings={printSettings} onSettingsChange={setPrintSettings} />
    </>
  )
}
