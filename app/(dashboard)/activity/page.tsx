"use client"

import { useEffect, useMemo, useState } from "react"
import { format } from "date-fns"
import { Activity, Power, Settings, Trash2, Pencil, Search, X } from "lucide-react"

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  subscribeActivityLog,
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
          <div className="relative w-full sm:w-[280px]">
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
              <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
                <Table className="min-w-[900px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[180px] whitespace-nowrap">Time</TableHead>
                      <TableHead className="whitespace-nowrap">Project</TableHead>
                      <TableHead className="whitespace-nowrap">Action</TableHead>
                      <TableHead className="whitespace-nowrap">Target</TableHead>
                      {isAdmin && <TableHead className="whitespace-nowrap">User</TableHead>}
                      <TableHead className="whitespace-nowrap">Details</TableHead>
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
                          <TableCell className="min-w-[220px]">
                            <Accordion type="single" collapsible className="w-full">
                              <AccordionItem value={`details-${entry.id}`} className="border-0">
                                <AccordionTrigger className="py-2 text-xs">View</AccordionTrigger>
                                <AccordionContent>
                                  <pre className="max-w-[360px] whitespace-pre-wrap rounded-md border bg-muted/40 p-3 text-[11px] leading-relaxed text-muted-foreground">
                                    {renderMetadata(entry.metadata)}
                                  </pre>
                                </AccordionContent>
                              </AccordionItem>
                            </Accordion>
                          </TableCell>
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
    </div>
  )
}
