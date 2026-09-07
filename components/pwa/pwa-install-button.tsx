"use client"

import * as React from "react"
import { Download, Share } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { usePwaInstall } from "@/components/pwa/use-pwa-install"

export function PwaInstallButton() {
  const { installEvent, isClient, isInstalled, isIos, isStandalone, promptInstall } = usePwaInstall()
  const [iosGuideOpen, setIosGuideOpen] = React.useState(false)
  const [installing, setInstalling] = React.useState(false)

  if (!isClient || isInstalled || isStandalone || (!isIos && !installEvent)) return null

  async function onInstall() {
    if (isIos) {
      setIosGuideOpen(true)
      return
    }
    setInstalling(true)
    try {
      await promptInstall()
    } catch (error: unknown) {
      console.error("[PWA] Install prompt failed", error)
    } finally {
      setInstalling(false)
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-9"
        aria-label="Pasang OT-UPA Insight"
        title="Pasang OT-UPA Insight"
        disabled={installing}
        onClick={onInstall}
      >
        <Download className="size-4" />
      </Button>
      <Dialog open={iosGuideOpen} onOpenChange={setIosGuideOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Pasang OT-UPA Insight</DialogTitle>
            <DialogDescription>Tambahkan aplikasi ke layar utama iPhone atau iPad.</DialogDescription>
          </DialogHeader>
          <ol className="space-y-3 text-sm text-muted-foreground">
            <li className="flex gap-3"><span className="font-semibold text-foreground">1.</span><span>Tekan tombol <strong className="text-foreground">Bagikan</strong> di Safari.</span></li>
            <li className="flex gap-3"><span className="font-semibold text-foreground">2.</span><span>Pilih <strong className="text-foreground">Tambah ke Layar Utama</strong>.</span></li>
          </ol>
          <Button type="button" variant="outline" className="min-h-11" onClick={() => setIosGuideOpen(false)}>
            <Share className="size-4" />
            Mengerti
          </Button>
        </DialogContent>
      </Dialog>
    </>
  )
}
