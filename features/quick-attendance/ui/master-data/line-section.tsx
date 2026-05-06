"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { AlertCircle, Edit, Loader2, PackagePlus, Search, Trash2 } from "lucide-react"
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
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
  deleteProductionLine,
  saveProductionLine,
  subscribeProductionLines,
  type ProductionLine,
  type ProductionLineFormData,
} from "@/features/quick-attendance/data/production-line-firestore"
import { cn } from "@/lib/utils"

interface LineSectionProps {
  projectId: string
}

const INITIAL_FORM: ProductionLineFormData = {
  lineCode: "",
  lineName: "",
  area: "WAFER",
  isActive: true,
}

function formatReferenceBadgeTone(isActive: boolean): "secondary" | "outline" {
  return isActive ? "secondary" : "outline"
}

function matchesLineSearch(query: string, line: ProductionLine): boolean {
  if (!query) return true
  const lower = query.toLowerCase()
  return [line.lineCode, line.lineName, line.area].some((value) =>
    value.toLowerCase().includes(lower),
  )
}

export function LineSection({ projectId }: LineSectionProps) {
  const [lines, setLines] = useState<ProductionLine[]>([])
  const [linesLoading, setLinesLoading] = useState(true)
  const [linesError, setLinesError] = useState<string | null>(null)

  const [searchQuery, setSearchQuery] = useState("")
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingLine, setEditingLine] = useState<ProductionLine | null>(null)
  const [form, setForm] = useState<ProductionLineFormData>(INITIAL_FORM)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState<ProductionLine | null>(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    const unsubscribe = subscribeProductionLines(
      projectId,
      (nextLines) => {
        setLines(nextLines)
        setLinesLoading(false)
        setLinesError(null)
      },
      (error) => {
        setLinesError(error.message || "Gagal memuat master line.")
        setLinesLoading(false)
      },
    )

    return unsubscribe
  }, [projectId])

  const filteredLines = useMemo(
    () => lines.filter((line) => matchesLineSearch(searchQuery, line)),
    [lines, searchQuery],
  )

  const totalActiveLines = useMemo(
    () => lines.filter((line) => line.isActive).length,
    [lines],
  )

  const openAddDialog = useCallback(() => {
    setEditingLine(null)
    setForm(INITIAL_FORM)
    setFormError(null)
    setDialogOpen(true)
  }, [])

  const openEditDialog = useCallback((line: ProductionLine) => {
    setEditingLine(line)
    setForm({
      lineCode: line.lineCode,
      lineName: line.lineName,
      area: line.area,
      isActive: line.isActive,
    })
    setFormError(null)
    setDialogOpen(true)
  }, [])

  const handleSave = useCallback(async () => {
    if (!form.lineCode.trim()) {
      setFormError("Kode line wajib diisi.")
      return
    }

    if (!form.lineName.trim()) {
      setFormError("Nama line wajib diisi.")
      return
    }

    setSaving(true)
    setFormError(null)

    const result = await saveProductionLine(projectId, {
      ...form,
      lineCode: form.lineCode.trim().toUpperCase(),
      lineName: form.lineName.trim(),
      area: form.area.trim() || "WAFER",
    })

    if (result.error) {
      setFormError(result.error)
      setSaving(false)
      return
    }

    toast.success(
      editingLine
        ? `Line ${form.lineCode.trim().toUpperCase()} berhasil diperbarui.`
        : `Line ${form.lineCode.trim().toUpperCase()} berhasil ditambahkan.`,
    )
    setSaving(false)
    setDialogOpen(false)
  }, [editingLine, form, projectId])

  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return

    setDeleting(true)
    const result = await deleteProductionLine(projectId, deleteTarget.lineCode)

    if (result.error) {
      toast.error(result.error)
    } else {
      toast.success(`Line ${deleteTarget.lineCode} berhasil dihapus.`)
    }

    setDeleting(false)
    setDeleteTarget(null)
  }, [deleteTarget, projectId])

  if (linesLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-muted-foreground" />
        <span className="text-sm text-muted-foreground">Memuat master line...</span>
      </div>
    )
  }

  if (linesError) {
    return (
      <Card>
        <CardContent className="flex items-center gap-3 py-8">
          <AlertCircle className="h-5 w-5 text-destructive" />
          <p className="text-sm text-destructive">{linesError}</p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-px rounded-lg border bg-border sm:hidden">
        {[
          { label: "Total Line", value: lines.length },
          { label: "Line Active", value: totalActiveLines },
        ].map((item) => (
          <div key={item.label} className="flex flex-col gap-0.5 bg-card px-2.5 py-2">
            <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
              {item.label}
            </span>
            <span className="text-sm font-semibold tabular-nums">{item.value}</span>
          </div>
        ))}
      </div>
      <div className="hidden gap-3 sm:grid sm:grid-cols-2">
        <Card className="gap-3 py-4">
          <CardHeader className="px-4 pb-0 sm:px-6">
            <CardDescription>Total Line</CardDescription>
            <CardTitle className="text-2xl">{lines.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="gap-3 py-4">
          <CardHeader className="px-4 pb-0 sm:px-6">
            <CardDescription>Line Active</CardDescription>
            <CardTitle className="text-2xl">{totalActiveLines}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="text-base sm:text-lg">Master Line</CardTitle>
            <CardDescription>
              Kelola line produksi yang dipakai pada assignment dan workflow absensi.
            </CardDescription>
          </div>
          <Button type="button" onClick={openAddDialog} className="w-full sm:w-auto">
            <PackagePlus className="mr-1.5 h-4 w-4" />
            Tambah Line
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Cari kode, nama, atau area line..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              className="pl-9 text-sm"
            />
          </div>

          {filteredLines.length === 0 ? (
            <div className="rounded-lg border border-dashed px-4 py-10 text-center">
              <p className="text-sm font-medium">Belum ada data line yang cocok</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Ubah pencarian atau tambahkan line baru.
              </p>
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto rounded-lg border sm:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Kode</TableHead>
                      <TableHead>Nama Line</TableHead>
                      <TableHead>Area</TableHead>
                      <TableHead>Aktif</TableHead>
                      <TableHead className="w-[120px] text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredLines.map((line) => (
                      <TableRow key={line.id}>
                        <TableCell className="font-medium">{line.lineCode}</TableCell>
                        <TableCell>{line.lineName}</TableCell>
                        <TableCell>{line.area}</TableCell>
                        <TableCell>
                          <Badge variant={formatReferenceBadgeTone(line.isActive)}>
                            {line.isActive ? "Active" : "Inactive"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => openEditDialog(line)}
                            >
                              <Edit className="h-4 w-4" />
                              <span className="sr-only">Edit line</span>
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="text-destructive hover:text-destructive"
                              onClick={() => setDeleteTarget(line)}
                            >
                              <Trash2 className="h-4 w-4" />
                              <span className="sr-only">Hapus line</span>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="flex flex-col gap-2 sm:hidden">
                {filteredLines.map((line) => (
                  <div key={line.id} className="rounded-lg border p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-semibold">{line.lineName}</p>
                        <p className="text-xs text-muted-foreground">{line.lineCode} · {line.area}</p>
                      </div>
                      <Badge variant={formatReferenceBadgeTone(line.isActive)}>
                        {line.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="flex-1 min-h-11"
                        onClick={() => openEditDialog(line)}
                      >
                        <Edit className="mr-1.5 h-4 w-4" />
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="flex-1 min-h-11 text-destructive hover:text-destructive"
                        onClick={() => setDeleteTarget(line)}
                      >
                        <Trash2 className="mr-1.5 h-4 w-4" />
                        Hapus
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent onOpenAutoFocus={(event) => event.preventDefault()}>
          <DialogHeader>
            <DialogTitle>{editingLine ? "Edit Master Line" : "Tambah Master Line"}</DialogTitle>
            <DialogDescription>
              Lengkapi data line yang akan dipakai pada assignment Quick Attendance.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid gap-2">
              <Label htmlFor="qa-line-code">Kode Line</Label>
              <Input
                id="qa-line-code"
                value={form.lineCode}
                disabled={Boolean(editingLine)}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    lineCode: event.target.value.toUpperCase(),
                  }))
                }
                placeholder="Contoh: L25"
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="qa-line-name">Nama Line</Label>
              <Input
                id="qa-line-name"
                value={form.lineName}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    lineName: event.target.value,
                  }))
                }
                placeholder="Nama line"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label>Area</Label>
                <Select
                  value={form.area}
                  onValueChange={(value) =>
                    setForm((current) => ({
                      ...current,
                      area: value,
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih area" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="WAFER">WAFER</SelectItem>
                    <SelectItem value="PACKING">PACKING</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center justify-between rounded-lg border px-3 py-2 sm:col-span-1">
                <div>
                  <p className="text-sm font-medium">Aktif</p>
                  <p className="text-xs text-muted-foreground">Dipakai pada workflow absensi.</p>
                </div>
                <Switch
                  checked={form.isActive}
                  onCheckedChange={(checked) =>
                    setForm((current) => ({
                      ...current,
                      isActive: checked,
                    }))
                  }
                />
              </div>
            </div>

            {formError ? (
              <div className={cn("rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive")}>
                {formError}
              </div>
            ) : null}
          </div>

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={saving}>
                Batal
              </Button>
            </DialogClose>
            <Button type="button" onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {editingLine ? "Simpan Perubahan" : "Tambah Line"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus master line?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget
                ? `Data ${deleteTarget.lineCode} - ${deleteTarget.lineName} akan dihapus dari Quick Attendance.`
                : "Data line akan dihapus."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Batal</AlertDialogCancel>
            <AlertDialogAction
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
