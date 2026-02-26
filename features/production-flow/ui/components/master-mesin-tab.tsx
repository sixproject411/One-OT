"use client"

import { useCallback, useMemo, useState } from "react"
import {
  AlertCircle,
  Cog,
  Edit,
  Loader2,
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  type MasterMesin,
  type MasterMesinFormData,
  addMasterMesin,
  deleteMasterMesin,
  updateMasterMesin,
} from "@/features/production-flow/data/master-mesin-firestore"
import { useMasterLines } from "@/features/production-flow/hooks/use-master-lines"
import { useMasterMesins } from "@/features/production-flow/hooks/use-master-mesins"
import { cn } from "@/lib/utils"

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

// ── Component ──────────────────────────────────────────────────────────────────

export function MasterMesinTab({ projectId }: MasterMesinTabProps) {
  const { mesins, mesinTypes, loading, error } = useMasterMesins(projectId)
  const { activeLines } = useMasterLines(projectId)

  // Filters
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")
  const [typeFilter, setTypeFilter] = useState("all")
  const [lineFilter, setLineFilter] = useState("all")

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingMesin, setEditingMesin] = useState<MasterMesin | null>(null)
  const [form, setForm] = useState<MasterMesinFormData>(INITIAL_FORM)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Delete state
  const [deleteTarget, setDeleteTarget] = useState<MasterMesin | null>(null)
  const [deleting, setDeleting] = useState(false)

  // ── Line lookup ────────────────────────────────────────────────────────────

  const lineMap = useMemo(() => {
    const map = new Map<number, string>()
    for (const line of activeLines) {
      map.set(line.lineNumber, line.lineName)
    }
    return map
  }, [activeLines])

  /** Unique LINE numbers that appear in mesins data, for filter dropdown */
  const usedLineNumbers = useMemo(() => {
    const nums = new Set<number>()
    for (const m of mesins) {
      if (m.lineNumber > 0) nums.add(m.lineNumber)
    }
    return Array.from(nums).sort((a, b) => a - b)
  }, [mesins])

  // ── Filtered data ──────────────────────────────────────────────────────────

  const filteredMesins = useMemo(() => {
    return mesins.filter((m) => {
      if (statusFilter === "active" && !m.isActive) return false
      if (statusFilter === "inactive" && m.isActive) return false
      if (typeFilter !== "all" && m.mesinType !== typeFilter) return false
      if (lineFilter !== "all" && String(m.lineNumber) !== lineFilter) return false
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
  }, [mesins, searchQuery, statusFilter, typeFilter, lineFilter, lineMap])

  // ── Dialog handlers ────────────────────────────────────────────────────────

  const openAddDialog = useCallback(() => {
    setEditingMesin(null)
    setForm(INITIAL_FORM)
    setFormError(null)
    setDialogOpen(true)
  }, [])

  const openEditDialog = useCallback((mesin: MasterMesin) => {
    setEditingMesin(mesin)
    setForm({
      mesinCode: mesin.mesinCode,
      mesinName: mesin.mesinName,
      lineNumber: mesin.lineNumber,
      mesinType: mesin.mesinType,
      isActive: mesin.isActive,
    })
    setFormError(null)
    setDialogOpen(true)
  }, [])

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
  }, [projectId, form, editingMesin])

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
            Kelola data mesin produksi. Setiap mesin dikaitkan dengan satu LINE.
          </p>
        </div>
        <Button onClick={openAddDialog} size="sm" className="w-full sm:w-auto">
          <Cog className="mr-1.5 h-4 w-4" />
          Tambah Mesin
        </Button>
      </div>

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
            <SelectTrigger className="w-[calc(50%-4px)] sm:w-[130px] text-sm">
              <SelectValue placeholder="Tipe" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Tipe</SelectItem>
              {mesinTypes.map((t) => (
                <SelectItem key={t} value={t}>{t}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={lineFilter} onValueChange={setLineFilter}>
            <SelectTrigger className="w-[calc(50%-4px)] sm:w-[130px] text-sm">
              <SelectValue placeholder="LINE" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua LINE</SelectItem>
              {usedLineNumbers.map((n) => (
                <SelectItem key={n} value={String(n)}>
                  LINE {formatLineNumber(n)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Table / Empty state */}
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
          {/* Desktop table */}
          <div className="hidden sm:block">
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[110px]">Kode Mesin</TableHead>
                      <TableHead>Nama Mesin</TableHead>
                      <TableHead className="w-[140px]">LINE</TableHead>
                      <TableHead className="hidden md:table-cell w-[120px]">Tipe</TableHead>
                      <TableHead className="w-[90px]">Status</TableHead>
                      <TableHead className="w-[100px] text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredMesins.map((mesin) => {
                      const lineName = lineMap.get(mesin.lineNumber)
                      return (
                        <TableRow key={mesin.id}>
                          <TableCell className="font-mono text-sm font-medium">
                            {mesin.mesinCode}
                          </TableCell>
                          <TableCell>
                            <div className="min-w-0">
                              <span className="font-medium">{mesin.mesinName}</span>
                              {/* Show tipe inline on tablet when column hidden */}
                              {mesin.mesinType && (
                                <span className="ml-2 md:hidden">
                                  <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                                    {mesin.mesinType}
                                  </Badge>
                                </span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1.5">
                              <Badge variant="outline" className="font-mono text-xs px-1.5 py-0">
                                {formatLineNumber(mesin.lineNumber)}
                              </Badge>
                              {lineName && (
                                <span className="hidden lg:inline truncate text-xs text-muted-foreground">
                                  {lineName}
                                </span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="hidden md:table-cell">
                            {mesin.mesinType ? (
                              <Badge variant="outline" className="text-xs">{mesin.mesinType}</Badge>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={mesin.isActive ? "default" : "secondary"}
                              className={cn(
                                "text-xs",
                                mesin.isActive
                                  ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-900/40 dark:text-emerald-400"
                                  : "bg-gray-100 text-gray-500 hover:bg-gray-100 dark:bg-gray-800 dark:text-gray-400",
                              )}
                            >
                              {mesin.isActive ? "Aktif" : "Nonaktif"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => openEditDialog(mesin)}
                              >
                                <Edit className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-destructive hover:text-destructive"
                                onClick={() => setDeleteTarget(mesin)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>

          {/* Mobile card layout */}
          <div className="flex flex-col gap-2 sm:hidden">
            {filteredMesins.map((mesin) => {
              const lineName = lineMap.get(mesin.lineNumber)
              return (
                <Card key={mesin.id}>
                  <CardContent className="flex items-center justify-between p-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="flex h-9 shrink-0 items-center justify-center rounded-md bg-muted px-2 font-mono text-xs font-semibold">
                        {mesin.mesinCode}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{mesin.mesinName}</p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1">
                          <Badge variant="outline" className="font-mono text-[10px] px-1.5 py-0">
                            LINE {formatLineNumber(mesin.lineNumber)}
                            {lineName && ` - ${lineName}`}
                          </Badge>
                          {mesin.mesinType && (
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                              {mesin.mesinType}
                            </Badge>
                          )}
                          <Badge
                            variant={mesin.isActive ? "default" : "secondary"}
                            className={cn(
                              "text-[10px] px-1.5 py-0",
                              mesin.isActive
                                ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-900/40 dark:text-emerald-400"
                                : "bg-gray-100 text-gray-500 hover:bg-gray-100 dark:bg-gray-800 dark:text-gray-400",
                            )}
                          >
                            {mesin.isActive ? "Aktif" : "Nonaktif"}
                          </Badge>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEditDialog(mesin)}>
                        <Edit className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={() => setDeleteTarget(mesin)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>

          {/* Footer count */}
          <p className="text-xs text-muted-foreground">
            Menampilkan {filteredMesins.length} dari {mesins.length} mesin
          </p>
        </>
      )}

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
              <Label htmlFor="mesinType">Tipe Mesin</Label>
              <Input
                id="mesinType"
                value={form.mesinType}
                onChange={(e) => setForm((f) => ({ ...f, mesinType: e.target.value }))}
                placeholder="Contoh: Packing, Oven, ATM, Depositor"
                list="mesin-type-suggestions"
              />
              {mesinTypes.length > 0 && (
                <datalist id="mesin-type-suggestions">
                  {mesinTypes.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
              )}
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
