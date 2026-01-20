"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { AlertTriangle, Info, Lock } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { subscribeToProjects } from "@/lib/firebase/projects"
import { useRole } from "@/lib/hooks/use-role"
import { getIconComponent } from "@/lib/utils/icon-mapper"
import { getAccentClasses } from "@/lib/constants/project-config"
import { cn } from "@/lib/utils"
import type { ProjectFirestore, ProjectStatus } from "@/lib/types/project"

const STATUS_LABELS: Record<ProjectStatus, string> = {
  active: "Active",
  maintenance: "Maintenance",
  inactive: "Inactive",
}

const STATUS_VARIANTS: Record<ProjectStatus, "default" | "secondary" | "outline"> = {
  active: "default",
  maintenance: "secondary",
  inactive: "outline",
}

export default function ProjectsPage() {
  const [projects, setProjects] = useState<ProjectFirestore[]>([])
  const [loading, setLoading] = useState(true)
  const { isAdmin } = useRole()

  useEffect(() => {
    const unsubscribe = subscribeToProjects((firestoreProjects) => {
      setProjects(firestoreProjects)
      setLoading(false)
    })

    return () => unsubscribe()
  }, [])

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <div className="text-center text-muted-foreground">Loading projects...</div>
      </div>
    )
  }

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
      
      {projects.length === 0 ? (
        <div className="flex min-h-[300px] items-center justify-center rounded-lg border border-dashed">
          <div className="text-center text-muted-foreground">
            <p className="mb-2 text-lg font-medium">No projects yet</p>
            <p className="text-sm">Projects will appear here once created.</p>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((project) => {
            const Icon = getIconComponent(project.iconName)
            const accentClasses = getAccentClasses(project.accentColor)
            const isProjectDisabled =
              !isAdmin && (project.status === "maintenance" || project.status === "inactive")

            return (
              <Card
                key={project.id}
                className={cn(
                  "group flex h-full flex-col border-border/60 bg-card/80 transition",
                  !isProjectDisabled &&
                    "hover:-translate-y-1 hover:border-primary/40 hover:shadow-lg focus-within:ring-2 focus-within:ring-primary/40",
                  isProjectDisabled && "cursor-not-allowed opacity-50 grayscale"
                )}
              >
                <CardContent className="flex flex-1 flex-col gap-4 p-6">
                  <div className="flex items-start justify-between">
                    <div
                      className={cn(
                        "flex h-12 w-12 items-center justify-center rounded-2xl",
                        accentClasses.bg
                      )}
                    >
                      <Icon className={cn("h-6 w-6", accentClasses.text)} />
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={STATUS_VARIANTS[project.status]}>
                        {STATUS_LABELS[project.status]}
                      </Badge>
                      {!isProjectDisabled && project.statusReason && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              className="text-muted-foreground transition hover:text-foreground"
                            >
                              <Info className="h-4 w-4" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent className="max-w-xs">
                            <p>{project.statusReason}</p>
                          </TooltipContent>
                        </Tooltip>
                      )}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-lg font-semibold tracking-tight text-foreground">
                      {project.name}
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      {project.description}
                    </p>
                  </div>
                  {isProjectDisabled && (
                    <div className="rounded-lg border border-border/50 bg-muted/80 px-3 py-2 text-xs">
                      <div className="flex items-center gap-2 text-foreground">
                        {project.status === "maintenance" ? (
                          <AlertTriangle className="h-4 w-4 text-amber-500" />
                        ) : (
                          <Lock className="h-4 w-4 text-muted-foreground" />
                        )}
                        <p className="font-semibold">
                          {project.status === "maintenance"
                            ? "Under Maintenance"
                            : "Temporarily Inactive"}
                        </p>
                      </div>
                      <p className="mt-1 text-muted-foreground">
                        {project.statusReason ||
                          "This project is temporarily unavailable."}
                      </p>
                    </div>
                  )}
                </CardContent>
                <CardFooter className="p-6 pt-0">
                  {isProjectDisabled ? (
                    <Button
                      disabled
                      className="w-full"
                      title={`Project is currently ${project.status}`}
                      aria-label={`Dashboard unavailable - project is ${project.status}`}
                    >
                      Dashboard Unavailable
                    </Button>
                  ) : (
                    <Button asChild className="w-full">
                      <Link href={`/projects/${project.id}`}>Open Dashboard</Link>
                    </Button>
                  )}
                </CardFooter>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
