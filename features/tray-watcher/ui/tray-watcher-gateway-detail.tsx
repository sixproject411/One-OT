"use client"

import type { ReactNode } from "react"
import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { format } from "date-fns"
import {
  AlertTriangle,
  ArrowLeft,
  HardDrive,
  Loader2,
  MapPin,
  Power,
  Radio,
  Router,
  Save,
  Trash2,
  Wifi,
} from "lucide-react"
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
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useRole } from "@/lib/hooks/use-role"
import {
  deleteTrayWatcherGateway,
  sendTrayWatcherBridgeReboot,
  sendTrayWatcherResetBridgeHistoryPrefs,
  subscribeTrayWatcherBridgeCommands,
  subscribeTrayWatcherGateway,
  updateTrayWatcherGatewayInfo,
  type TrayWatcherGatewayWithDevices,
  type TrayWatcherNodeSnapshot,
} from "@/features/tray-watcher/data/realtime"
import {
  getTrayWatcherGatewayAlarmHistory,
  getTrayWatcherGatewayResetHistory,
  type TrayWatcherAlarmEvent,
  type TrayWatcherResetEvent,
} from "@/features/tray-watcher/data/history"
import {
  getTrayWatcherGatewayCrashLog,
  type TrayWatcherCrashLogEvent,
} from "@/features/tray-watcher/data/crash-log"
import { formatTimer, getAlarmPatternLabel, getResetReasonLabel, isNodeOnline } from "@/features/tray-watcher/ui/tray-watcher-dashboard-utils"
import type { AccentColor } from "@/lib/constants/project-config"
import { getAccentClasses } from "@/lib/constants/project-config"
import { cn } from "@/lib/utils"

interface TrayWatcherGatewayDetailProps {
  projectName: string
  projectDescription: string
  iconName: string
  accentColor: AccentColor
  projectId: string
  gatewayId: string
}

interface GatewayHistoryState {
  alarms: TrayWatcherAlarmEvent[]
  resets: TrayWatcherResetEvent[]
  crashes: TrayWatcherCrashLogEvent[]
}

const EMPTY_HISTORY: GatewayHistoryState = {
  alarms: [],
  resets: [],
  crashes: [],
}

function formatLastSeen(receivedAt: number | null, now: number): string {
  if (!receivedAt) return "Belum ada heartbeat"
  const diffSec = Math.floor((now - receivedAt) / 1000)
  if (diffSec < 60) return `${diffSec}s ago`
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHour = Math.floor(diffMin / 60)
  if (diffHour < 24) return `${diffHour}h ago`
  return format(receivedAt, "dd MMM yyyy HH:mm")
}

