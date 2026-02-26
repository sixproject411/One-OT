"use client"

import { useEffect, useMemo, useState, type FormEvent } from "react"
import { format } from "date-fns"
import {
  Activity,
  Download,
  MoreHorizontal,
  Power,
  Settings,
  Trash2,
  Pencil,
  Search,
  X,
} from "lucide-react"
import { toast } from "sonner"

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"
import { Textarea } from "@/components/ui/textarea"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  deleteActivityLog,
  deleteAllActivityLogs,
  subscribeActivityLog,
  updateActivityLog,
  type ActivityLog,
  type ActivityLogAction,
} from "@/lib/firebase/activity"
import { useAuth } from "@/lib/firebase/auth-context"
import { useRole } from "@/lib/hooks/use-role"
import { generatePageNumbers } from "@/lib/hooks/use-projects-filter"

const ITEMS_PER_PAGE = 10

const ACTION_CONFIG: Record<
  ActivityLogAction,
  { label: string; variant: "secondary" | "outline" | "destructive"; icon: typeof Activity }
> = {
  power_pulse: { label: "Power pulse", variant: "secondary", icon: Power },
  history_edit: { label: "History edited", variant: "outline", icon: Pencil },
  history_delete: { label: "History deleted", variant: "destructive", icon: Trash2 },
  settings_update: { label: "Settings updated", variant: "secondary", icon: Settings },
}

function formatActivityTime(activity: ActivityLog) {
  if (!activity.createdAt) {
    return "Pending"
  }
  return format(activity.createdAt.toDate(), "PPpp")
}

function getTargetLabel(activity: ActivityLog) {
  if (!activity.entityId) {
    return "-"
  }
  if (activity.entityType === "device") {
    return `Device ${activity.entityId}`
  }
  if (activity.entityType === "history_event") {
    return `Event ${activity.entityId}`
  }
  return `${activity.entityType} ${activity.entityId}`
}

function renderMetadata(metadata?: Record<string, unknown>) {
  if (!metadata) {
    return "No additional details"
  }
  return JSON.stringify(metadata, null, 2)
}

