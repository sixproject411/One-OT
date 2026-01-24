"use client"

import { useState } from "react"
import { AlertTriangle, Ban, Check, Download, Edit, Info, Trash2 } from "lucide-react"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Button } from "@/components/ui/button"
import { ProjectDialog } from "@/components/admin/project-dialog"
import { DeleteProjectDialog } from "@/components/admin/delete-project-dialog"
import { ExportJsonDialog } from "@/components/admin/export-json-dialog"
import { SeedEmptyState } from "@/components/admin/seed-empty-state"
import { StatusUpdateDialog } from "@/components/admin/status-update-dialog"
import { getAccentClasses } from "@/lib/constants/project-config"
import { updateProjectStatus } from "@/lib/firebase/projects"
import {
  prepareAllProjectsForExport,
  prepareProjectForExport,
  toJSONString,
} from "@/lib/utils/export-helper"
import { getIconComponent } from "@/lib/utils/icon-mapper"
import { cn } from "@/lib/utils"
import type { ProjectFirestore, ProjectStatus } from "@/lib/types/project"

interface ProjectStatusTableProps {
  projects: ProjectFirestore[]
  adminEmail: string
  isEmpty: boolean
  onSeedComplete: () => void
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

export function ProjectStatusTable({
  projects,
  adminEmail,
  isEmpty,
  onSeedComplete,
}: ProjectStatusTableProps) {
  const [selectedProject, setSelectedProject] = useState<ProjectFirestore | null>(
    null
  )
  const [nextStatus, setNextStatus] = useState<ProjectStatus | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)

  const [seedLoading, setSeedLoading] = useState(false)

  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [editingProject, setEditingProject] = useState<ProjectFirestore | null>(null)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [deletingProject, setDeletingProject] = useState<ProjectFirestore | null>(null)
  const [exportDialogOpen, setExportDialogOpen] = useState(false)
  const [exportJsonData, setExportJsonData] = useState("")
  const [exportFilename, setExportFilename] = useState("")
  const [exportTitle, setExportTitle] = useState("")

  async function handleInitialSeed() {
    setSeedLoading(true)
    try {
      const result = await import("@/lib/firebase/seed-projects").then(
        (m) => m.seedProjectsReplace(adminEmail)
      )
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

  function handleStatusChange(project: ProjectFirestore, status: string) {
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

  function handleEditClick(project: ProjectFirestore) {
    setEditingProject(project)
    setEditDialogOpen(true)
  }

  function handleDeleteClick(project: ProjectFirestore) {
    setDeletingProject(project)
    setDeleteDialogOpen(true)
  }

  function handleExportAll() {
    const exportData = prepareAllProjectsForExport(projects)
    const jsonString = toJSONString(exportData)

    setExportJsonData(jsonString)
    setExportFilename("projects-export.json")
    setExportTitle(`Export All Projects (${projects.length})`)
    setExportDialogOpen(true)
  }

  function handleExportSingle(project: ProjectFirestore) {
    const exportData = prepareProjectForExport(project)
    const jsonString = toJSONString(exportData)

    setExportJsonData(jsonString)
    setExportFilename(`${project.id}.json`)
    setExportTitle(`Export: ${project.name}`)
    setExportDialogOpen(true)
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
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button variant="outline" onClick={handleExportAll} disabled={projects.length === 0}>
              <Download className="mr-2 h-4 w-4" />
              Export JSON
            </Button>
            <Button
              onClick={() => {
                setEditingProject(null)
                setEditDialogOpen(true)
              }}
            >
              <Edit className="mr-2 h-4 w-4" />
              Create Project
            </Button>
          </div>
        </div>

        <div className="rounded-lg border border-border/60 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead className="w-[280px] lg:w-[320px]">
                  Project
                </TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Order</TableHead>
                <TableHead>Last Updated</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {projects.map((project) => {
                const Icon = getIconComponent(project.iconName)
                const accentClasses = getAccentClasses(project.accentColor)
                const lastUpdated = project.updatedAt
                  ?.toDate()
                  .toLocaleString()

                return (
                  <TableRow key={project.id}>
                    <TableCell className="whitespace-normal">
                      <div className="flex items-center gap-3">
                        <div
                          className={cn(
                            "flex h-10 w-10 items-center justify-center rounded-lg shrink-0",
                            accentClasses.bg
                          )}
                        >
                          <Icon className={cn("h-5 w-5", accentClasses.text)} />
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
                    <TableCell>
                      <span className="text-sm text-muted-foreground">
                        #{project.order}
                      </span>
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
                      <div className="flex items-center justify-end gap-2">
                        <Select
                          value={project.status}
                          onValueChange={(value) =>
                            handleStatusChange(project, value)
                          }
                        >
                          <SelectTrigger className="h-9 w-[120px] sm:w-[130px] justify-between">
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
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleExportSingle(project)}
                              className="h-8 w-8"
                            >
                              <Download className="h-4 w-4" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Export JSON</TooltipContent>
                        </Tooltip>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleEditClick(project)}
                              className="h-8 w-8"
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Edit project</TooltipContent>
                        </Tooltip>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleDeleteClick(project)}
                              className="h-8 w-8 text-destructive hover:text-destructive"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Delete project</TooltipContent>
                        </Tooltip>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>


      </div>

      <StatusUpdateDialog
        open={dialogOpen}
        onOpenChange={handleDialogChange}
        project={selectedProject}
        oldStatus={selectedProject?.status}
        newStatus={nextStatus}
        onConfirm={handleConfirmUpdate}
      />

      <ProjectDialog
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
        project={editingProject}
        adminEmail={adminEmail}
        onSuccess={() => {
          setEditingProject(null)
        }}
      />

      <DeleteProjectDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        project={deletingProject}
        onSuccess={() => {
          setDeletingProject(null)
        }}
      />
      <ExportJsonDialog
        open={exportDialogOpen}
        onOpenChange={setExportDialogOpen}
        jsonData={exportJsonData}
        filename={exportFilename}
        title={exportTitle}
        description="Preview and export project data as JSON"
      />
    </>
  )
}
