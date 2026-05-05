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
  subscribeAttendanceTeams,
  type AttendanceTeam,
} from "@/features/quick-attendance/data/attendance-team-firestore"
import {
  subscribeAttendanceEmployees,
  type AttendanceEmployee,
} from "@/features/quick-attendance/data/employee-firestore"
import {
  deleteEmployeeAssignment,
  saveEmployeeAssignment,
  subscribeEmployeeAssignments,
  type EmployeeAssignment,
  type EmployeeAssignmentFormData,
} from "@/features/quick-attendance/data/employee-assignment-firestore"
import {
  subscribeProductionLines,
  type ProductionLine,
} from "@/features/quick-attendance/data/production-line-firestore"
import { cn } from "@/lib/utils"

interface AssignmentSectionProps {
  projectId: string
}

const INITIAL_FORM: EmployeeAssignmentFormData = {
  employeeNo: "",
  employeeName: "",
  employeeType: "HK",
  lineCode: "",
  teamCode: "",
  startDate: "",
  endDate: null,
  isActive: true,
}

function formatReferenceBadgeTone(isActive: boolean): "secondary" | "outline" {
  return isActive ? "secondary" : "outline"
}

function matchesAssignmentSearch(query: string, assignment: EmployeeAssignment): boolean {
  if (!query) return true
  const lower = query.toLowerCase()
  return [
    assignment.employeeNo,
    assignment.employeeName,
    assignment.lineCode,
    assignment.teamCode,
    assignment.employeeType,
  ].some((value) => value.toLowerCase().includes(lower))
}

