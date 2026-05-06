"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { AlertCircle, Edit, Loader2, PackagePlus, Search, Trash2, Users } from "lucide-react"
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
import { Checkbox } from "@/components/ui/checkbox"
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
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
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
  bulkSaveEmployeeAssignments,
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
import { useIsMobile } from "@/hooks/use-mobile"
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

function matchesEmployeeSearch(query: string, employee: AttendanceEmployee): boolean {
  if (!query) return true
  const lower = query.toLowerCase()
  return [employee.employeeNo, employee.employeeName, employee.employeeType].some((value) =>
    value.toLowerCase().includes(lower),
  )
}

function isAssignmentActiveForDate(assignment: EmployeeAssignment, dateKey: string): boolean {
  return assignment.isActive && assignment.startDate <= dateKey && (!assignment.endDate || assignment.endDate >= dateKey)
}

function formatAssignmentSummary(assignment: EmployeeAssignment | null): string {
  if (!assignment) return "Belum ada assignment aktif"
  return `${assignment.lineCode} · ${assignment.teamCode}`
}

export function AssignmentSection({ projectId }: AssignmentSectionProps) {
  const isMobile = useIsMobile()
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

  const [bulkOpen, setBulkOpen] = useState(false)
  const [bulkLineCode, setBulkLineCode] = useState("")
  const [bulkTeamCode, setBulkTeamCode] = useState("")
  const [bulkStartDate, setBulkStartDate] = useState("")
  const [bulkEndDate, setBulkEndDate] = useState("")
  const [bulkSearchQuery, setBulkSearchQuery] = useState("")
  const [selectedEmployeeNos, setSelectedEmployeeNos] = useState<Set<string>>(new Set())
  const [bulkSaving, setBulkSaving] = useState(false)
  const [bulkError, setBulkError] = useState<string | null>(null)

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

  const assignmentReferenceDate = bulkStartDate || new Date().toISOString().slice(0, 10)

  const currentAssignmentByEmployeeNo = useMemo(() => {
    const grouped = new Map<string, EmployeeAssignment[]>()

    assignments.forEach((assignment) => {
      if (!isAssignmentActiveForDate(assignment, assignmentReferenceDate)) return
      const current = grouped.get(assignment.employeeNo) ?? []
      current.push(assignment)
      grouped.set(assignment.employeeNo, current)
    })

    const result = new Map<string, EmployeeAssignment>()
    grouped.forEach((items, employeeNo) => {
      const current = [...items].sort((first, second) => second.startDate.localeCompare(first.startDate))[0]
      if (current) {
        result.set(employeeNo, current)
      }
    })
    return result
  }, [assignmentReferenceDate, assignments])

  const exactExistingAssignmentEmployeeNos = useMemo(() => {
    if (!bulkLineCode || !bulkTeamCode || !bulkStartDate) {
      return new Set<string>()
    }

    return new Set(
      assignments
        .filter(
          (assignment) =>
            assignment.employeeNo &&
            assignment.lineCode === bulkLineCode &&
            assignment.teamCode === bulkTeamCode &&
            assignment.startDate === bulkStartDate,
        )
        .map((assignment) => assignment.employeeNo),
    )
  }, [assignments, bulkLineCode, bulkStartDate, bulkTeamCode])

  const bulkAvailableEmployees = useMemo(
    () => activeEmployees.filter((employee) => !exactExistingAssignmentEmployeeNos.has(employee.employeeNo)),
    [activeEmployees, exactExistingAssignmentEmployeeNos],
  )

  const filteredBulkEmployees = useMemo(
    () => bulkAvailableEmployees.filter((employee) => matchesEmployeeSearch(bulkSearchQuery, employee)),
    [bulkAvailableEmployees, bulkSearchQuery],
  )

  const selectedBulkEmployees = useMemo(
    () => bulkAvailableEmployees.filter((employee) => selectedEmployeeNos.has(employee.employeeNo)),
    [bulkAvailableEmployees, selectedEmployeeNos],
  )

  const allFilteredEmployeesSelected = useMemo(
    () =>
      filteredBulkEmployees.length > 0 &&
      filteredBulkEmployees.every((employee) => selectedEmployeeNos.has(employee.employeeNo)),
    [filteredBulkEmployees, selectedEmployeeNos],
  )

  const someFilteredEmployeesSelected = useMemo(
    () =>
      filteredBulkEmployees.some((employee) => selectedEmployeeNos.has(employee.employeeNo)) &&
      !allFilteredEmployeesSelected,
    [allFilteredEmployeesSelected, filteredBulkEmployees, selectedEmployeeNos],
  )

  const selectableEmployeeCount = filteredBulkEmployees.length

  const openAddDialog = useCallback(() => {
    setEditingAssignment(null)
    setForm(INITIAL_FORM)
    setFormError(null)
    setDialogOpen(true)
  }, [])

  const resetBulkState = useCallback(() => {
    setBulkLineCode("")
    setBulkTeamCode("")
    setBulkStartDate("")
    setBulkEndDate("")
    setBulkSearchQuery("")
    setSelectedEmployeeNos(new Set())
    setBulkError(null)
    setBulkSaving(false)
  }, [])

  const handleBulkOpenChange = useCallback(
    (open: boolean) => {
      setBulkOpen(open)
      if (!open) {
        resetBulkState()
      }
    },
    [resetBulkState],
  )

  const openBulkDialog = useCallback(() => {
    resetBulkState()
    setBulkOpen(true)
  }, [resetBulkState])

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

  const toggleBulkEmployee = useCallback((employeeNo: string, checked: boolean) => {
    setSelectedEmployeeNos((current) => {
      const next = new Set(current)
      if (checked) {
        next.add(employeeNo)
      } else {
        next.delete(employeeNo)
      }
      return next
    })
  }, [])

  const handleToggleSelectAllBulk = useCallback(
    (checked: boolean) => {
      setSelectedEmployeeNos((current) => {
        const next = new Set(current)
        if (checked) {
          filteredBulkEmployees.forEach((employee) => {
            next.add(employee.employeeNo)
          })
        } else {
          filteredBulkEmployees.forEach((employee) => {
            next.delete(employee.employeeNo)
          })
        }
        return next
      })
    },
    [filteredBulkEmployees],
  )

  const handleBulkSave = useCallback(async () => {
    if (!bulkLineCode.trim()) {
      setBulkError("Line wajib dipilih.")
      return
    }
    if (!bulkTeamCode.trim()) {
      setBulkError("Regu wajib dipilih.")
      return
    }
    if (!bulkStartDate.trim()) {
      setBulkError("Tanggal mulai wajib diisi.")
      return
    }
    if (selectedBulkEmployees.length === 0) {
      setBulkError("Pilih minimal satu TK.")
      return
    }

    setBulkSaving(true)
    setBulkError(null)

    const result = await bulkSaveEmployeeAssignments(
      projectId,
      selectedBulkEmployees.map((employee) => ({
        employeeNo: employee.employeeNo,
        employeeName: employee.employeeName,
        employeeType: employee.employeeType,
        lineCode: bulkLineCode,
        teamCode: bulkTeamCode,
        startDate: bulkStartDate,
        endDate: bulkEndDate || null,
        isActive: true,
      })),
    )

    if (result.error) {
      setBulkError(result.error)
      setBulkSaving(false)
      return
    }

    toast.success(`${result.createdCount} assignment berhasil dibuat.`)
    setBulkSaving(false)
    handleBulkOpenChange(false)
  }, [
    bulkEndDate,
    bulkLineCode,
    bulkStartDate,
    bulkTeamCode,
    handleBulkOpenChange,
    projectId,
    selectedBulkEmployees,
  ])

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

  const bulkSelectionContent = (
    <>
      <div className="space-y-4 px-4 pb-4 sm:px-0 sm:pb-0">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label>Line</Label>
            <Select value={bulkLineCode} onValueChange={setBulkLineCode}>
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
          <div className="grid gap-2">
            <Label>Regu</Label>
            <Select value={bulkTeamCode} onValueChange={setBulkTeamCode}>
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
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="qa-bulk-start-date">Tanggal Mulai</Label>
            <Input
              id="qa-bulk-start-date"
              type="date"
              value={bulkStartDate}
              onChange={(event) => setBulkStartDate(event.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="qa-bulk-end-date">Tanggal Akhir</Label>
            <Input
              id="qa-bulk-end-date"
              type="date"
              value={bulkEndDate}
              onChange={(event) => setBulkEndDate(event.target.value)}
            />
          </div>
        </div>

        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Cari TK, nama, atau tipe..."
            value={bulkSearchQuery}
            onChange={(event) => setBulkSearchQuery(event.target.value)}
            className="pl-9 text-sm"
          />
        </div>

        <div className="flex items-center justify-between rounded-lg border px-3 py-2">
          <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-3 text-sm font-medium">
            <Checkbox
              checked={
                allFilteredEmployeesSelected
                  ? true
                  : someFilteredEmployeesSelected
                    ? "indeterminate"
                    : false
              }
              onCheckedChange={(checked) => handleToggleSelectAllBulk(Boolean(checked))}
            />
            <span>
              Select All ({selectedEmployeeNos.size}/{selectableEmployeeCount})
            </span>
          </label>
          <Badge variant="secondary">{selectedBulkEmployees.length} dipilih</Badge>
        </div>

        <ScrollArea className="h-[45vh] rounded-lg border">
          <div className="space-y-2 p-3">
            {filteredBulkEmployees.length === 0 ? (
              <div className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
                Tidak ada TK yang bisa dipilih untuk line dan regu ini.
              </div>
            ) : (
              filteredBulkEmployees.map((employee) => {
                const currentAssignment = currentAssignmentByEmployeeNo.get(employee.employeeNo) ?? null

                return (
                  <label
                    key={employee.id}
                    className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border px-3 py-3"
                  >
                    <Checkbox
                      checked={selectedEmployeeNos.has(employee.employeeNo)}
                      onCheckedChange={(checked) =>
                        toggleBulkEmployee(employee.employeeNo, Boolean(checked))
                      }
                      className="mt-0.5"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium">
                          {employee.employeeNo} - {employee.employeeName}
                        </p>
                        <Badge variant="outline">{employee.employeeType}</Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Current: {formatAssignmentSummary(currentAssignment)}
                      </p>
                    </div>
                  </label>
                )
              })
            )}
          </div>
        </ScrollArea>

        {bulkError ? (
          <div
            className={cn(
              "rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive",
            )}
          >
            {bulkError}
          </div>
        ) : null}
      </div>
    </>
  )

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-px rounded-lg border bg-border sm:hidden">
        {[
          { label: "Total Assignment", value: assignments.length },
          { label: "Assignment Active", value: totalActiveAssignments },
          { label: "TK Assigned", value: distinctEmployeesAssigned },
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
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <Button type="button" variant="outline" onClick={openBulkDialog} className="w-full sm:w-auto">
              <Users className="mr-1.5 h-4 w-4" />
              Bulk Assign
            </Button>
            <Button type="button" onClick={openAddDialog} className="w-full sm:w-auto">
              <PackagePlus className="mr-1.5 h-4 w-4" />
              Tambah Assignment
            </Button>
          </div>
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

      {isMobile ? (
        <Sheet open={bulkOpen} onOpenChange={handleBulkOpenChange}>
          <SheetContent side="bottom" className="max-h-[85vh] gap-0 overflow-y-auto px-0">
            <SheetHeader>
              <SheetTitle>Bulk Assign TK</SheetTitle>
              <SheetDescription>
                Pilih line, regu, tanggal, lalu centang banyak TK sekaligus.
              </SheetDescription>
            </SheetHeader>
            {bulkSelectionContent}
            <SheetFooter>
              <Button type="button" variant="outline" onClick={() => handleBulkOpenChange(false)} disabled={bulkSaving}>
                Batal
              </Button>
              <Button type="button" onClick={handleBulkSave} disabled={bulkSaving || selectedBulkEmployees.length === 0}>
                {bulkSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Assign {selectedBulkEmployees.length} TK
              </Button>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      ) : (
        <Dialog open={bulkOpen} onOpenChange={handleBulkOpenChange}>
          <DialogContent
            onOpenAutoFocus={(event) => event.preventDefault()}
            className="sm:max-w-2xl"
          >
            <DialogHeader>
              <DialogTitle>Bulk Assign TK</DialogTitle>
              <DialogDescription>
                Pilih line, regu, tanggal, lalu centang banyak TK sekaligus.
              </DialogDescription>
            </DialogHeader>
            {bulkSelectionContent}
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline" disabled={bulkSaving}>
                  Batal
                </Button>
              </DialogClose>
              <Button type="button" onClick={handleBulkSave} disabled={bulkSaving || selectedBulkEmployees.length === 0}>
                {bulkSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Assign {selectedBulkEmployees.length} TK
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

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
