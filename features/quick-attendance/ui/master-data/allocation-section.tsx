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
  deleteAllocationType,
  saveAllocationType,
  subscribeAllocationTypes,
  type AllocationGroupName,
  type AllocationType,
  type AllocationTypeSeedInput,
} from "@/features/quick-attendance/data/allocation-type-firestore"
import { cn } from "@/lib/utils"

interface AllocationSectionProps {
  projectId: string
}

const INITIAL_FORM: AllocationTypeSeedInput = {
  code: "",
  label: "",
  groupName: "NORMAL",
  requiresTargetLine: false,
  requiresNote: false,
  countsAsInline: false,
  countsAsOtherAllocation: true,
  isActive: true,
  sortOrder: 0,
}

function formatReferenceBadgeTone(isActive: boolean): "secondary" | "outline" {
  return isActive ? "secondary" : "outline"
}

function formatGroupLabel(groupName: AllocationGroupName): string {
  switch (groupName) {
    case "NORMAL":
      return "Normal"
    case "SUPPORT":
      return "Support"
    case "OTHER":
      return "Other"
    default:
      return "External"
  }
}

function matchesAllocationSearch(query: string, allocation: AllocationType): boolean {
  if (!query) return true
  const lower = query.toLowerCase()
  return [allocation.code, allocation.label, allocation.groupName].some((value) =>
    value.toLowerCase().includes(lower),
  )
}