export function TrayWatcherGatewayDetail({
  projectName,
  projectDescription: _projectDescription,
  iconName: _iconName,
  accentColor,
  projectId,
  gatewayId,
}: TrayWatcherGatewayDetailProps) {
  const [gatewayData, setGatewayData] = useState<TrayWatcherGatewayWithDevices | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const { isAdmin } = useRole()
  const accent = getAccentClasses(accentColor)

  useEffect(() => {
    const unsubscribe = subscribeTrayWatcherGateway(
      gatewayId,
      (data) => {
        setGatewayData(data)
        setLoading(false)
      },
      (nextError) => {
        setError(nextError.message)
        setLoading(false)
      },
    )

    return () => unsubscribe()
  }, [gatewayId])

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(interval)
  }, [])

  const gateway = gatewayData?.gateway ?? null
  const devices = useMemo(() => gatewayData?.devices ?? [], [gatewayData?.devices])
  const online = Boolean(gateway?.receivedAt && now - gateway.receivedAt <= 20_000)
  const onlineNodeCount = useMemo(
    () => devices.filter((node) => isNodeOnline(node, now)).length,
    [devices, now],
  )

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
            <Router className={cn("h-5 w-5", accent.text)} />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-muted-foreground">Gateway {gatewayId}</p>
            <h1 className="text-xl font-semibold text-foreground sm:text-2xl">{gateway?.info?.name || projectName}</h1>
          </div>
          {!loading && !error && (
            <div className="ml-auto flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <Badge variant={online ? "secondary" : "outline"}>{online ? "LIVE" : "STALE"}</Badge>
              <Badge variant="outline">Nodes {devices.length}</Badge>
              <Badge variant="outline">Live {onlineNodeCount}</Badge>
            </div>
          )}
        </div>

        {error && (
          <Card className="border-destructive/40 bg-destructive/5">
            <CardContent className="flex items-center gap-3 p-4 text-sm text-destructive">
              <AlertTriangle className="h-4 w-4" />
              <span>Error: {error}</span>
            </CardContent>
          </Card>
        )}

        {loading ? (
          <Card className="border-border/60">
            <CardContent className="p-6 text-sm text-muted-foreground">Menunggu heartbeat gateway...</CardContent>
          </Card>
        ) : (
          <Tabs defaultValue="overview" className="space-y-6">
            <TabsList className="grid w-full max-w-xl grid-cols-4">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="nodes">Nodes</TabsTrigger>
              <TabsTrigger value="history">History</TabsTrigger>
              <TabsTrigger value="settings">Settings</TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="space-y-6">
              <GatewayOverview gatewayData={gatewayData} now={now} online={online} onlineNodeCount={onlineNodeCount} />
            </TabsContent>
            <TabsContent value="nodes">
              <GatewayNodes projectId={projectId} gatewayId={gatewayId} devices={devices} now={now} />
            </TabsContent>
            <TabsContent value="history">
              <GatewayHistory key={gatewayId} projectId={projectId} gatewayId={gatewayId} />
            </TabsContent>
            <TabsContent value="settings">
              <GatewaySettings
                projectId={projectId}
                gatewayId={gatewayId}
                gatewayData={gatewayData}
                isAdmin={isAdmin}
              />
            </TabsContent>
          </Tabs>
        )}
      </div>
    </div>
  )
}

function GatewayOverview({
  gatewayData,
  now,
  online,
  onlineNodeCount,
}: {
  gatewayData: TrayWatcherGatewayWithDevices | null
  now: number
  online: boolean
  onlineNodeCount: number
}) {
  const gateway = gatewayData?.gateway
  const status = gateway?.status

  return (
    <div className="grid gap-4 lg:grid-cols-[1.3fr_0.7fr]">
      <Card className="border-border/60 bg-muted/10">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Router className="h-5 w-5 text-primary" />
                Bridge heartbeat
              </CardTitle>
              <CardDescription>{formatLastSeen(gateway?.receivedAt ?? null, now)}</CardDescription>
            </div>
            <Badge variant={online ? "secondary" : "outline"}>{online ? "LIVE" : "STALE"}</Badge>
          </div>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <GatewayMetric icon={<HardDrive className="h-4 w-4" />} label="Firmware" value={status?.fw ?? "-"} />
          <GatewayMetric label="Uptime" value={formatTimer(status?.up ?? 0)} />
          <GatewayMetric icon={<Wifi className="h-4 w-4" />} label="WiFi RSSI" value={`${status?.rssi ?? 0} dBm`} />
          <GatewayMetric label="IP Address" value={status?.ip ?? "-"} />
          <GatewayMetric label="Free Heap" value={`${status?.fh ?? 0}`} />
          <GatewayMetric label="Min Heap" value={`${status?.mfh ?? 0}`} />
        </CardContent>
      </Card>

      <Card className="border-border/60">
        <CardHeader>
          <CardTitle className="text-lg">Mesh scope</CardTitle>
          <CardDescription>Konfigurasi gateway yang dikirim dari firmware.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <GatewayMetric label="Prefix" value={status?.prefix ?? "-"} />
          <div className="grid grid-cols-2 gap-3">
            <GatewayMetric label="Port" value={String(status?.port ?? "-")} />
            <GatewayMetric label="Channel" value={String(status?.chan ?? "-")} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <GatewayMetric label="Firmware Nodes" value={String(status?.nodes ?? 0)} />
            <GatewayMetric label="Live Nodes" value={String(onlineNodeCount)} />
          </div>
          <GatewayMetric label="NTP" value={status?.ntp ? "Synced" : "Not synced"} />
        </CardContent>
      </Card>
    </div>
  )
}