export default function ActivityPage() {
  const { user, loading: authLoading } = useAuth()
  const { isAdmin } = useRole()
  const [activity, setActivity] = useState<ActivityLog[]>([])
  const [hasSnapshot, setHasSnapshot] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [currentPage, setCurrentPage] = useState(1)
  const [editingActivity, setEditingActivity] = useState<ActivityLog | null>(null)
  const [editingMetadata, setEditingMetadata] = useState("")
  const [editingSaving, setEditingSaving] = useState(false)
  const [deletingActivity, setDeletingActivity] = useState<ActivityLog | null>(null)
  const [deleteSaving, setDeleteSaving] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [deleteAllOpen, setDeleteAllOpen] = useState(false)
  const [deleteAllConfirmText, setDeleteAllConfirmText] = useState("")
  const [deleteAllSaving, setDeleteAllSaving] = useState(false)

  useEffect(() => {
    if (authLoading) {
      return
    }
    if (!user) {
      return
    }

    const unsubscribe = subscribeActivityLog(
      { isAdmin, userId: user.uid, limitCount: 200 },
      (events) => {
        setActivity(events)
        setError(null)
        setHasSnapshot(true)
      },
      (err) => {
        setError(err.message)
        setHasSnapshot(true)
      }
    )

    return () => unsubscribe()
  }, [authLoading, isAdmin, user])

  const isLoading = authLoading || (user && !hasSnapshot && !error)
  const effectiveActivity = useMemo(() => (user ? activity : []), [activity, user])
  const effectiveError = user ? error : null

  const scopedActivity = useMemo(
    () =>
      !isAdmin && user
        ? effectiveActivity.filter((entry) => entry.userId === user.uid)
        : effectiveActivity,
    [effectiveActivity, isAdmin, user]
  )

  const filteredActivity = useMemo(() => {
    if (!searchQuery.trim()) {
      return scopedActivity
    }
    const lowered = searchQuery.toLowerCase()
    return scopedActivity.filter((entry) => {
      const createdAtDate = entry.createdAt?.toDate()
      const timeSearch = createdAtDate
        ? [
            format(createdAtDate, "PPpp"),
            format(createdAtDate, "yyyy-MM-dd HH:mm:ss"),
            createdAtDate.toISOString(),
          ]
        : []
      const searchableText = [
        entry.projectName ?? entry.projectId,
        entry.action,
        entry.entityType,
        entry.entityId ?? "",
        entry.userName ?? "",
        entry.userEmail ?? "",
        JSON.stringify(entry.metadata ?? {}),
        ...timeSearch,
      ]
        .join(" ")
        .toLowerCase()
      return searchableText.includes(lowered)
    })
  }, [scopedActivity, searchQuery])

  const totalCount = scopedActivity.length
  const filteredCount = filteredActivity.length
  const totalPages = Math.max(1, Math.ceil(filteredCount / ITEMS_PER_PAGE))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedActivity = useMemo(() => {
    const startIndex = (safePage - 1) * ITEMS_PER_PAGE
    return filteredActivity.slice(startIndex, startIndex + ITEMS_PER_PAGE)
  }, [filteredActivity, safePage])

  const canExport = isAdmin && filteredCount > 0 && !isLoading
  const canDeleteAll = isAdmin && totalCount > 0 && !isLoading
  const isDeleteAllValid = deleteAllConfirmText === "DELETE"

  const handleEditOpen = (entry: ActivityLog) => {
    setEditingActivity(entry)
    setEditingMetadata(JSON.stringify(entry.metadata ?? {}, null, 2))
  }

  const handleEditSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!editingActivity) {
      return
    }

    let nextMetadata: Record<string, unknown>

    try {
      const parsed = editingMetadata.trim().length
        ? JSON.parse(editingMetadata)
        : {}
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        toast.error("Metadata must be a JSON object")
        return
      }
      nextMetadata = parsed as Record<string, unknown>
    } catch {
      toast.error("Metadata must be valid JSON")
      return
    }

    try {
      setEditingSaving(true)
      await updateActivityLog(editingActivity.projectId, editingActivity.id, {
        metadata: nextMetadata,
      })
      toast.success("Activity metadata updated")
      setEditingActivity(null)
    } catch (error) {
      console.error("Failed to update activity", error)
      toast.error("Failed to update activity")
    } finally {
      setEditingSaving(false)
    }
  }

  const handleDeleteActivity = async () => {
    if (!deletingActivity) {
      return
    }

    try {
      setDeleteSaving(true)
      await deleteActivityLog(deletingActivity.projectId, deletingActivity.id)
      toast.success("Activity deleted")
      setDeletingActivity(null)
    } catch (error) {
      console.error("Failed to delete activity", error)
      toast.error("Failed to delete activity")
    } finally {
      setDeleteSaving(false)
    }
  }

  const handleExport = async () => {
    if (!canExport || isExporting) {
      return
    }

    try {
      setIsExporting(true)
      const { utils, writeFileXLSX } = await import("xlsx-js-style")
      const rows = filteredActivity.map((entry) => ({
        Time: formatActivityTime(entry),
        Project: entry.projectName ?? entry.projectId,
        Action: ACTION_CONFIG[entry.action].label,
        Target: getTargetLabel(entry),
        User: entry.userName ?? entry.userEmail ?? "Unknown",
        Metadata: JSON.stringify(entry.metadata ?? {}),
      }))
      const worksheet = utils.json_to_sheet(rows)
      const workbook = utils.book_new()
      utils.book_append_sheet(workbook, worksheet, "Activity")
      const fileName = `activity-log-${format(new Date(), "yyyy-MM-dd")}.xlsx`
      writeFileXLSX(workbook, fileName)
      toast.success("Activity export ready")
    } catch (error) {
      console.error("Failed to export activity", error)
      toast.error("Failed to export activity")
    } finally {
      setIsExporting(false)
    }
  }

  const handleDeleteAll = async () => {
    if (!canDeleteAll || !isDeleteAllValid || deleteAllSaving) {
      return
    }

    try {
      setDeleteAllSaving(true)
      const deletedCount = await deleteAllActivityLogs()
      toast.success(`Deleted ${deletedCount} activity entries`)
      setDeleteAllOpen(false)
      setDeleteAllConfirmText("")
    } catch (error) {
      console.error("Failed to delete all activity", error)
      toast.error("Failed to delete all activity")
    } finally {
      setDeleteAllSaving(false)
    }
  }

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

      <Card className="border-border/60">
        <CardHeader className="flex flex-col gap-4 space-y-0 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="h-4 w-4" /> Recent Activity
            </CardTitle>
            <CardDescription>
              {isAdmin ? "Showing all user activity" : "Showing your activity"}
            </CardDescription>
          </div>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
            <div className="relative w-full sm:w-72 lg:w-80">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search activity..."
                value={searchQuery}
                onChange={(event) => {
                  setSearchQuery(event.target.value)
                  setCurrentPage(1)
                }}
                className="pl-9 pr-9"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("")
                    setCurrentPage(1)
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-sm text-muted-foreground transition-colors hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                >
                  <X className="h-4 w-4" />
                  <span className="sr-only">Clear search</span>
                </button>
              )}
            </div>
            {isAdmin && (
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  onClick={handleExport}
                  disabled={!canExport || isExporting}
                  className="w-full sm:w-auto"
                >
                  <Download className="mr-2 h-4 w-4" />
                  {isExporting ? "Exporting..." : "Export XLSX"}
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => setDeleteAllOpen(true)}
                  disabled={!canDeleteAll || deleteAllSaving}
                  className="w-full sm:w-auto"
                >
                  {deleteAllSaving ? "Deleting..." : "Delete All"}
                </Button>
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {effectiveError ? (
            <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive">
              Failed to load activity: {effectiveError}
            </div>
          ) : isLoading ? (
            <div className="flex min-h-[200px] items-center justify-center text-sm text-muted-foreground">
              Loading activity...
            </div>
          ) : totalCount === 0 ? (
            <div className="flex min-h-[200px] flex-col items-center justify-center gap-2 text-center">
              <p className="text-lg font-semibold">No activity yet</p>
              <p className="text-sm text-muted-foreground">
                Activity tracking will appear here once enabled.
              </p>
            </div>
          ) : filteredCount === 0 ? (
            <div className="flex min-h-[200px] flex-col items-center justify-center gap-3 text-center">
              <p className="text-lg font-semibold">No activity found</p>
              <p className="text-sm text-muted-foreground">
                No activity matches &ldquo;{searchQuery}&rdquo;.
              </p>
              <Button
                variant="outline"
                onClick={() => {
                  setSearchQuery("")
                  setCurrentPage(1)
                }}
              >
                Clear search
              </Button>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="text-xs text-muted-foreground">
                {searchQuery.trim()
                  ? `Showing ${filteredCount} of ${totalCount} entries`
                  : `${totalCount} entries`}
              </div>
              <div className="space-y-3 md:hidden">
                {paginatedActivity.map((entry) => {
                  const actionConfig = ACTION_CONFIG[entry.action]
                  const Icon = actionConfig.icon

                  return (
                    <Card key={entry.id} className="border-border/60">
                      <CardContent className="space-y-3 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold">{entry.projectName ?? entry.projectId}</p>
                            <p className="text-xs text-muted-foreground">{formatActivityTime(entry)}</p>
                          </div>
                          <Badge variant={actionConfig.variant} className="uppercase">
                            {actionConfig.label}
                          </Badge>
                        </div>

                        <div className="grid gap-2 text-xs text-muted-foreground">
                          <p className="flex items-center gap-2">
                            <Icon className="h-3.5 w-3.5" />
                            {getTargetLabel(entry)}
                          </p>
                          {isAdmin ? (
                            <p>{entry.userName ?? entry.userEmail ?? "Unknown"}</p>
                          ) : null}
                          <Accordion type="single" collapsible className="w-full">
                            <AccordionItem value={`details-mobile-${entry.id}`} className="border-0">
                              <AccordionTrigger className="py-1 text-xs">View details</AccordionTrigger>
                              <AccordionContent>
                                <pre className="max-w-full whitespace-pre-wrap rounded-md border bg-muted/40 p-3 text-[11px] leading-relaxed text-muted-foreground">
                                  {renderMetadata(entry.metadata)}
                                </pre>
                              </AccordionContent>
                            </AccordionItem>
                          </Accordion>
                        </div>

                        {isAdmin ? (
                          <div className="flex flex-wrap gap-2">
                            <Button variant="outline" size="sm" onClick={() => handleEditOpen(entry)}>
                              <Pencil className="mr-2 h-4 w-4" />
                              Edit
                            </Button>
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() => setDeletingActivity(entry)}
                            >
                              <Trash2 className="mr-2 h-4 w-4" />
                              Delete
                            </Button>
                          </div>
                        ) : null}
                      </CardContent>
                    </Card>
                  )
                })}
              </div>

              <div className="-mx-4 hidden overflow-x-auto px-4 md:block md:mx-0 md:px-0">
                <Table className="min-w-[720px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[180px] whitespace-nowrap">Time</TableHead>
                      <TableHead className="whitespace-nowrap">Project</TableHead>
                      <TableHead className="whitespace-nowrap">Action</TableHead>
                      <TableHead className="whitespace-nowrap">Target</TableHead>
                      {isAdmin && <TableHead className="whitespace-nowrap">User</TableHead>}
                      <TableHead className="whitespace-nowrap">Details</TableHead>
                      {isAdmin && <TableHead className="whitespace-nowrap"></TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedActivity.map((entry) => {
                      const actionConfig = ACTION_CONFIG[entry.action]
                      const Icon = actionConfig.icon

                      return (
                        <TableRow key={entry.id}>
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                            {formatActivityTime(entry)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-sm font-medium">
                            {entry.projectName ?? entry.projectId}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <Icon className="h-4 w-4 text-muted-foreground" />
                              <Badge variant={actionConfig.variant} className="uppercase">
                                {actionConfig.label}
                              </Badge>
                            </div>
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                            {getTargetLabel(entry)}
                          </TableCell>
                          {isAdmin && (
                            <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                              {entry.userName ?? entry.userEmail ?? "Unknown"}
                            </TableCell>
                          )}
                          <TableCell className="min-w-[180px] md:min-w-[220px]">
                            <Accordion type="single" collapsible className="w-full">
                              <AccordionItem value={`details-${entry.id}`} className="border-0">
                                <AccordionTrigger className="py-2 text-xs">View</AccordionTrigger>
                                <AccordionContent>
                                  <pre className="max-w-full whitespace-pre-wrap rounded-md border bg-muted/40 p-3 text-[11px] leading-relaxed text-muted-foreground md:max-w-[360px]">
                                    {renderMetadata(entry.metadata)}
                                  </pre>
                                </AccordionContent>
                              </AccordionItem>
                            </Accordion>
                          </TableCell>
                          {isAdmin && (
                            <TableCell>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" className="h-8 w-8 p-0">
                                    <span className="sr-only">Open menu</span>
                                    <MoreHorizontal className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem onClick={() => handleEditOpen(entry)}>
                                    <Pencil className="mr-2 h-4 w-4" />
                                    Edit metadata
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={() => setDeletingActivity(entry)}
                                    className="text-destructive focus:text-destructive"
                                  >
                                    <Trash2 className="mr-2 h-4 w-4" />
                                    Delete
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </TableCell>
                          )}
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>

              {totalPages > 1 && (
                <div className="mt-4 flex justify-center">
                  <Pagination>
                    <PaginationContent>
                      <PaginationItem>
                        <PaginationPrevious
                          href="#"
                          onClick={(event) => {
                            event.preventDefault()
                            if (safePage > 1) {
                              setCurrentPage(safePage - 1)
                            }
                          }}
                          className={safePage <= 1 ? "pointer-events-none opacity-50" : undefined}
                          aria-disabled={safePage <= 1}
                        />
                      </PaginationItem>

                      <div className="hidden sm:contents">
                        {generatePageNumbers(safePage, totalPages).map((pageNum, idx) =>
                          pageNum === "..." ? (
                            <PaginationItem key={`ellipsis-${idx}`}>
                              <PaginationEllipsis />
                            </PaginationItem>
                          ) : (
                            <PaginationItem key={pageNum}>
                              <PaginationLink
                                href="#"
                                onClick={(event) => {
                                  event.preventDefault()
                                  setCurrentPage(pageNum as number)
                                }}
                                isActive={safePage === pageNum}
                              >
                                {pageNum}
                              </PaginationLink>
                            </PaginationItem>
                          )
                        )}
                      </div>

                      <div className="flex items-center px-2 text-sm text-muted-foreground sm:hidden">
                        Page {safePage} of {totalPages}
                      </div>

                      <PaginationItem>
                        <PaginationNext
                          href="#"
                          onClick={(event) => {
                            event.preventDefault()
                            if (safePage < totalPages) {
                              setCurrentPage(safePage + 1)
                            }
                          }}
                          className={safePage >= totalPages ? "pointer-events-none opacity-50" : undefined}
                          aria-disabled={safePage >= totalPages}
                        />
                      </PaginationItem>
                    </PaginationContent>
                  </Pagination>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={!!editingActivity}
        onOpenChange={(open) => {
          if (!open) {
            setEditingActivity(null)
          }
        }}
      >
        <DialogContent className="sm:max-w-[640px]">
          <DialogHeader>
            <DialogTitle>Edit Activity Metadata</DialogTitle>
            <DialogDescription>
              Update the metadata JSON for this activity entry. Use valid JSON object format.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="activity-metadata">Metadata (JSON)</Label>
              <Textarea
                id="activity-metadata"
                value={editingMetadata}
                onChange={(event) => setEditingMetadata(event.target.value)}
                className="min-h-[220px] font-mono text-xs"
              />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={editingSaving}>
                {editingSaving ? "Saving..." : "Save changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!deletingActivity}
        onOpenChange={(open) => {
          if (!open) {
            setDeletingActivity(null)
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Activity Entry</DialogTitle>
            <DialogDescription>
              This action cannot be undone. The activity entry will be permanently removed.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              type="button"
              onClick={() => setDeletingActivity(null)}
              disabled={deleteSaving}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              type="button"
              onClick={handleDeleteActivity}
              disabled={deleteSaving}
            >
              {deleteSaving ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={deleteAllOpen}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteAllConfirmText("")
          }
          setDeleteAllOpen(open)
        }}
      >
        <AlertDialogContent className="w-[calc(100%-2rem)] max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete all activity?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete all activity logs across every project. This action cannot be
              undone.
            </AlertDialogDescription>
            <div className="space-y-2 pt-3">
              <Label htmlFor="delete-all-confirm">Type DELETE to confirm:</Label>
              <Input
                id="delete-all-confirm"
                value={deleteAllConfirmText}
                onChange={(event) => setDeleteAllConfirmText(event.target.value)}
                placeholder="DELETE"
                className="font-mono"
                disabled={deleteAllSaving}
              />
            </div>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:gap-0">
            <AlertDialogCancel disabled={deleteAllSaving}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteAll}
              disabled={!isDeleteAllValid || deleteAllSaving}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteAllSaving ? "Deleting..." : "Delete All"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
