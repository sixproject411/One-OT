"use client"

import { ChangeEvent, DragEvent, createElement, useMemo, useRef, useState } from "react"
import * as XLSX from "xlsx"
import { AlertCircle, FileSpreadsheet, Loader2, UploadCloud } from "lucide-react"

import { ProjectDashboardHeader } from "@/components/dashboard"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { getAccentClasses } from "@/lib/constants/project-config"
import { getIconComponent } from "@/lib/utils/icon-mapper"
import { cn } from "@/lib/utils"
import {
  DEFAULT_SANITIZER_OPTIONS,
  type SanitizerOptions,
  type SanitizedSheetPreview,
  sanitizeWorkbookForPreview,
  getPreviewCellDisplay,
} from "@/features/production-flow/model/monthly-plan-sanitizer"

interface ProductionFlowDashboardProps {
  projectId: string
  projectName: string
  projectDescription: string
  iconName: string
  accentColor: "amber" | "sky" | "orange" | "emerald" | "violet" | "rose" | "cyan" | "indigo"
}

type LoadStatus = "idle" | "reading" | "ready" | "error"

export function ProductionFlowDashboard({
  projectId,
  projectName,
  projectDescription,
  iconName,
  accentColor,
}: ProductionFlowDashboardProps) {
  const accent = getAccentClasses(accentColor)
  const iconElement = createElement(getIconComponent(iconName), {
    className: cn("h-6 w-6", accent.text),
  })

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pb-10 pt-6 sm:px-6 lg:px-8">
      <ProjectDashboardHeader
        projectName={projectName}
        projectDescription={projectDescription}
        eyebrow="Production Flow"
        iconElement={iconElement}
        iconContainerClassName={cn("border", accent.bg, accent.border)}
        rightContent={<Badge variant="secondary">Project: {projectId}</Badge>}
      />

      <Tabs defaultValue="rencana-produksi" className="mt-6 gap-4">
        <TabsList className="w-full justify-start overflow-x-auto sm:w-fit">
          <TabsTrigger value="rencana-produksi">Rencana Produksi</TabsTrigger>
          <TabsTrigger value="placeholder">Next Step</TabsTrigger>
        </TabsList>

        <TabsContent value="rencana-produksi">
          <RencanaProduksiTab />
        </TabsContent>

        <TabsContent value="placeholder">
          <Card>
            <CardHeader>
              <CardTitle>Next Milestone</CardTitle>
              <CardDescription>
                Setelah preview stabil, lanjutkan ke mapping data bulanan ke struktur master data.
              </CardDescription>
            </CardHeader>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}

