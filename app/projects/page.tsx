import Link from "next/link"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import { PROJECTS } from "@/lib/data/projects"
import type { Project } from "@/lib/types/project"
import { cn } from "@/lib/utils"

const STATUS_LABELS: Record<Project["status"], string> = {
  active: "Active",
  maintenance: "Maintenance",
  inactive: "Inactive",
}

const STATUS_VARIANTS: Record<Project["status"], "default" | "secondary" | "outline"> = {
  active: "default",
  maintenance: "secondary",
  inactive: "outline",
}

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
      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        {PROJECTS.map((project) => {
          const Icon = project.icon

          return (
            <Card
              key={project.id}
              className="group flex h-full flex-col border-border/60 bg-card/80 transition hover:-translate-y-1 hover:border-primary/40 hover:shadow-lg focus-within:ring-2 focus-within:ring-primary/40"
            >
              <CardContent className="flex flex-1 flex-col gap-4 p-6">
                <div className="flex items-start justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-muted">
                    <Icon className={cn("h-6 w-6", project.accent)} />
                  </div>
                  <Badge variant={STATUS_VARIANTS[project.status]}>
                    {STATUS_LABELS[project.status]}
                  </Badge>
                </div>
                <div className="space-y-2">
                  <h3 className="text-lg font-semibold tracking-tight text-foreground">
                    {project.name}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {project.description}
                  </p>
                </div>
              </CardContent>
              <CardFooter className="p-6 pt-0">
                <Button asChild className="w-full">
                  <Link href={project.href}>Open Dashboard</Link>
                </Button>
              </CardFooter>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
