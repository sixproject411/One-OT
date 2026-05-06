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
  deleteAttendanceShift,
  saveAttendanceShift,
  subscribeAttendanceShifts,
  type AttendanceShift,
  type AttendanceShiftFormData,
} from "@/features/quick-attendance/data/attendance-shift-firestore"
import { cn } from "@/lib/utils"

interface ShiftSectionProps {
  projectId: string
}

const INITIAL_FORM: AttendanceShiftFormData = {
  shiftCode: "",
  shiftName: "",
  startTime: "07:00",
  endTime: "14:00",
  defaultWorkingHours: 7,
  isActive: true,
}

function formatReferenceBadgeTone(isActive: boolean): "secondary" | "outline" {
  return isActive ? "secondary" : "outline"
}

function matchesShiftSearch(query: string, shift: AttendanceShift): boolean {
  if (!query) return true
  const lower = query.toLowerCase()
  return [shift.shiftCode, shift.shiftName, shift.startTime, shift.endTime].some((value) =>
    value.toLowerCase().includes(lower),
  )
}

export function ShiftSection({ projectId }: ShiftSectionProps) {
  const [shifts, setShifts] = useState<AttendanceShift[]>([])
  const [shiftsLoading, setShiftsLoading] = useState(true)
  const [shiftsError, setShiftsError] = useState<string | null>(null)

  const [searchQuery, setSearchQuery] = useState("")
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingShift, setEditingShift] = useState<AttendanceShift | null>(null)
  const [form, setForm] = useState<AttendanceShiftFormData>(INITIAL_FORM)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState<AttendanceShift | null>(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    const unsubscribe = subscribeAttendanceShifts(
      projectId,
      (nextShifts) => {
        setShifts(nextShifts)
        setShiftsLoading(false)
        setShiftsError(null)
      },
      (error) => {
        setShiftsError(error.message || "Gagal memuat master shift.")
        setShiftsLoading(false)
      },
    )

    return unsubscribe
  }, [projectId])

  const filteredShifts = useMemo(
    () => shifts.filter((shift) => matchesShiftSearch(searchQuery, shift)),
    [shifts, searchQuery],
  )

  const totalActiveShifts = useMemo(
    () => shifts.filter((shift) => shift.isActive).length,
    [shifts],
  )

  const totalWorkingHours = useMemo(
    () => shifts.reduce((sum, shift) => sum + shift.defaultWorkingHours, 0),
    [shifts],
  )

  const openAddDialog = useCallback(() => {
    setEditingShift(null)
    setForm(INITIAL_FORM)
    setFormError(null)
    setDialogOpen(true)
  }, [])

  const openEditDialog = useCallback((shift: AttendanceShift) => {
    setEditingShift(shift)
    setForm({
      shiftCode: shift.shiftCode,
      shiftName: shift.shiftName,
      startTime: shift.startTime,
      endTime: shift.endTime,
      defaultWorkingHours: shift.defaultWorkingHours,
      isActive: shift.isActive,
    })
    setFormError(null)
    setDialogOpen(true)
  }, [])

  const handleSave = useCallback(async () => {
    if (!form.shiftCode.trim()) {
      setFormError("Kode shift wajib diisi.")
      return
    }

    if (!form.shiftName.trim()) {
      setFormError("Nama shift wajib diisi.")
      return
    }

    if (!form.startTime.trim() || !form.endTime.trim()) {
      setFormError("Jam mulai dan jam selesai wajib diisi.")
      return
    }

    if (!Number.isFinite(form.defaultWorkingHours) || form.defaultWorkingHours < 0) {
      setFormError("Default jam kerja tidak valid.")
      return
    }

    setSaving(true)
    setFormError(null)

    const result = await saveAttendanceShift(projectId, {
      ...form,
      shiftCode: form.shiftCode.trim().toUpperCase(),
      shiftName: form.shiftName.trim(),
      startTime: form.startTime.trim(),
      endTime: form.endTime.trim(),
      defaultWorkingHours: Number(form.defaultWorkingHours),
    })

    if (result.error) {
      setFormError(result.error)
      setSaving(false)
      return
    }

    toast.success(
      editingShift
        ? `Shift ${form.shiftCode.trim().toUpperCase()} berhasil diperbarui.`
        : `Shift ${form.shiftCode.trim().toUpperCase()} berhasil ditambahkan.`,
    )
    setSaving(false)
    setDialogOpen(false)
  }, [editingShift, form, projectId])

  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return

    setDeleting(true)
    const result = await deleteAttendanceShift(projectId, deleteTarget.shiftCode)

    if (result.error) {
      toast.error(result.error)
    } else {
      toast.success(`Shift ${deleteTarget.shiftCode} berhasil dihapus.`)
    }

    setDeleting(false)
    setDeleteTarget(null)
  }, [deleteTarget, projectId])

  if (shiftsLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-muted-foreground" />
        <span className="text-sm text-muted-foreground">Memuat master shift...</span>
      </div>
    )
  }

  if (shiftsError) {
    return (
      <Card>
        <CardContent className="flex items-center gap-3 py-8">
          <AlertCircle className="h-5 w-5 text-destructive" />
          <p className="text-sm text-destructive">{shiftsError}</p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-px rounded-lg border bg-border sm:hidden">
        {[
          { label: "Total Shift", value: shifts.length },
          { label: "Shift Active", value: totalActiveShifts },
          { label: "Total Jam Kerja", value: totalWorkingHours },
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
            <CardDescription>Total Shift</CardDescription>
            <CardTitle className="text-2xl">{shifts.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="gap-3 py-4">
          <CardHeader className="px-4 pb-0 sm:px-6">
            <CardDescription>Shift Active</CardDescription>
            <CardTitle className="text-2xl">{totalActiveShifts}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="gap-3 py-4">
          <CardHeader className="px-4 pb-0 sm:px-6">
            <CardDescription>Total Jam Kerja</CardDescription>
            <CardTitle className="text-2xl">{totalWorkingHours}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="text-base sm:text-lg">Master Shift</CardTitle>
            <CardDescription>
              Kelola definisi shift dan default jam kerja untuk workflow absensi.
            </CardDescription>
          </div>
          <Button type="button" onClick={openAddDialog} className="w-full sm:w-auto">
            <PackagePlus className="mr-1.5 h-4 w-4" />
            Tambah Shift
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Cari kode, nama, atau jam shift..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              className="pl-9 text-sm"
            />
          </div>

          {filteredShifts.length === 0 ? (
            <div className="rounded-lg border border-dashed px-4 py-10 text-center">
              <p className="text-sm font-medium">Belum ada data shift yang cocok</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Ubah pencarian atau tambahkan shift baru.
              </p>
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto rounded-lg border sm:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Kode</TableHead>
                      <TableHead>Nama Shift</TableHead>
                      <TableHead>Jam</TableHead>
                      <TableHead>Jam Kerja</TableHead>
                      <TableHead>Aktif</TableHead>
                      <TableHead className="w-[120px] text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredShifts.map((shift) => (
                      <TableRow key={shift.id}>
                        <TableCell className="font-medium">{shift.shiftCode}</TableCell>
                        <TableCell>{shift.shiftName}</TableCell>
                        <TableCell>{shift.startTime} - {shift.endTime}</TableCell>
                        <TableCell>{shift.defaultWorkingHours} jam</TableCell>
                        <TableCell>
                          <Badge variant={formatReferenceBadgeTone(shift.isActive)}>
                            {shift.isActive ? "Active" : "Inactive"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => openEditDialog(shift)}
                            >
                              <Edit className="h-4 w-4" />
                              <span className="sr-only">Edit shift</span>
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="text-destructive hover:text-destructive"
                              onClick={() => setDeleteTarget(shift)}
                            >
                              <Trash2 className="h-4 w-4" />
                              <span className="sr-only">Hapus shift</span>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="flex flex-col gap-2 sm:hidden">
                {filteredShifts.map((shift) => (
                  <div key={shift.id} className="rounded-lg border p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-semibold">{shift.shiftName}</p>
                        <p className="text-xs text-muted-foreground">{shift.shiftCode}</p>
                        <p className="text-xs text-muted-foreground">{shift.startTime} - {shift.endTime} · {shift.defaultWorkingHours} jam</p>
                      </div>
                      <Badge variant={formatReferenceBadgeTone(shift.isActive)}>
                        {shift.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11 flex-1"
                        onClick={() => openEditDialog(shift)}
                      >
                        <Edit className="mr-1.5 h-4 w-4" />
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11 flex-1 text-destructive hover:text-destructive"
                        onClick={() => setDeleteTarget(shift)}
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
            <DialogTitle>{editingShift ? "Edit Master Shift" : "Tambah Master Shift"}</DialogTitle>
            <DialogDescription>
              Lengkapi data shift yang dipakai pada perhitungan jam kerja dan input absensi.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid gap-2">
              <Label htmlFor="qa-shift-code">Kode Shift</Label>
              <Input
                id="qa-shift-code"
                value={form.shiftCode}
                disabled={Boolean(editingShift)}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    shiftCode: event.target.value.toUpperCase(),
                  }))
                }
                placeholder="Contoh: SHIFT_4"
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="qa-shift-name">Nama Shift</Label>
              <Input
                id="qa-shift-name"
                value={form.shiftName}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    shiftName: event.target.value,
                  }))
                }
                placeholder="Nama shift"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="qa-shift-start">Jam Mulai</Label>
                <Input
                  id="qa-shift-start"
                  type="time"
                  value={form.startTime}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      startTime: event.target.value,
                    }))
                  }
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="qa-shift-end">Jam Selesai</Label>
                <Input
                  id="qa-shift-end"
                  type="time"
                  value={form.endTime}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      endTime: event.target.value,
                    }))
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="qa-shift-hours">Default Jam Kerja</Label>
                <Input
                  id="qa-shift-hours"
                  type="number"
                  min="0"
                  step="0.5"
                  value={form.defaultWorkingHours}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      defaultWorkingHours: Number(event.target.value),
                    }))
                  }
                />
              </div>

              <div className="flex items-center justify-between rounded-lg border px-3 py-2">
                <div>
                  <p className="text-sm font-medium">Aktif</p>
                  <p className="text-xs text-muted-foreground">Dipakai pada jadwal input absensi.</p>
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
              {editingShift ? "Simpan Perubahan" : "Tambah Shift"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus master shift?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget
                ? `Data ${deleteTarget.shiftCode} - ${deleteTarget.shiftName} akan dihapus dari Quick Attendance.`
                : "Data shift akan dihapus."}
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
