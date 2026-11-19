import Link from "next/link"
import { Settings, Zap } from "lucide-react"

import type { PowerDevice } from "@/features/power-monitoring/model/types"
<<<<<<< HEAD
import { formatLastSeen } from "@/features/power-monitoring/lib/last-seen"
=======
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"

type DeviceCardProps = {
  device: PowerDevice
<<<<<<< HEAD
  now: number
=======
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
  canConfigure: boolean
  onConfigure: (device: PowerDevice) => void
}

const statusCopy = { online: "Online", offline: "Offline", unknown: "Belum ada data" } as const

<<<<<<< HEAD
export function DeviceCard({ device, now, canConfigure, onConfigure }: DeviceCardProps) {
=======
export function DeviceCard({ device, canConfigure, onConfigure }: DeviceCardProps) {
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
  const label = device.config?.displayName ?? device.deviceId
  const power = device.latest?.power

  return (
    <Card className="min-w-0 border-border/60 transition-[border-color,box-shadow] hover:border-sky-500/30 hover:shadow-sm">
      <CardHeader className="space-y-2 pb-3">
        <div className="flex items-start justify-between gap-3"><div className="min-w-0"><CardTitle className="truncate text-base">{label}</CardTitle><p className="mt-1 truncate font-mono text-xs text-muted-foreground">{device.deviceId}</p></div><Badge variant={device.status === "online" ? "default" : "secondary"} className="shrink-0">{statusCopy[device.status]}</Badge></div>
      </CardHeader>
<<<<<<< HEAD
      <CardContent className="space-y-2"><div className="flex items-baseline gap-2"><Zap className="h-4 w-4 text-sky-500" /><span className="text-2xl font-semibold tabular-nums">{typeof power === "number" ? `${power.toFixed(2)} kW` : "-"}</span></div><p className="text-sm text-muted-foreground">{device.config?.location || "Belum dikonfigurasi"}</p><p className="text-sm text-muted-foreground" title={device.latest?.timestamp ? new Date(device.latest.timestamp).toISOString() : undefined}>Last seen {formatLastSeen(device.latest?.timestamp, now)}</p></CardContent>
=======
      <CardContent className="space-y-2"><div className="flex items-baseline gap-2"><Zap className="h-4 w-4 text-sky-500" /><span className="text-2xl font-semibold tabular-nums">{typeof power === "number" ? `${(power / 1000).toFixed(2)} kW` : "-"}</span></div><p className="text-sm text-muted-foreground">{device.config?.location || "Belum dikonfigurasi"}</p></CardContent>
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
      <CardFooter className="gap-2"><Button asChild variant="outline" className="min-h-11 flex-1 active:scale-[.97]"><Link href={`/projects/power-monitoring/device/${encodeURIComponent(device.deviceId)}`}>Lihat perangkat</Link></Button>{canConfigure ? <Button type="button" variant="ghost" size="icon" className="min-h-11 min-w-11 active:scale-[.97]" aria-label={`Konfigurasi ${label}`} onClick={() => onConfigure(device)}><Settings className="h-4 w-4" /></Button> : null}</CardFooter>
    </Card>
  )
}
