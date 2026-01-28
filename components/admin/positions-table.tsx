"use client"

import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Edit,
  Plus,
  Search,
  Settings,
  Trash2,
  X,
} from "lucide-react"

import { Button } from "@/components/ui/button"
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
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { PositionDialog } from "@/components/admin/position-dialog"
import { PositionOptionsDialog } from "@/components/admin/position-options-dialog"
import { DeleteConfirmDialog } from "@/components/admin/delete-confirm-dialog"
import {
  subscribeToPositions,
  subscribeToPositionOptions,
  deletePosition,
  archivePosition,
  restorePosition,
} from "@/lib/firebase/positions"
import {
  seedPositionsAdditive,
  seedPositionsReplace,
  getPositionsSeedStats,
} from "@/lib/firebase/seed-positions"
import { SeedEmptyState } from "@/components/admin/seed-empty-state"
import { ReseedDialog } from "@/components/admin/reseed-dialog"
import { DeleteSeedConfirmDialog } from "@/components/admin/delete-seed-confirm-dialog"
import { SeedInfoDialog } from "@/components/admin/seed-info-dialog"
import { AdvancedSeedDropdown } from "@/components/admin/advanced-seed-dropdown"
import { useAuth } from "@/lib/firebase/auth-context"
import { generatePageNumbers } from "@/lib/hooks/use-projects-filter"
import { cn } from "@/lib/utils"
import type { PositionFirestore, PositionOptions } from "@/lib/types/position"
import type { SeedStats } from "@/lib/firebase/seed-projects"

const ITEMS_PER_PAGE = 8

interface PositionsTableProps {
  isEmpty: boolean
  onSeedComplete: () => void
}

