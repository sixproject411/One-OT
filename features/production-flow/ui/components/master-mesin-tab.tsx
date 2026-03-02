"use client"

import { useCallback, useMemo, useState } from "react"
import {
  AlertCircle,
  Check,
  Copy,
  Cog,
  Loader2,
  Plus,
  Search,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"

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
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import {
  type MasterMesinType,
  type MasterMesinTypeFormData,
  addMasterMesinType,
  deleteMasterMesinType,
  updateMasterMesinType,
} from "@/features/production-flow/data/master-mesin-type-firestore"
import {
  copyLineMesinsToAllLines,
  copyLineMesinsToLine,
} from "@/features/production-flow/data/master-mesin-copy-firestore"
import {
  type MasterMesin,
  type MasterMesinFormData,
  addMasterMesin,
  deleteMasterMesin,
  updateMasterMesin,
} from "@/features/production-flow/data/master-mesin-firestore"
import { useMasterLines } from "@/features/production-flow/hooks/use-master-lines"
import { useMasterMesinTypes } from "@/features/production-flow/hooks/use-master-mesin-types"
import { useMasterMesins } from "@/features/production-flow/hooks/use-master-mesins"
import { cn } from "@/lib/utils"

import { MesinFlowVisualization } from "./mesin-flow-visualization"

// ── Types ──────────────────────────────────────────────────────────────────────

interface MasterMesinTabProps {
  projectId: string
}

type StatusFilter = "all" | "active" | "inactive"

const INITIAL_FORM: MasterMesinFormData = {
  mesinCode: "",
  mesinName: "",
  lineNumber: 0,
  mesinType: "",
  sortOrder: 0,
  color: "",
  isActive: true,
}

const INITIAL_TYPE_FORM: MasterMesinTypeFormData = {
  typeName: "",
  isActive: true,
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function fuzzyMatch(query: string, ...targets: string[]): boolean {
  if (!query) return true
  const lower = query.toLowerCase()
  return targets.some((t) => t.toLowerCase().includes(lower))
}

function formatLineNumber(n: number): string {
  return String(n).padStart(2, "0")
}

const MESIN_COLOR_PRESETS = [
  { value: "", label: "Default" },
  { value: "#ef4444", label: "Merah" },
  { value: "#f97316", label: "Oranye" },
  { value: "#eab308", label: "Kuning" },
  { value: "#22c55e", label: "Hijau" },
  { value: "#06b6d4", label: "Cyan" },
  { value: "#3b82f6", label: "Biru" },
  { value: "#8b5cf6", label: "Ungu" },
  { value: "#ec4899", label: "Pink" },
  { value: "#6b7280", label: "Abu-abu" },
] as const

// ── Component ──────────────────────────────────────────────────────────────────

export function MasterMesinTab({ projectId }: MasterMesinTabProps) {
  const { mesins, loading, error } = useMasterMesins(projectId)
  const {
    types: mesinTypeMaster,
    activeTypes: activeMesinTypes,
    typeNames: activeTypeNames,
    loading: mesinTypeLoading,
    error: mesinTypeError,
  } = useMasterMesinTypes(projectId)
  const { activeLines } = useMasterLines(projectId)

  // Filters
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")
  const [typeFilter, setTypeFilter] = useState("all")

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingMesin, setEditingMesin] = useState<MasterMesin | null>(null)
  const [form, setForm] = useState<MasterMesinFormData>(INITIAL_FORM)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Delete state
  const [deleteTarget, setDeleteTarget] = useState<MasterMesin | null>(null)
  const [deleting, setDeleting] = useState(false)

  // Mesin type dialog state
  const [typeDialogOpen, setTypeDialogOpen] = useState(false)
  const [editingType, setEditingType] = useState<MasterMesinType | null>(null)
  const [typeForm, setTypeForm] = useState<MasterMesinTypeFormData>(INITIAL_TYPE_FORM)
  const [typeSaving, setTypeSaving] = useState(false)
  const [typeFormError, setTypeFormError] = useState<string | null>(null)
  const [deleteTypeTarget, setDeleteTypeTarget] = useState<MasterMesinType | null>(null)
  const [deletingType, setDeletingType] = useState(false)

  // Copy line state
  const [copyDialogOpen, setCopyDialogOpen] = useState(false)
  const [copySourceLine, setCopySourceLine] = useState<number>(0)
  const [copyTargetLine, setCopyTargetLine] = useState<number>(0)
  const [copyAllTargets, setCopyAllTargets] = useState(false)
  const [copyOverwrite, setCopyOverwrite] = useState(false)
  const [copying, setCopying] = useState(false)
  const [copyError, setCopyError] = useState<string | null>(null)
  const [copyConfirmOpen, setCopyConfirmOpen] = useState(false)

  // ── Line lookup ────────────────────────────────────────────────────────────

  const lineMap = useMemo(() => {
    const map = new Map<number, string>()
    for (const line of activeLines) {
      map.set(line.lineNumber, line.lineName)
    }
    return map
  }, [activeLines])

  /** Unique LINE numbers that appear in mesins data */
  const _usedLineNumbers = useMemo(() => {
    const nums = new Set<number>()
    for (const m of mesins) {
      if (m.lineNumber > 0) nums.add(m.lineNumber)
    }
    return Array.from(nums).sort((a, b) => a - b)
  }, [mesins])

  const mesinCountByLine = useMemo(() => {
    const map = new Map<number, number>()
    for (const line of activeLines) {
      map.set(line.lineNumber, 0)
    }
    for (const mesin of mesins) {
      map.set(mesin.lineNumber, (map.get(mesin.lineNumber) ?? 0) + 1)
    }
    return map
  }, [activeLines, mesins])

  const sourceLineOptions = useMemo(() => {
    return activeLines
      .filter((line) => (mesinCountByLine.get(line.lineNumber) ?? 0) > 0)
      .sort((a, b) => a.lineNumber - b.lineNumber)
  }, [activeLines, mesinCountByLine])

  const targetLineOptions = useMemo(() => {
    return activeLines
      .filter((line) => line.lineNumber !== copySourceLine)
      .sort((a, b) => a.lineNumber - b.lineNumber)
  }, [activeLines, copySourceLine])

  // ── Filtered data ──────────────────────────────────────────────────────────

  const filteredMesins = useMemo(() => {
    return mesins.filter((m) => {
      if (statusFilter === "active" && !m.isActive) return false
      if (statusFilter === "inactive" && m.isActive) return false
      if (typeFilter !== "all" && m.mesinType !== typeFilter) return false
      const lineName = lineMap.get(m.lineNumber) ?? ""
      return fuzzyMatch(
        searchQuery,
        m.mesinCode,
        m.mesinName,
        m.mesinType,
        formatLineNumber(m.lineNumber),
        lineName,
      )
    })
  }, [mesins, searchQuery, statusFilter, typeFilter, lineMap])

  // ── Grouped for visualization ──────────────────────────────────────────────

  const groupedMesins = useMemo(() => {
    const map = new Map<number, MasterMesin[]>()
    for (const m of filteredMesins) {
      const group = map.get(m.lineNumber) ?? []
      group.push(m)
      map.set(m.lineNumber, group)
    }
    for (const [, group] of map) {
      group.sort((a, b) => a.sortOrder - b.sortOrder)
    }
    return map
  }, [filteredMesins])

  const copySourceMesins = useMemo(
    () => mesins.filter((item) => item.lineNumber === copySourceLine),
    [copySourceLine, mesins],
  )

  const copyTargetCount = useMemo(
    () => (copyTargetLine > 0 ? mesinCountByLine.get(copyTargetLine) ?? 0 : 0),
    [copyTargetLine, mesinCountByLine],
  )

  const copyAllTargetLines = useMemo(() => {
    return targetLineOptions.map((line) => line.lineNumber)
  }, [targetLineOptions])

  const copyAllTargetNonEmptyCount = useMemo(() => {
    return copyAllTargetLines.filter((lineNumber) => (mesinCountByLine.get(lineNumber) ?? 0) > 0).length
  }, [copyAllTargetLines, mesinCountByLine])

  const copyAllTargetExistingMesins = useMemo(() => {
    return copyAllTargetLines.reduce((total, lineNumber) => {
      return total + (mesinCountByLine.get(lineNumber) ?? 0)
    }, 0)
  }, [copyAllTargetLines, mesinCountByLine])

  const invalidCopyTypeNames = useMemo(() => {
    return Array.from(
      new Set(
        copySourceMesins
          .map((item) => item.mesinType.trim())
          .filter((typeName) => !activeTypeNames.includes(typeName)),
      ),
    )
  }, [activeTypeNames, copySourceMesins])

  // ── Dialog handlers ────────────────────────────────────────────────────────

  const openAddDialog = useCallback(() => {
    setEditingMesin(null)
    setForm(INITIAL_FORM)
    setFormError(null)
    setDialogOpen(true)
  }, [])

  /** Pre-fill LINE and auto-assign sortOrder when adding from a lane */
  const openAddDialogForLine = useCallback(
    (lineNumber: number) => {
      const existing = mesins.filter((m) => m.lineNumber === lineNumber)
      const maxSort =
        existing.length > 0
          ? Math.max(...existing.map((m) => m.sortOrder))
          : -1
      setEditingMesin(null)
      setForm({ ...INITIAL_FORM, lineNumber, sortOrder: maxSort + 1 })
      setFormError(null)
      setDialogOpen(true)
    },
    [mesins],
  )

  const openCopyDialog = useCallback(() => {
    const defaultSource = sourceLineOptions[0]?.lineNumber ?? 0
    const defaultTarget = activeLines.find((line) => line.lineNumber !== defaultSource)?.lineNumber ?? 0

    setCopySourceLine(defaultSource)
    setCopyTargetLine(defaultTarget)
    setCopyAllTargets(false)
    setCopyOverwrite(false)
    setCopyError(null)
    setCopyDialogOpen(true)
  }, [activeLines, sourceLineOptions])

  const handleCopyLine = useCallback(async () => {
    if (copySourceLine <= 0) {
      setCopyError("Pilih LINE sumber.")
      return
    }

    const sourceMesins = mesins.filter((item) => item.lineNumber === copySourceLine)
    if (sourceMesins.length === 0) {
      setCopyError("LINE sumber tidak memiliki data mesin.")
      return
    }

    if (!copyAllTargets) {
      if (copyTargetLine <= 0) {
        setCopyError("Pilih LINE tujuan.")
        return
      }
      if (copySourceLine === copyTargetLine) {
        setCopyError("LINE sumber dan tujuan tidak boleh sama.")
        return
      }

      const targetCount = mesinCountByLine.get(copyTargetLine) ?? 0
      if (targetCount > 0 && !copyOverwrite) {
        setCopyError("LINE tujuan berisi mesin. Aktifkan overwrite untuk mengganti seluruh isi LINE tujuan.")
        return
      }
    } else {
      if (copyAllTargetLines.length === 0) {
        setCopyError("Tidak ada LINE tujuan lain untuk dicopy.")
        return
      }

      if (copyAllTargetNonEmptyCount > 0 && !copyOverwrite) {
        setCopyError(
          `Ada ${copyAllTargetNonEmptyCount} LINE tujuan yang sudah berisi mesin. Aktifkan overwrite untuk copy ke semua LINE.`,
        )
        return
      }
    }

    const invalidTypes = Array.from(
      new Set(
        sourceMesins
          .map((item) => item.mesinType.trim())
          .filter((typeName) => !activeTypeNames.includes(typeName)),
      ),
    )
    if (invalidTypes.length > 0) {
      setCopyError(`Tipe mesin belum aktif/terdaftar: ${invalidTypes.join(", ")}.`)
      return
    }

    setCopying(true)
    setCopyError(null)

    if (!copyAllTargets) {
      const result = await copyLineMesinsToLine(projectId, copySourceLine, copyTargetLine, {
        overwrite: copyOverwrite,
      })
      if (result.error) {
        setCopyError(result.error)
        setCopying(false)
        return
      }

      setCopyConfirmOpen(false)
      setCopying(false)

      if (result.warning) {
        toast.warning(result.warning)
      }

      toast.success(
        `Berhasil ${copyOverwrite ? "overwrite" : "copy"} ${result.copiedCount} mesin dari LINE ${formatLineNumber(copySourceLine)} ke LINE ${formatLineNumber(copyTargetLine)}${
          result.layoutCopied ? " beserta layout." : "."
        }`,
      )
      return
    }

    const result = await copyLineMesinsToAllLines(projectId, copySourceLine, copyAllTargetLines, {
      overwrite: copyOverwrite,
    })

    setCopyConfirmOpen(false)
    setCopying(false)

    if (result.errors.length > 0) {
      setCopyError(result.errors.slice(0, 3).join(" "))
    }

    for (const warning of result.warnings.slice(0, 2)) {
      toast.warning(warning)
    }

    if (result.successTargets > 0) {
      toast.success(
        `Berhasil ${copyOverwrite ? "overwrite" : "copy"} ke ${result.successTargets}/${result.totalTargets} LINE (${result.copiedMesinTotal} mesin).`,
      )
    } else {
      toast.error("Tidak ada LINE yang berhasil dicopy.")
    }
  }, [
    activeTypeNames,
    copyAllTargetLines,
    copyAllTargetNonEmptyCount,
    copyAllTargets,
    copyOverwrite,
    copySourceLine,
    copyTargetLine,
    mesinCountByLine,
    mesins,
    projectId,
  ])

  const openEditDialog = useCallback((mesin: MasterMesin) => {
    setEditingMesin(mesin)
    setForm({
      mesinCode: mesin.mesinCode,
      mesinName: mesin.mesinName,
      lineNumber: mesin.lineNumber,
      mesinType: mesin.mesinType,
      sortOrder: mesin.sortOrder,
      color: mesin.color,
      isActive: mesin.isActive,
    })
    setFormError(null)
    setDialogOpen(true)
  }, [])

  const handleDeleteFromDialog = useCallback(() => {
    if (!editingMesin) return
    setDialogOpen(false)
    setDeleteTarget(editingMesin)
  }, [editingMesin])

  const handleSave = useCallback(async () => {
    if (!form.mesinCode.trim()) {
      setFormError("Kode Mesin tidak boleh kosong.")
      return
    }
    if (!form.mesinName.trim()) {
      setFormError("Nama Mesin tidak boleh kosong.")
      return
    }
    if (!form.lineNumber || form.lineNumber <= 0) {
      setFormError("Pilih LINE untuk mesin ini.")
      return
    }
    if (!form.mesinType.trim()) {
      setFormError("Pilih Tipe Mesin.")
      return
    }
    if (!activeTypeNames.includes(form.mesinType)) {
      setFormError("Tipe mesin harus dipilih dari Master Tipe Mesin.")
      return
    }

    setSaving(true)
    setFormError(null)

    if (editingMesin) {
      const result = await updateMasterMesin(
        projectId,
        editingMesin.id,
        form,
        editingMesin.mesinCode,
      )
      if (result.error) {
        setFormError(result.error)
        setSaving(false)
        return
      }
      toast.success(`Mesin "${form.mesinCode}" berhasil diperbarui.`)
    } else {
      const result = await addMasterMesin(projectId, form)
      if (result.error) {
        setFormError(result.error)
        setSaving(false)
        return
      }
      toast.success(`Mesin "${form.mesinCode}" berhasil ditambahkan.`)
    }

    setSaving(false)
    setDialogOpen(false)
  }, [activeTypeNames, projectId, form, editingMesin])

  // ── Delete handler ─────────────────────────────────────────────────────────

  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return
    setDeleting(true)

    const result = await deleteMasterMesin(projectId, deleteTarget.id)
    if (result.error) {
      toast.error(result.error)
    } else {
      toast.success(`Mesin "${deleteTarget.mesinCode}" berhasil dihapus.`)
    }

    setDeleting(false)
    setDeleteTarget(null)
  }, [projectId, deleteTarget])

  // ── Mesin type handlers ─────────────────────────────────────────────────────

  const resetTypeForm = useCallback(() => {
    setEditingType(null)
    setTypeForm(INITIAL_TYPE_FORM)
    setTypeFormError(null)
  }, [])

  const handleSaveType = useCallback(async () => {
    if (!typeForm.typeName.trim()) {
      setTypeFormError("Nama tipe mesin tidak boleh kosong.")
      return
    }

    setTypeSaving(true)
    setTypeFormError(null)

    if (editingType) {
      const result = await updateMasterMesinType(projectId, editingType.id, typeForm)
      if (result.error) {
        setTypeFormError(result.error)
        setTypeSaving(false)
        return
      }
      toast.success(`Tipe mesin "${typeForm.typeName}" berhasil diperbarui.`)
    } else {
      const result = await addMasterMesinType(projectId, typeForm)
      if (result.error) {
        setTypeFormError(result.error)
        setTypeSaving(false)
        return
      }
      toast.success(`Tipe mesin "${typeForm.typeName}" berhasil ditambahkan.`)
    }

    setTypeSaving(false)
    resetTypeForm()
  }, [editingType, projectId, resetTypeForm, typeForm])

  const handleDeleteType = useCallback(async () => {
    if (!deleteTypeTarget) return
    setDeletingType(true)

    const result = await deleteMasterMesinType(projectId, deleteTypeTarget.id)
    if (result.error) {
      toast.error(result.error)
    } else {
      toast.success(`Tipe mesin "${deleteTypeTarget.typeName}" berhasil dihapus.`)
    }

    setDeletingType(false)
    setDeleteTypeTarget(null)

    if (editingType?.id === deleteTypeTarget.id) {
      resetTypeForm()
    }
  }, [deleteTypeTarget, editingType?.id, projectId, resetTypeForm])

  // ── Render: Loading / Error ────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-muted-foreground" />
        <span className="text-sm text-muted-foreground">Memuat data mesin...</span>
      </div>
    )
  }

  if (error) {
    return (
      <Card>
        <CardContent className="flex items-center gap-3 py-8">
          <AlertCircle className="h-5 w-5 text-destructive" />
          <p className="text-sm text-destructive">{error}</p>
        </CardContent>
      </Card>
    )
  }

  // ── Render: Main ───────────────────────────────────────────────────────────

  return (
    <div className="space-y-4">
      {/* Header + Add button */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-semibold">Master Data Mesin</h3>
          <p className="text-xs text-muted-foreground">
            Kelola data mesin produksi. Drag node untuk reposisi, hubungkan mesin dengan drag dari titik koneksi.
          </p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <Button variant="outline" onClick={openCopyDialog} size="sm" className="w-full sm:w-auto">
            <Copy className="mr-1.5 h-4 w-4" />
            Copy LINE
          </Button>
          <Button variant="outline" onClick={() => setTypeDialogOpen(true)} size="sm" className="w-full sm:w-auto">
            <Plus className="mr-1.5 h-4 w-4" />
            Kelola Tipe
          </Button>
          <Button onClick={openAddDialog} size="sm" className="w-full sm:w-auto">
            <Cog className="mr-1.5 h-4 w-4" />
            Tambah Mesin
          </Button>
        </div>
      </div>

      {mesinTypeError ? (
        <Card>
          <CardContent className="flex items-center gap-3 py-3">
            <AlertCircle className="h-4 w-4 text-destructive" />
            <p className="text-xs text-destructive">{mesinTypeError}</p>
          </CardContent>
        </Card>
      ) : null}

      {/* Search + Filters */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Cari kode, nama, tipe, atau LINE..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 text-sm"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
            <SelectTrigger className="w-full sm:w-[130px] text-sm">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Status</SelectItem>
              <SelectItem value="active">Aktif</SelectItem>
              <SelectItem value="inactive">Nonaktif</SelectItem>
            </SelectContent>
          </Select>

          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-full sm:w-[130px] text-sm">
              <SelectValue placeholder="Tipe" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Tipe</SelectItem>
              {mesinTypeMaster.map((type) => (
                <SelectItem key={type.id} value={type.typeName}>{type.typeName}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Visualization / Empty state */}
      {mesins.length === 0 ? (
        <EmptyState onAdd={openAddDialog} hasLines={activeLines.length > 0} />
      ) : filteredMesins.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center">
            <Search className="mx-auto mb-2 h-8 w-8 text-muted-foreground/50" />
            <p className="text-sm text-muted-foreground">
              Tidak ada mesin yang cocok dengan filter.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          <MesinFlowVisualization
            projectId={projectId}
            groupedMesins={groupedMesins}
            lineMap={lineMap}
            allActiveLines={activeLines}
            onEdit={openEditDialog}
            onAddToLine={openAddDialogForLine}
          />
          <p className="text-xs text-muted-foreground">
            Menampilkan {filteredMesins.length} dari {mesins.length} mesin
          </p>
        </>
      )}

      {/* ── Add/Edit Dialog ─────────────────────────────────────────────────── */}
      <Dialog
        open={copyDialogOpen}
        onOpenChange={(open) => {
          setCopyDialogOpen(open)
          if (!open) {
            setCopyError(null)
            setCopyConfirmOpen(false)
          }
        }}
      >
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>Copy Mesin Antar LINE</DialogTitle>
            <DialogDescription>
              Copy semua mesin dari LINE sumber ke LINE tujuan, termasuk layout kanvas.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {copyError ? (
              <div className="flex items-center gap-2 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {copyError}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label>LINE Sumber</Label>
              <Select
                value={copySourceLine > 0 ? String(copySourceLine) : ""}
                onValueChange={(value) => {
                  const source = Number(value)
                  setCopySourceLine(source)
                  const nextTarget = activeLines.find((line) => line.lineNumber !== source)
                  setCopyTargetLine(nextTarget?.lineNumber ?? 0)
                  setCopyOverwrite(false)
                  setCopyError(null)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Pilih LINE sumber" />
                </SelectTrigger>
                <SelectContent>
                  {sourceLineOptions.map((line) => (
                    <SelectItem key={line.id} value={String(line.lineNumber)}>
                      LINE {formatLineNumber(line.lineNumber)} — {line.lineName} ({mesinCountByLine.get(line.lineNumber) ?? 0} mesin)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-2 rounded-md border px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <Label htmlFor="copyAllTargets" className="cursor-pointer">
                  Copy ke semua LINE tujuan
                </Label>
                <p className="text-xs text-muted-foreground">
                  Menyalin dari LINE sumber ke semua LINE lain sekaligus.
                </p>
              </div>
              <Switch
                id="copyAllTargets"
                checked={copyAllTargets}
                onCheckedChange={(checked) => {
                  setCopyAllTargets(checked)
                  setCopyError(null)
                }}
              />
            </div>

            {copyAllTargets ? (
              <div className="space-y-1.5">
                <Label>Target Semua LINE</Label>
                <div className="rounded-md border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                  <p>
                    Jumlah LINE tujuan: <strong>{copyAllTargetLines.length}</strong>
                  </p>
                  <p>
                    LINE berisi mesin: <strong>{copyAllTargetNonEmptyCount}</strong>
                  </p>
                  <p>
                    Total mesin existing di tujuan: <strong>{copyAllTargetExistingMesins}</strong>
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label>LINE Tujuan</Label>
                <Select
                  value={copyTargetLine > 0 ? String(copyTargetLine) : ""}
                  onValueChange={(value) => {
                    setCopyTargetLine(Number(value))
                    setCopyOverwrite(false)
                    setCopyError(null)
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Pilih LINE tujuan" />
                  </SelectTrigger>
                  <SelectContent>
                    {targetLineOptions.map((line) => (
                      <SelectItem key={line.id} value={String(line.lineNumber)}>
                        LINE {formatLineNumber(line.lineNumber)} — {line.lineName} ({mesinCountByLine.get(line.lineNumber) ?? 0} mesin)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="flex flex-col gap-2 rounded-md border px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <Label htmlFor="copyOverwrite" className="cursor-pointer">
                  Overwrite LINE tujuan
                </Label>
                <p className="text-xs text-muted-foreground">
                  Jika aktif, semua mesin di LINE tujuan akan dihapus lalu diganti dari LINE sumber.
                </p>
              </div>
              <Switch
                id="copyOverwrite"
                checked={copyOverwrite}
                onCheckedChange={(checked) => {
                  setCopyOverwrite(checked)
                  setCopyError(null)
                }}
              />
            </div>

            <div className="rounded-md border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
              <p>
                Mesin sumber: <strong>{copySourceMesins.length}</strong>
              </p>
              {copyAllTargets ? (
                <>
                  <p>
                    Total LINE tujuan: <strong>{copyAllTargetLines.length}</strong>
                  </p>
                  <p>
                    LINE tujuan berisi mesin: <strong>{copyAllTargetNonEmptyCount}</strong>
                  </p>
                </>
              ) : (
                <p>
                  Mesin tujuan saat ini: <strong>{copyTargetCount}</strong>
                </p>
              )}
              <p>Layout kanvas akan ikut dicopy (posisi + koneksi + waypoints).</p>
            </div>

            {invalidCopyTypeNames.length > 0 ? (
              <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700">
                Tipe mesin sumber belum aktif/terdaftar: {invalidCopyTypeNames.join(", ")}. Aktifkan atau tambah tipe dulu.
              </div>
            ) : null}

            {!copyAllTargets && copyTargetCount > 0 && !copyOverwrite ? (
              <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700">
                LINE tujuan berisi {copyTargetCount} mesin. Aktifkan overwrite untuk melanjutkan.
              </div>
            ) : null}

            {copyAllTargets && copyAllTargetNonEmptyCount > 0 && !copyOverwrite ? (
              <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700">
                Ada {copyAllTargetNonEmptyCount} LINE tujuan yang sudah berisi mesin. Aktifkan overwrite untuk copy ke semua LINE.
              </div>
            ) : null}
          </div>

          <DialogFooter className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <DialogClose asChild>
              <Button variant="outline" disabled={copying}>Batal</Button>
            </DialogClose>
            <Button
              onClick={() => {
                if (!copyAllTargets && copyTargetCount > 0 && copyOverwrite) {
                  setCopyConfirmOpen(true)
                  return
                }
                if (copyAllTargets && copyAllTargetNonEmptyCount > 0 && copyOverwrite) {
                  setCopyConfirmOpen(true)
                  return
                }
                void handleCopyLine()
              }}
              disabled={
                copying ||
                copySourceLine <= 0 ||
                (!copyAllTargets && copyTargetLine <= 0) ||
                (copyAllTargets && copyAllTargetLines.length <= 0) ||
                (!copyAllTargets && copyTargetCount > 0 && !copyOverwrite) ||
                (copyAllTargets && copyAllTargetNonEmptyCount > 0 && !copyOverwrite) ||
                invalidCopyTypeNames.length > 0
              }
            >
              {copying ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Copy className="mr-1.5 h-4 w-4" />}
              {copyAllTargets
                ? copyOverwrite
                  ? "Copy Semua / Overwrite"
                  : "Copy ke Semua LINE"
                : copyOverwrite
                  ? "Copy / Overwrite"
                  : "Copy Sekarang"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={copyConfirmOpen} onOpenChange={setCopyConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {copyAllTargets
                ? `Overwrite semua LINE tujuan (${copyAllTargetNonEmptyCount} LINE)?`
                : `Overwrite LINE ${formatLineNumber(copyTargetLine)}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {copyAllTargets ? (
                <>
                  Semua mesin di seluruh LINE tujuan ({copyAllTargetExistingMesins} mesin) akan dihapus permanen dan
                  diganti dari LINE sumber. Layout setiap LINE tujuan juga akan ditimpa layout dari LINE sumber.
                </>
              ) : (
                <>
                  Semua mesin di LINE tujuan ({copyTargetCount} mesin) akan dihapus permanen dan diganti dari LINE sumber.
                  Layout LINE tujuan juga akan ditimpa layout dari LINE sumber.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={copying}>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleCopyLine()}
              disabled={copying}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {copying ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
              Ya, Overwrite
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Add/Edit Dialog ─────────────────────────────────────────────────── */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>
              {editingMesin ? `Edit Mesin ${editingMesin.mesinCode}` : "Tambah Mesin Baru"}
            </DialogTitle>
            <DialogDescription>
              {editingMesin
                ? "Perbarui informasi mesin produksi."
                : "Masukkan detail mesin produksi baru."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {formError && (
              <div className="flex items-center gap-2 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {formError}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="mesinCode">Kode Mesin</Label>
              <Input
                id="mesinCode"
                value={form.mesinCode}
                onChange={(e) => setForm((f) => ({ ...f, mesinCode: e.target.value }))}
                placeholder="Contoh: MP12, OVEN-19, ATM-23"
                className="font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mesinName">Nama Mesin</Label>
              <Input
                id="mesinName"
                value={form.mesinName}
                onChange={(e) => setForm((f) => ({ ...f, mesinName: e.target.value }))}
                placeholder="Contoh: Mesin Packing 12, Oven Lini 19"
              />
            </div>

            <div className="space-y-1.5">
              <Label>LINE</Label>
              <Select
                value={form.lineNumber > 0 ? String(form.lineNumber) : ""}
                onValueChange={(v) => setForm((f) => ({ ...f, lineNumber: Number(v) }))}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Pilih LINE..." />
                </SelectTrigger>
                <SelectContent>
                  {activeLines.map((line) => (
                    <SelectItem key={line.id} value={String(line.lineNumber)}>
                      <span className="font-mono mr-1">{formatLineNumber(line.lineNumber)}</span>
                      <span className="text-muted-foreground">— {line.lineName}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {activeLines.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  Belum ada LINE aktif. Tambahkan LINE di tab Master Data &gt; LINE.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Tipe Mesin</Label>
              <Select
                value={activeTypeNames.includes(form.mesinType) ? form.mesinType : ""}
                onValueChange={(value) => setForm((f) => ({ ...f, mesinType: value }))}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder={mesinTypeLoading ? "Memuat tipe..." : "Pilih Tipe Mesin..."} />
                </SelectTrigger>
                <SelectContent>
                  {activeMesinTypes.map((type) => (
                    <SelectItem key={type.id} value={type.typeName}>
                      {type.typeName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {!mesinTypeLoading && activeMesinTypes.length === 0 ? (
                <p className="text-xs text-amber-600">
                  Belum ada tipe aktif. Tambahkan dulu di tombol <strong>Kelola Tipe</strong>.
                </p>
              ) : null}
              {form.mesinType && !activeTypeNames.includes(form.mesinType) ? (
                <p className="text-xs text-amber-600">Tipe lama tidak valid. Pilih ulang dari daftar tipe aktif.</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label>Warna</Label>
              <div className="flex flex-wrap gap-2">
                {MESIN_COLOR_PRESETS.map((preset) => (
                  <button
                    key={preset.value || "default"}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, color: preset.value }))}
                    className={cn(
                      "flex h-7 w-7 items-center justify-center rounded-full transition-all",
                      preset.value === ""
                        ? "border-2 border-dashed border-muted-foreground/30"
                        : "border-2 border-transparent",
                      form.color === preset.value && "ring-2 ring-offset-2 ring-primary",
                    )}
                    style={preset.value ? { backgroundColor: preset.value } : undefined}
                    title={preset.label}
                  >
                    {form.color === preset.value && (
                      <Check
                        className={cn(
                          "h-3.5 w-3.5",
                          preset.value ? "text-white" : "text-muted-foreground",
                        )}
                      />
                    )}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Warna outline mesin di visualisasi. Default mengikuti status aktif/nonaktif.
              </p>
            </div>

            <div className="flex items-center justify-between rounded-md border px-3 py-2.5">
              <div>
                <Label htmlFor="mesinIsActive" className="cursor-pointer">Status</Label>
                <p className="text-xs text-muted-foreground">
                  {form.isActive ? "Mesin aktif dan beroperasi" : "Mesin nonaktif, tidak ditampilkan di daftar pilihan"}
                </p>
              </div>
              <Switch
                id="mesinIsActive"
                checked={form.isActive}
                onCheckedChange={(checked) => setForm((f) => ({ ...f, isActive: checked }))}
              />
            </div>
          </div>

          <DialogFooter className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            {editingMesin && (
              <Button
                type="button"
                variant="destructive"
                className="sm:mr-auto"
                onClick={handleDeleteFromDialog}
                disabled={saving}
              >
                Hapus Mesin
              </Button>
            )}
            <DialogClose asChild>
              <Button variant="outline" disabled={saving}>
                Batal
              </Button>
            </DialogClose>
            <Button onClick={handleSave} disabled={saving}>
              {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              {editingMesin ? "Simpan Perubahan" : "Tambah Mesin"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={typeDialogOpen}
        onOpenChange={(open) => {
          setTypeDialogOpen(open)
          if (!open) resetTypeForm()
        }}
      >
        <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-[620px]">
          <DialogHeader>
            <DialogTitle>Kelola Tipe Mesin</DialogTitle>
            <DialogDescription>
              Tambah, ubah, dan atur status tipe mesin. Tipe yang masih dipakai mesin tidak bisa dihapus.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {typeFormError ? (
              <div className="flex items-center gap-2 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {typeFormError}
              </div>
            ) : null}

            <div className="grid gap-3 rounded-md border p-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <div className="space-y-2">
                <Label htmlFor="mesinTypeName">Nama Tipe</Label>
                <Input
                  id="mesinTypeName"
                  value={typeForm.typeName}
                  onChange={(event) => setTypeForm((prev) => ({ ...prev, typeName: event.target.value }))}
                  placeholder="Contoh: Packing, Oven, Depositor"
                />
                <div className="flex items-center justify-between rounded-md border px-3 py-2">
                  <div>
                    <Label htmlFor="mesinTypeIsActive" className="cursor-pointer">Status</Label>
                    <p className="text-xs text-muted-foreground">{typeForm.isActive ? "Aktif" : "Nonaktif"}</p>
                  </div>
                  <Switch
                    id="mesinTypeIsActive"
                    checked={typeForm.isActive}
                    onCheckedChange={(checked) => setTypeForm((prev) => ({ ...prev, isActive: checked }))}
                  />
                </div>
              </div>

              <div className="flex gap-2 sm:flex-col">
                <Button type="button" onClick={() => void handleSaveType()} disabled={typeSaving} className="flex-1 sm:w-[120px]">
                  {typeSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  {editingType ? "Simpan" : "Tambah"}
                </Button>
                <Button type="button" variant="outline" onClick={resetTypeForm} disabled={typeSaving} className="flex-1 sm:w-[120px]">
                  Reset
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium">Daftar Tipe</p>
              {mesinTypeMaster.length === 0 ? (
                <p className="text-xs text-muted-foreground">Belum ada tipe mesin. Tambahkan tipe pertama.</p>
              ) : (
                <div className="overflow-x-auto rounded-md border">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40 text-left">
                      <tr>
                        <th className="px-3 py-2 font-medium">Nama</th>
                        <th className="px-3 py-2 font-medium">Status</th>
                        <th className="px-3 py-2 text-right font-medium">Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {mesinTypeMaster.map((type) => (
                        <tr key={type.id} className="border-t">
                          <td className="px-3 py-2">{type.typeName}</td>
                          <td className="px-3 py-2">
                            <Badge variant={type.isActive ? "default" : "secondary"}>
                              {type.isActive ? "Aktif" : "Nonaktif"}
                            </Badge>
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex items-center justify-end gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setEditingType(type)
                                  setTypeForm({ typeName: type.typeName, isActive: type.isActive })
                                  setTypeFormError(null)
                                }}
                              >
                                Edit
                              </Button>
                              <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                onClick={() => setDeleteTypeTarget(type)}
                              >
                                <Trash2 className="mr-1 h-3.5 w-3.5" />
                                Hapus
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ── Delete Confirmation ─────────────────────────────────────────────── */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Mesin {deleteTarget?.mesinCode}?</AlertDialogTitle>
            <AlertDialogDescription>
              Mesin <strong>{deleteTarget?.mesinName}</strong> akan dihapus permanen.
              Data yang sudah menggunakan mesin ini tidak akan terpengaruh,
              tetapi mesin ini tidak akan tersedia lagi di daftar master.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deleteTypeTarget} onOpenChange={(open) => !open && setDeleteTypeTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Tipe &quot;{deleteTypeTarget?.typeName}&quot;?</AlertDialogTitle>
            <AlertDialogDescription>
              Tipe yang masih dipakai mesin tidak bisa dihapus. Jika tipe ini tidak dipakai, proses hapus bersifat permanen.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingType}>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteType}
              disabled={deletingType}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deletingType ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
              Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

// ── Empty state ────────────────────────────────────────────────────────────────

function EmptyState({ onAdd, hasLines }: { onAdd: () => void; hasLines: boolean }) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center justify-center py-16 text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-muted">
          <Cog className="h-7 w-7 text-muted-foreground" />
        </div>
        <h4 className="mb-1 text-sm font-semibold">Belum Ada Data Mesin</h4>
        <p className="mb-4 max-w-[280px] text-xs text-muted-foreground">
          {hasLines
            ? "Tambahkan mesin produksi untuk mengelola peralatan di setiap LINE."
            : "Tambahkan LINE terlebih dahulu di tab Master Data > LINE, kemudian tambahkan mesin."}
        </p>
        <Button onClick={onAdd} size="sm" disabled={!hasLines}>
          <Cog className="mr-1.5 h-4 w-4" />
          Tambah Mesin Pertama
        </Button>
      </CardContent>
    </Card>
  )
}
