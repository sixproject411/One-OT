import { Card, CardContent } from "@/components/ui/card"

export default function ActivityPage() {
  return (
    <div className="px-4 pb-10 pt-6 sm:px-6 lg:px-10">
      <div className="mb-6 space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.4em] text-muted-foreground">
          Activity
        </p>
        <h1 className="text-3xl font-semibold text-foreground sm:text-4xl">
          Activity Log
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">
          Track your recent actions and upcoming system events.
        </p>
      </div>
      <Card>
        <CardContent className="flex min-h-[240px] flex-col items-center justify-center gap-2 text-center">
          <p className="text-lg font-semibold">No activity yet</p>
          <p className="text-sm text-muted-foreground">
            Activity tracking will appear here once enabled.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