function GatewayMetric({ icon, label, value }: { icon?: ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border/60 bg-background/80 p-3">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
        {icon}
        {label}
      </div>
      <p className="mt-1 truncate text-sm font-semibold text-foreground">{value}</p>
    </div>
  )
}

function GatewayNodes({
  projectId,
  gatewayId,
  devices,
  now,
}: {
  projectId: string
  gatewayId: string
  devices: TrayWatcherNodeSnapshot[]
  now: number
}) {
  if (devices.length === 0) {
    return (
      <Card className="border-border/60">
        <CardContent className="p-6 text-sm text-muted-foreground">Belum ada node yang masuk lewat gateway ini.</CardContent>
      </Card>
    )
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {devices.map((node) => {
        const online = isNodeOnline(node, now)
        return (
          <Link key={node.id} href={`/projects/${projectId}/${gatewayId}/${node.id}`}>
            <Card className="h-full border-border/60 bg-card/70 transition-colors hover:border-primary/40">
              <CardContent className="space-y-2 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-foreground">{node.id}</p>
                    {(node.info?.line || node.info?.location) && (
                      <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                        <MapPin className="h-3.5 w-3.5" />
                        {[node.info.line, node.info.location].filter(Boolean).join(" · ")}
                      </p>
                    )}
                  </div>
                  <Badge variant={online ? "secondary" : "outline"}>{online ? "LIVE" : "STALE"}</Badge>
                </div>
                <div className="flex flex-wrap gap-2 text-sm text-muted-foreground">
                  <span className="rounded-full bg-muted px-2 py-1">Uptime {formatTimer(node.status?.up ?? 0)}</span>
                  <span className="inline-flex items-center rounded-full bg-muted px-2 py-1">
                    <Radio className="mr-1 h-3.5 w-3.5" />
                    S1 {node.status?.s1 ? "ON" : "OFF"}
                  </span>
                  <span className="rounded-full bg-muted px-2 py-1">S2 {node.status?.s2 ? "ON" : "OFF"}</span>
                </div>
              </CardContent>
            </Card>
          </Link>
        )
      })}
    </div>
  )
}

