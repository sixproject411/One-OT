"use client"

import { useMemo, useState } from "react"
import { Pencil, Plus, RefreshCw, X } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import {
  countPositionsByDepartment,
  countPositionsByLevel,
  renameDepartment,
  renameLevel,
  updatePositionOptions,
} from "@/lib/firebase/positions"
import type { PositionFirestore, PositionOptions } from "@/lib/types/position"

interface PositionOptionsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  options: PositionOptions | null
  positions: PositionFirestore[]
  adminEmail: string
  onSuccess?: () => void
}

export function PositionOptionsDialog({
  open,
  onOpenChange,
  options,
  positions,
  adminEmail,
  onSuccess,
}: PositionOptionsDialogProps) {
  const [departments, setDepartments] = useState<string[]>(
    options?.departments ?? []
  )
  const [levels, setLevels] = useState<string[]>(options?.levels ?? [])
  const [departmentInput, setDepartmentInput] = useState("")
  const [levelInput, setLevelInput] = useState("")
  const [isSaving, setIsSaving] = useState(false)
  const [renameDialogOpen, setRenameDialogOpen] = useState(false)
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false)
  const [renameTarget, setRenameTarget] = useState<{
    type: "department" | "level"
    value: string
  } | null>(null)
  const [renameValue, setRenameValue] = useState("")
  const [renameCount, setRenameCount] = useState<number | null>(null)
  const [renameLoading, setRenameLoading] = useState(false)
  const [renameSaving, setRenameSaving] = useState(false)

  const departmentUsage = useMemo(() => {
    const map = new Map<string, number>()
    positions.forEach((pos) => {
      map.set(pos.department, (map.get(pos.department) ?? 0) + 1)
    })
    return map
  }, [positions])

  const levelUsage = useMemo(() => {
    const map = new Map<string, number>()
    positions.forEach((pos) => {
      map.set(pos.level, (map.get(pos.level) ?? 0) + 1)
    })
    return map
  }, [positions])

  const canSave = departments.length > 0 && levels.length > 0
  const renameOptions = renameTarget
    ? renameTarget.type === "department"
      ? departments
      : levels
    : []
  const renameValueTrimmed = renameValue.trim()
  const renameValueKey = renameValueTrimmed.toLowerCase()
  const renameTargetKey = renameTarget?.value.trim().toLowerCase() ?? ""
  const renameDuplicate = renameOptions?.some(
    (value) => value.toLowerCase() === renameValueKey && value.toLowerCase() !== renameTargetKey
  )
  const renameDisabled = !renameValueTrimmed || renameDuplicate || renameSaving

  const addDepartment = () => {
    const value = departmentInput.trim()
    if (!value) {
      return
    }

    const exists = departments.some(
      (dept) => dept.toLowerCase() === value.toLowerCase()
    )
    if (exists) {
      toast.error("Department already exists")
      return
    }

    setDepartments((prev) => [...prev, value])
    setDepartmentInput("")
  }

  const addLevel = () => {
    const value = levelInput.trim()
    if (!value) {
      return
    }

    const exists = levels.some(
      (level) => level.toLowerCase() === value.toLowerCase()
    )
    if (exists) {
      toast.error("Level already exists")
      return
    }

    setLevels((prev) => [...prev, value])
    setLevelInput("")
  }

  const removeDepartment = (value: string) => {
    const usage = departmentUsage.get(value) ?? 0
    if (usage > 0) {
      toast.error(
        `Cannot remove "${value}". ${usage} position${
          usage === 1 ? "" : "s"
        } still use it.`
      )
      return
    }

    setDepartments((prev) => prev.filter((dept) => dept !== value))
  }

  const removeLevel = (value: string) => {
    const usage = levelUsage.get(value) ?? 0
    if (usage > 0) {
      toast.error(
        `Cannot remove "${value}". ${usage} position${
          usage === 1 ? "" : "s"
        } still use it.`
      )
      return
    }

    setLevels((prev) => prev.filter((level) => level !== value))
  }

  const openRenameDialog = async (
    type: "department" | "level",
    value: string
  ) => {
    setRenameTarget({ type, value })
    setRenameValue(value)
    setRenameCount(null)
    setRenameDialogOpen(true)
    await refreshRenameCount(type, value)
  }

  const refreshRenameCount = async (
    type: "department" | "level",
    value: string
  ) => {
    setRenameLoading(true)
    const count =
      type === "department"
        ? await countPositionsByDepartment(value)
        : await countPositionsByLevel(value)
    setRenameCount(count)
    setRenameLoading(false)
  }

  const handleRenameClick = () => {
    if (!renameTarget) return
    if (!renameValueTrimmed) {
      toast.error("New value cannot be empty")
      return
    }
    if (renameDuplicate) {
      toast.error("This value already exists")
      return
    }
    if ((renameCount ?? 0) > 0) {
      setConfirmDialogOpen(true)
      return
    }
    void executeRename()
  }

  const executeRename = async () => {
    if (!renameTarget) return
    setRenameSaving(true)
    const action =
      renameTarget.type === "department" ? renameDepartment : renameLevel
    const { error, updatedCount } = await action(
      renameTarget.value,
      renameValueTrimmed,
      adminEmail
    )

    if (error) {
      toast.error(error)
      setRenameSaving(false)
      return
    }

    toast.success(
      `Renamed ${renameTarget.value} to ${renameValueTrimmed}. Updated ${updatedCount} position${
        updatedCount === 1 ? "" : "s"
      }.`
    )
    setRenameSaving(false)
    setConfirmDialogOpen(false)
    setRenameDialogOpen(false)
    setRenameTarget(null)
    onSuccess?.()
  }

  const handleSave = async () => {
    if (!canSave) {
      toast.error("Add at least one department and level")
      return
    }

    setIsSaving(true)
    const { error } = await updatePositionOptions(
      departments,
      levels,
      adminEmail
    )

    if (error) {
      toast.error(error)
      setIsSaving(false)
      return
    }

    toast.success("Department & level options updated")
    setIsSaving(false)
    onOpenChange(false)
    onSuccess?.()
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90vh] sm:max-w-[820px] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Manage Department & Level</DialogTitle>
            <DialogDescription>
              Configure the options shown in position forms. Existing positions will
              block deletion of options they use.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-6 md:grid-cols-2">
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-foreground">Departments</h4>
                <Badge variant="secondary">{departments.length}</Badge>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  value={departmentInput}
                  onChange={(event) => setDepartmentInput(event.target.value)}
                  placeholder="Add department"
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault()
                      addDepartment()
                    }
                  }}
                />
                <Button type="button" onClick={addDepartment} className="sm:w-28">
                  <Plus className="mr-2 h-4 w-4" />
                  Add
                </Button>
              </div>

              {departments.length === 0 ? (
                <div className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
                  No departments yet
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {departments.map((dept) => (
                    <div
                      key={dept}
                      className="flex items-center gap-1 rounded-full border border-border/60 bg-background px-2 py-1 text-xs"
                    >
                      <span>{dept}</span>
                      <button
                        type="button"
                        onClick={() => openRenameDialog("department", dept)}
                        aria-label={`Rename ${dept}`}
                        className="rounded-full p-0.5 text-muted-foreground transition hover:text-foreground"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeDepartment(dept)}
                        aria-label={`Remove ${dept}`}
                        className="rounded-full p-0.5 text-muted-foreground transition hover:text-foreground"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-foreground">Levels</h4>
                <Badge variant="secondary">{levels.length}</Badge>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  value={levelInput}
                  onChange={(event) => setLevelInput(event.target.value)}
                  placeholder="Add level"
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault()
                      addLevel()
                    }
                  }}
                />
                <Button type="button" onClick={addLevel} className="sm:w-28">
                  <Plus className="mr-2 h-4 w-4" />
                  Add
                </Button>
              </div>

              {levels.length === 0 ? (
                <div className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
                  No levels yet
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {levels.map((level) => (
                    <div
                      key={level}
                      className="flex items-center gap-1 rounded-full border border-border/60 bg-background px-2 py-1 text-xs"
                    >
                      <span>{level}</span>
                      <button
                        type="button"
                        onClick={() => openRenameDialog("level", level)}
                        aria-label={`Rename ${level}`}
                        className="rounded-full p-0.5 text-muted-foreground transition hover:text-foreground"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeLevel(level)}
                        aria-label={`Remove ${level}`}
                        className="rounded-full p-0.5 text-muted-foreground transition hover:text-foreground"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button type="button" onClick={handleSave} disabled={isSaving}>
              {isSaving ? "Saving..." : "Save Options"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={renameDialogOpen}
        onOpenChange={(nextOpen) => {
          setRenameDialogOpen(nextOpen)
          if (!nextOpen) {
            setRenameTarget(null)
            setRenameValue("")
            setRenameCount(null)
          }
        }}
      >
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>
              Rename {renameTarget?.type === "department" ? "Department" : "Level"}
            </DialogTitle>
            <DialogDescription>
              {renameTarget
                ? `Update "${renameTarget.value}" across all positions.`
                : "Update option across all positions."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <span className="text-sm font-medium text-foreground">New name</span>
              <Input
                value={renameValue}
                onChange={(event) => setRenameValue(event.target.value)}
                placeholder="Type new name"
              />
              {renameDuplicate && (
                <p className="text-xs text-destructive">
                  This value already exists.
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2 rounded-lg border border-border/60 bg-muted/30 p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="font-medium text-foreground">Impact preview</p>
                <p className="text-xs text-muted-foreground">
                  {renameLoading
                    ? "Loading affected positions..."
                    : `This will update ${renameCount ?? 0} position${
                        renameCount === 1 ? "" : "s"
                      }.`}
                </p>
              </div>
              {renameTarget && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => refreshRenameCount(renameTarget.type, renameTarget.value)}
                  disabled={renameLoading}
                >
                  <RefreshCw className="mr-2 h-3 w-3" />
                  Refresh
                </Button>
              )}
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => setRenameDialogOpen(false)}
              disabled={renameSaving}
            >
              Cancel
            </Button>
            <Button type="button" onClick={handleRenameClick} disabled={renameDisabled}>
              {renameSaving ? "Renaming..." : "Rename"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmDialogOpen} onOpenChange={setConfirmDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm rename</AlertDialogTitle>
            <AlertDialogDescription>
              {renameTarget
                ? `This will update ${renameCount ?? 0} position${
                    renameCount === 1 ? "" : "s"
                  } using "${renameTarget.value}".`
                : "This will update existing positions."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={renameSaving}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault()
                void executeRename()
              }}
              disabled={renameSaving}
            >
              {renameSaving ? "Renaming..." : "Confirm"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
