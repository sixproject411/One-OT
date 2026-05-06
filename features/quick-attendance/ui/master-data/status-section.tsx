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
  deleteAttendanceStatus,
  saveAttendanceStatus,
  subscribeAttendanceStatuses,
  type AttendanceStatus,
  type AttendanceStatusCategory,
  type AttendanceStatusSeedInput,
} from "@/features/quick-attendance/data/attendance-status-firestore"
import { cn } from "@/lib/utils"

interface StatusSectionProps {
  projectId: string
}

const INITIAL_FORM: AttendanceStatusSeedInput = {
  code: "",
  label: "",
  category: "PRESENT",
  defaultWorkingHours: 7,
  requiresAttachment: false,
  requiresNote: false,
  countsAsPresent: true,
  isActive: true,
  sortOrder: 0,
}

function formatReferenceBadgeTone(isActive: boolean): "secondary" | "outline" {
  return isActive ? "secondary" : "outline"
}

function formatCategoryLabel(category: AttendanceStatusCategory): string {
  switch (category) {
    case "PRESENT":
      return "Present"
    case "ABSENT":
      return "Absent"
    case "LEAVE":
      return "Leave"
    default:
      return "Off"
  }
}

function matchesStatusSearch(query: string, status: AttendanceStatus): boolean {
  if (!query) return true
  const lower = query.toLowerCase()
  return [status.code, status.label, status.category].some((value) =>
    value.toLowerCase().includes(lower),
  )
}

