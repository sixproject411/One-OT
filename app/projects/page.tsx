import { ProjectGrid } from "@/components/projects/project-grid"

import { PROJECTS } from "@/lib/data/projects"

export default function ProjectsPage() {
  return (
    <div className="px-4 pb-10 pt-6 sm:px-6 lg:px-10">
      <div className="mb-6 flex flex-col gap-2">
        <p className="text-xs font-semibold uppercase tracking-[0.4em] text-muted-foreground">
          OT-UPA Insight
        </p>
        <h1 className="text-3xl font-semibold text-foreground sm:text-4xl">
          Project Hub
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">
          Select the IoT initiative you want to monitor. Each project hosts its
          own dashboard for operational and automation insights.
        </p>
      </div>
      <ProjectGrid projects={PROJECTS} />
    </div>
  )
}
