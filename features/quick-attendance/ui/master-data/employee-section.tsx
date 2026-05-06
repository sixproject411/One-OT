"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ChevronsUpDown,
  Edit,
  Loader2,
  PackagePlus,
  Search,
  Trash2,
  Users,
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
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
  subscribeAllocationTypes,
  type AllocationType,
} from "@/features/quick-attendance/data/allocation-type-firestore"
import {
  subscribeAttendanceShifts,
  type AttendanceShift,
} from "@/features/quick-attendance/data/attendance-shift-firestore"
import {
  subscribeAttendanceStatuses,
  type AttendanceStatus,
} from "@/features/quick-attendance/data/attendance-status-firestore"
import {
  subscribeAttendanceTeams,
  type AttendanceTeam,
} from "@/features/quick-attendance/data/attendance-team-firestore"
import {
  deleteAttendanceEmployee,
  saveAttendanceEmployee,
  subscribeAttendanceEmployees,
  type AttendanceEmployee,
  type AttendanceEmployeeFormData,
  type EmployeeEmploymentStatus,
  type EmployeeType,
} from "@/features/quick-attendance/data/employee-firestore"
import {
  subscribeEmployeeAssignments,
  type EmployeeAssignment,
} from "@/features/quick-attendance/data/employee-assignment-firestore"
import {
  subscribeProductionLines,
  type ProductionLine,
} from "@/features/quick-attendance/data/production-line-firestore"
import { generatePageNumbers } from "@/lib/hooks/use-projects-filter"
import { cn } from "@/lib/utils"

interface EmployeeSectionProps {
  projectId: string
}

type EmployeeTypeFilter = "all" | EmployeeType
type ActivityFilter = "all" | "active" | "inactive"
type EmployeeSortColumn =
  | "employeeNo"
  | "employeeName"
  | "employeeType"
  | "employmentStatus"
  | "isActive"

type EmployeeColumnFilterMap = Partial<Record<EmployeeSortColumn, string[]>>

const ITEMS_PER_PAGE = 10
const COLUMN_LABELS: Record<EmployeeSortColumn, string> = {
  employeeNo: "No TK",
  employeeName: "Nama",
  employeeType: "Tipe",
  employmentStatus: "Status",
  isActive: "Aktif",
}

const INITIAL_FORM: AttendanceEmployeeFormData = {
  employeeNo: "",
  employeeName: "",
  employeeType: "HK",
  employmentStatus: "ACTIVE",
  isActive: true,
}

function matchesEmployeeSearch(query: string, employee: AttendanceEmployee): boolean {
  if (!query) return true
  const lower = query.toLowerCase()
  return [employee.employeeNo, employee.employeeName, employee.employeeType, employee.employmentStatus]
    .some((value) => value.toLowerCase().includes(lower))
}

function formatReferenceBadgeTone(isActive: boolean): "secondary" | "outline" {
  return isActive ? "secondary" : "outline"
}

function formatEmploymentStatusLabel(status: EmployeeEmploymentStatus): string {
  switch (status) {
    case "ACTIVE":
      return "Active"
    case "RESIGN":
      return "Resign"
    case "MUTATION":
      return "Mutation"
    default:
      return "Inactive"
  }
}

function formatEmployeeActiveLabel(isActive: boolean): string {
  return isActive ? "Active" : "Inactive"
}

