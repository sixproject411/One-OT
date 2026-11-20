import { AlertTriangle, CheckCircle2, Clock, Wrench } from "lucide-react"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export function KpiCards({ stats }: { stats: {
  open: number
  critical: number
  resolvedThisMonth: number
  downtime: number
} }) {
  const items = [
    { label: "Laporan Aktif", value: stats.open, icon: Wrench, accent: "text-sky-600" },
    { label: "Kritis", value: stats.critical, icon: AlertTriangle, accent: "text-rose-600" },
    { label: "Selesai Bulan Ini", value: stats.resolvedThisMonth, icon: CheckCircle2, accent: "text-emerald-600" },
    { label: "Total Downtime", value: `${stats.downtime} menit`, icon: Clock, accent: "text-amber-600" },
  ]

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((item) => (
        <Card key={item.label}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">{item.label}</CardTitle>
            <item.icon className={`h-4 w-4 ${item.accent}`} />
          </CardHeader>
          <CardContent><div className="text-2xl font-semibold">{item.value}</div></CardContent>
        </Card>
      ))}
    </div>
  )
}
