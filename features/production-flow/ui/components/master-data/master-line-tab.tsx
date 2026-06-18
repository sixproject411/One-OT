"use client"

import { useCallback, useMemo, useState } from "react"
import {
  AlertCircle,
  Edit,
  Loader2,
  PackagePlus,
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
  type MasterLine,
  type MasterLineFormData,
  addMasterLine,
  deleteMasterLine,
  updateMasterLine,
} from "@/features/production-flow/data/master/master-line-firestore"
import { useMasterLines } from "@/features/production-flow/ui/hooks/use-master-lines"
import { cn } from "@/lib/utils"

// ── Types ──────────────────────────────────────────────────────────────────────

interface MasterLineTabProps {
  projectId: string
}

type StatusFilter = "all" | "active" | "inactive"

const INITIAL_FORM: MasterLineFormData = {
  lineNumber: 0,
  lineName: "",
  category: "",
  isActive: true,
}

// ── Fuzzy search helper ────────────────────────────────────────────────────────

function fuzzyMatch(query: string, ...targets: string[]): boolean {
  if (!query) return true
  const lower = query.toLowerCase()
  return targets.some((t) => t.toLowerCase().includes(lower))
}

// ── Component ──────────────────────────────────────────────────────────────────

export function MasterLineTab({ projectId }: MasterLineTabProps) {
  const { lines, categories, loading, error } = useMasterLines(projectId)

  // Filters
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")
  const [categoryFilter, setCategoryFilter] = useState("all")

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingLine, setEditingLine] = useState<MasterLine | null>(null)
  const [form, setForm] = useState<MasterLineFormData>(INITIAL_FORM)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Delete state
  const [deleteTarget, setDeleteTarget] = useState<MasterLine | null>(null)
  const [deleting, setDeleting] = useState(false)

  // ── Filtered data ──────────────────────────────────────────────────────────

  const filteredLines = useMemo(() => {
    return lines.filter((line) => {
      if (
        statusFilter === "active" && !line.isActive ||
        statusFilter === "inactive" && line.isActive
      ) {
        return false
      }
      if (categoryFilter !== "all" && line.category !== categoryFilter) {
        return false
      }
      return fuzzyMatch(
        searchQuery,
        String(line.lineNumber),
        line.lineName,
        line.category,
      )
    })
  }, [lines, searchQuery, statusFilter, categoryFilter])

  // ── Dialog handlers ────────────────────────────────────────────────────────

  const openAddDialog = useCallback(() => {
    setEditingLine(null)
    setForm(INITIAL_FORM)
    setFormError(null)
    setDialogOpen(true)
  }, [])

  const openEditDialog = useCallback((line: MasterLine) => {
    setEditingLine(line)
    setForm({
      lineNumber: line.lineNumber,
      lineName: line.lineName,
      category: line.category,
      isActive: line.isActive,
    })
    setFormError(null)
    setDialogOpen(true)
  }, [])

  const handleSave = useCallback(async () => {
    if (form.lineNumber <= 0) {
      setFormError("Nomor LINE harus lebih dari 0.")
      return
    }
    if (!form.lineName.trim()) {
      setFormError("Nama LINE tidak boleh kosong.")
      return
    }

    setSaving(true)
    setFormError(null)

    if (editingLine) {
      const result = await updateMasterLine(
        projectId,
        editingLine.id,
        form,
        editingLine.lineNumber,
      )
      if (result.error) {
        setFormError(result.error)
        setSaving(false)
        return
      }
      toast.success(`LINE ${form.lineNumber} berhasil diperbarui.`)
    } else {
      const result = await addMasterLine(projectId, form)
      if (result.error) {
        setFormError(result.error)
        setSaving(false)
        return
      }
      toast.success(`LINE ${form.lineNumber} berhasil ditambahkan.`)
    }

    setSaving(false)
    setDialogOpen(false)
  }, [projectId, form, editingLine])

  // ── Delete handler ─────────────────────────────────────────────────────────

  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return
    setDeleting(true)

    const result = await deleteMasterLine(projectId, deleteTarget.id)
    if (result.error) {
      toast.error(result.error)
    } else {
      toast.success(`LINE ${deleteTarget.lineNumber} berhasil dihapus.`)
    }

    setDeleting(false)
    setDeleteTarget(null)
  }, [projectId, deleteTarget])

  // ── Render ─────────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-muted-foreground" />
        <span className="text-sm text-muted-foreground">Memuat data LINE...</span>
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

  return (
    <div className="space-y-4">
      {/* Header + Add button */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-semibold">Master Data LINE</h3>
          <p className="text-xs text-muted-foreground">
            Kelola data LINE produksi. Tab Input dan Laporan akan aktif setelah LINE ditambahkan.
          </p>
        </div>
        <Button onClick={openAddDialog} size="sm" className="w-full sm:w-auto">
          <PackagePlus className="mr-1.5 h-4 w-4" />
          Tambah LINE
        </Button>
      </div>

      {/* Search + Filters */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Cari nomor, nama, atau kategori..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 text-sm"
          />
        </div>
        <div className="flex gap-2">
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
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="w-full sm:w-[150px] text-sm">
              <SelectValue placeholder="Kategori" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Kategori</SelectItem>
              {categories.map((cat) => (
                <SelectItem key={cat} value={cat}>
                  {cat}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Table / Empty state */}
      {lines.length === 0 ? (
        <EmptyState onAdd={openAddDialog} />
      ) : filteredLines.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center">
            <Search className="mx-auto mb-2 h-8 w-8 text-muted-foreground/50" />
            <p className="text-sm text-muted-foreground">
              Tidak ada LINE yang cocok dengan filter.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Desktop table (hidden on mobile) */}
          <div className="hidden sm:block">
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[80px]">No LINE</TableHead>
                      <TableHead>Nama</TableHead>
                      <TableHead className="hidden md:table-cell">Kategori</TableHead>
                      <TableHead className="w-[90px]">Status</TableHead>
                      <TableHead className="w-[100px] text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredLines.map((line) => (
                      <TableRow key={line.id}>
                        <TableCell className="font-mono font-medium">
                          {String(line.lineNumber).padStart(2, "0")}
                        </TableCell>
                        <TableCell>
                          <div>
                            <span className="font-medium">{line.lineName}</span>
                            <span className="ml-2 text-xs text-muted-foreground md:hidden">
                              {line.category}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="hidden md:table-cell">
                          {line.category ? (
                            <Badge variant="outline" className="text-xs">{line.category}</Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={line.isActive ? "default" : "secondary"}
                            className={cn(
                              "text-xs",
                              line.isActive
                                ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-900/40 dark:text-emerald-400"
                                : "bg-gray-100 text-gray-500 hover:bg-gray-100 dark:bg-gray-800 dark:text-gray-400",
                            )}
                          >
                            {line.isActive ? "Aktif" : "Nonaktif"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => openEditDialog(line)}
                            >
                              <Edit className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-destructive hover:text-destructive"
                              onClick={() => setDeleteTarget(line)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>

          {/* Mobile card layout (hidden on tablet+) */}
          <div className="flex flex-col gap-2 sm:hidden">
            {filteredLines.map((line) => (
              <Card key={line.id}>
                <CardContent className="flex items-center justify-between p-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-muted font-mono text-sm font-semibold">
                      {String(line.lineNumber).padStart(2, "0")}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{line.lineName}</p>
                      <div className="mt-0.5 flex items-center gap-1.5">
                        {line.category && (
                          <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                            {line.category}
                          </Badge>
                        )}
                        <Badge
                          variant={line.isActive ? "default" : "secondary"}
                          className={cn(
                            "text-[10px] px-1.5 py-0",
                            line.isActive
                              ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-900/40 dark:text-emerald-400"
                              : "bg-gray-100 text-gray-500 hover:bg-gray-100 dark:bg-gray-800 dark:text-gray-400",
                          )}
                        >
                          {line.isActive ? "Aktif" : "Nonaktif"}
                        </Badge>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEditDialog(line)}>
                      <Edit className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive hover:text-destructive"
                      onClick={() => setDeleteTarget(line)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Footer count */}
          <p className="text-xs text-muted-foreground">
            Menampilkan {filteredLines.length} dari {lines.length} LINE
          </p>
        </>
      )}

      {/* ── Add/Edit Dialog ─────────────────────────────────────────────────── */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>
              {editingLine ? `Edit LINE ${editingLine.lineNumber}` : "Tambah LINE Baru"}
            </DialogTitle>
            <DialogDescription>
              {editingLine
                ? "Perbarui informasi LINE produksi."
                : "Masukkan detail LINE produksi baru."}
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
              <Label htmlFor="lineNumber">Nomor LINE</Label>
              <Input
                id="lineNumber"
                type="number"
                min={1}
                value={form.lineNumber || ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, lineNumber: parseInt(e.target.value, 10) || 0 }))
                }
                placeholder="Contoh: 9, 17, 18"
                className="font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lineName">Nama LINE</Label>
              <Input
                id="lineName"
                value={form.lineName}
                onChange={(e) => setForm((f) => ({ ...f, lineName: e.target.value }))}
                placeholder="Contoh: Wafer Cream, Packing A"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="category">Kategori</Label>
              <Input
                id="category"
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                placeholder="Contoh: Wafer, Biscuit, Packing"
                list="category-suggestions"
              />
              {categories.length > 0 && (
                <datalist id="category-suggestions">
                  {categories.map((cat) => (
                    <option key={cat} value={cat} />
                  ))}
                </datalist>
              )}
            </div>

            <div className="flex items-center justify-between rounded-md border px-3 py-2.5">
              <div>
                <Label htmlFor="isActive" className="cursor-pointer">Status</Label>
                <p className="text-xs text-muted-foreground">
                  {form.isActive ? "LINE aktif dan digunakan untuk filter data" : "LINE nonaktif, tidak digunakan untuk filter"}
                </p>
              </div>
              <Switch
                id="isActive"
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
              {editingLine ? "Simpan Perubahan" : "Tambah LINE"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Delete Confirmation ─────────────────────────────────────────────── */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus LINE {deleteTarget?.lineNumber}?</AlertDialogTitle>
            <AlertDialogDescription>
              LINE <strong>{deleteTarget?.lineName}</strong> akan dihapus permanen.
              Data yang sudah menggunakan LINE ini tidak akan terpengaruh,
              tetapi LINE ini tidak akan tersedia lagi untuk filter data baru.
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

function EmptyState({ onAdd }: { onAdd: () => void }) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center justify-center py-16 text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-muted">
          <PackagePlus className="h-7 w-7 text-muted-foreground" />
        </div>
        <h4 className="mb-1 text-sm font-semibold">Belum Ada Data LINE</h4>
        <p className="mb-4 max-w-[280px] text-xs text-muted-foreground">
          Tambahkan LINE produksi terlebih dahulu. Tab Input dan Laporan Hasil Produksi
          akan aktif setelah data LINE tersedia.
        </p>
        <Button onClick={onAdd} size="sm">
          <PackagePlus className="mr-1.5 h-4 w-4" />
          Tambah LINE Pertama
        </Button>
      </CardContent>
    </Card>
  )
}
