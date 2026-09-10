"use client"

import { RotateCcw } from "lucide-react"

import { DEFAULT_QR_PRINT_SETTINGS, QR_PRINT_SETTINGS_PRESETS } from "@/features/apar-management/model/qr-print-settings"
import type { QrPrintSettings } from "@/features/apar-management/model/qr-print-settings"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

type QrPrintSettingsDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  settings: QrPrintSettings
  onSettingsChange: (settings: QrPrintSettings) => void
}

const controls: Array<{ key: keyof QrPrintSettings; label: string; minimum: number; maximum: number; unit: string }> = [
  { key: "qrSizeMm", label: "Ukuran QR", minimum: 25, maximum: 34, unit: "mm" },
  { key: "aparIdSizePt", label: "Ukuran no. seri", minimum: 12, maximum: 16, unit: "pt" },
  { key: "serialSizePt", label: "Ukuran nomor seri", minimum: 7, maximum: 9, unit: "pt" },
  { key: "hintSizePt", label: "Ukuran instruksi scan", minimum: 6, maximum: 8, unit: "pt" },
]

export function QrPrintSettingsDialog({ open, onOpenChange, settings, onSettingsChange }: QrPrintSettingsDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[calc(100vw-1rem)] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Pengaturan ukuran cetak QR</DialogTitle>
          <DialogDescription>Ukuran untuk grid 3x5 di kertas Letter. Tersimpan otomatis di perangkat ini.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          {Object.entries(QR_PRINT_SETTINGS_PRESETS).map(([name, preset]) => (
            <Button key={name} type="button" size="sm" variant="outline" onClick={() => onSettingsChange(preset)}>
              {name[0].toUpperCase()}{name.slice(1)}
            </Button>
          ))}
        </div>
        <div className="space-y-5">
          {controls.map((control) => (
            <div key={control.key} className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <label htmlFor={control.key} className="text-sm font-medium">{control.label}</label>
                <output className="font-mono text-sm tabular-nums">{settings[control.key]} {control.unit}</output>
              </div>
              <input
                id={control.key}
                className="h-11 w-full accent-primary"
                type="range"
                min={control.minimum}
                max={control.maximum}
                step="1"
                value={settings[control.key]}
                onChange={(event) => onSettingsChange({ ...settings, [control.key]: Number(event.target.value) })}
              />
            </div>
          ))}
        </div>
        <div className="rounded-lg border bg-muted/30 p-4">
          <p className="mb-3 text-sm font-medium">Preview proporsi</p>
          <div className="flex flex-col items-center text-center">
            <div className="grid place-items-center border bg-white" style={{ width: `${Math.min(settings.qrSizeMm, 130) * 0.8}px`, height: `${Math.min(settings.qrSizeMm, 130) * 0.8}px` }}>
              <span className="text-xs text-muted-foreground">QR</span>
            </div>
            <p className="mt-3 font-mono font-bold" style={{ fontSize: `${Math.min(settings.aparIdSizePt, 28)}px` }}>WFPDN-CO-001</p>
            <p className="mt-1 text-muted-foreground" style={{ fontSize: `${Math.min(settings.serialSizePt, 18)}px` }}>ID Lokasi: 01.01.01</p>
            <p className="mt-1 text-muted-foreground" style={{ fontSize: `${Math.min(settings.hintSizePt, 14)}px` }}>Scan untuk inspeksi / report APAR</p>
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onSettingsChange(DEFAULT_QR_PRINT_SETTINGS)}>
            <RotateCcw className="h-4 w-4" />Reset default
          </Button>
          <Button type="button" onClick={() => onOpenChange(false)}>Selesai</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
