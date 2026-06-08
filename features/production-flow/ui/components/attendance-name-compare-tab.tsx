"use client"

import * as XLSX from "xlsx-js-style"
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { useVirtualizer } from "@tanstack/react-virtual"
import { Database, FileSpreadsheet, GitCompareArrows, Loader2, Search, Users } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { subscribeAttendanceByMonth, type AttendanceSavedDocument } from "@/features/production-flow/data/attendance-firestore"
import { subscribeAttendanceManualByMonth, type AttendanceManualSavedDocument } from "@/features/production-flow/data/attendance-manual-firestore"
import {
  buildDateFormattedAoA,
  buildExportBaseFilename,
  buildSanitizedCsv,
  downloadTextFile,
  sanitizeSheetNameForExcel,
  type CellValue,
} from "@/features/production-flow/ui/lib/dashboard-utils"
import {
  buildNameCompareStats,
  buildUniqueManualNames,
  buildUniqueSystemNames,
  type ManualNameRecord,
  type SystemNameRecord,
} from "@/features/production-flow/ui/lib/attendance-name-compare"
import { useIsMobile } from "@/hooks/use-mobile"

interface AttendanceNameCompareTabProps {
  projectId: string
  reportMonthKey: string
}

function downloadExportCsv(aoa: CellValue[][], baseFileName: string): void {
  const csv = buildSanitizedCsv(aoa, "full")
  downloadTextFile(`${baseFileName}.csv`, `\uFEFF${csv}`, "text/csv;charset=utf-8")
}

function downloadExportExcel(aoa: CellValue[][], baseFileName: string, sheetName: string): void {
  const workbook = XLSX.utils.book_new()
  const exportAoa = buildDateFormattedAoA(aoa, "full")
  const worksheet = XLSX.utils.aoa_to_sheet(exportAoa)
  worksheet["!freeze"] = { xSplit: 0, ySplit: 1 }

  const rows = exportAoa.length
  const cols = exportAoa[0]?.length ?? 0
  const colInfos: XLSX.ColInfo[] = []
  for (let c = 0; c < cols; c += 1) {
    let max = 10
    for (let r = 0; r < rows; r += 1) {
      const len = String(exportAoa[r]?.[c] ?? "").length
      if (len + 2 > max) max = len + 2
    }
    colInfos.push({ wch: Math.min(max, 60) })
  }
  worksheet["!cols"] = colInfos

  XLSX.utils.book_append_sheet(workbook, worksheet, sanitizeSheetNameForExcel(sheetName))
  XLSX.writeFile(workbook, `${baseFileName}.xlsx`)
}

