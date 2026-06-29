"use client"

import { useEffect, useState } from "react"
import { Loader2, Settings2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { useRole } from "@/lib/hooks/use-role"
import {
  sendTrayWatcherResetBridgeHistoryPrefs,
  subscribeTrayWatcherBridgeCommands,
} from "@/features/tray-watcher/data/realtime"

interface TrayWatcherBridgeSettingsDialogProps {
  gatewayId: string
}

export function TrayWatcherBridgeSettingsDialog({ gatewayId }: TrayWatcherBridgeSettingsDialogProps) {
  const [open, setOpen] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [pendingRequestedAt, setPendingRequestedAt] = useState<number | null>(null)
  const { isAdmin } = useRole()

  useEffect(() => {
    if (!open || pendingRequestedAt === null) {
      return
    }

    const unsubscribe = subscribeTrayWatcherBridgeCommands(
      gatewayId,
      (commands) => {
        if (!commands?.resetHistoryPrefsAckedAt) {
          return
        }

        if (commands.resetHistoryPrefsAckedAt >= pendingRequestedAt) {
          toast.success("Bridge history cache berhasil di-reset")
          setPendingRequestedAt(null)
          setResetting(false)
          setOpen(false)
        }
      },
      (error) => {
        console.error(error)
      }
    )

    const timeout = window.setTimeout(() => {
      toast.error("Bridge belum memberi konfirmasi reset cache")
      setPendingRequestedAt(null)
      setResetting(false)
    }, 20_000)

    return () => {
      unsubscribe()
      window.clearTimeout(timeout)
    }
  }, [gatewayId, open, pendingRequestedAt])

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setPendingRequestedAt(null)
      setResetting(false)
    }
    setOpen(nextOpen)
  }

  async function handleResetBridgeCache() {
    try {
      setResetting(true)
      const requestedAt = await sendTrayWatcherResetBridgeHistoryPrefs(gatewayId)
      setPendingRequestedAt(requestedAt)
      toast.success("Perintah reset cache dikirim, menunggu ACK bridge...")
    } catch (error) {
      setResetting(false)
      toast.error("Gagal mengirim perintah reset cache bridge")
      console.error(error)
    }
  }

  if (!isAdmin) {
    return null
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="h-9 rounded-full px-4">
          <Settings2 className="mr-2 h-4 w-4" />
          Settings
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Bridge Settings: {gatewayId}</DialogTitle>
          <DialogDescription>
            Reset cache boot-count yang disimpan Bridge agar reset history bisa dihitung ulang dari kondisi node saat ini.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm text-muted-foreground">
          Tindakan ini akan menghapus cache <code className="rounded bg-muted px-1.5 py-0.5 text-xs text-foreground">upa-reset</code> di Bridge. Setelah itu,
          boot count berikutnya dari node akan dianggap baru dan bisa masuk lagi ke reset history.
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={resetting}>
            Batal
          </Button>
          <Button variant="destructive" onClick={handleResetBridgeCache} disabled={resetting}>
            {resetting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Menunggu ACK...
              </>
            ) : (
              "Reset Bridge Cache"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
