"use client"

import { useEffect, useMemo, useState } from "react"
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core"
import { restrictToVerticalAxis } from "@dnd-kit/modifiers"
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { toast } from "sonner"
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Download,
  Edit,
  GripVertical,
  Plus,
  Search,
  Settings,
  Save,
  Trash2,
  X,
} from "lucide-react"

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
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
  applyPositionOrder,
  sortPositionsByMode,
  subscribeToPositions,
  subscribeToPositionOptions,
  deletePosition,
  archivePosition,
  restorePosition,
  updatePositionOrderMode,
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
import { exportToExcel } from "@/lib/utils/excel"
import type {
  PositionFirestore,
  PositionOptions,
  PositionOrderMode,
} from "@/lib/types/position"
import type { SeedStats } from "@/lib/firebase/seed-projects"

const ITEMS_PER_PAGE = 8
const ORDER_MODE_OPTIONS: {
  value: PositionOrderMode
  label: string
  description: string
}[] = [
  {
    value: "custom",
    label: "Custom",
    description: "Manually arrange positions via drag & drop.",
  },
  {
    value: "alpha-asc",
    label: "Alphabetical (A-Z)",
    description: "Sort by name from A to Z.",
  },
  {
    value: "alpha-desc",
    label: "Alphabetical (Z-A)",
    description: "Sort by name from Z to A.",
  },
  {
    value: "created-desc",
    label: "Created (Newest)",
    description: "Newest positions appear first.",
  },
  {
    value: "created-asc",
    label: "Created (Oldest)",
    description: "Oldest positions appear first.",
  },
]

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
  const [orderMode, setOrderMode] = useState<PositionOrderMode>("custom")
  const [pendingOrderMode, setPendingOrderMode] = useState<PositionOrderMode>("custom")
  const [orderModeSaving, setOrderModeSaving] = useState(false)
  const [orderDraft, setOrderDraft] = useState<PositionFirestore[]>([])
  const [orderDirty, setOrderDirty] = useState(false)
  const [orderSaving, setOrderSaving] = useState(false)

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

  useEffect(() => {
    if (!positionOptions?.orderMode) {
      return
    }
    setOrderMode(positionOptions.orderMode)
    setPendingOrderMode(positionOptions.orderMode)
    setOrderDirty(false)
  }, [positionOptions?.orderMode])

  const sortedPositions = useMemo(
    () => sortPositionsByMode(positions, orderMode),
    [positions, orderMode]
  )

  const filteredPositions = useMemo(() => {
    if (!searchQuery.trim()) {
      return sortedPositions
    }

    const lowered = searchQuery.toLowerCase()
    return sortedPositions.filter((pos) => {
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
  }, [sortedPositions, searchQuery])

  const orderIndexMap = useMemo(() => {
    const map = new Map<string, number>()
    sortedPositions.forEach((pos, index) => {
      map.set(pos.id, index + 1)
    })
    return map
  }, [sortedPositions])

  const pendingModeMeta = useMemo(
    () => ORDER_MODE_OPTIONS.find((item) => item.value === pendingOrderMode),
    [pendingOrderMode]
  )
  const activeModeMeta = useMemo(
    () => ORDER_MODE_OPTIONS.find((item) => item.value === orderMode),
    [orderMode]
  )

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
    ? `${positionOptions.departments.join("|")}-${positionOptions.levels.join("|")}-${
        positionOptions.orderMode ?? "custom"
      }`
    : "empty"

  useEffect(() => {
    if (orderMode !== "custom") {
      if (orderDirty) {
        setOrderDirty(false)
      }
      return
    }
    if (orderDirty) {
      return
    }
    setOrderDraft(sortedPositions)
  }, [orderMode, orderDirty, sortedPositions])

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

  function handleExport() {
    if (sortedPositions.length === 0) {
      toast.error("No positions to export")
      return
    }

    try {
      const rows = sortedPositions.map((pos) => ({
        Order: orderIndexMap.get(pos.id) ?? pos.order ?? "",
        Name: pos.name ?? "",
        Department: pos.department ?? "",
        Level: pos.level ?? "",
        Description: pos.description ?? "",
        Status: pos.active ? "Active" : "Archived",
      }))

      const fileDate = new Date().toISOString().slice(0, 10)
      exportToExcel(rows, `positions-${fileDate}`, "Positions")
      toast.success("Positions exported")
    } catch (error) {
      console.error("Failed to export positions:", error)
      toast.error("Failed to export positions")
    }
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) {
      return
    }

    const oldIndex = orderDraft.findIndex((pos) => pos.id === active.id)
    const newIndex = orderDraft.findIndex((pos) => pos.id === over.id)

    if (oldIndex === -1 || newIndex === -1) {
      return
    }

    setOrderDraft((items) => arrayMove(items, oldIndex, newIndex))
    setOrderDirty(true)
  }

  async function handleSaveOrder() {
    if (!orderDirty || orderDraft.length === 0) {
      return
    }

    setOrderSaving(true)
    const orderedIds = orderDraft.map((pos) => pos.id)
    const { error } = await applyPositionOrder(
      orderedIds,
      userProfile?.email || "admin"
    )

    if (error) {
      toast.error(error)
      setOrderSaving(false)
      return
    }

    toast.success("Custom order saved")
    setOrderSaving(false)
    setOrderDirty(false)
  }

  async function handleApplyOrderMode() {
    if (pendingOrderMode === orderMode) {
      return
    }

    setOrderModeSaving(true)
    const adminEmail = userProfile?.email || "admin"

    if (pendingOrderMode === "custom") {
      const basePositions = sortPositionsByMode(positions, orderMode)
      const orderedIds = basePositions.map((pos) => pos.id)
      const { error } = await applyPositionOrder(orderedIds, adminEmail)

      if (error) {
        toast.error(error)
        setOrderModeSaving(false)
        return
      }

      setOrderDraft(basePositions)
      setOrderDirty(false)
    }

    const { error } = await updatePositionOrderMode(pendingOrderMode, adminEmail)
    if (error) {
      toast.error(error)
      setOrderModeSaving(false)
      return
    }

    setOrderMode(pendingOrderMode)
    toast.success("Order mode updated")
    setOrderModeSaving(false)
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
              onClick={handleExport}
              disabled={sortedPositions.length === 0}
              className="sm:w-auto"
            >
              <Download className="mr-2 h-4 w-4" />
              Export Excel
            </Button>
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

        <Card className="border-border/60">
          <CardHeader className="space-y-1">
            <CardTitle className="text-base">Order Management</CardTitle>
            <CardDescription>
              Control how positions are sorted across the application.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
              <div className="space-y-2">
                <p className="text-sm font-medium text-foreground">Order mode</p>
                <Select
                  value={pendingOrderMode}
                  onValueChange={(value) =>
                    setPendingOrderMode(value as PositionOrderMode)
                  }
                >
                  <SelectTrigger className="w-full sm:w-[260px]">
                    <SelectValue placeholder="Select order mode" />
                  </SelectTrigger>
                  <SelectContent>
                    {ORDER_MODE_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  {pendingModeMeta?.description ?? ""}
                </p>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPendingOrderMode(orderMode)}
                  disabled={pendingOrderMode === orderMode || orderModeSaving}
                >
                  Reset
                </Button>
                <Button
                  size="sm"
                  onClick={handleApplyOrderMode}
                  disabled={pendingOrderMode === orderMode || orderModeSaving}
                >
                  {orderModeSaving ? "Applying..." : "Apply Mode"}
                </Button>
              </div>
            </div>

            <div className="rounded-lg border border-border/60 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
              Active mode: <span className="font-medium text-foreground">{activeModeMeta?.label}</span>
            </div>

            {orderMode === "custom" && (
              <div className="space-y-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-foreground">
                      Custom order
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Drag positions to reorder. Changes apply to dropdown menus too.
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleSaveOrder}
                    disabled={!orderDirty || orderSaving}
                  >
                    <Save className="mr-2 h-4 w-4" />
                    {orderSaving ? "Saving..." : "Save Order"}
                  </Button>
                </div>

                {orderDraft.length === 0 ? (
                  <div className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
                    No positions to reorder yet.
                  </div>
                ) : (
                  <ScrollArea className="h-[320px] rounded-lg border border-border/60 bg-background">
                    <DndContext
                      sensors={sensors}
                      collisionDetection={closestCenter}
                      modifiers={[restrictToVerticalAxis]}
                      onDragEnd={handleDragEnd}
                    >
                      <SortableContext
                        items={orderDraft.map((pos) => pos.id)}
                        strategy={verticalListSortingStrategy}
                      >
                        <div className="space-y-2 p-3">
                          {orderDraft.map((position, index) => (
                            <SortablePositionItem
                              key={position.id}
                              position={position}
                              index={index}
                            />
                          ))}
                        </div>
                      </SortableContext>
                    </DndContext>
                  </ScrollArea>
                )}
              </div>
            )}
          </CardContent>
        </Card>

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
                      {orderIndexMap.get(pos.id) ?? pos.order}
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

function SortablePositionItem({
  position,
  index,
}: {
  position: PositionFirestore
  index: number
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: position.id })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "flex flex-col gap-3 rounded-lg border border-border/60 bg-background px-3 py-2 shadow-sm sm:flex-row sm:items-center sm:justify-between",
        isDragging && "bg-muted/60"
      )}
    >
      <div className="flex items-start gap-3 sm:items-center">
        <button
          ref={setActivatorNodeRef}
          type="button"
          className="mt-0.5 rounded-md border border-border/60 p-1 text-muted-foreground transition hover:text-foreground sm:mt-0"
          aria-label={`Drag ${position.name}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="h-4 w-4" />
        </button>
        <div>
          <p className="text-sm font-medium text-foreground">{position.name}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Badge variant="outline">{position.department}</Badge>
            <span>{position.level}</span>
          </div>
        </div>
      </div>
      <div className="text-xs text-muted-foreground">#{index + 1}</div>
    </div>
  )
}
