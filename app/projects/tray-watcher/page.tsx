import { Eye } from "lucide-react"

import { DashboardPlaceholder } from "@/components/dashboard/dashboard-placeholder"

export default function TrayWatcherPage() {
  return (
    <DashboardPlaceholder
      title="UPA Tray Watcher"
      subtitle="Tray logistics, location, and loss monitoring"
      icon={<Eye className="h-8 w-8 text-emerald-500" />}
      features={[
        "Tray location heatmaps",
        "Missing tray alerts",
        "Dock and staging area utilization",
        "Dispatch readiness tracking",
      ]}
    />
  )
}
