"use client"

import Link from "next/link"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import type { Project } from "@/lib/types/project"

interface ProjectCardProps {
  project: Project
}

const STATUS_LABELS: Record<Project["status"], string> = {
  active: "Active",
  maintenance: "Maintenance",
  inactive: "Inactive",
  archived: "Archived",
}

const STATUS_VARIANTS: Record<Project["status"], "default" | "secondary" | "outline"> = {
  active: "default",
  maintenance: "secondary",
  inactive: "outline",
  archived: "outline",
}

export function ProjectCard({ project }: ProjectCardProps) {
  const Icon = project.icon

  return (
    <Card className="group flex h-full flex-col border-border/60 bg-card/80 transition hover:-translate-y-1 hover:border-primary/40 hover:shadow-lg focus-within:ring-2 focus-within:ring-primary/40">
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
}
