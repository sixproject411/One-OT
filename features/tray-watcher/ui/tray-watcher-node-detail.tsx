"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, LocateFixed, Package2, Trash2 } from "lucide-react"
import { toast } from "sonner"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useRole } from "@/lib/hooks/use-role"
import {
  deleteTrayWatcherDevice,
  sendTrayWatcherLocate,
  subscribeTrayWatcherNode,
  type TrayWatcherNodeSnapshot,
} from "@/features/tray-watcher/data/realtime"
import {
  formatMetric,
  formatTimer,
  getAlarmPatternLabel,
  getNodeHardware,
  getResetReasonLabel,
  getSystemHealthValue,
  isNodeOnline,
} from "@/features/tray-watcher/ui/tray-watcher-dashboard-utils"
import { TrayWatcherDetailSheet } from "@/features/tray-watcher/ui/tray-watcher-detail-sheet"
import { TrayWatcherCrashLogTab } from "@/features/tray-watcher/ui/tray-watcher-crash-log-tab"
import { TrayWatcherHistoryTab } from "@/features/tray-watcher/ui/tray-watcher-history-tab"
import { TrayWatcherProductionTable } from "@/features/tray-watcher/ui/tray-watcher-production-table"
import { TrayWatcherResetHistoryTab } from "@/features/tray-watcher/ui/tray-watcher-reset-history-tab"
import { TrayWatcherSettingsTab } from "@/features/tray-watcher/ui/tray-watcher-settings-tab"
import type { AccentColor } from "@/lib/constants/project-config"
import { getAccentClasses } from "@/lib/constants/project-config"
import { cn } from "@/lib/utils"

interface TrayWatcherNodeDetailProps {
  projectName: string
  projectDescription: string
  iconName: string
  accentColor: AccentColor
  projectId: string
  gatewayId: string
  nodeId: string
}

export function TrayWatcherNodeDetail({
  projectName,
  projectDescription: _projectDescription,
  iconName: _iconName,
  accentColor,
  projectId,
  gatewayId,
  nodeId,
}: TrayWatcherNodeDetailProps) {
  const [node, setNode] = useState<TrayWatcherNodeSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [locating, setLocating] = useState(false)
  const { isAdmin } = useRole()
  const router = useRouter()
  const accent = getAccentClasses(accentColor)

  useEffect(() => {
    const unsub = subscribeTrayWatcherNode(
      gatewayId,
      nodeId,
      (data) => {
        setNode(data)
        setLoading(false)
      },
      (nextError) => {
        setError(nextError.message)
        setLoading(false)
      }
    )

    return () => unsub()
  }, [gatewayId, nodeId])

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(interval)
  }, [])

  const online = useMemo(() => node !== null && isNodeOnline(node, now), [node, now])
  const status = node?.status

  async function handleDeleteDevice() {
    setDeleting(true)
    try {
      await deleteTrayWatcherDevice(projectId, gatewayId, nodeId)
      toast.success("Device deleted")
      router.push(`/projects/${projectId}`)
    } catch (err) {
      toast.error("Gagal menghapus device")
      console.error(err)
    } finally {
      setDeleting(false)
      setShowDeleteConfirm(false)
    }
  }

  async function handleLocateDevice() {
    setLocating(true)
    try {
      await sendTrayWatcherLocate(gatewayId, nodeId)
      toast.success(`Locate signal sent to ${nodeId}`)
    } catch (err) {
      toast.error("Gagal mengirim locate signal")
      console.error(err)
    } finally {
      setLocating(false)
    }
  }

  return (
    <div className="px-4 pb-10 pt-6 sm:px-6 lg:px-10">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <Link
            href={`/projects/${projectId}`}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            scroll={false}
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", accent.bg)}>
            <Package2 className={cn("h-5 w-5", accent.text)} />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-muted-foreground">
              Gateway {gatewayId} / Node {nodeId}
            </p>
            <h1 className="text-xl font-semibold text-foreground sm:text-2xl">{projectName}</h1>
          </div>
          {!loading && !error && node && (
            <div className="ml-auto flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <Badge variant={online ? "secondary" : "outline"}>
                {online ? "LIVE" : "STALE"}
              </Badge>
              {status && (
                <>
                  <Badge variant="outline">Boot #{status.b}</Badge>
                  <Badge variant="outline" className="text-xs sm:text-sm">
                    Uptime {formatTimer(status.up)}
                  </Badge>
                </>
              )}
            </div>
          )}
        </div>

        {error && (
          <Card className="border-destructive/40 bg-destructive/5">
            <CardContent className="flex items-center gap-3 p-4 text-sm text-destructive">
              <span>Error: {error}</span>
            </CardContent>
          </Card>
        )}

        {loading ? (
          <LoadingState />
        ) : !node || !status ? (
          <EmptyState nodeId={nodeId} />
        ) : (
          <div className="space-y-6">
            <Tabs defaultValue="overview" className="space-y-6">
              <TabsList className="grid w-full max-w-2xl grid-cols-5">
                <TabsTrigger value="overview">Overview</TabsTrigger>
                <TabsTrigger value="history">Alarm</TabsTrigger>
                <TabsTrigger value="reset-history">Reset</TabsTrigger>
                <TabsTrigger value="crash-log">Crash Log</TabsTrigger>
                <TabsTrigger value="settings">Settings</TabsTrigger>
              </TabsList>

              <TabsContent value="overview" className="space-y-6">
                <HeroInfoBar status={status} online={online} />
                <TrayWatcherProductionTable node={node} />
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-9 rounded-full px-4 text-muted-foreground"
                    onClick={handleLocateDevice}
                    disabled={locating}
                  >
                    <LocateFixed className="mr-1.5 h-4 w-4" />
                    {locating ? "Sending..." : "Locate Device"}
                  </Button>
                  <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
                    <AlertDialogTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-9 rounded-full px-4 text-muted-foreground"
                        disabled={!isAdmin}
                      >
                        <Trash2 className="mr-1.5 h-4 w-4" />
                        Delete Device
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Hapus device?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Seluruh data device <code className="rounded bg-muted px-1.5 py-0.5 text-xs font-semibold text-foreground">{nodeId}</code> akan
                          beserta semua history alarm, reset, dan crash akan dihapus permanen. Tindakan ini tidak bisa dibatalkan.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel disabled={deleting}>Batal</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={(e) => {
                            e.preventDefault()
                            handleDeleteDevice()
                          }}
                          disabled={deleting}
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                          {deleting ? "Menghapus..." : "Ya, Hapus"}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                  <TrayWatcherDetailSheet gatewayId={gatewayId} node={node} now={now} />
                </div>
              </TabsContent>

              <TabsContent value="history">
                <TrayWatcherHistoryTab projectId={projectId} nodeId={nodeId} />
              </TabsContent>
              <TabsContent value="reset-history">
                <TrayWatcherResetHistoryTab projectId={projectId} nodeId={nodeId} />
              </TabsContent>
              <TabsContent value="crash-log">
                <TrayWatcherCrashLogTab projectId={projectId} nodeId={nodeId} />
              </TabsContent>
              <TabsContent value="settings">
                <TrayWatcherSettingsTab gatewayId={gatewayId} node={node} nodeId={nodeId} projectId={projectId} />
              </TabsContent>
            </Tabs>
          </div>
        )}
      </div>
    </div>
  )
}