function GatewayHistory({ projectId, gatewayId }: { projectId: string; gatewayId: string }) {
  const [history, setHistory] = useState<GatewayHistoryState>(EMPTY_HISTORY)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    Promise.all([
      getTrayWatcherGatewayAlarmHistory(projectId, gatewayId),
      getTrayWatcherGatewayResetHistory(projectId, gatewayId),
      getTrayWatcherGatewayCrashLog(projectId, gatewayId),
    ])
      .then(([alarms, resets, crashes]) => {
        if (!cancelled) {
          setHistory({ alarms, resets, crashes })
          setError(null)
        }
      })
      .catch((nextError: unknown) => {
        if (!cancelled) {
          setError(nextError instanceof Error ? nextError.message : "Gagal memuat history gateway")
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [gatewayId, projectId])

  if (loading) {
    return <Card className="border-border/60"><CardContent className="p-6 text-sm text-muted-foreground">Memuat history gateway...</CardContent></Card>
  }

  if (error) {
    return <Card className="border-destructive/40 bg-destructive/5"><CardContent className="p-6 text-sm text-destructive">{error}</CardContent></Card>
  }

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <HistoryCard title="Alarm" events={history.alarms.map((event) => ({
        id: event.id,
        title: `${event.deviceId} · ${getAlarmPatternLabel(event.al)}`,
        caption: `S1 ${event.s1t}s · S2 ${event.s2t}s`,
        date: event.eventAt?.toDate(),
      }))} />
      <HistoryCard title="Reset" events={history.resets.map((event) => ({
        id: event.id,
        title: `${event.deviceId} · Boot #${event.b}`,
        caption: getResetReasonLabel(event.rr),
        date: event.eventAt?.toDate(),
      }))} />
      <HistoryCard title="Crash" events={history.crashes.map((event) => ({
        id: event.id,
        title: `${event.deviceId} · ${event.reason ?? "Crash"}`,
        caption: event.programCounter ? `PC 0x${event.programCounter.toString(16)}` : "No PC captured",
        date: event.eventAt?.toDate(),
      }))} />
    </div>
  )
}

function HistoryCard({
  title,
  events,
}: {
  title: string
  events: Array<{ id: string; title: string; caption: string; date?: Date }>
}) {
  return (
    <Card className="border-border/60">
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{events.length} event terbaru dengan gatewayId ini</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {events.length === 0 ? (
          <p className="text-sm text-muted-foreground">Belum ada event.</p>
        ) : (
          events.slice(0, 8).map((event) => (
            <div key={event.id} className="rounded-2xl border border-border/60 p-3">
              <p className="text-sm font-medium text-foreground">{event.title}</p>
              <p className="text-xs text-muted-foreground">{event.caption}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">{event.date ? format(event.date, "dd MMM yyyy HH:mm") : "No timestamp"}</p>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  )
}

function GatewaySettings({
  projectId,
  gatewayId,
  gatewayData,
  isAdmin,
}: {
  projectId: string
  gatewayId: string
  gatewayData: TrayWatcherGatewayWithDevices | null
  isAdmin: boolean
}) {
  const router = useRouter()
  const [name, setName] = useState("")
  const [location, setLocation] = useState("")
  const [saving, setSaving] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [rebooting, setRebooting] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState("")
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [pendingResetAt, setPendingResetAt] = useState<number | null>(null)
  const [pendingRebootAt, setPendingRebootAt] = useState<number | null>(null)

  useEffect(() => {
    setName(gatewayData?.gateway.info?.name ?? "")
    setLocation(gatewayData?.gateway.info?.location ?? "")
  }, [gatewayData?.gateway.info?.location, gatewayData?.gateway.info?.name])

  useEffect(() => {
    if (pendingResetAt === null && pendingRebootAt === null) return

    const unsubscribe = subscribeTrayWatcherBridgeCommands(gatewayId, (commands) => {
      if (pendingResetAt !== null && (commands?.resetHistoryPrefsAckedAt ?? 0) >= pendingResetAt) {
        toast.success("Bridge cache di-reset")
        setPendingResetAt(null)
        setResetting(false)
      }
      if (pendingRebootAt !== null && (commands?.bridgeRebootAckedAt ?? 0) >= pendingRebootAt) {
        toast.success("Bridge reboot command diterima")
        setPendingRebootAt(null)
        setRebooting(false)
      }
    })

    const timeout = window.setTimeout(() => {
      if (pendingResetAt !== null) {
        toast.error("Bridge belum ACK reset cache")
        setPendingResetAt(null)
        setResetting(false)
      }
      if (pendingRebootAt !== null) {
        toast.error("Bridge belum ACK reboot")
        setPendingRebootAt(null)
        setRebooting(false)
      }
    }, 20_000)

    return () => {
      unsubscribe()
      window.clearTimeout(timeout)
    }
  }, [gatewayId, pendingRebootAt, pendingResetAt])

  async function handleSaveInfo() {
    setSaving(true)
    try {
      await updateTrayWatcherGatewayInfo(gatewayId, { name: name.trim(), location: location.trim() })
      toast.success("Gateway metadata disimpan")
    } catch (error) {
      toast.error("Gagal menyimpan metadata gateway")
      console.error(error)
    } finally {
      setSaving(false)
    }
  }

  async function handleResetCache() {
    setResetting(true)
    try {
      const requestedAt = await sendTrayWatcherResetBridgeHistoryPrefs(gatewayId)
      setPendingResetAt(requestedAt)
      toast.success("Reset cache dikirim")
    } catch (error) {
      setResetting(false)
      toast.error("Gagal mengirim reset cache")
      console.error(error)
    }
  }

  async function handleReboot() {
    setRebooting(true)
    try {
      const requestedAt = await sendTrayWatcherBridgeReboot(gatewayId)
      setPendingRebootAt(requestedAt)
      toast.success("Reboot bridge dikirim")
    } catch (error) {
      setRebooting(false)
      toast.error("Gagal mengirim reboot bridge")
      console.error(error)
    }
  }

  async function handleDeleteGateway() {
    setDeleting(true)
    try {
      await deleteTrayWatcherGateway(gatewayId)
      toast.success("Gateway dihapus dari RTDB")
      router.push(`/projects/${projectId}`)
    } catch (error) {
      toast.error("Gagal menghapus gateway")
      console.error(error)
    } finally {
      setDeleting(false)
      setDeleteOpen(false)
    }
  }

  if (!isAdmin) {
    return (
      <Card className="border-border/60">
        <CardContent className="p-6 text-sm text-muted-foreground">Hanya admin yang bisa mengubah gateway.</CardContent>
      </Card>
    )
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_0.9fr]">
      <Card className="border-border/60">
        <CardHeader>
          <CardTitle>Gateway metadata</CardTitle>
          <CardDescription>Metadata disimpan di RTDB, bukan di firmware.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="gateway-name">Name</Label>
            <Input id="gateway-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Bridge area line 1" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="gateway-location">Location</Label>
            <Input id="gateway-location" value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Packaging room" />
          </div>
          <Button onClick={handleSaveInfo} disabled={saving}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            Save metadata
          </Button>
        </CardContent>
      </Card>

      <Card className="border-border/60">
        <CardHeader>
          <CardTitle>Bridge operations</CardTitle>
          <CardDescription>Command dikirim ke `/gateways/{gatewayId}/commands`.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Button variant="outline" className="w-full justify-start" onClick={handleResetCache} disabled={resetting}>
            {resetting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <HardDrive className="mr-2 h-4 w-4" />}
            Reset bridge cache
          </Button>
          <Button variant="outline" className="w-full justify-start" onClick={handleReboot} disabled={rebooting}>
            {rebooting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Power className="mr-2 h-4 w-4" />}
            Reboot bridge
          </Button>
          <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
            <Button variant="destructive" className="w-full justify-start" onClick={() => setDeleteOpen(true)}>
              <Trash2 className="mr-2 h-4 w-4" />
              Delete gateway
            </Button>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete gateway {gatewayId}?</AlertDialogTitle>
                <AlertDialogDescription>
                  Ini menghapus subtree RTDB gateway: status, metadata, commands, semua node, info node, dan control node. Firestore history lama tidak ikut terhapus.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <div className="space-y-2">
                <Label htmlFor="delete-gateway-confirm">Ketik {gatewayId} untuk konfirmasi</Label>
                <Input id="delete-gateway-confirm" value={deleteConfirm} onChange={(event) => setDeleteConfirm(event.target.value)} />
              </div>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={deleting}>Batal</AlertDialogCancel>
                <AlertDialogAction
                  disabled={deleting || deleteConfirm !== gatewayId}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  onClick={(event) => {
                    event.preventDefault()
                    handleDeleteGateway()
                  }}
                >
                  {deleting ? "Menghapus..." : "Delete gateway"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </CardContent>
      </Card>
    </div>
  )
}
