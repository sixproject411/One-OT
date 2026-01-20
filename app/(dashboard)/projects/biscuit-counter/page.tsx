import { DashboardPlaceholder } from "@/components/dashboard/dashboard-placeholder"

export default function BiscuitCounterPage() {
  return (
    <DashboardPlaceholder
      title="UPA Biscuit Counter"
      subtitle="Production throughput and quality tracking"
      iconName="Cookie"
      accentColor="orange"
      features={[
        "Real-time count per packaging line",
        "Yield performance and reject rate",
        "Shift output summary",
        "Predictive maintenance reminders",
      ]}
    />
  )
}
