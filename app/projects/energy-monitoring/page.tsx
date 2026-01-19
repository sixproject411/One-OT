import { Gauge } from "lucide-react"

import { DashboardPlaceholder } from "@/components/dashboard/dashboard-placeholder"

export default function EnergyMonitoringPage() {
  return (
    <DashboardPlaceholder
      title="UPA Energy Monitoring"
      subtitle="Real-time energy monitoring and anomaly detection"
      icon={<Gauge className="h-8 w-8 text-amber-500" />}
      features={[
        "Power consumption by production line",
        "Peak load and demand response alerts",
        "Energy cost optimization insights",
        "Daily and shift-based efficiency trends",
      ]}
    />
  )
}