export function StatusSection({ projectId }: StatusSectionProps) {
  const [statuses, setStatuses] = useState<AttendanceStatus[]>([])
  const [statusesLoading, setStatusesLoading] = useState(true)
  const [statusesError, setStatusesError] = useState<string | null>(null)

  const [searchQuery, setSearchQuery] = useState("")
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingStatus, setEditingStatus] = useState<AttendanceStatus | null>(null)
  const [form, setForm] = useState<AttendanceStatusSeedInput>(INITIAL_FORM)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState<AttendanceStatus | null>(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    const unsubscribe = subscribeAttendanceStatuses(
      projectId,
      (nextStatuses) => {
        setStatuses(nextStatuses)
        setStatusesLoading(false)
        setStatusesError(null)
      },
      (error) => {
        setStatusesError(error.message || "Gagal memuat master status absensi.")
        setStatusesLoading(false)
      },
    )

    return unsubscribe
  }, [projectId])

  const filteredStatuses = useMemo(
    () => statuses.filter((status) => matchesStatusSearch(searchQuery, status)),
    [statuses, searchQuery],
  )

  const totalActiveStatuses = useMemo(
    () => statuses.filter((status) => status.isActive).length,
    [statuses],
  )

  const presentStatuses = useMemo(
    () => statuses.filter((status) => status.countsAsPresent).length,
    [statuses],
  )

  const openAddDialog = useCallback(() => {
    setEditingStatus(null)
    setForm(INITIAL_FORM)
    setFormError(null)
    setDialogOpen(true)
  }, [])

  const openEditDialog = useCallback((status: AttendanceStatus) => {
    setEditingStatus(status)
    setForm({
      code: status.code,
      label: status.label,
      category: status.category,
      defaultWorkingHours: status.defaultWorkingHours,
      requiresAttachment: status.requiresAttachment,
      requiresNote: status.requiresNote,
      countsAsPresent: status.countsAsPresent,
      isActive: status.isActive,
      sortOrder: status.sortOrder,
    })
    setFormError(null)
    setDialogOpen(true)
  }, [])

  const handleSave = useCallback(async () => {
    if (!form.code?.trim()) {
      setFormError("Kode status wajib diisi.")
      return
    }

    if (!form.label?.trim()) {
      setFormError("Label status wajib diisi.")
      return
    }

    setSaving(true)
    setFormError(null)

    const result = await saveAttendanceStatus(projectId, {
      ...form,
      code: form.code.trim().toUpperCase(),
      label: form.label.trim(),
      defaultWorkingHours: Number(form.defaultWorkingHours ?? 0),
      sortOrder: Number(form.sortOrder ?? 0),
    })

    if (result.error) {
      setFormError(result.error)
      setSaving(false)
      return
    }

    toast.success(
      editingStatus
        ? `Status ${form.code?.trim().toUpperCase()} berhasil diperbarui.`
        : `Status ${form.code?.trim().toUpperCase()} berhasil ditambahkan.`,
    )
    setSaving(false)
    setDialogOpen(false)
  }, [editingStatus, form, projectId])

  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return

    setDeleting(true)
    const result = await deleteAttendanceStatus(projectId, deleteTarget.code)

    if (result.error) {
      toast.error(result.error)
    } else {
      toast.success(`Status ${deleteTarget.code} berhasil dihapus.`)
    }

    setDeleting(false)
    setDeleteTarget(null)
  }, [deleteTarget, projectId])

  if (statusesLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-muted-foreground" />
        <span className="text-sm text-muted-foreground">Memuat master status absensi...</span>
      </div>
    )
  }

  if (statusesError) {
    return (
      <Card>
        <CardContent className="flex items-center gap-3 py-8">
          <AlertCircle className="h-5 w-5 text-destructive" />
          <p className="text-sm text-destructive">{statusesError}</p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-px rounded-lg border bg-border sm:hidden">
        {[
          { label: "Total Status", value: statuses.length },
          { label: "Status Active", value: totalActiveStatuses },
          { label: "Counts As Present", value: presentStatuses },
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
            <CardDescription>Total Status</CardDescription>
            <CardTitle className="text-2xl">{statuses.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="gap-3 py-4">
          <CardHeader className="px-4 pb-0 sm:px-6">
            <CardDescription>Status Active</CardDescription>
            <CardTitle className="text-2xl">{totalActiveStatuses}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="gap-3 py-4">
          <CardHeader className="px-4 pb-0 sm:px-6">
            <CardDescription>Counts As Present</CardDescription>
            <CardTitle className="text-2xl">{presentStatuses}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="text-base sm:text-lg">Master Status Absensi</CardTitle>
            <CardDescription>
              Kelola kode absensi, kategori, default jam kerja, dan aturan note/lampiran.
            </CardDescription>
          </div>
          <Button type="button" onClick={openAddDialog} className="w-full sm:w-auto">
            <PackagePlus className="mr-1.5 h-4 w-4" />
            Tambah Status
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Cari kode, label, atau kategori status..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              className="pl-9 text-sm"
            />
          </div>

          {filteredStatuses.length === 0 ? (
            <div className="rounded-lg border border-dashed px-4 py-10 text-center">
              <p className="text-sm font-medium">Belum ada data status yang cocok</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Ubah pencarian atau tambahkan status baru.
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
                      <TableHead>Kategori</TableHead>
                      <TableHead>Jam</TableHead>
                      <TableHead>Flag</TableHead>
                      <TableHead>Aktif</TableHead>
                      <TableHead className="w-[120px] text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredStatuses.map((status) => (
                      <TableRow key={status.id}>
                        <TableCell className="font-medium">{status.code}</TableCell>
                        <TableCell>{status.label}</TableCell>
                        <TableCell>{formatCategoryLabel(status.category)}</TableCell>
                        <TableCell>{status.defaultWorkingHours}</TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {status.countsAsPresent ? <Badge variant="secondary">Present</Badge> : null}
                            {status.requiresNote ? <Badge variant="outline">Note</Badge> : null}
                            {status.requiresAttachment ? <Badge variant="outline">Lampiran</Badge> : null}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={formatReferenceBadgeTone(status.isActive)}>
                            {status.isActive ? "Active" : "Inactive"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => openEditDialog(status)}
                            >
                              <Edit className="h-4 w-4" />
                              <span className="sr-only">Edit status</span>
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="text-destructive hover:text-destructive"
                              onClick={() => setDeleteTarget(status)}
                            >
                              <Trash2 className="h-4 w-4" />
                              <span className="sr-only">Hapus status</span>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="flex flex-col gap-2 sm:hidden">
                {filteredStatuses.map((status) => (
                  <div key={status.id} className="rounded-lg border p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-semibold">{status.label}</p>
                        <p className="text-xs text-muted-foreground">
                          {status.code} · {formatCategoryLabel(status.category)} · {status.defaultWorkingHours} jam
                        </p>
                        <div className="flex flex-wrap gap-1 pt-1">
                          {status.countsAsPresent ? <Badge variant="secondary">Present</Badge> : null}
                          {status.requiresNote ? <Badge variant="outline">Note</Badge> : null}
                          {status.requiresAttachment ? <Badge variant="outline">Lampiran</Badge> : null}
                        </div>
                      </div>
                      <Badge variant={formatReferenceBadgeTone(status.isActive)}>
                        {status.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11 flex-1"
                        onClick={() => openEditDialog(status)}
                      >
                        <Edit className="mr-1.5 h-4 w-4" />
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11 flex-1 text-destructive hover:text-destructive"
                        onClick={() => setDeleteTarget(status)}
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
            <DialogTitle>{editingStatus ? "Edit Status Absensi" : "Tambah Status Absensi"}</DialogTitle>
            <DialogDescription>
              Lengkapi kode, kategori, dan aturan perilaku status absensi untuk Quick Attendance.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="qa-status-code">Kode</Label>
                <Input
                  id="qa-status-code"
                  value={form.code}
                  disabled={Boolean(editingStatus)}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      code: event.target.value.toUpperCase(),
                    }))
                  }
                  placeholder="Contoh: HADIR"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="qa-status-label">Label</Label>
                <Input
                  id="qa-status-label"
                  value={form.label}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      label: event.target.value,
                    }))
                  }
                  placeholder="Label status"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="grid gap-2">
                <Label>Kategori</Label>
                <Select
                  value={form.category}
                  onValueChange={(value: AttendanceStatusCategory) =>
                    setForm((current) => ({
                      ...current,
                      category: value,
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih kategori" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PRESENT">Present</SelectItem>
                    <SelectItem value="ABSENT">Absent</SelectItem>
                    <SelectItem value="LEAVE">Leave</SelectItem>
                    <SelectItem value="OFF">Off</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="qa-status-hours">Default Jam Kerja</Label>
                <Input
                  id="qa-status-hours"
                  type="number"
                  min="0"
                  step="0.5"
                  value={form.defaultWorkingHours ?? 0}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      defaultWorkingHours: Number(event.target.value),
                    }))
                  }
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="qa-status-order">Sort Order</Label>
                <Input
                  id="qa-status-order"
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
                  <p className="text-sm font-medium">Counts As Present</p>
                  <p className="text-xs text-muted-foreground">Status ini dihitung hadir.</p>
                </div>
                <Switch
                  checked={form.countsAsPresent ?? false}
                  onCheckedChange={(checked) =>
                    setForm((current) => ({
                      ...current,
                      countsAsPresent: checked,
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
                  <p className="text-sm font-medium">Requires Attachment</p>
                  <p className="text-xs text-muted-foreground">Supervisor wajib lampiran bukti.</p>
                </div>
                <Switch
                  checked={form.requiresAttachment ?? false}
                  onCheckedChange={(checked) =>
                    setForm((current) => ({
                      ...current,
                      requiresAttachment: checked,
                    }))
                  }
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border px-3 py-2">
                <div>
                  <p className="text-sm font-medium">Aktif</p>
                  <p className="text-xs text-muted-foreground">Tersedia di pilihan status absensi.</p>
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
              {editingStatus ? "Simpan Perubahan" : "Tambah Status"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus master status?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget
                ? `Data ${deleteTarget.code} - ${deleteTarget.label} akan dihapus dari Quick Attendance.`
                : "Data status akan dihapus."}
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