export function AllocationSection({ projectId }: AllocationSectionProps) {
  const [allocationTypes, setAllocationTypes] = useState<AllocationType[]>([])
  const [allocationLoading, setAllocationLoading] = useState(true)
  const [allocationError, setAllocationError] = useState<string | null>(null)

  const [searchQuery, setSearchQuery] = useState("")
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingAllocation, setEditingAllocation] = useState<AllocationType | null>(null)
  const [form, setForm] = useState<AllocationTypeSeedInput>(INITIAL_FORM)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState<AllocationType | null>(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    const unsubscribe = subscribeAllocationTypes(
      projectId,
      (nextAllocations) => {
        setAllocationTypes(nextAllocations)
        setAllocationLoading(false)
        setAllocationError(null)
      },
      (error) => {
        setAllocationError(error.message || "Gagal memuat master kategori alokasi.")
        setAllocationLoading(false)
      },
    )

    return unsubscribe
  }, [projectId])

  const filteredAllocationTypes = useMemo(
    () => allocationTypes.filter((allocation) => matchesAllocationSearch(searchQuery, allocation)),
    [allocationTypes, searchQuery],
  )

  const totalActiveAllocationTypes = useMemo(
    () => allocationTypes.filter((allocation) => allocation.isActive).length,
    [allocationTypes],
  )

  const inlineAllocationTypes = useMemo(
    () => allocationTypes.filter((allocation) => allocation.countsAsInline).length,
    [allocationTypes],
  )

  const openAddDialog = useCallback(() => {
    setEditingAllocation(null)
    setForm(INITIAL_FORM)
    setFormError(null)
    setDialogOpen(true)
  }, [])

  const openEditDialog = useCallback((allocation: AllocationType) => {
    setEditingAllocation(allocation)
    setForm({
      code: allocation.code,
      label: allocation.label,
      groupName: allocation.groupName,
      requiresTargetLine: allocation.requiresTargetLine,
      requiresNote: allocation.requiresNote,
      countsAsInline: allocation.countsAsInline,
      countsAsOtherAllocation: allocation.countsAsOtherAllocation,
      isActive: allocation.isActive,
      sortOrder: allocation.sortOrder,
    })
    setFormError(null)
    setDialogOpen(true)
  }, [])

  const handleSave = useCallback(async () => {
    if (!form.code?.trim()) {
      setFormError("Kode kegiatan wajib diisi.")
      return
    }

    if (!form.label?.trim()) {
      setFormError("Label kegiatan wajib diisi.")
      return
    }

    setSaving(true)
    setFormError(null)

    const result = await saveAllocationType(projectId, {
      ...form,
      code: form.code.trim().toUpperCase(),
      label: form.label.trim(),
      sortOrder: Number(form.sortOrder ?? 0),
    })

    if (result.error) {
      setFormError(result.error)
      setSaving(false)
      return
    }

    toast.success(
      editingAllocation
        ? `Alokasi ${form.code?.trim().toUpperCase()} berhasil diperbarui.`
        : `Alokasi ${form.code?.trim().toUpperCase()} berhasil ditambahkan.`,
    )
    setSaving(false)
    setDialogOpen(false)
  }, [editingAllocation, form, projectId])

  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return

    setDeleting(true)
    const result = await deleteAllocationType(projectId, deleteTarget.code)

    if (result.error) {
      toast.error(result.error)
    } else {
      toast.success(`Alokasi ${deleteTarget.code} berhasil dihapus.`)
    }

    setDeleting(false)
    setDeleteTarget(null)
  }, [deleteTarget, projectId])

  if (allocationLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-muted-foreground" />
        <span className="text-sm text-muted-foreground">Memuat master kategori alokasi...</span>
      </div>
    )
  }

  if (allocationError) {
    return (
      <Card>
        <CardContent className="flex items-center gap-3 py-8">
          <AlertCircle className="h-5 w-5 text-destructive" />
          <p className="text-sm text-destructive">{allocationError}</p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-px rounded-lg border bg-border sm:hidden">
        {[
          { label: "Total Alokasi", value: allocationTypes.length },
          { label: "Alokasi Active", value: totalActiveAllocationTypes },
          { label: "Counts As Inline", value: inlineAllocationTypes },
        ].map((item) => (
          <div key={item.label} className="flex flex-col gap-0.5 bg-card px-2.5 py-2">
            <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
              {item.label}
            </span>
            <span className="text-sm font-semibold tabular-nums">{item.value}</span>
          </div>
        ))}
      </div>
      <div className="hidden gap-3 sm:grid sm:grid-cols-3">
        <Card className="gap-3 py-4">
          <CardHeader className="px-4 pb-0 sm:px-6">
            <CardDescription>Total Alokasi</CardDescription>
            <CardTitle className="text-2xl">{allocationTypes.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="gap-3 py-4">
          <CardHeader className="px-4 pb-0 sm:px-6">
            <CardDescription>Alokasi Active</CardDescription>
            <CardTitle className="text-2xl">{totalActiveAllocationTypes}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="gap-3 py-4">
          <CardHeader className="px-4 pb-0 sm:px-6">
            <CardDescription>Counts As Inline</CardDescription>
            <CardTitle className="text-2xl">{inlineAllocationTypes}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="text-base sm:text-lg">Master Kategori Alokasi</CardTitle>
            <CardDescription>
              Kelola kategori kegiatan support, external, dan penanda inline untuk absensi cepat.
            </CardDescription>
          </div>
          <Button type="button" onClick={openAddDialog} className="w-full sm:w-auto">
            <PackagePlus className="mr-1.5 h-4 w-4" />
            Tambah Alokasi
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Cari kode, label, atau group alokasi..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              className="pl-9 text-sm"
            />
          </div>

          {filteredAllocationTypes.length === 0 ? (
            <div className="rounded-lg border border-dashed px-4 py-10 text-center">
              <p className="text-sm font-medium">Belum ada data alokasi yang cocok</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Ubah pencarian atau tambahkan kategori alokasi baru.
              </p>
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto rounded-lg border sm:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Kode</TableHead>
                      <TableHead>Label</TableHead>
                      <TableHead>Group</TableHead>
                      <TableHead>Flag</TableHead>
                      <TableHead>Aktif</TableHead>
                      <TableHead className="w-[120px] text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredAllocationTypes.map((allocation) => (
                      <TableRow key={allocation.id}>
                        <TableCell className="font-medium">{allocation.code}</TableCell>
                        <TableCell>{allocation.label}</TableCell>
                        <TableCell>{formatGroupLabel(allocation.groupName)}</TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {allocation.countsAsInline ? <Badge variant="secondary">Inline</Badge> : null}
                            {allocation.requiresTargetLine ? <Badge variant="outline">Target Line</Badge> : null}
                            {allocation.requiresNote ? <Badge variant="outline">Note</Badge> : null}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={formatReferenceBadgeTone(allocation.isActive)}>
                            {allocation.isActive ? "Active" : "Inactive"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => openEditDialog(allocation)}
                            >
                              <Edit className="h-4 w-4" />
                              <span className="sr-only">Edit alokasi</span>
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="text-destructive hover:text-destructive"
                              onClick={() => setDeleteTarget(allocation)}
                            >
                              <Trash2 className="h-4 w-4" />
                              <span className="sr-only">Hapus alokasi</span>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="flex flex-col gap-2 sm:hidden">
                {filteredAllocationTypes.map((allocation) => (
                  <div key={allocation.id} className="rounded-lg border p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-semibold">{allocation.label}</p>
                        <p className="text-xs text-muted-foreground">
                          {allocation.code} · {formatGroupLabel(allocation.groupName)}
                        </p>
                        <div className="flex flex-wrap gap-1 pt-1">
                          {allocation.countsAsInline ? <Badge variant="secondary">Inline</Badge> : null}
                          {allocation.requiresTargetLine ? <Badge variant="outline">Target Line</Badge> : null}
                          {allocation.requiresNote ? <Badge variant="outline">Note</Badge> : null}
                        </div>
                      </div>
                      <Badge variant={formatReferenceBadgeTone(allocation.isActive)}>
                        {allocation.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11 flex-1"
                        onClick={() => openEditDialog(allocation)}
                      >
                        <Edit className="mr-1.5 h-4 w-4" />
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11 flex-1 text-destructive hover:text-destructive"
                        onClick={() => setDeleteTarget(allocation)}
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
        <DialogContent onOpenAutoFocus={(event) => event.preventDefault()} className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingAllocation ? "Edit Kategori Alokasi" : "Tambah Kategori Alokasi"}</DialogTitle>
            <DialogDescription>
              Lengkapi group, aturan target line, dan flag inline untuk kategori kegiatan.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="qa-allocation-code">Kode</Label>
                <Input
                  id="qa-allocation-code"
                  value={form.code}
                  disabled={Boolean(editingAllocation)}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      code: event.target.value.toUpperCase(),
                    }))
                  }
                  placeholder="Contoh: CHECKER"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="qa-allocation-label">Label</Label>
                <Input
                  id="qa-allocation-label"
                  value={form.label}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      label: event.target.value,
                    }))
                  }
                  placeholder="Label kategori kegiatan"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label>Group Name</Label>
                <Select
                  value={form.groupName}
                  onValueChange={(value: AllocationGroupName) =>
                    setForm((current) => ({
                      ...current,
                      groupName: value,
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih group" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NORMAL">Normal</SelectItem>
                    <SelectItem value="SUPPORT">Support</SelectItem>
                    <SelectItem value="OTHER">Other</SelectItem>
                    <SelectItem value="EXTERNAL">External</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="qa-allocation-order">Sort Order</Label>
                <Input
                  id="qa-allocation-order"
                  type="number"
                  min="0"
                  value={form.sortOrder ?? 0}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      sortOrder: Number(event.target.value),
                    }))
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex items-center justify-between rounded-lg border px-3 py-2">
                <div>
                  <p className="text-sm font-medium">Requires Target Line</p>
                  <p className="text-xs text-muted-foreground">Butuh line tujuan saat dipilih.</p>
                </div>
                <Switch
                  checked={form.requiresTargetLine ?? false}
                  onCheckedChange={(checked) =>
                    setForm((current) => ({
                      ...current,
                      requiresTargetLine: checked,
                    }))
                  }
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border px-3 py-2">
                <div>
                  <p className="text-sm font-medium">Requires Note</p>
                  <p className="text-xs text-muted-foreground">Supervisor wajib isi catatan.</p>
                </div>
                <Switch
                  checked={form.requiresNote ?? false}
                  onCheckedChange={(checked) =>
                    setForm((current) => ({
                      ...current,
                      requiresNote: checked,
                    }))
                  }
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border px-3 py-2">
                <div>
                  <p className="text-sm font-medium">Counts As Inline</p>
                  <p className="text-xs text-muted-foreground">Masuk perhitungan inline.</p>
                </div>
                <Switch
                  checked={form.countsAsInline ?? false}
                  onCheckedChange={(checked) =>
                    setForm((current) => ({
                      ...current,
                      countsAsInline: checked,
                    }))
                  }
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border px-3 py-2">
                <div>
                  <p className="text-sm font-medium">Counts As Other Allocation</p>
                  <p className="text-xs text-muted-foreground">Masuk bucket alokasi lain-lain.</p>
                </div>
                <Switch
                  checked={form.countsAsOtherAllocation ?? true}
                  onCheckedChange={(checked) =>
                    setForm((current) => ({
                      ...current,
                      countsAsOtherAllocation: checked,
                    }))
                  }
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border px-3 py-2 sm:col-span-2">
                <div>
                  <p className="text-sm font-medium">Aktif</p>
                  <p className="text-xs text-muted-foreground">Muncul pada pilihan alokasi input absensi.</p>
                </div>
                <Switch
                  checked={form.isActive ?? true}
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
              {editingAllocation ? "Simpan Perubahan" : "Tambah Alokasi"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus kategori alokasi?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget
                ? `Data ${deleteTarget.code} - ${deleteTarget.label} akan dihapus dari Quick Attendance.`
                : "Data kategori alokasi akan dihapus."}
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
