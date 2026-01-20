"use client"

import { useState } from "react"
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
import {
  seedProjectsAdditive,
  seedProjectsReplace,
  getProjectsSeedStats,
} from "@/lib/firebase/seed-projects"
import { SeedEmptyState } from "@/components/admin/seed-empty-state"
import { ReseedDialog } from "@/components/admin/reseed-dialog"
import { DeleteSeedConfirmDialog } from "@/components/admin/delete-seed-confirm-dialog"
import { SeedInfoDialog } from "@/components/admin/seed-info-dialog"
import { AdvancedSeedDropdown } from "@/components/admin/advanced-seed-dropdown"
import { cn } from "@/lib/utils"
import type { MergedProject, ProjectStatus } from "@/lib/types/project"
import type { SeedStats } from "@/lib/firebase/seed-projects"

interface ProjectStatusTableProps {
  projects: MergedProject[]
  adminEmail: string
  isEmpty: boolean
  onSeedComplete: () => void
}

const STATUS_LABELS: Record<ProjectStatus, string> = {
  active: "Active",
  maintenance: "Maintenance",
  inactive: "Inactive",
}

const STATUS_VARIANTS: Record<
  ProjectStatus,
  "default" | "secondary" | "outline"
> = {
  active: "default",
  maintenance: "secondary",
  inactive: "outline",
}

export function ProjectStatusTable({
  projects,
  adminEmail,
  isEmpty,
  onSeedComplete,
}: ProjectStatusTableProps) {
  const [selectedProject, setSelectedProject] = useState<MergedProject | null>(
    null
  )
  const [nextStatus, setNextStatus] = useState<ProjectStatus | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)

  const [seedLoading, setSeedLoading] = useState(false)
  const [reseedDialogOpen, setReseedDialogOpen] = useState(false)
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [infoDialogOpen, setInfoDialogOpen] = useState(false)
  const [seedStats, setSeedStats] = useState<SeedStats | null>(null)

  async function handleInitialSeed() {
    setSeedLoading(true)
    try {
      const result = await seedProjectsReplace(adminEmail)
      if (result.success) {
        toast.success(result.message)
        onSeedComplete()
      } else {
        toast.error(result.error || "Failed to seed projects")
      }
    } catch (_) {
      toast.error("An unexpected error occurred")
    } finally {
      setSeedLoading(false)
    }
  }

  async function handleReseedConfirm(mode: "additive" | "replace") {
    if (mode === "replace") {
      setReseedDialogOpen(false)
      setDeleteConfirmOpen(true)
    } else {
      await executeReseed("additive")
    }
  }

  async function executeReseed(mode: "additive" | "replace") {
    setSeedLoading(true)
    try {
      const result =
        mode === "additive"
          ? await seedProjectsAdditive(adminEmail)
          : await seedProjectsReplace(adminEmail)

      if (result.success) {
        toast.success(result.message)
        onSeedComplete()
      } else {
        toast.error(result.error || "Failed to seed projects")
      }
    } catch (_) {
      toast.error("An unexpected error occurred")
    } finally {
      setSeedLoading(false)
      setDeleteConfirmOpen(false)
    }
  }

  async function handleViewInfo() {
    const stats = await getProjectsSeedStats()
    setSeedStats(stats)
    setInfoDialogOpen(true)
  }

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

  if (isEmpty) {
    return (
      <SeedEmptyState
        title="No Projects Yet"
        description="Initialize default project data to get started with system monitoring."
        seedCount={4}
        entityName="Projects"
        onSeed={handleInitialSeed}
        loading={seedLoading}
      />
    )
  }

  return (
    <>
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-lg font-semibold">Project Status</h3>
            <p className="text-sm text-muted-foreground">
              {projects.length} projects configured
            </p>
          </div>
          <AdvancedSeedDropdown
            entityName="Projects"
            onReseed={() => {
              getProjectsSeedStats().then((stats) => {
                setSeedStats(stats)
                setReseedDialogOpen(true)
              })
            }}
            onViewInfo={handleViewInfo}
            disabled={seedLoading}
          />
        </div>

        <div className="hidden rounded-lg border border-border/60 md:block">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead className="w-[280px] lg:w-[320px]">
                  Project
                </TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Last Updated</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {projects.map((project) => {
                const Icon = project.icon
                const lastUpdated = project.updatedAt
                  ?.toDate()
                  .toLocaleString()

                return (
                  <TableRow key={project.id}>
                    <TableCell className="whitespace-normal">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted shrink-0">
                          <Icon className={cn("h-5 w-5", project.accent)} />
                        </div>
                        <div>
                          <p className="font-medium text-foreground">
                            {project.name}
                          </p>
                          <p className="text-xs text-muted-foreground line-clamp-2">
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
                        onValueChange={(value) =>
                          handleStatusChange(project, value)
                        }
                      >
                        <SelectTrigger className="h-9 w-[140px] sm:w-[150px] justify-between">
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

        <div className="grid gap-4 sm:grid-cols-2 lg:hidden">
          {projects.map((project) => {
            const Icon = project.icon
            const lastUpdated = project.updatedAt
              ?.toDate()
              .toLocaleString()

            return (
              <Card key={project.id} className="border-border/60">
                <CardContent className="space-y-4 p-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted shrink-0">
                      <Icon className={cn("h-5 w-5", project.accent)} />
                    </div>
                    <div className="space-y-1 min-w-0">
                      <p className="font-medium text-foreground truncate">
                        {project.name}
                      </p>
                      <p className="text-sm text-muted-foreground line-clamp-2">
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
                      <span className="font-medium text-foreground">Note:</span>{" "}
                      {project.statusReason}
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
                    onValueChange={(value) =>
                      handleStatusChange(project, value)
                    }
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
      </div>

      {seedStats && (
        <>
          <ReseedDialog
            open={reseedDialogOpen}
            onOpenChange={setReseedDialogOpen}
            entityName="Projects"
            stats={seedStats}
            onConfirm={handleReseedConfirm}
          />

          <DeleteSeedConfirmDialog
            open={deleteConfirmOpen}
            onOpenChange={setDeleteConfirmOpen}
            entityName="Projects"
            count={seedStats.existingCount}
            onConfirm={() => executeReseed("replace")}
          />

          <SeedInfoDialog
            open={infoDialogOpen}
            onOpenChange={setInfoDialogOpen}
            entityName="Projects"
            stats={seedStats}
          />
        </>
      )}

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
