"use client"

import { useMemo, useState } from "react"
import { AlertTriangle, Ban, Check, Info } from "lucide-react"
import { toast } from "sonner"

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { StatusUpdateDialog } from "@/components/admin/status-update-dialog"
import { updateProjectStatus } from "@/lib/firebase/projects"
import { cn } from "@/lib/utils"
import type { MergedProject, ProjectStatus } from "@/lib/types/project"

interface ProjectStatusTableProps {
  projects: MergedProject[]
  adminEmail: string
}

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

export function ProjectStatusTable({ projects, adminEmail }: ProjectStatusTableProps) {
  const [selectedProject, setSelectedProject] = useState<MergedProject | null>(null)
  const [nextStatus, setNextStatus] = useState<ProjectStatus | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)

  const hasProjects = useMemo(() => projects.length > 0, [projects.length])

  function handleStatusChange(project: MergedProject, status: string) {
    if (status === project.status) {
      return
    }

    setSelectedProject(project)
    setNextStatus(status as ProjectStatus)
    setDialogOpen(true)
  }

  async function handleConfirmUpdate(reason: string) {
    if (!selectedProject || !nextStatus) {
      return
    }

    const { error } = await updateProjectStatus(
      selectedProject.id,
      nextStatus,
      reason,
      adminEmail
    )

    if (error) {
      toast.error(error)
      return
    }

    toast.success("Project status updated successfully")
    setDialogOpen(false)
    setSelectedProject(null)
    setNextStatus(null)
  }

  function handleDialogChange(open: boolean) {
    if (!open) {
      setSelectedProject(null)
      setNextStatus(null)
    }

    setDialogOpen(open)
  }

  if (!hasProjects) {
    return (
      <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
        No projects available yet. Try refreshing the page.
      </div>
    )
  }

  return (
    <>
      <div className="hidden rounded-lg border border-border/60 md:block">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead className="w-[320px]">Project</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Last Updated</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {projects.map((project) => {
              const Icon = project.icon
              const lastUpdated = project.updatedAt?.toDate().toLocaleString()

              return (
                <TableRow key={project.id}>
                  <TableCell className="whitespace-normal">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted">
                        <Icon className={cn("h-5 w-5", project.accent)} />
                      </div>
                      <div>
                        <p className="font-medium text-foreground">
                          {project.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {project.description}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="capitalize">
                      {project.category.replace("-", " ")}
                    </Badge>
                  </TableCell>
                  <TableCell>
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
                  </TableCell>
                  <TableCell className="whitespace-normal text-xs text-muted-foreground">
                    {project.updatedBy ? (
                      <div className="space-y-1">
                        <p className="truncate">by {project.updatedBy}</p>
                        {lastUpdated && <p>{lastUpdated}</p>}
                      </div>
                    ) : (
                      <span>-</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <Select
                      value={project.status}
                      onValueChange={(value) => handleStatusChange(project, value)}
                    >
                      <SelectTrigger className="h-9 w-[150px] justify-between">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="active">
                          <span className="flex items-center gap-2">
                            <Check className="h-4 w-4 text-emerald-500" />
                            Active
                          </span>
                        </SelectItem>
                        <SelectItem value="maintenance">
                          <span className="flex items-center gap-2">
                            <AlertTriangle className="h-4 w-4 text-amber-500" />
                            Maintenance
                          </span>
                        </SelectItem>
                        <SelectItem value="inactive">
                          <span className="flex items-center gap-2">
                            <Ban className="h-4 w-4 text-muted-foreground" />
                            Inactive
                          </span>
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>

      <div className="grid gap-4 md:hidden">
        {projects.map((project) => {
          const Icon = project.icon
          const lastUpdated = project.updatedAt?.toDate().toLocaleString()

          return (
            <Card key={project.id} className="border-border/60">
              <CardContent className="space-y-4 p-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted">
                    <Icon className={cn("h-5 w-5", project.accent)} />
                  </div>
                  <div className="space-y-1">
                    <p className="font-medium text-foreground">{project.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {project.description}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="capitalize">
                    {project.category.replace("-", " ")}
                  </Badge>
                  <Badge variant={STATUS_VARIANTS[project.status]}>
                    {STATUS_LABELS[project.status]}
                  </Badge>
                </div>

                {project.statusReason && (
                  <div className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">Note:</span> {project.statusReason}
                  </div>
                )}

                <div className="space-y-1 text-xs text-muted-foreground">
                  {project.updatedBy ? (
                    <>
                      <p>Updated by {project.updatedBy}</p>
                      {lastUpdated && <p>{lastUpdated}</p>}
                    </>
                  ) : (
                    <p>No updates yet</p>
                  )}
                </div>

                <Select
                  value={project.status}
                  onValueChange={(value) => handleStatusChange(project, value)}
                >
                  <SelectTrigger className="h-9 w-full justify-between">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">
                      <span className="flex items-center gap-2">
                        <Check className="h-4 w-4 text-emerald-500" />
                        Active
                      </span>
                    </SelectItem>
                    <SelectItem value="maintenance">
                      <span className="flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4 text-amber-500" />
                        Maintenance
                      </span>
                    </SelectItem>
                    <SelectItem value="inactive">
                      <span className="flex items-center gap-2">
                        <Ban className="h-4 w-4 text-muted-foreground" />
                        Inactive
                      </span>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </CardContent>
            </Card>
          )
        })}
      </div>

      <StatusUpdateDialog
        open={dialogOpen}
        onOpenChange={handleDialogChange}
        project={selectedProject}
        oldStatus={selectedProject?.status}
        newStatus={nextStatus}
        onConfirm={handleConfirmUpdate}
      />
    </>
  )
}
