import { DashboardPlaceholder } from "@/components/dashboard/dashboard-placeholder"

export default function TrayWatcherPage() {
  return (
    <DashboardPlaceholder
      title="UPA Tray Watcher"
      subtitle="Tray logistics, location, and loss monitoring"
      iconName="Eye"
      accentColor="emerald"
      features={[
        "Tray location heatmaps",
        "Missing tray alerts",
        "Dock and staging area utilization",
        "Dispatch readiness tracking",
      ]}
    />
  )
}