function LoadingState() {
  return (
    <Card className="border-border/60">
      <CardContent className="p-6 text-sm text-muted-foreground">
        Menunggu data dari node mesh...
      </CardContent>
    </Card>
  )
}

function EmptyState({ nodeId }: { nodeId: string }) {
  return (
    <Card className="border-border/60">
      <CardContent className="space-y-2 p-6 text-sm text-muted-foreground">
        <p>Node <code className="rounded bg-muted px-1.5 py-0.5 text-xs text-foreground">{nodeId}</code> belum mengirim data.</p>
        <p>Pastikan node sudah terhubung ke mesh dan bridge sudah meneruskan payload ke Firebase.</p>
      </CardContent>
    </Card>
  )
}

function HeroInfoBar({
  status,
  online,
}: {
  status: NonNullable<TrayWatcherNodeSnapshot["status"]>
  online: boolean
}) {
  const items = [
    { label: "Temperature", value: formatMetric(status.t, "°C", 1) },
    { label: "Humidity", value: formatMetric(status.h, "%", 1) },
    { label: "System", value: getSystemHealthValue(status) },
  ]
  const systemKind = getNodeHardware(status) === "v5" ? "ADC" : "I2C"

  return (
    <Card className="border-border/60 bg-muted/10">
      <CardContent className="flex flex-col gap-2 p-3 sm:p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={online ? "secondary" : "outline"}>{online ? "LIVE" : "STALE"}</Badge>
            <Badge variant="outline">Reset {getResetReasonLabel(status.rr)}</Badge>
            <Badge variant="outline">Alarm {getAlarmPatternLabel(status.al)}</Badge>
            {(status.mu ?? 0) >= 999999 && <Badge variant="destructive">Permanent Muted</Badge>}
            {(status.mu ?? 0) > 0 && (status.mu ?? 0) < 999999 && <Badge variant="destructive">Muted</Badge>}
          </div>
          <p className="text-sm text-muted-foreground">
            Uptime {formatTimer(status.up)} &middot; {systemKind} {status.i2c ? "DEGRADED" : "OK"}
            {(status.mu ?? 0) >= 999999 ? " · Permanently muted" : (status.mu ?? 0) > 0 ? ` · Mute ${formatTimer(status.mu ?? 0)} left` : ""}
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3 lg:min-w-[520px] lg:flex-1">
          {items.map((item) => (
            <div key={item.label} className="rounded-2xl border border-border/60 bg-background/80 p-3">
              <div className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
                {item.label}
              </div>
              <p className="mt-1 text-sm font-semibold text-foreground">{item.value}</p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
