import { Cookie } from "lucide-react"

import { DashboardPlaceholder } from "@/components/dashboard/dashboard-placeholder"

export default function BiscuitCounterPage() {
  return (
    <DashboardPlaceholder
      title="UPA Biscuit Counter"
      subtitle="Production throughput and quality tracking"
      icon={<Cookie className="h-8 w-8 text-orange-500" />}
      features={[
        "Real-time count per packaging line",
        "Yield performance and reject rate",
        "Shift output summary",
        "Predictive maintenance reminders",
      ]}
    />
  )
}
