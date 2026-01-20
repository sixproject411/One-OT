"use client"

import { useEffect, useState } from "react"
import Link from "next/link"

import { Info } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { PROJECTS } from "@/lib/data/projects"
import { subscribeToProjects } from "@/lib/firebase/projects"
import { cn } from "@/lib/utils"
import type { MergedProject, ProjectStatus } from "@/lib/types/project"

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
  const [projects, setProjects] = useState<MergedProject[]>(PROJECTS)

  useEffect(() => {
    const unsubscribe = subscribeToProjects((firestoreProjects) => {
      const merged = PROJECTS.map((project) => {
        const firestoreProject = firestoreProjects.find(
          (entry) => entry.id === project.id
        )

        return {
          ...project,
          status: firestoreProject?.status || project.status,
          statusReason: firestoreProject?.statusReason || "",
        }
      })

      setProjects(merged)
    })

    return () => unsubscribe()
  }, [])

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
        {projects.map((project) => {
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
                  <div className="flex items-center gap-2">
                    <Badge variant={STATUS_VARIANTS[project.status]}>
                      {STATUS_LABELS[project.status]}
                    </Badge>
                    {project.statusReason && (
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