export function AssignmentSection({ projectId }: AssignmentSectionProps) {
  const [assignments, setAssignments] = useState<EmployeeAssignment[]>([])
  const [employees, setEmployees] = useState<AttendanceEmployee[]>([])
  const [lines, setLines] = useState<ProductionLine[]>([])
  const [teams, setTeams] = useState<AttendanceTeam[]>([])

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [searchQuery, setSearchQuery] = useState("")
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingAssignment, setEditingAssignment] = useState<EmployeeAssignment | null>(null)
  const [form, setForm] = useState<EmployeeAssignmentFormData>(INITIAL_FORM)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState<EmployeeAssignment | null>(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    const unsubscribeAssignments = subscribeEmployeeAssignments(
      projectId,
      (nextAssignments) => {
        setAssignments(nextAssignments)
        setLoading(false)
        setError(null)
      },
      (nextError) => {
        setError(nextError.message || "Gagal memuat assignment TK.")
        setLoading(false)
      },
    )
    const unsubscribeEmployees = subscribeAttendanceEmployees(projectId, setEmployees)
    const unsubscribeLines = subscribeProductionLines(projectId, setLines)
    const unsubscribeTeams = subscribeAttendanceTeams(projectId, setTeams)

    return () => {
      unsubscribeAssignments()
      unsubscribeEmployees()
      unsubscribeLines()
      unsubscribeTeams()
    }
  }, [projectId])

  const activeEmployees = useMemo(
    () => employees.filter((employee) => employee.isActive),
    [employees],
  )
  const activeLines = useMemo(() => lines.filter((line) => line.isActive), [lines])
  const activeTeams = useMemo(() => teams.filter((team) => team.isActive), [teams])

  const filteredAssignments = useMemo(
    () => assignments.filter((assignment) => matchesAssignmentSearch(searchQuery, assignment)),
    [assignments, searchQuery],
  )

  const totalActiveAssignments = useMemo(
    () => assignments.filter((assignment) => assignment.isActive).length,
    [assignments],
  )

  const distinctEmployeesAssigned = useMemo(
    () => new Set(assignments.map((assignment) => assignment.employeeNo)).size,
    [assignments],
  )

  const openAddDialog = useCallback(() => {
    setEditingAssignment(null)
    setForm(INITIAL_FORM)
    setFormError(null)
    setDialogOpen(true)
  }, [])

  const openEditDialog = useCallback((assignment: EmployeeAssignment) => {
    setEditingAssignment(assignment)
    setForm({
      employeeNo: assignment.employeeNo,
      employeeName: assignment.employeeName,
      employeeType: assignment.employeeType,
      lineCode: assignment.lineCode,
      teamCode: assignment.teamCode,
      startDate: assignment.startDate,
      endDate: assignment.endDate,
      isActive: assignment.isActive,
    })
    setFormError(null)
    setDialogOpen(true)
  }, [])

  const syncEmployeeSelection = useCallback(
    (employeeNo: string) => {
      const selectedEmployee = employees.find((employee) => employee.employeeNo === employeeNo)
      setForm((current) => ({
        ...current,
        employeeNo,
        employeeName: selectedEmployee?.employeeName ?? "",
        employeeType: selectedEmployee?.employeeType ?? current.employeeType,
      }))
    },
    [employees],
  )

  const handleSave = useCallback(async () => {
    if (!form.employeeNo.trim()) {
      setFormError("TK wajib dipilih.")
      return
    }
    if (!form.lineCode.trim()) {
      setFormError("Line wajib dipilih.")
      return
    }
    if (!form.teamCode.trim()) {
      setFormError("Regu wajib dipilih.")
      return
    }
    if (!form.startDate.trim()) {
      setFormError("Tanggal mulai wajib diisi.")
      return
    }

    setSaving(true)
    setFormError(null)

    const result = await saveEmployeeAssignment(projectId, {
      ...form,
      employeeNo: form.employeeNo.trim().toUpperCase(),
      employeeName: form.employeeName.trim(),
      lineCode: form.lineCode.trim().toUpperCase(),
      teamCode: form.teamCode.trim().toUpperCase(),
      startDate: form.startDate.trim(),
      endDate: form.endDate?.trim() || null,
    })

    if (result.error) {
      setFormError(result.error)
      setSaving(false)
      return
    }

    toast.success(
      editingAssignment
        ? `Assignment ${form.employeeNo} berhasil diperbarui.`
        : `Assignment ${form.employeeNo} berhasil ditambahkan.`,
    )
    setSaving(false)
    setDialogOpen(false)
  }, [editingAssignment, form, projectId])

  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return

    setDeleting(true)
    const result = await deleteEmployeeAssignment(projectId, deleteTarget.id)

    if (result.error) {
      toast.error(result.error)
    } else {
      toast.success(`Assignment ${deleteTarget.employeeNo} berhasil dihapus.`)
    }

    setDeleting(false)
    setDeleteTarget(null)
  }, [deleteTarget, projectId])

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-muted-foreground" />
        <span className="text-sm text-muted-foreground">Memuat assignment TK...</span>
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
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="gap-3 py-4">
          <CardHeader className="px-4 pb-0 sm:px-6">
            <CardDescription>Total Assignment</CardDescription>
            <CardTitle className="text-2xl">{assignments.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="gap-3 py-4">
          <CardHeader className="px-4 pb-0 sm:px-6">
            <CardDescription>Assignment Active</CardDescription>
            <CardTitle className="text-2xl">{totalActiveAssignments}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="gap-3 py-4">
          <CardHeader className="px-4 pb-0 sm:px-6">
            <CardDescription>TK Assigned</CardDescription>
            <CardTitle className="text-2xl">{distinctEmployeesAssigned}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="text-base sm:text-lg">Master Employee Assignment</CardTitle>
            <CardDescription>
              Hubungkan TK ke line dan regu dengan rentang tanggal aktif assignment.
            </CardDescription>
          </div>
          <Button type="button" onClick={openAddDialog} className="w-full sm:w-auto">
            <PackagePlus className="mr-1.5 h-4 w-4" />
            Tambah Assignment
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Cari TK, nama, line, regu, atau tipe..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              className="pl-9 text-sm"
            />
          </div>

          {filteredAssignments.length === 0 ? (
            <div className="rounded-lg border border-dashed px-4 py-10 text-center">
              <p className="text-sm font-medium">Belum ada assignment yang cocok</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Ubah pencarian atau tambahkan assignment baru.
              </p>
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto rounded-lg border sm:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>TK</TableHead>
                      <TableHead>Nama</TableHead>
                      <TableHead>Tipe</TableHead>
                      <TableHead>Line</TableHead>
                      <TableHead>Regu</TableHead>
                      <TableHead>Periode</TableHead>
                      <TableHead>Aktif</TableHead>
                      <TableHead className="w-[120px] text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredAssignments.map((assignment) => (
                      <TableRow key={assignment.id}>
                        <TableCell className="font-medium">{assignment.employeeNo}</TableCell>
                        <TableCell>{assignment.employeeName}</TableCell>
                        <TableCell>{assignment.employeeType}</TableCell>
                        <TableCell>{assignment.lineCode}</TableCell>
                        <TableCell>{assignment.teamCode}</TableCell>
                        <TableCell>
                          {assignment.startDate}
                          {assignment.endDate ? ` - ${assignment.endDate}` : " - aktif"}
                        </TableCell>
                        <TableCell>
                          <Badge variant={formatReferenceBadgeTone(assignment.isActive)}>
                            {assignment.isActive ? "Active" : "Inactive"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => openEditDialog(assignment)}
                            >
                              <Edit className="h-4 w-4" />
                              <span className="sr-only">Edit assignment</span>
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="text-destructive hover:text-destructive"
                              onClick={() => setDeleteTarget(assignment)}
                            >
                              <Trash2 className="h-4 w-4" />
                              <span className="sr-only">Hapus assignment</span>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="flex flex-col gap-2 sm:hidden">
                {filteredAssignments.map((assignment) => (
                  <div key={assignment.id} className="rounded-lg border p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-semibold">{assignment.employeeName}</p>
                        <p className="text-xs text-muted-foreground">
                          {assignment.employeeNo} · {assignment.employeeType}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {assignment.lineCode} · {assignment.teamCode}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {assignment.startDate}
                          {assignment.endDate ? ` - ${assignment.endDate}` : " - aktif"}
                        </p>
                      </div>
                      <Badge variant={formatReferenceBadgeTone(assignment.isActive)}>
                        {assignment.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11 flex-1"
                        onClick={() => openEditDialog(assignment)}
                      >
                        <Edit className="mr-1.5 h-4 w-4" />
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11 flex-1 text-destructive hover:text-destructive"
                        onClick={() => setDeleteTarget(assignment)}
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
            <DialogTitle>{editingAssignment ? "Edit Assignment TK" : "Tambah Assignment TK"}</DialogTitle>
            <DialogDescription>
              Pilih TK, line, regu, dan periode aktif assignment untuk Quick Attendance.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label>TK</Label>
                <Select
                  value={form.employeeNo}
                  onValueChange={syncEmployeeSelection}
                  disabled={Boolean(editingAssignment)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih TK" />
                  </SelectTrigger>
                  <SelectContent>
                    {activeEmployees.map((employee) => (
                      <SelectItem key={employee.id} value={employee.employeeNo}>
                        {employee.employeeNo} - {employee.employeeName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label>Line</Label>
                <Select
                  value={form.lineCode}
                  onValueChange={(value) =>
                    setForm((current) => ({
                      ...current,
                      lineCode: value,
                    }))
                  }
                  disabled={Boolean(editingAssignment)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih line" />
                  </SelectTrigger>
                  <SelectContent>
                    {activeLines.map((line) => (
                      <SelectItem key={line.id} value={line.lineCode}>
                        {line.lineCode} - {line.lineName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label>Regu</Label>
                <Select
                  value={form.teamCode}
                  onValueChange={(value) =>
                    setForm((current) => ({
                      ...current,
                      teamCode: value,
                    }))
                  }
                  disabled={Boolean(editingAssignment)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih regu" />
                  </SelectTrigger>
                  <SelectContent>
                    {activeTeams.map((team) => (
                      <SelectItem key={team.id} value={team.teamCode}>
                        {team.teamCode} - {team.teamName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="qa-assignment-type">Tipe TK</Label>
                <Input id="qa-assignment-type" value={form.employeeType} disabled />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="qa-assignment-start">Tanggal Mulai</Label>
                <Input
                  id="qa-assignment-start"
                  type="date"
                  value={form.startDate}
                  disabled={Boolean(editingAssignment)}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      startDate: event.target.value,
                    }))
                  }
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="qa-assignment-end">Tanggal Akhir</Label>
                <Input
                  id="qa-assignment-end"
                  type="date"
                  value={form.endDate ?? ""}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      endDate: event.target.value || null,
                    }))
                  }
                />
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="qa-assignment-name">Nama TK</Label>
              <Input id="qa-assignment-name" value={form.employeeName} disabled />
            </div>

            <div className="flex items-center justify-between rounded-lg border px-3 py-2">
              <div>
                <p className="text-sm font-medium">Aktif</p>
                <p className="text-xs text-muted-foreground">Assignment ini masih dipakai untuk generate data TK.</p>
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
              {editingAssignment ? "Simpan Perubahan" : "Tambah Assignment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus assignment TK?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget
                ? `Assignment ${deleteTarget.employeeNo} - ${deleteTarget.employeeName} akan dihapus dari Quick Attendance.`
                : "Assignment akan dihapus."}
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
