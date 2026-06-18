"use client"

import { useCallback, useMemo, useState } from "react"
import {
  AlertCircle,
  Cog,
  Copy,
  Loader2,
  Plus,
  Search,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  type MasterMesinType,
  type MasterMesinTypeFormData,
  addMasterMesinType,
  deleteMasterMesinType,
  updateMasterMesinType,
} from "@/features/production-flow/data/master/master-mesin-type-firestore"
import {
  copyLineMesinsToAllLines,
  copyLineMesinsToLine,
} from "@/features/production-flow/data/master/master-mesin-copy-firestore"
import {
  type MasterMesin,
  type MasterMesinFormData,
  addMasterMesin,
  deleteMasterMesin,
  updateMasterMesin,
} from "@/features/production-flow/data/master/master-mesin-firestore"
import { useMasterLines } from "@/features/production-flow/ui/hooks/use-master-lines"
import { useMasterMesinTypes } from "@/features/production-flow/ui/hooks/use-master-mesin-types"
import { useMasterMesins } from "@/features/production-flow/ui/hooks/use-master-mesins"
import {
  CopyLineDialog,
  DeleteMesinDialog,
  DeleteMesinTypeDialog,
  MesinFormDialog,
  MesinTypeDialog,
} from "@/features/production-flow/ui/components/master-data/master-mesin-tab-dialogs"
import {
  EmptyState,
  formatLineNumber,
  fuzzyMatch,
  INITIAL_FORM,
  INITIAL_TYPE_FORM,
  type StatusFilter,
} from "@/features/production-flow/ui/components/master-data/master-mesin-tab-helpers"

import { MesinFlowVisualization } from "../mesin-flow/mesin-flow-visualization"

// ── Component ──────────────────────────────────────────────────────────────────

interface MasterMesinTabProps {
  projectId: string
}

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

      {/* ── Dialogs ─────────────────────────────────────────────────────────── */}

      <CopyLineDialog
        open={copyDialogOpen}
        onOpenChange={setCopyDialogOpen}
        copyError={copyError}
        setCopyError={setCopyError}
        copySourceLine={copySourceLine}
        setCopySourceLine={setCopySourceLine}
        copyTargetLine={copyTargetLine}
        setCopyTargetLine={setCopyTargetLine}
        copyAllTargets={copyAllTargets}
        setCopyAllTargets={setCopyAllTargets}
        copyOverwrite={copyOverwrite}
        setCopyOverwrite={setCopyOverwrite}
        copying={copying}
        copyConfirmOpen={copyConfirmOpen}
        setCopyConfirmOpen={setCopyConfirmOpen}
        sourceLineOptions={sourceLineOptions}
        targetLineOptions={targetLineOptions}
        mesinCountByLine={mesinCountByLine}
        copySourceMesins={copySourceMesins}
        copyTargetCount={copyTargetCount}
        copyAllTargetLines={copyAllTargetLines}
        copyAllTargetNonEmptyCount={copyAllTargetNonEmptyCount}
        copyAllTargetExistingMesins={copyAllTargetExistingMesins}
        invalidCopyTypeNames={invalidCopyTypeNames}
        activeLines={activeLines}
        handleCopyLine={handleCopyLine}
      />

      <MesinFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editingMesin={editingMesin}
        form={form}
        setForm={setForm}
        formError={formError}
        saving={saving}
        handleSave={handleSave}
        handleDeleteFromDialog={handleDeleteFromDialog}
        activeLines={activeLines}
        activeMesinTypes={activeMesinTypes}
        activeTypeNames={activeTypeNames}
        mesinTypeLoading={mesinTypeLoading}
      />

      <MesinTypeDialog
        open={typeDialogOpen}
        onOpenChange={setTypeDialogOpen}
        editingType={editingType}
        typeForm={typeForm}
        setTypeForm={setTypeForm}
        typeFormError={typeFormError}
        typeSaving={typeSaving}
        mesinTypeMaster={mesinTypeMaster}
        handleSaveType={handleSaveType}
        resetTypeForm={resetTypeForm}
        setEditingType={setEditingType}
        setTypeFormError={setTypeFormError}
        setDeleteTypeTarget={setDeleteTypeTarget}
      />

      <DeleteMesinDialog
        deleteTarget={deleteTarget}
        setDeleteTarget={setDeleteTarget}
        deleting={deleting}
        handleDelete={handleDelete}
      />

      <DeleteMesinTypeDialog
        deleteTypeTarget={deleteTypeTarget}
        setDeleteTypeTarget={setDeleteTypeTarget}
        deletingType={deletingType}
        handleDeleteType={handleDeleteType}
      />
    </div>
  )
}
