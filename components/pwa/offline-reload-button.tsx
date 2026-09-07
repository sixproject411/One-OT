"use client"

import { RefreshCw } from "lucide-react"

import { Button } from "@/components/ui/button"

export function OfflineReloadButton() {
  return (
    <Button type="button" className="min-h-11 w-full" onClick={() => window.location.reload()}>
      <RefreshCw className="size-4" />
      Muat ulang
    </Button>
  )
}