export function AttendanceNameCompareTab({ projectId, reportMonthKey }: AttendanceNameCompareTabProps) {
  const snapshotKey = reportMonthKey ? `${projectId}:${reportMonthKey}` : ""
  const isMobile = useIsMobile()
  const [attendanceData, setAttendanceData] = useState<AttendanceSavedDocument | null>(null)
  const [attendanceSnapshotKey, setAttendanceSnapshotKey] = useState("")
  const [manualData, setManualData] = useState<AttendanceManualSavedDocument | null>(null)
  const [manualSnapshotKey, setManualSnapshotKey] = useState("")
  const [systemSearch, setSystemSearch] = useState("")
  const [manualSearch, setManualSearch] = useState("")
  const [isExportingSystemCsv, setIsExportingSystemCsv] = useState(false)
  const [isExportingSystemExcel, setIsExportingSystemExcel] = useState(false)
  const [isExportingManualCsv, setIsExportingManualCsv] = useState(false)
  const [isExportingManualExcel, setIsExportingManualExcel] = useState(false)

  useEffect(() => {
    if (!reportMonthKey) return () => {}

    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    const unsubscribe = subscribeAttendanceByMonth(projectId, reportMonthKey, (data) => {
      setAttendanceData(data)
      setAttendanceSnapshotKey(currentSnapshotKey)
    })
    return unsubscribe
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}

    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    const unsubscribe = subscribeAttendanceManualByMonth(projectId, reportMonthKey, (data) => {
      setManualData(data)
      setManualSnapshotKey(currentSnapshotKey)
    })
    return unsubscribe
  }, [projectId, reportMonthKey])

  const isAttendanceLoading = Boolean(snapshotKey) && attendanceSnapshotKey !== snapshotKey
  const isManualLoading = Boolean(snapshotKey) && manualSnapshotKey !== snapshotKey
  const isLoading = isAttendanceLoading || isManualLoading

  const scopedAttendance = reportMonthKey && attendanceSnapshotKey === snapshotKey ? attendanceData : null
  const scopedManual = reportMonthKey && manualSnapshotKey === snapshotKey ? manualData : null

  const systemNames = useMemo(() => buildUniqueSystemNames(scopedAttendance?.aoa ?? null), [scopedAttendance?.aoa])
  const manualNames = useMemo(() => buildUniqueManualNames(scopedManual?.aoa ?? null), [scopedManual?.aoa])
  const stats = useMemo(() => buildNameCompareStats(systemNames, manualNames), [manualNames, systemNames])

  const filteredSystemNames = useMemo(() => {
    const query = systemSearch.trim().toLowerCase()
    if (!query) return systemNames
    return systemNames.filter((row) => {
      return [row.employeeId, row.employeeName, row.workGroupName, row.employmentStatus, row.jobTitleName]
        .join(" ")
        .toLowerCase()
        .includes(query)
    })
  }, [systemNames, systemSearch])

  const filteredManualNames = useMemo(() => {
    const query = manualSearch.trim().toLowerCase()
    if (!query) return manualNames
    return manualNames.filter((row) => {
      return [row.employeeId, row.employeeName, row.category, row.section, row.regu, row.line]
        .join(" ")
        .toLowerCase()
        .includes(query)
    })
  }, [manualNames, manualSearch])

  const exportSourceFileName = scopedAttendance?.metadata.fileName ?? scopedManual?.metadata.fileName ?? `attendance-name-compare-${reportMonthKey}.xlsx`

  const systemExportAoa = useMemo<CellValue[][]>(() => {
    const header: CellValue[] = [
      "Employee ID",
      "Employee Name",
      "Normalized Name",
      "Work Group",
      "Employment Status",
      "Job Title",
      "Present Count",
      "Total Records",
    ]
    const rows = filteredSystemNames.map((row) => [
      row.employeeId,
      row.employeeName,
      row.normalizedName,
      row.workGroupName || "-",
      row.employmentStatus || "-",
      row.jobTitleName || "-",
      row.presentCount,
      row.totalRecords,
    ])
    return [header, ...rows]
  }, [filteredSystemNames])

  const manualExportAoa = useMemo<CellValue[][]>(() => {
    const header: CellValue[] = [
      "Employee ID",
      "Employee Name",
      "Normalized Name",
      "Category",
      "Section",
      "Regu",
      "Line",
      "Needs Review Count",
      "Total Records",
    ]
    const rows = filteredManualNames.map((row) => [
      row.employeeId || "-",
      row.employeeName,
      row.normalizedName,
      row.category || "-",
      row.section || "-",
      row.regu || "-",
      row.line || "-",
      row.needsReviewCount,
      row.totalRecords,
    ])
    return [header, ...rows]
  }, [filteredManualNames])

  async function handleExportSystemCsv() {
    if (systemExportAoa.length <= 1 || isExportingSystemCsv) return
    setIsExportingSystemCsv(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportCsv(systemExportAoa, buildExportBaseFilename(exportSourceFileName, "Nama Database System"))
    setIsExportingSystemCsv(false)
    toast.success("CSV Database System berhasil di-export")
  }

  async function handleExportSystemExcel() {
    if (systemExportAoa.length <= 1 || isExportingSystemExcel) return
    setIsExportingSystemExcel(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportExcel(systemExportAoa, buildExportBaseFilename(exportSourceFileName, "Nama Database System"), "Nama Database System")
    setIsExportingSystemExcel(false)
    toast.success("Excel Database System berhasil di-export")
  }

  async function handleExportManualCsv() {
    if (manualExportAoa.length <= 1 || isExportingManualCsv) return
    setIsExportingManualCsv(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportCsv(manualExportAoa, buildExportBaseFilename(exportSourceFileName, "Nama Database Manual"))
    setIsExportingManualCsv(false)
    toast.success("CSV Database Manual berhasil di-export")
  }

  async function handleExportManualExcel() {
    if (manualExportAoa.length <= 1 || isExportingManualExcel) return
    setIsExportingManualExcel(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    downloadExportExcel(manualExportAoa, buildExportBaseFilename(exportSourceFileName, "Nama Database Manual"), "Nama Database Manual")
    setIsExportingManualExcel(false)
    toast.success("Excel Database Manual berhasil di-export")
  }

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Memuat database nama...</span>
        </CardContent>
      </Card>
    )
  }

  if (!scopedAttendance && !scopedManual) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Perbandingan Nama</CardTitle>
          <CardDescription>Belum ada data Attendance maupun Attendance Manual pada bulan ini.</CardDescription>
        </CardHeader>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                <GitCompareArrows className="h-4 w-4 sm:h-5 sm:w-5" />
                Perbandingan Nama
              </CardTitle>
              <CardDescription>
                Database unik nama karyawan dari source system dan manual. Fokus tahap ini hanya inventaris nama, belum ada matching detail per-row.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Badge variant="secondary">System: {systemNames.length}</Badge>
              <Badge variant="outline">Manual: {manualNames.length}</Badge>
              <Badge variant="outline">Matched: {stats.matchedByNormalizedName}</Badge>
            </div>
          </div>
        </CardHeader>
      </Card>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <SummaryCard icon={<Database className="h-5 w-5 text-sky-600" />} label="Unique System" value={stats.totalSystem} />
        <SummaryCard icon={<Database className="h-5 w-5 text-emerald-600" />} label="Unique Manual" value={stats.totalManual} />
        <SummaryCard icon={<GitCompareArrows className="h-5 w-5 text-violet-600" />} label="Matched Name" value={stats.matchedByNormalizedName} />
        <SummaryCard icon={<Users className="h-5 w-5 text-amber-600" />} label="System Only" value={stats.systemOnly} />
        <SummaryCard icon={<Users className="h-5 w-5 text-rose-600" />} label="Manual Only" value={stats.manualOnly} />
      </div>

      <Tabs defaultValue="system" className="space-y-4">
        <TabsList className="h-9 w-full justify-start overflow-x-auto sm:w-auto">
          <TabsTrigger value="system" className="gap-1.5 text-xs sm:text-sm">
            <Database className="h-3.5 w-3.5" /> Database System
          </TabsTrigger>
          <TabsTrigger value="manual" className="gap-1.5 text-xs sm:text-sm">
            <Database className="h-3.5 w-3.5" /> Database Manual
          </TabsTrigger>
        </TabsList>

        <TabsContent value="system" className="mt-0">
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <CardTitle className="text-base">Database System</CardTitle>
                  <CardDescription>Nama unik dari fingerprint/system attendance, dikelompokkan per Employee ID.</CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={handleExportSystemCsv} disabled={isExportingSystemCsv || systemExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingSystemCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">CSV</span>
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={handleExportSystemExcel} disabled={isExportingSystemExcel || systemExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingSystemExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">Excel</span>
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">Cari Nama System</Label>
                <div className="relative max-w-xl">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input value={systemSearch} onChange={(event) => setSystemSearch(event.target.value)} placeholder="Cari ID, nama, work group, job title..." className="h-9 pl-8 text-xs" />
                </div>
              </div>
              <div className="overflow-hidden rounded-md border bg-background h-[42vh] min-h-[280px] max-h-[520px] sm:h-[44vh] lg:h-[360px]">
                <SystemNameTable rows={filteredSystemNames} isMobile={isMobile} />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="manual" className="mt-0">
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <CardTitle className="text-base">Database Manual</CardTitle>
                  <CardDescription>Nama unik dari attendance manual, dikelompokkan berdasarkan nama yang sudah dinormalisasi.</CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={handleExportManualCsv} disabled={isExportingManualCsv || manualExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingManualCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">CSV</span>
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={handleExportManualExcel} disabled={isExportingManualExcel || manualExportAoa.length <= 1} className="h-8 gap-1.5 px-2 sm:px-3">
                    {isExportingManualExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                    <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">Excel</span>
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs">Cari Nama Manual</Label>
                <div className="relative max-w-xl">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input value={manualSearch} onChange={(event) => setManualSearch(event.target.value)} placeholder="Cari ID, nama, section, regu, line..." className="h-9 pl-8 text-xs" />
                </div>
              </div>
              <div className="overflow-hidden rounded-md border bg-background h-[42vh] min-h-[280px] max-h-[520px] sm:h-[44vh] lg:h-[360px]">
                <ManualNameTable rows={filteredManualNames} isMobile={isMobile} />
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}

function SummaryCard({ icon, label, value }: { icon: ReactNode; label: string; value: number }) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        {icon}
        <div>
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="text-lg font-semibold">{value}</p>
        </div>
      </CardContent>
    </Card>
  )
}

function SystemNameTable({ rows, isMobile }: { rows: SystemNameRecord[]; isMobile: boolean }) {
  const parentRef = useRef<HTMLDivElement | null>(null)
  const widthOwnerStyle = useMemo(() => ({ width: "max-content", minWidth: "max(100%, 1170px)" }), [])
  const sharedGridStyle = useMemo(
    () => ({
      gridTemplateColumns: "140px 220px 260px 150px 220px 90px 90px",
      width: "100%",
    }),
    [],
  )
  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => (isMobile ? 132 : 56),
    overscan: 8,
  })
  const virtualRows = rowVirtualizer.getVirtualItems()

  if (rows.length === 0) {
    return <div className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground">Tidak ada data nama system.</div>
  }

  return (
    <div ref={parentRef} className="h-full overflow-auto" style={{ contain: "strict" }}>
      {isMobile ? (
        <div className="relative px-3 py-3" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
          {virtualRows.map((virtualRow) => {
            const row = rows[virtualRow.index]
            return (
              <div key={row.employeeId} className="absolute left-3 right-3 top-0 rounded-lg border bg-card p-3" style={{ transform: `translateY(${virtualRow.start}px)`, height: `${virtualRow.size - 8}px` }}>
                <p className="truncate text-sm font-medium">{row.employeeName}</p>
                <p className="text-xs text-muted-foreground">{row.employeeId}</p>
                <p className="mt-1 text-xs text-muted-foreground">{row.workGroupName || "-"}</p>
                <p className="text-xs text-muted-foreground">{row.employmentStatus || "-"} • {row.jobTitleName || "-"}</p>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-md bg-muted/60 px-2 py-1.5"><p className="text-muted-foreground">Present</p><p className="font-medium">{row.presentCount}</p></div>
                  <div className="rounded-md bg-muted/60 px-2 py-1.5"><p className="text-muted-foreground">Total</p><p className="font-medium">{row.totalRecords}</p></div>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div style={widthOwnerStyle}>
          <div className="sticky top-0 z-10 grid border-b bg-background text-xs font-medium text-muted-foreground shadow-sm" style={sharedGridStyle}>
            <div className="border-r px-3 py-2">Employee ID</div>
            <div className="border-r px-3 py-2">Employee Name</div>
            <div className="border-r px-3 py-2">Work Group</div>
            <div className="border-r px-3 py-2">Employment</div>
            <div className="border-r px-3 py-2">Job Title</div>
            <div className="border-r px-3 py-2 text-right">Present</div>
            <div className="px-3 py-2 text-right">Total</div>
          </div>
          <div className="relative" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
            {virtualRows.map((virtualRow) => {
              const row = rows[virtualRow.index]
              return (
                <div key={row.employeeId} className="absolute left-0 right-0 top-0 grid border-b bg-background text-xs" style={{ ...sharedGridStyle, transform: `translateY(${virtualRow.start}px)`, height: `${virtualRow.size}px` }}>
                  <div className="border-r px-3 py-2 font-medium whitespace-nowrap">{row.employeeId}</div>
                  <div className="border-r px-3 py-2">{row.employeeName}</div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.workGroupName || "-"}</div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.employmentStatus || "-"}</div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.jobTitleName || "-"}</div>
                  <div className="border-r px-3 py-2 text-right tabular-nums">{row.presentCount}</div>
                  <div className="px-3 py-2 text-right tabular-nums">{row.totalRecords}</div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function ManualNameTable({ rows, isMobile }: { rows: ManualNameRecord[]; isMobile: boolean }) {
  const parentRef = useRef<HTMLDivElement | null>(null)
  const widthOwnerStyle = useMemo(() => ({ width: "max-content", minWidth: "max(100%, 1110px)" }), [])
  const sharedGridStyle = useMemo(
    () => ({
      gridTemplateColumns: "140px 220px 110px 160px 110px 160px 120px 90px",
      width: "100%",
    }),
    [],
  )
  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => (isMobile ? 148 : 56),
    overscan: 8,
  })
  const virtualRows = rowVirtualizer.getVirtualItems()

  if (rows.length === 0) {
    return <div className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground">Tidak ada data nama manual.</div>
  }

  return (
    <div ref={parentRef} className="h-full overflow-auto" style={{ contain: "strict" }}>
      {isMobile ? (
        <div className="relative px-3 py-3" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
          {virtualRows.map((virtualRow) => {
            const row = rows[virtualRow.index]
            return (
              <div key={row.normalizedName} className="absolute left-3 right-3 top-0 rounded-lg border bg-card p-3" style={{ transform: `translateY(${virtualRow.start}px)`, height: `${virtualRow.size - 8}px` }}>
                <p className="truncate text-sm font-medium">{row.employeeName}</p>
                <p className="text-xs text-muted-foreground">{row.employeeId || "Tanpa ID"}</p>
                <p className="mt-1 text-xs text-muted-foreground">{row.section || "-"} • {row.regu || "-"} • {row.line || "-"}</p>
                <p className="text-xs text-muted-foreground">{row.category || "-"}</p>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-md bg-muted/60 px-2 py-1.5"><p className="text-muted-foreground">Needs Review</p><p className="font-medium">{row.needsReviewCount}</p></div>
                  <div className="rounded-md bg-muted/60 px-2 py-1.5"><p className="text-muted-foreground">Total</p><p className="font-medium">{row.totalRecords}</p></div>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div style={widthOwnerStyle}>
          <div className="sticky top-0 z-10 grid border-b bg-background text-xs font-medium text-muted-foreground shadow-sm" style={sharedGridStyle}>
            <div className="border-r px-3 py-2">Employee ID</div>
            <div className="border-r px-3 py-2">Employee Name</div>
            <div className="border-r px-3 py-2">Category</div>
            <div className="border-r px-3 py-2">Section</div>
            <div className="border-r px-3 py-2">Regu</div>
            <div className="border-r px-3 py-2">Line</div>
            <div className="border-r px-3 py-2 text-right">Needs Review</div>
            <div className="px-3 py-2 text-right">Total</div>
          </div>
          <div className="relative" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
            {virtualRows.map((virtualRow) => {
              const row = rows[virtualRow.index]
              return (
                <div key={row.normalizedName} className="absolute left-0 right-0 top-0 grid border-b bg-background text-xs" style={{ ...sharedGridStyle, transform: `translateY(${virtualRow.start}px)`, height: `${virtualRow.size}px` }}>
                  <div className="border-r px-3 py-2 font-medium whitespace-nowrap">{row.employeeId || "-"}</div>
                  <div className="border-r px-3 py-2">{row.employeeName}</div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.category || "-"}</div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.section || "-"}</div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.regu || "-"}</div>
                  <div className="border-r px-3 py-2 text-muted-foreground">{row.line || "-"}</div>
                  <div className="border-r px-3 py-2 text-right tabular-nums">{row.needsReviewCount}</div>
                  <div className="px-3 py-2 text-right tabular-nums">{row.totalRecords}</div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