export function EmployeeSection({ projectId }: EmployeeSectionProps) {
  const [employees, setEmployees] = useState<AttendanceEmployee[]>([])
  const [employeesLoading, setEmployeesLoading] = useState(true)
  const [employeesError, setEmployeesError] = useState<string | null>(null)

  const [lines, setLines] = useState<ProductionLine[]>([])
  const [teams, setTeams] = useState<AttendanceTeam[]>([])
  const [shifts, setShifts] = useState<AttendanceShift[]>([])
  const [statuses, setStatuses] = useState<AttendanceStatus[]>([])
  const [allocationTypes, setAllocationTypes] = useState<AllocationType[]>([])
  const [assignments, setAssignments] = useState<EmployeeAssignment[]>([])

  const [searchQuery, setSearchQuery] = useState("")
  const [typeFilter, setTypeFilter] = useState<EmployeeTypeFilter>("all")
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>("all")
  const [currentPage, setCurrentPage] = useState(1)
  const [sortColumn, setSortColumn] = useState<EmployeeSortColumn>("employeeNo")
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc")
  const [columnFilters, setColumnFilters] = useState<EmployeeColumnFilterMap>({})
  const [sheetFilterQuery, setSheetFilterQuery] = useState("")

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingEmployee, setEditingEmployee] = useState<AttendanceEmployee | null>(null)
  const [form, setForm] = useState<AttendanceEmployeeFormData>(INITIAL_FORM)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState<AttendanceEmployee | null>(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    const unsubscribe = subscribeAttendanceEmployees(
      projectId,
      (nextEmployees) => {
        setEmployees(nextEmployees)
        setEmployeesLoading(false)
        setEmployeesError(null)
      },
      (error) => {
        setEmployeesError(error.message || "Gagal memuat master TK.")
        setEmployeesLoading(false)
      },
    )

    return unsubscribe
  }, [projectId])

  useEffect(() => subscribeProductionLines(projectId, setLines), [projectId])
  useEffect(() => subscribeAttendanceTeams(projectId, setTeams), [projectId])
  useEffect(() => subscribeAttendanceShifts(projectId, setShifts), [projectId])
  useEffect(() => subscribeAttendanceStatuses(projectId, setStatuses), [projectId])
  useEffect(() => subscribeAllocationTypes(projectId, setAllocationTypes), [projectId])
  useEffect(() => subscribeEmployeeAssignments(projectId, setAssignments), [projectId])

  const columnFilterOptions = useMemo(() => {
    const employeeNo = Array.from(new Set(employees.map((employee) => employee.employeeNo))).sort(
      (first, second) => first.localeCompare(second),
    )
    const employeeName = Array.from(
      new Set(employees.map((employee) => employee.employeeName)),
    ).sort((first, second) => first.localeCompare(second))
    const employeeType = Array.from(
      new Set(employees.map((employee) => employee.employeeType)),
    ).sort((first, second) => first.localeCompare(second))
    const employmentStatus = Array.from(
      new Set(employees.map((employee) => employee.employmentStatus)),
    ).sort((first, second) => first.localeCompare(second))
    const isActive = Array.from(
      new Set(employees.map((employee) => formatEmployeeActiveLabel(employee.isActive))),
    ).sort((first, second) => first.localeCompare(second))

    return {
      employeeNo,
      employeeName,
      employeeType,
      employmentStatus,
      isActive,
    } satisfies Record<EmployeeSortColumn, string[]>
  }, [employees])

  const filteredEmployees = useMemo(() => {
    return employees.filter((employee) => {
      if (typeFilter !== "all" && employee.employeeType !== typeFilter) {
        return false
      }

      if (activityFilter === "active" && !employee.isActive) {
        return false
      }

      if (activityFilter === "inactive" && employee.isActive) {
        return false
      }

      const matchesColumnFilter = (column: EmployeeSortColumn, value: string): boolean => {
        const selectedValues = columnFilters[column]
        if (!selectedValues || selectedValues.length === 0) {
          return true
        }

        return selectedValues.includes(value)
      }

      if (!matchesColumnFilter("employeeNo", employee.employeeNo)) return false
      if (!matchesColumnFilter("employeeName", employee.employeeName)) return false
      if (!matchesColumnFilter("employeeType", employee.employeeType)) return false
      if (!matchesColumnFilter("employmentStatus", employee.employmentStatus)) return false
      if (!matchesColumnFilter("isActive", formatEmployeeActiveLabel(employee.isActive))) return false

      return matchesEmployeeSearch(searchQuery, employee)
    })
  }, [activityFilter, columnFilters, employees, searchQuery, typeFilter])

  const sortedEmployees = useMemo(() => {
    const direction = sortDirection === "asc" ? 1 : -1
    return [...filteredEmployees].sort((first, second) => {
      switch (sortColumn) {
        case "employeeName":
          return direction * first.employeeName.localeCompare(second.employeeName)
        case "employeeType":
          return direction * first.employeeType.localeCompare(second.employeeType)
        case "employmentStatus":
          return direction * first.employmentStatus.localeCompare(second.employmentStatus)
        case "isActive":
          return direction * Number(first.isActive) - direction * Number(second.isActive)
        default:
          return direction * first.employeeNo.localeCompare(second.employeeNo)
      }
    })
  }, [filteredEmployees, sortColumn, sortDirection])

  const totalPages = Math.max(1, Math.ceil(sortedEmployees.length / ITEMS_PER_PAGE))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedEmployees = useMemo(() => {
    const startIndex = (safePage - 1) * ITEMS_PER_PAGE
    return sortedEmployees.slice(startIndex, startIndex + ITEMS_PER_PAGE)
  }, [safePage, sortedEmployees])

  const handleSearchChange = useCallback((value: string) => {
    setSearchQuery(value)
    setCurrentPage(1)
  }, [])

  const handleTypeFilterChange = useCallback((value: EmployeeTypeFilter) => {
    setTypeFilter(value)
    setCurrentPage(1)
  }, [])

  const handleActivityFilterChange = useCallback((value: ActivityFilter) => {
    setActivityFilter(value)
    setCurrentPage(1)
  }, [])

  const totalActiveEmployees = useMemo(
    () => employees.filter((employee) => employee.isActive).length,
    [employees],
  )
  const totalActiveAssignments = useMemo(
    () => assignments.filter((assignment) => assignment.isActive).length,
    [assignments],
  )

  const openAddDialog = useCallback(() => {
    setEditingEmployee(null)
    setForm(INITIAL_FORM)
    setFormError(null)
    setDialogOpen(true)
  }, [])

  const openEditDialog = useCallback((employee: AttendanceEmployee) => {
    setEditingEmployee(employee)
    setForm({
      employeeNo: employee.employeeNo,
      employeeName: employee.employeeName,
      employeeType: employee.employeeType,
      employmentStatus: employee.employmentStatus,
      isActive: employee.isActive,
    })
    setFormError(null)
    setDialogOpen(true)
  }, [])

  const handleSort = useCallback((column: EmployeeSortColumn, direction?: "asc" | "desc") => {
    if (direction) {
      setSortColumn(column)
      setSortDirection(direction)
      setCurrentPage(1)
      return
    }

    setSortColumn((current) => {
      if (current === column) {
        setSortDirection((currentDirection) =>
          currentDirection === "asc" ? "desc" : "asc",
        )
        return current
      }
      setSortDirection("asc")
      return column
    })
    setCurrentPage(1)
  }, [])

  const handleSortColumnChange = useCallback((column: EmployeeSortColumn) => {
    setSortColumn(column)
    setCurrentPage(1)
  }, [])

  const handleSortDirectionToggle = useCallback(() => {
    setSortDirection((direction) => (direction === "asc" ? "desc" : "asc"))
    setCurrentPage(1)
  }, [])

  const clearColumnFilter = useCallback((column: EmployeeSortColumn) => {
    setColumnFilters((current) => {
      const next = { ...current }
      delete next[column]
      return next
    })
    setCurrentPage(1)
  }, [])

  const clearAllColumnFilters = useCallback(() => {
    setColumnFilters({})
    setCurrentPage(1)
  }, [])

  const toggleColumnFilterValue = useCallback(
    (column: EmployeeSortColumn, value: string) => {
      setColumnFilters((current) => {
        const allValues = columnFilterOptions[column]
        const currentValues = current[column] ?? []
        const normalizedCurrentValues = currentValues.length === 0 ? allValues : currentValues
        const nextValues = normalizedCurrentValues.includes(value)
          ? normalizedCurrentValues.filter((item) => item !== value)
          : [...normalizedCurrentValues, value]

        const next = { ...current }
        if (nextValues.length === 0 || nextValues.length === allValues.length) {
          delete next[column]
        } else {
          next[column] = nextValues
        }

        return next
      })
      setCurrentPage(1)
    },
    [columnFilterOptions],
  )

  const renderColumnFilterLabel = useCallback((column: EmployeeSortColumn, value: string) => {
    if (column === "employmentStatus") {
      return formatEmploymentStatusLabel(value as EmployeeEmploymentStatus)
    }

    return value
  }, [])

  const normalizeFilterSearch = useCallback((value: string) => value.trim().toLowerCase(), [])

  const filteredSheetOptions = useMemo(() => {
    const query = normalizeFilterSearch(sheetFilterQuery)
    if (!query) {
      return columnFilterOptions
    }

    const matchesQuery = (column: EmployeeSortColumn, value: string) => {
      const label = renderColumnFilterLabel(column, value)
      return (
        normalizeFilterSearch(String(value)).includes(query) ||
        normalizeFilterSearch(String(label)).includes(query)
      )
    }

    return (Object.keys(columnFilterOptions) as EmployeeSortColumn[]).reduce(
      (acc, column) => {
        acc[column] = columnFilterOptions[column].filter((value) => matchesQuery(column, value))
        return acc
      },
      {} as Record<EmployeeSortColumn, string[]>,
    )
  }, [columnFilterOptions, normalizeFilterSearch, renderColumnFilterLabel, sheetFilterQuery])

  const renderSortIcon = useCallback(
    (column: EmployeeSortColumn) => {
      if (sortColumn !== column) {
        return <ChevronsUpDown className="h-3.5 w-3.5 text-muted-foreground" />
      }
      return sortDirection === "asc" ? (
        <ArrowUp className="h-3.5 w-3.5 text-muted-foreground" />
      ) : (
        <ArrowDown className="h-3.5 w-3.5 text-muted-foreground" />
      )
    },
    [sortColumn, sortDirection],
  )

  const renderColumnHeaderMenu = useCallback(
    (column: EmployeeSortColumn, title: string) => {
      const selectedValues = columnFilters[column] ?? []
      const options = columnFilterOptions[column]

      return (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              className="-ml-2 h-8 gap-2 px-2 text-xs font-semibold"
            >
              {title}
              {renderSortIcon(column)}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56">
            <DropdownMenuItem onClick={() => handleSort(column, "asc")}>
              <ArrowUp className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
              Sort A-Z
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => handleSort(column, "desc")}>
              <ArrowDown className="mr-2 h-3.5 w-3.5 text-muted-foreground" />
              Sort Z-A
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="flex items-center justify-between gap-2">
              Filter
              {selectedValues.length > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-auto px-2 py-0.5 text-[11px]"
                  onClick={() => clearColumnFilter(column)}
                >
                  Clear
                </Button>
              ) : null}
            </DropdownMenuLabel>
            <div className="max-h-60 overflow-y-auto p-1">
              {options.map((value) => (
                <DropdownMenuCheckboxItem
                  key={`${column}-${value}`}
                  checked={selectedValues.length === 0 || selectedValues.includes(value)}
                  onSelect={(event) => event.preventDefault()}
                  onCheckedChange={() => toggleColumnFilterValue(column, value)}
                  className="text-xs"
                >
                  {renderColumnFilterLabel(column, value)}
                </DropdownMenuCheckboxItem>
              ))}
            </div>
          </DropdownMenuContent>
        </DropdownMenu>
      )
    },
    [
      clearColumnFilter,
      columnFilterOptions,
      columnFilters,
      handleSort,
      renderColumnFilterLabel,
      renderSortIcon,
      toggleColumnFilterValue,
    ],
  )

  const activeColumnFilters = useMemo(() => {
    return (Object.keys(columnFilters) as EmployeeSortColumn[])
      .map((column) => {
        const values = columnFilters[column]
        if (!values || values.length === 0) return null
        return { column, values }
      })
      .filter((item): item is { column: EmployeeSortColumn; values: string[] } => Boolean(item))
  }, [columnFilters])

  const handleSave = useCallback(async () => {
    if (!form.employeeNo.trim()) {
      setFormError("Nomor TK wajib diisi.")
      return
    }

    if (!form.employeeName.trim()) {
      setFormError("Nama TK wajib diisi.")
      return
    }

    setSaving(true)
    setFormError(null)

    const result = await saveAttendanceEmployee(projectId, form)

    if (result.error) {
      setFormError(result.error)
      setSaving(false)
      return
    }

    toast.success(
      editingEmployee
        ? `TK ${form.employeeNo.trim().toUpperCase()} berhasil diperbarui.`
        : `TK ${form.employeeNo.trim().toUpperCase()} berhasil ditambahkan.`,
    )
    setSaving(false)
    setDialogOpen(false)
  }, [editingEmployee, form, projectId])

  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return

    setDeleting(true)
    const result = await deleteAttendanceEmployee(projectId, deleteTarget.employeeNo)

    if (result.error) {
      toast.error(result.error)
    } else {
      toast.success(`TK ${deleteTarget.employeeNo} berhasil dihapus.`)
    }

    setDeleting(false)
    setDeleteTarget(null)
  }, [deleteTarget, projectId])

  if (employeesLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-muted-foreground" />
        <span className="text-sm text-muted-foreground">Memuat master data TK...</span>
      </div>
    )
  }

  if (employeesError) {
    return (
      <Card>
        <CardContent className="flex items-center gap-3 py-8">
          <AlertCircle className="h-5 w-5 text-destructive" />
          <p className="text-sm text-destructive">{employeesError}</p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-px rounded-lg border bg-border sm:hidden">
        {[
          { label: "Total TK", value: employees.length },
          { label: "TK Active", value: totalActiveEmployees },
          { label: "Assignment Active", value: totalActiveAssignments },
          {
            label: "Referensi Aktif",
            value:
              lines.filter((item) => item.isActive).length +
              teams.filter((item) => item.isActive).length +
              shifts.filter((item) => item.isActive).length,
          },
        ].map((item) => (
          <div key={item.label} className="flex flex-col gap-0.5 bg-card px-2.5 py-2">
            <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
              {item.label}
            </span>
            <span className="text-sm font-semibold tabular-nums">{item.value}</span>
          </div>
        ))}
      </div>
      <div className="hidden gap-3 sm:grid sm:grid-cols-2 xl:grid-cols-4">
        <Card className="gap-3 py-4">
          <CardHeader className="px-4 pb-0 sm:px-6">
            <CardDescription>Total TK</CardDescription>
            <CardTitle className="text-2xl">{employees.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="gap-3 py-4">
          <CardHeader className="px-4 pb-0 sm:px-6">
            <CardDescription>TK Active</CardDescription>
            <CardTitle className="text-2xl">{totalActiveEmployees}</CardTitle>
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
            <CardDescription>Referensi Aktif</CardDescription>
            <CardTitle className="text-2xl">
              {lines.filter((item) => item.isActive).length +
                teams.filter((item) => item.isActive).length +
                shifts.filter((item) => item.isActive).length}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="text-base sm:text-lg">Master Employee</CardTitle>
            <CardDescription>
              Kelola data TK inti untuk fondasi Quick Attendance. Data ini akan dipakai saat generate Data TK.
            </CardDescription>
          </div>
          <Button type="button" onClick={openAddDialog} className="w-full sm:w-auto">
            <PackagePlus className="mr-1.5 h-4 w-4" />
            Tambah TK
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Cari nomor TK, nama, tipe, atau status..."
                value={searchQuery}
                onChange={(event) => handleSearchChange(event.target.value)}
                className="pl-9 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-row">
              <Select
                value={typeFilter}
                onValueChange={(value) => handleTypeFilterChange(value as EmployeeTypeFilter)}
              >
                <SelectTrigger className="w-full sm:w-[140px]">
                  <SelectValue placeholder="Tipe TK" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Tipe</SelectItem>
                  <SelectItem value="HK">HK</SelectItem>
                  <SelectItem value="HL">HL</SelectItem>
                  <SelectItem value="HT">HT</SelectItem>
                </SelectContent>
              </Select>
              <Select
                value={activityFilter}
                onValueChange={(value) => handleActivityFilterChange(value as ActivityFilter)}
              >
                <SelectTrigger className="w-full sm:w-[140px]">
                  <SelectValue placeholder="Aktif" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {sortedEmployees.length === 0 ? (
            <div className="rounded-lg border border-dashed px-4 py-10 text-center">
              <Users className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
              <p className="text-sm font-medium">Belum ada data TK yang cocok</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Ubah filter pencarian atau tambahkan master TK baru.
              </p>
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto rounded-lg border sm:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{renderColumnHeaderMenu("employeeNo", "No TK")}</TableHead>
                      <TableHead>{renderColumnHeaderMenu("employeeName", "Nama")}</TableHead>
                      <TableHead>{renderColumnHeaderMenu("employeeType", "Tipe")}</TableHead>
                      <TableHead>{renderColumnHeaderMenu("employmentStatus", "Status")}</TableHead>
                      <TableHead>{renderColumnHeaderMenu("isActive", "Aktif")}</TableHead>
                      <TableHead className="w-[120px] text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedEmployees.map((employee) => (
                      <TableRow key={employee.id}>
                        <TableCell className="font-medium">{employee.employeeNo}</TableCell>
                        <TableCell>{employee.employeeName}</TableCell>
                        <TableCell>
                          <Badge variant="secondary">{employee.employeeType}</Badge>
                        </TableCell>
                        <TableCell>{formatEmploymentStatusLabel(employee.employmentStatus)}</TableCell>
                        <TableCell>
                          <Badge variant={formatReferenceBadgeTone(employee.isActive)}>
                            {formatEmployeeActiveLabel(employee.isActive)}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => openEditDialog(employee)}
                            >
                              <Edit className="h-4 w-4" />
                              <span className="sr-only">Edit TK</span>
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="text-destructive hover:text-destructive"
                              onClick={() => setDeleteTarget(employee)}
                            >
                              <Trash2 className="h-4 w-4" />
                              <span className="sr-only">Hapus TK</span>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="flex flex-col gap-2 sm:hidden">
                <div className="rounded-lg border bg-muted/20 p-3">
                  <div className="grid grid-cols-2 gap-2">
                    <Select
                      value={sortColumn}
                      onValueChange={(value) => handleSortColumnChange(value as EmployeeSortColumn)}
                    >
                      <SelectTrigger className="w-full min-h-11 text-xs">
                        <SelectValue placeholder="Urutkan" />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(COLUMN_LABELS).map(([column, label]) => (
                          <SelectItem key={column} value={column}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-11 justify-between gap-2 text-xs"
                      onClick={handleSortDirectionToggle}
                    >
                      {sortDirection === "asc" ? "A-Z" : "Z-A"}
                      {sortDirection === "asc" ? (
                        <ArrowUp className="h-4 w-4" />
                      ) : (
                        <ArrowDown className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Sheet>
                      <SheetTrigger asChild>
                        <Button type="button" variant="outline" className="min-h-11 text-xs">
                          Filter Kolom
                        </Button>
                      </SheetTrigger>
                      <SheetContent side="bottom" className="max-h-[80vh] gap-0 overflow-y-auto">
                        <SheetHeader>
                          <SheetTitle>Filter Kolom</SheetTitle>
                        </SheetHeader>
                        <div className="space-y-4 px-4 pb-4">
                          <div className="relative">
                            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                            <Input
                              value={sheetFilterQuery}
                              onChange={(event) => setSheetFilterQuery(event.target.value)}
                              placeholder="Cari nilai filter..."
                              className="pl-9 text-sm"
                            />
                          </div>
                          {(Object.keys(COLUMN_LABELS) as EmployeeSortColumn[]).map((column, index) => {
                            const sectionOptions = filteredSheetOptions[column]
                            if (!sectionOptions || sectionOptions.length === 0) return null

                            return (
                              <div key={column} className="space-y-3">
                                {index > 0 ? <div className="h-px bg-border" /> : null}
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-sm font-medium">{COLUMN_LABELS[column]}</p>
                                  {(columnFilters[column] ?? []).length > 0 ? (
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      className="h-auto px-2 py-0.5 text-xs"
                                      onClick={() => clearColumnFilter(column)}
                                    >
                                      Clear
                                    </Button>
                                  ) : null}
                                </div>
                                <div className="max-h-44 space-y-2 overflow-y-auto pr-1">
                                  {sectionOptions.map((value) => {
                                    const checked =
                                      (columnFilters[column] ?? []).length === 0 ||
                                      (columnFilters[column] ?? []).includes(value)
                                    const id = `qa-filter-${column}-${value}`

                                    return (
                                      <label
                                        key={`${column}-mobile-${value}`}
                                        htmlFor={id}
                                        className="flex min-h-11 items-center gap-3 rounded-md border px-3 py-2"
                                      >
                                        <Checkbox
                                          id={id}
                                          checked={checked}
                                          onCheckedChange={() => toggleColumnFilterValue(column, value)}
                                        />
                                        <span className="text-sm">
                                          {renderColumnFilterLabel(column, value)}
                                        </span>
                                      </label>
                                    )
                                  })}
                                </div>
                              </div>
                            )
                          })}
                        </div>
                        <SheetFooter className="gap-2">
                          {activeColumnFilters.length > 0 ? (
                            <Button
                              type="button"
                              variant="ghost"
                              className="w-full sm:w-auto"
                              onClick={clearAllColumnFilters}
                            >
                              Hapus semua filter
                            </Button>
                          ) : null}
                          <SheetClose asChild>
                            <Button type="button" className="w-full sm:w-auto">
                              Tutup
                            </Button>
                          </SheetClose>
                        </SheetFooter>
                      </SheetContent>
                    </Sheet>
                    {activeColumnFilters.map((filter) => (
                      <Badge key={filter.column} variant="secondary" className="gap-1 text-[11px]">
                        {COLUMN_LABELS[filter.column]} · {filter.values.length}
                        <button
                          type="button"
                          className="ml-1 rounded-full px-1 text-[10px]"
                          onClick={() => clearColumnFilter(filter.column)}
                        >
                          ×
                        </button>
                      </Badge>
                    ))}
                    {activeColumnFilters.length > 0 ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2 text-[11px]"
                        onClick={clearAllColumnFilters}
                      >
                        Hapus semua
                      </Button>
                    ) : null}
                  </div>
                </div>
                {paginatedEmployees.map((employee) => (
                  <div key={employee.id} className="rounded-lg border p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-semibold">{employee.employeeName}</p>
                        <p className="text-xs text-muted-foreground">{employee.employeeNo}</p>
                      </div>
                      <Badge variant={formatReferenceBadgeTone(employee.isActive)}>
                        {formatEmployeeActiveLabel(employee.isActive)}
                      </Badge>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Badge variant="secondary">{employee.employeeType}</Badge>
                      <Badge variant="outline">
                        {formatEmploymentStatusLabel(employee.employmentStatus)}
                      </Badge>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="flex-1 min-h-11"
                        onClick={() => openEditDialog(employee)}
                      >
                        <Edit className="mr-1.5 h-4 w-4" />
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="flex-1 min-h-11 text-destructive hover:text-destructive"
                        onClick={() => setDeleteTarget(employee)}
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
          {sortedEmployees.length > 0 && totalPages > 1 ? (
            <Pagination>
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious
                    onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                    className={cn(safePage === 1 && "pointer-events-none opacity-50")}
                  />
                </PaginationItem>
                {generatePageNumbers(safePage, totalPages).map((page, index) => (
                  <PaginationItem key={`${page}-${index}`}>
                    {page === "..." ? (
                      <PaginationEllipsis />
                    ) : (
                      <PaginationLink isActive={page === safePage} onClick={() => setCurrentPage(page)}>
                        {page}
                      </PaginationLink>
                    )}
                  </PaginationItem>
                ))}
                <PaginationItem>
                  <PaginationNext
                    onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                    className={cn(safePage === totalPages && "pointer-events-none opacity-50")}
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Referensi Line, Regu, dan Shift</CardTitle>
            <CardDescription>
              Snapshot master pendukung yang sudah siap dipakai pada workflow absensi.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Line</p>
              <div className="flex flex-wrap gap-2">
                {lines.map((line) => (
                  <Badge
                    key={line.id}
                    variant={formatReferenceBadgeTone(line.isActive)}
                    className="max-w-[160px] truncate text-[11px] sm:text-xs"
                  >
                    {line.lineCode} · {line.lineName}
                  </Badge>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Regu</p>
              <div className="flex flex-wrap gap-2">
                {teams.map((team) => (
                  <Badge
                    key={team.id}
                    variant={formatReferenceBadgeTone(team.isActive)}
                    className="max-w-[160px] truncate text-[11px] sm:text-xs"
                  >
                    {team.teamCode} · {team.teamName}
                  </Badge>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Shift</p>
              <div className="flex flex-wrap gap-2">
                {shifts.map((shift) => (
                  <Badge
                    key={shift.id}
                    variant={formatReferenceBadgeTone(shift.isActive)}
                    className="max-w-[200px] truncate text-[11px] sm:text-xs"
                  >
                    {shift.shiftName} · {shift.startTime}-{shift.endTime}
                  </Badge>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Status, Alokasi, dan Assignment</CardTitle>
            <CardDescription>
              Referensi exception yang akan dipakai saat supervisor mengubah default hadir + in line.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Status Absensi</p>
              <div className="flex flex-wrap gap-2">
                {statuses.map((status) => (
                  <Badge
                    key={status.id}
                    variant={formatReferenceBadgeTone(status.isActive)}
                    className="max-w-[180px] truncate text-[11px] sm:text-xs"
                  >
                    {status.code} · {status.label}
                  </Badge>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Kategori Alokasi</p>
              <div className="flex flex-wrap gap-2">
                {allocationTypes.map((allocation) => (
                  <Badge
                    key={allocation.id}
                    variant={formatReferenceBadgeTone(allocation.isActive)}
                    className="max-w-[200px] truncate text-[11px] sm:text-xs"
                  >
                    {allocation.code} · {allocation.label}
                  </Badge>
                ))}
              </div>
            </div>
            <div className="rounded-lg border border-dashed bg-muted/20 p-3 text-sm text-muted-foreground">
              Total assignment aktif saat ini: <span className="font-medium text-foreground">{totalActiveAssignments}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent onOpenAutoFocus={(event) => event.preventDefault()}>
          <DialogHeader>
            <DialogTitle>{editingEmployee ? "Edit Master TK" : "Tambah Master TK"}</DialogTitle>
            <DialogDescription>
              Lengkapi data TK yang akan dipakai pada Quick Attendance.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid gap-2">
              <Label htmlFor="qa-employee-no">Nomor TK</Label>
              <Input
                id="qa-employee-no"
                value={form.employeeNo}
                disabled={Boolean(editingEmployee)}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    employeeNo: event.target.value.toUpperCase(),
                  }))
                }
                placeholder="Contoh: TK021"
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="qa-employee-name">Nama TK</Label>
              <Input
                id="qa-employee-name"
                value={form.employeeName}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    employeeName: event.target.value,
                  }))
                }
                placeholder="Nama karyawan"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label>Tipe TK</Label>
                <Select
                  value={form.employeeType}
                  onValueChange={(value) =>
                    setForm((current) => ({
                      ...current,
                      employeeType: value as EmployeeType,
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih tipe" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="HK">HK</SelectItem>
                    <SelectItem value="HL">HL</SelectItem>
                    <SelectItem value="HT">HT</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-2">
                <Label>Status Kepegawaian</Label>
                <Select
                  value={form.employmentStatus}
                  onValueChange={(value) =>
                    setForm((current) => ({
                      ...current,
                      employmentStatus: value as EmployeeEmploymentStatus,
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ACTIVE">Active</SelectItem>
                    <SelectItem value="RESIGN">Resign</SelectItem>
                    <SelectItem value="MUTATION">Mutation</SelectItem>
                    <SelectItem value="INACTIVE">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-lg border px-3 py-2">
              <div>
                <p className="text-sm font-medium">Aktif untuk Quick Attendance</p>
                <p className="text-xs text-muted-foreground">
                  Matikan jika TK tidak lagi dipakai pada workflow harian.
                </p>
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
              {editingEmployee ? "Simpan Perubahan" : "Tambah TK"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus master TK?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget
                ? `Data ${deleteTarget.employeeNo} - ${deleteTarget.employeeName} akan dihapus dari Quick Attendance.`
                : "Data TK akan dihapus."}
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
