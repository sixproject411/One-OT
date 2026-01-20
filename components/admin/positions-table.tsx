"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Edit, Trash2, Archive, ArchiveRestore, Plus } from "lucide-react"

import { Button } from "@/components/ui/button"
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
import { Alert, AlertDescription } from "@/components/ui/alert"
import { PositionDialog } from "@/components/admin/position-dialog"
import { DeleteConfirmDialog } from "@/components/admin/delete-confirm-dialog"
import {
  subscribeToPositions,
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
import type { PositionFirestore } from "@/lib/types/position"
import type { SeedStats } from "@/lib/firebase/seed-projects"
import { AlertTriangle } from "lucide-react"

interface PositionsTableProps {
  isEmpty: boolean
  onSeedComplete: () => void
}

export function PositionsTable({ isEmpty, onSeedComplete }: PositionsTableProps) {
  const [positions, setPositions] = useState<PositionFirestore[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [selectedPosition, setSelectedPosition] = useState<PositionFirestore | null>(null)
  const { userProfile } = useAuth()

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
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-lg font-semibold">Positions</h3>
            <p className="text-sm text-muted-foreground">
              {positions.length} positions configured
            </p>
          </div>
          <div className="flex items-center gap-2">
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
              onClick={() => {
                setSelectedPosition(null)
                setDialogOpen(true)
              }}
              size="sm"
            >
              <Plus className="h-4 w-4 mr-2" />
              Add Position
            </Button>
          </div>
        </div>

        <Alert>
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>
            Positions are shown in dropdown menus for user registration and profile editing.
            Archived positions are hidden from dropdowns but preserved in system.
          </AlertDescription>
        </Alert>

        <div className="hidden rounded-lg border md:block">
          <Table>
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
              {positions.map((pos) => (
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

        <div className="grid gap-4 sm:grid-cols-2 lg:hidden">
          {positions.map((pos) => (
            <Card key={pos.id}>
              <CardContent className="p-4 space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="font-semibold">{pos.name}</h4>
                    <p className="text-sm text-muted-foreground">
                      {pos.department} • {pos.level}
                    </p>
                  </div>
                  <Badge variant={pos.active ? "default" : "secondary"}>
                    {pos.active ? "Active" : "Archived"}
                  </Badge>
                </div>

                {pos.description && (
                  <p className="text-sm text-muted-foreground">
                    {pos.description}
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => handleEdit(pos)}>
                    <Edit className="h-4 w-4 mr-1" />
                    Edit
                  </Button>
                  {pos.active ? (
                    <Button size="sm" variant="outline" onClick={() => handleArchive(pos)}>
                      <Archive className="h-4 w-4 mr-1" />
                      Archive
                    </Button>
                  ) : (
                    <Button size="sm" variant="outline" onClick={() => handleRestore(pos)}>
                      <ArchiveRestore className="h-4 w-4 mr-1" />
                      Restore
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleDeleteClick(pos)}
                  >
                    <Trash2 className="h-4 w-4 mr-1 text-destructive" />
                    Delete
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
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
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        position={selectedPosition}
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