export function PositionsTable({ isEmpty, onSeedComplete }: PositionsTableProps) {
  const [positions, setPositions] = useState<PositionFirestore[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [optionsDialogOpen, setOptionsDialogOpen] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [selectedPosition, setSelectedPosition] = useState<PositionFirestore | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [currentPage, setCurrentPage] = useState(1)
  const { userProfile } = useAuth()
  const [positionOptions, setPositionOptions] = useState<PositionOptions | null>(null)
  const [optionsLoaded, setOptionsLoaded] = useState(false)

  const [seedLoading, setSeedLoading] = useState(false)
  const [reseedDialogOpen, setReseedDialogOpen] = useState(false)
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [infoDialogOpen, setInfoDialogOpen] = useState(false)
  const [seedStats, setSeedStats] = useState<SeedStats | null>(null)

  useEffect(() => {
    const unsubscribe = subscribeToPositions((data) => {
      setPositions(data)
      setLoading(false)
    })

    return unsubscribe
  }, [])

  useEffect(() => {
    const unsubscribe = subscribeToPositionOptions((data) => {
      setPositionOptions(data)
      setOptionsLoaded(true)
    })

    return unsubscribe
  }, [])

  const filteredPositions = useMemo(() => {
    if (!searchQuery.trim()) {
      return positions
    }

    const lowered = searchQuery.toLowerCase()
    return positions.filter((pos) => {
      const searchable = [
        pos.name,
        pos.department,
        pos.level,
        pos.description ?? "",
        pos.active ? "active" : "archived",
      ]
        .join(" ")
        .toLowerCase()

      return searchable.includes(lowered)
    })
  }, [positions, searchQuery])

  const totalPages = Math.max(1, Math.ceil(filteredPositions.length / ITEMS_PER_PAGE))
  const safePage = Math.min(currentPage, totalPages)

  const paginatedPositions = useMemo(() => {
    const startIndex = (safePage - 1) * ITEMS_PER_PAGE
    return filteredPositions.slice(startIndex, startIndex + ITEMS_PER_PAGE)
  }, [filteredPositions, safePage])

  const hasActiveFilters = searchQuery.trim().length > 0
  const hasOptions = Boolean(
    positionOptions?.departments.length && positionOptions?.levels.length
  )
  const optionsKey = positionOptions
    ? `${positionOptions.departments.join("|")}-${positionOptions.levels.join("|")}`
    : "empty"

  async function handleInitialSeed() {
    setSeedLoading(true)
    try {
      const result = await seedPositionsReplace(userProfile?.email || "system")
      if (result.success) {
        toast.success(result.message)
        onSeedComplete()
      } else {
        toast.error(result.error || "Failed to seed positions")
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
          ? await seedPositionsAdditive(userProfile?.email || "system")
          : await seedPositionsReplace(userProfile?.email || "system")

      if (result.success) {
        toast.success(result.message)
        onSeedComplete()
      } else {
        toast.error(result.error || "Failed to seed positions")
      }
    } catch (_) {
      toast.error("An unexpected error occurred")
    } finally {
      setSeedLoading(false)
      setDeleteConfirmOpen(false)
    }
  }

  async function handleViewInfo() {
    const stats = await getPositionsSeedStats()
    setSeedStats(stats)
    setInfoDialogOpen(true)
  }

  async function handleDelete() {
    if (!selectedPosition) return

    const { error } = await deletePosition(
      selectedPosition.id,
      selectedPosition.name
    )

    if (error) {
      toast.error(error)
    } else {
      toast.success(`Position "${selectedPosition.name}" deleted`)
      setDeleteDialogOpen(false)
      setSelectedPosition(null)
    }
  }

  async function handleArchive(position: PositionFirestore) {
    const { error } = await archivePosition(
      position.id,
      userProfile?.email || "admin"
    )

    if (error) {
      toast.error(error)
    } else {
      toast.success(`Position "${position.name}" archived`)
    }
  }

  async function handleRestore(position: PositionFirestore) {
    const { error } = await restorePosition(
      position.id,
      userProfile?.email || "admin"
    )

    if (error) {
      toast.error(error)
    } else {
      toast.success(`Position "${position.name}" restored`)
    }
  }

  function handleEdit(position: PositionFirestore) {
    setSelectedPosition(position)
    setDialogOpen(true)
  }

  function handleDeleteClick(position: PositionFirestore) {
    setSelectedPosition(position)
    setDeleteDialogOpen(true)
  }

  if (loading) {
    return <div className="p-8 text-center text-muted-foreground">Loading positions...</div>
  }

  if (isEmpty) {
    return (
      <SeedEmptyState
        title="No Positions Yet"
        description="Initialize default organizational positions to set up the hierarchy structure."
        seedCount={9}
        entityName="Positions"
        onSeed={handleInitialSeed}
        loading={seedLoading}
      />
    )
  }

  return (
    <>
      <div className="space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2">
            <div>
              <h3 className="text-lg font-semibold">Positions</h3>
              <p className="text-sm text-muted-foreground">
                {hasActiveFilters
                  ? `Showing ${filteredPositions.length} of ${positions.length} positions`
                  : `${positions.length} positions configured`}
              </p>
            </div>
            <div className="relative w-full max-w-md">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by name, department, level..."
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
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <AdvancedSeedDropdown
              entityName="Positions"
              onReseed={() => {
                getPositionsSeedStats().then((stats) => {
                  setSeedStats(stats)
                  setReseedDialogOpen(true)
                })
              }}
              onViewInfo={handleViewInfo}
              disabled={seedLoading}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => setOptionsDialogOpen(true)}
              className="sm:w-auto"
            >
              <Settings className="mr-2 h-4 w-4" />
              Manage Options
            </Button>
            <Button
              onClick={() => {
                setSelectedPosition(null)
                setDialogOpen(true)
              }}
              size="sm"
              disabled={!hasOptions}
            >
              <Plus className="h-4 w-4 mr-2" />
              Add Position
            </Button>
          </div>
        </div>

        {optionsLoaded && !hasOptions && (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <span>
                Department and level options are not configured. Add them before
                creating or editing positions.
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setOptionsDialogOpen(true)}
              >
                Configure Options
              </Button>
            </AlertDescription>
          </Alert>
        )}

        <Alert>
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>
            Positions are shown in dropdown menus for user registration and profile editing.
            Archived positions are hidden from dropdowns but preserved in system.
          </AlertDescription>
        </Alert>

        {filteredPositions.length === 0 ? (
          <div className="rounded-lg border border-dashed p-8 text-center">
            <p className="text-sm text-muted-foreground">
              {hasActiveFilters ? "No positions match your search" : "No positions found"}
            </p>
            {hasActiveFilters && (
              <Button
                variant="outline"
                onClick={() => {
                  setSearchQuery("")
                  setCurrentPage(1)
                }}
                className="mt-4"
              >
                Clear search
              </Button>
            )}
          </div>
        ) : (
          <div className="w-full max-w-full overflow-x-auto rounded-lg border">
            <Table className="min-w-max">
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="w-12">Order</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Level</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedPositions.map((pos) => (
                  <TableRow key={pos.id}>
                    <TableCell className="font-mono text-xs">
                      {pos.order}
                    </TableCell>
                    <TableCell className="font-medium">{pos.name}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{pos.department}</Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {pos.level}
                    </TableCell>
                    <TableCell className="max-w-xs truncate text-sm text-muted-foreground">
                      {pos.description || "-"}
                    </TableCell>
                    <TableCell>
                      <Badge variant={pos.active ? "default" : "secondary"}>
                        {pos.active ? "Active" : "Archived"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1 sm:gap-2">
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          onClick={() => handleEdit(pos)}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        {pos.active ? (
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            onClick={() => handleArchive(pos)}
                          >
                            <Archive className="h-4 w-4" />
                          </Button>
                        ) : (
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            onClick={() => handleRestore(pos)}
                          >
                            <ArchiveRestore className="h-4 w-4" />
                          </Button>
                        )}
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          onClick={() => handleDeleteClick(pos)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {filteredPositions.length > 0 && totalPages > 1 && (
          <div className="flex justify-center">
            <Pagination>
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious
                    href="#"
                    onClick={(event) => {
                      event.preventDefault()
                      if (safePage > 1) setCurrentPage(safePage - 1)
                    }}
                    className={cn(safePage <= 1 && "pointer-events-none opacity-50")}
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
                      if (safePage < totalPages) setCurrentPage(safePage + 1)
                    }}
                    className={cn(safePage >= totalPages && "pointer-events-none opacity-50")}
                    aria-disabled={safePage >= totalPages}
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          </div>
        )}

      </div>

      {seedStats && (
        <>
          <ReseedDialog
            open={reseedDialogOpen}
            onOpenChange={setReseedDialogOpen}
            entityName="Positions"
            stats={seedStats}
            onConfirm={handleReseedConfirm}
          />

          <DeleteSeedConfirmDialog
            open={deleteConfirmOpen}
            onOpenChange={setDeleteConfirmOpen}
            entityName="Positions"
            count={seedStats.existingCount}
            onConfirm={() => executeReseed("replace")}
          />

          <SeedInfoDialog
            open={infoDialogOpen}
            onOpenChange={setInfoDialogOpen}
            entityName="Positions"
            stats={seedStats}
          />
        </>
      )}

      <PositionDialog
        key={`position-dialog-${optionsKey}-${dialogOpen ? "open" : "closed"}`}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        position={selectedPosition}
        adminEmail={userProfile?.email || "admin"}
        positionOptions={positionOptions}
        onManageOptions={() => setOptionsDialogOpen(true)}
      />

      <PositionOptionsDialog
        key={`position-options-${optionsKey}-${optionsDialogOpen ? "open" : "closed"}`}
        open={optionsDialogOpen}
        onOpenChange={setOptionsDialogOpen}
        options={positionOptions}
        positions={positions}
        adminEmail={userProfile?.email || "admin"}
      />

      <DeleteConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title="Delete Position"
        description={`Are you sure you want to delete "${selectedPosition?.name}"? This action cannot be undone and will fail if any users currently have this position.`}
        onConfirm={handleDelete}
      />
    </>
  )
}