function RencanaProduksiTab() {
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [status, setStatus] = useState<LoadStatus>("idle")
  const [activeSubTab, setActiveSubTab] = useState<"upload" | "preview">("upload")
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [fileName, setFileName] = useState<string>("")

  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null)
  const [previewsBySheet, setPreviewsBySheet] = useState<Record<string, SanitizedSheetPreview>>({})
  const [sheetOrder, setSheetOrder] = useState<string[]>([])
  const [activeSheet, setActiveSheet] = useState<string>("")

  const [options, setOptions] = useState<SanitizerOptions>(DEFAULT_SANITIZER_OPTIONS)
  const [isDragActive, setIsDragActive] = useState(false)

  const [startRow, setStartRow] = useState(1)
  const [startCol, setStartCol] = useState(1)
  const [rowCount, setRowCount] = useState(80)
  const [colCount, setColCount] = useState(40)

  const activePreview = previewsBySheet[activeSheet]

  const maxStartRow = Math.max(1, (activePreview?.visibleRows.length ?? 1) - rowCount + 1)
  const maxStartCol = Math.max(1, (activePreview?.visibleCols.length ?? 1) - colCount + 1)

  const normalizedStartRow = clamp(startRow, 1, maxStartRow)
  const normalizedStartCol = clamp(startCol, 1, maxStartCol)

  const visibleRowSlice = useMemo(() => {
    if (!activePreview) {
      return []
    }

    const startIndex = normalizedStartRow - 1
    return activePreview.visibleRows.slice(startIndex, startIndex + rowCount)
  }, [activePreview, normalizedStartRow, rowCount])

  const visibleColSlice = useMemo(() => {
    if (!activePreview) {
      return []
    }

    const startIndex = normalizedStartCol - 1
    return activePreview.visibleCols.slice(startIndex, startIndex + colCount)
  }, [activePreview, colCount, normalizedStartCol])

  const handleFiles = async (files: FileList | null) => {
    const file = files?.[0]
    if (!file) {
      return
    }

    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      setErrorMessage("File harus berformat .xlsx")
      setStatus("error")
      return
    }

    setStatus("reading")
    setErrorMessage(null)
    setFileName(file.name)

    try {
      const buffer = await file.arrayBuffer()
      const parsedWorkbook = XLSX.read(buffer, {
        type: "array",
        cellDates: true,
        cellStyles: true,
      })

      const sanitized = sanitizeWorkbookForPreview(parsedWorkbook, options)
      setWorkbook(parsedWorkbook)
      setPreviewsBySheet(sanitized.previewsBySheet)
      setSheetOrder(parsedWorkbook.SheetNames)
      setActiveSheet(sanitized.defaultSheetName || parsedWorkbook.SheetNames[0] || "")
      setStartRow(1)
      setStartCol(1)
      setStatus("ready")
      setActiveSubTab("preview")
    } catch (error) {
      setStatus("error")
      setErrorMessage(error instanceof Error ? error.message : "Gagal membaca file Excel")
    }
  }

  const handleDrop = async (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsDragActive(false)
    await handleFiles(event.dataTransfer.files)
  }

  const handleFileInput = async (event: ChangeEvent<HTMLInputElement>) => {
    await handleFiles(event.target.files)
  }

  const handleResanitize = () => {
    if (!workbook) {
      return
    }

    setStatus("reading")
    setErrorMessage(null)

    try {
      const sanitized = sanitizeWorkbookForPreview(workbook, options)
      setPreviewsBySheet(sanitized.previewsBySheet)
      setActiveSheet((prev) => {
        if (prev && sanitized.previewsBySheet[prev]) {
          return prev
        }

        return sanitized.defaultSheetName || workbook.SheetNames[0] || ""
      })
      setStartRow(1)
      setStartCol(1)
      setStatus("ready")
      setActiveSubTab("preview")
    } catch (error) {
      setStatus("error")
      setErrorMessage(error instanceof Error ? error.message : "Gagal sanitize data")
    }
  }

  const handleClear = () => {
    setWorkbook(null)
    setPreviewsBySheet({})
    setSheetOrder([])
    setActiveSheet("")
    setFileName("")
    setErrorMessage(null)
    setStatus("idle")
    setStartRow(1)
    setStartCol(1)
    if (fileInputRef.current) {
      fileInputRef.current.value = ""
    }
  }

  const report = activePreview?.report

  return (
    <Tabs value={activeSubTab} onValueChange={(value) => setActiveSubTab(value as "upload" | "preview")} className="space-y-4">
      <TabsList className="w-full justify-start overflow-x-auto sm:w-fit">
        <TabsTrigger value="upload">Upload</TabsTrigger>
        <TabsTrigger value="preview">Preview</TabsTrigger>
      </TabsList>

      <TabsContent value="upload" className="space-y-4">
        <Card>
          <CardHeader className="space-y-2">
            <CardTitle className="text-base sm:text-lg">Upload Rencana Produksi</CardTitle>
            <CardDescription>
              Drag & drop file .xlsx, lalu sanitizer akan otomatis mengambil nilai final dan menghapus hidden rows/cols.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div
              role="button"
              tabIndex={0}
              onDragOver={(event) => {
                event.preventDefault()
                setIsDragActive(true)
              }}
              onDragLeave={() => setIsDragActive(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault()
                  fileInputRef.current?.click()
                }
              }}
              className={cn(
                "rounded-xl border border-dashed p-5 text-center transition-colors",
                isDragActive ? "border-primary bg-primary/5" : "border-border hover:border-primary/50"
              )}
            >
              <UploadCloud className="mx-auto h-6 w-6 text-muted-foreground" />
              <p className="mt-3 text-sm font-medium">Drop file .xlsx di sini</p>
              <p className="text-xs text-muted-foreground">atau klik untuk pilih file</p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx"
                className="hidden"
                onChange={handleFileInput}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()}>
                Browse .xlsx
              </Button>
              <Button type="button" variant="ghost" onClick={handleClear} disabled={status === "reading"}>
                Clear
              </Button>
              <Button
                type="button"
                onClick={() => setActiveSubTab("preview")}
                disabled={status !== "ready"}
                className="sm:ml-auto"
              >
                Lihat Preview
              </Button>
            </div>

            <div className="rounded-md border bg-muted/30 p-3 text-xs text-muted-foreground">
              <p className="font-medium text-foreground">{fileName || "Belum ada file dipilih"}</p>
              <p className="mt-1">
                Status: {status === "reading" ? "Membaca & sanitize..." : status === "ready" ? "Siap" : status === "error" ? "Error" : "Idle"}
              </p>
            </div>

            {status === "error" && errorMessage ? (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>Sanitizer Error</AlertTitle>
                <AlertDescription>{errorMessage}</AlertDescription>
              </Alert>
            ) : null}

            <div className="space-y-3 rounded-lg border p-3">
              <p className="text-sm font-medium">Sanitizer Controls</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="row-scan-col">Row Scan Col</Label>
                  <Input
                    id="row-scan-col"
                    type="number"
                    min={0}
                    value={options.rowScanCol}
                    onChange={(event) =>
                      setOptions((prev) => ({
                        ...prev,
                        rowScanCol: toSafeNumber(event.target.value, prev.rowScanCol),
                      }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="row-streak">Empty Streak Stop</Label>
                  <Input
                    id="row-streak"
                    type="number"
                    min={1}
                    value={options.rowEmptyStreakStop}
                    onChange={(event) =>
                      setOptions((prev) => ({
                        ...prev,
                        rowEmptyStreakStop: Math.max(1, toSafeNumber(event.target.value, prev.rowEmptyStreakStop)),
                      }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="row-buffer">Row Buffer</Label>
                  <Input
                    id="row-buffer"
                    type="number"
                    min={0}
                    value={options.rowBuffer}
                    onChange={(event) =>
                      setOptions((prev) => ({
                        ...prev,
                        rowBuffer: Math.max(0, toSafeNumber(event.target.value, prev.rowBuffer)),
                      }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="max-source">Max Source Rows</Label>
                  <Input
                    id="max-source"
                    type="number"
                    min={0}
                    value={options.maxSourceRows}
                    onChange={(event) =>
                      setOptions((prev) => ({
                        ...prev,
                        maxSourceRows: Math.max(0, toSafeNumber(event.target.value, prev.maxSourceRows)),
                      }))
                    }
                  />
                </div>
              </div>
              <Button type="button" onClick={handleResanitize} disabled={!workbook || status === "reading"} className="w-full">
                {status === "reading" ? (
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Processing...
                  </span>
                ) : (
                  "Apply Sanitizer"
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="preview" className="space-y-4">
        <Card>
          <CardHeader className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-muted-foreground" />
              <CardTitle className="text-base sm:text-lg">Preview Table</CardTitle>
              {status === "reading" ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /> : null}
            </div>
            <CardDescription>
              Preview sanitized data (hidden rows/cols removed, final cached values only).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {status !== "ready" || !activePreview ? (
              <div className="rounded-lg border border-dashed px-4 py-12 text-center text-sm text-muted-foreground">
                Upload file pada tab Upload terlebih dahulu untuk melihat preview.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="space-y-1">
                    <Label>Sheet</Label>
                    <Select
                      value={activeSheet || undefined}
                      onValueChange={(value) => {
                        setActiveSheet(value)
                        setStartRow(1)
                        setStartCol(1)
                      }}
                      disabled={sheetOrder.length === 0}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Pilih sheet" />
                      </SelectTrigger>
                      <SelectContent>
                        {sheetOrder.map((sheetName) => (
                          <SelectItem key={sheetName} value={sheetName}>
                            {sheetName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="start-row">Start Row (visible)</Label>
                    <Input
                      id="start-row"
                      type="number"
                      min={1}
                      max={maxStartRow}
                      value={normalizedStartRow}
                      onChange={(event) => setStartRow(clamp(toSafeNumber(event.target.value, 1), 1, maxStartRow))}
                    />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="start-col">Start Col (visible)</Label>
                    <Input
                      id="start-col"
                      type="number"
                      min={1}
                      max={maxStartCol}
                      value={normalizedStartCol}
                      onChange={(event) => setStartCol(clamp(toSafeNumber(event.target.value, 1), 1, maxStartCol))}
                    />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="rows-count">Rows to Render</Label>
                    <Input
                      id="rows-count"
                      type="number"
                      min={10}
                      max={200}
                      value={rowCount}
                      onChange={(event) => setRowCount(clamp(toSafeNumber(event.target.value, 80), 10, 200))}
                    />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="cols-count">Cols to Render</Label>
                    <Input
                      id="cols-count"
                      type="number"
                      min={6}
                      max={80}
                      value={colCount}
                      onChange={(event) => setColCount(clamp(toSafeNumber(event.target.value, 40), 6, 80))}
                    />
                  </div>
                </div>

                {report && report.formulaCellsWithoutCachedValue > 0 ? (
                  <Alert>
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Formula cached value missing</AlertTitle>
                    <AlertDescription>
                      Ditemukan {report.formulaCellsWithoutCachedValue.toLocaleString("id-ID")} formula cells tanpa cached value.
                      Nilai bisa kosong jika file belum di-save ulang dari Excel.
                    </AlertDescription>
                  </Alert>
                ) : null}

                {report ? (
                  <Card className="bg-muted/20">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-sm sm:text-base">Sanitizer Report - {report.sheetName}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-3 sm:text-sm">
                        <Stat label="Rows Written" value={report.rowsWritten} />
                        <Stat label="Cols Written" value={report.colsWritten} />
                        <Stat label="Hidden Rows" value={report.hiddenRowsSkipped} />
                        <Stat label="Hidden Cols" value={report.hiddenColsSkipped} />
                        <Stat label="Empty Dropped" value={report.emptyRowsDropped} />
                        <Stat label="Error Blanked" value={report.errorCellsBlanked} />
                      </dl>
                    </CardContent>
                  </Card>
                ) : null}

                <div className="rounded-lg border">
                  <ScrollArea className="h-[52vh] w-full sm:h-[56vh] lg:h-[58vh]">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="sticky left-0 z-20 bg-background">#</TableHead>
                          {visibleColSlice.map((colIndex) => (
                            <TableHead key={colIndex} className="min-w-[120px] bg-background text-xs">
                              {toExcelColumn(colIndex)} ({colIndex + 1})
                            </TableHead>
                          ))}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {visibleRowSlice.length > 0 && visibleColSlice.length > 0 ? (
                          visibleRowSlice.map((rowIndex) => (
                            <TableRow key={rowIndex}>
                              <TableCell className="sticky left-0 z-10 bg-background font-medium text-xs text-muted-foreground">
                                {rowIndex + 1}
                              </TableCell>
                              {visibleColSlice.map((colIndex) => (
                                <TableCell key={`${rowIndex}-${colIndex}`} className="max-w-[220px] text-xs sm:text-sm">
                                  {getPreviewCellDisplay(activePreview.worksheet, rowIndex, colIndex)}
                                </TableCell>
                              ))}
                            </TableRow>
                          ))
                        ) : (
                          <TableRow>
                            <TableCell
                              colSpan={Math.max(visibleColSlice.length + 1, 2)}
                              className="py-10 text-center text-sm text-muted-foreground"
                            >
                              Tidak ada data yang bisa ditampilkan untuk viewport ini.
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </ScrollArea>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium text-foreground">{value.toLocaleString("id-ID")}</dd>
    </>
  )
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max)
}

function toSafeNumber(raw: string, fallback: number) {
  const value = Number(raw)
  if (!Number.isFinite(value)) {
    return fallback
  }

  return value
}

function toExcelColumn(index: number) {
  let current = index + 1
  let label = ""

  while (current > 0) {
    const remainder = (current - 1) % 26
    label = String.fromCharCode(65 + remainder) + label
    current = Math.floor((current - 1) / 26)
  }

  return label
}
