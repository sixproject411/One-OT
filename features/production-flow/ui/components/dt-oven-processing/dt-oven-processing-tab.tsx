"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react"
import * as XLSX from "xlsx-js-style"
import { Columns3, FileSpreadsheet, Loader2, Palette, Settings2 } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { BsMonthCopyDialog } from "@/features/production-flow/ui/components/bp-bs/bs-month-copy-dialog"
import { DEFAULT_DT_OVEN_STYLE_CONFIG, saveDtOvenStyleConfig, subscribeDtOvenStyleConfig, type DtOvenStyleConfig } from "@/features/production-flow/data/config/dt-oven-style-firestore"
import { listDtOvenMonthlyDocuments, subscribeDtOvenByMonth, subscribeDtOvenMonthKeys, type DtOvenSavedDocument } from "@/features/production-flow/data/downtime-oven/dt-oven-firestore"
import { getDtOvenEstimations, saveDtOvenEstimations, subscribeDtOvenEstimations } from "@/features/production-flow/data/downtime-oven/dt-oven-estimation-firestore"
import { VirtualizedGrid } from "@/features/production-flow/ui/components/shared/virtualized-grid"
import {
  buildDateFormattedAoA,
  buildExportBaseFilename,
  buildSanitizedCsv,
  computeAutoFitColumnWidths,
  downloadTextFile,
  sanitizeSheetNameForExcel,
  type CellValue,
  type Density,
  type HeaderMode,
} from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import { type DateDisplayMode } from "@/features/production-flow/ui/lib/shared/date-display"
import {
  buildDtOvenProcessingPivotAoA,
  buildDtOvenProcessingRows,
  DT_OVEN_DATA_START_COL,
  DT_OVEN_HEADER_ROW_COUNT,
  getDtOvenPercentTint,
} from "@/features/production-flow/ui/lib/dt-oven-processing/dt-oven-processing"
import { buildLightweightSheetPreviewModel } from "@/features/production-flow/ui/lib/shared/lightweight-sheet-preview"
import { useAuth } from "@/lib/firebase/auth-context"
import { cloneDtOvenStyle, hexToRgba, normalizeDtOvenStyle, toColorInputHex } from "./dt-oven-processing-style-utils"

interface DtOvenProcessingTabProps {
  projectId: string
  reportMonthKey: string
}

function parseTarget(value: string): number | null {
  if (!value.trim()) return null
  const parsed = Number(value.replace(",", "."))
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null
}

function parseCutoffDay(value: string): number | null {
  if (!value.trim()) return null
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 31 ? parsed : null
}

function buildVisibleAoa(aoa: CellValue[][], indexes: number[]): CellValue[][] {
  return aoa.map((row) => indexes.map((index) => row[index] ?? null))
}

function filterPivotByLine(aoa: CellValue[][], line: number): CellValue[][] {
  const headers = aoa.slice(0, DT_OVEN_HEADER_ROW_COUNT)
  const dataRows = aoa.slice(DT_OVEN_HEADER_ROW_COUNT)
  const metricRowsPerLine = 4
  const matchingRows = dataRows.filter((_, index) => {
    const groupStart = Math.floor(index / metricRowsPerLine) * metricRowsPerLine
    return dataRows[groupStart]?.[0] === line
  })
  return [...headers, ...matchingRows]
}

export function DtOvenProcessingTab({ projectId, reportMonthKey }: DtOvenProcessingTabProps) {
  const { user, userProfile } = useAuth()
  const snapshotKey = reportMonthKey ? `${projectId}:${reportMonthKey}` : ""
  const [data, setData] = useState<DtOvenSavedDocument | null>(null)
  const [dataSnapshotKey, setDataSnapshotKey] = useState("")
  const [savedTargets, setSavedTargets] = useState<Record<number, number>>({})
  const [targetInputs, setTargetInputs] = useState<Record<number, string>>({})
  const [selectedLine, setSelectedLine] = useState("all")
  const [cutoffDayInput, setCutoffDayInput] = useState("")
  const [jumpRowInput, setJumpRowInput] = useState("1")
  const [jumpColInput, setJumpColInput] = useState("1")
  const [density, setDensity] = useState<Density>("compact")
  const [headerMode, setHeaderMode] = useState<HeaderMode>("excel")
  const [dateDisplayMode, setDateDisplayMode] = useState<DateDisplayMode>("full")
  const [columnWidths, setColumnWidths] = useState<number[]>([])
  const [visibleColumnIndexes, setVisibleColumnIndexes] = useState<number[]>([])
  const [isSavingTargets, setIsSavingTargets] = useState(false)
  const [isExportingCsv, setIsExportingCsv] = useState(false)
  const [isExportingExcel, setIsExportingExcel] = useState(false)
  const [isExportingAllExcel, setIsExportingAllExcel] = useState(false)
  const [isAutoFitting, setIsAutoFitting] = useState(false)
  const [monthKeys, setMonthKeys] = useState<string[]>([])
  const [styleConfig, setStyleConfig] = useState<DtOvenStyleConfig>(DEFAULT_DT_OVEN_STYLE_CONFIG)
  const [styleDraft, setStyleDraft] = useState<DtOvenStyleConfig>(DEFAULT_DT_OVEN_STYLE_CONFIG)
  const [isStyleOpen, setIsStyleOpen] = useState(false)
  const [isSavingStyle, setIsSavingStyle] = useState(false)
  const autoFitRef = useRef(false)

  useEffect(() => {
    if (!reportMonthKey) {
      setData(null)
      setDataSnapshotKey("")
      return () => {}
    }
    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    return subscribeDtOvenByMonth(projectId, reportMonthKey, (nextData) => {
      setData(nextData)
      setDataSnapshotKey(currentSnapshotKey)
    }, () => {
      setData(null)
      setDataSnapshotKey(currentSnapshotKey)
    })
  }, [projectId, reportMonthKey])

  useEffect(() => subscribeDtOvenStyleConfig(projectId, (nextConfig) => {
    setStyleConfig(nextConfig)
    setStyleDraft(cloneDtOvenStyle(nextConfig))
  }), [projectId])

  useEffect(() => subscribeDtOvenMonthKeys(projectId, setMonthKeys), [projectId])

  useEffect(() => {
    if (!reportMonthKey) {
      setSavedTargets({})
      setTargetInputs({})
      return () => {}
    }
    return subscribeDtOvenEstimations(projectId, reportMonthKey, (document) => {
      const targets = document?.targetsByLine ?? {}
      setSavedTargets(targets)
      setTargetInputs(Object.fromEntries(Object.entries(targets).map(([line, target]) => [Number(line), String(target)])))
    })
  }, [projectId, reportMonthKey])

  const scopedData = dataSnapshotKey === snapshotKey ? data : null
  const loading = Boolean(snapshotKey) && dataSnapshotKey !== snapshotKey
  const allRows = useMemo(
    () => buildDtOvenProcessingRows(scopedData?.aoa ?? [], savedTargets),
    [savedTargets, scopedData],
  )
  const lineOptions = useMemo(
    () => [...new Set(allRows.map((row) => row.line))].sort((left, right) => left - right),
    [allRows],
  )
  const cutoffDay = parseCutoffDay(cutoffDayInput)
  const pivotAoa = useMemo(
    () => buildDtOvenProcessingPivotAoA(allRows, { cutoffDay }),
    [allRows, cutoffDay],
  )
  const filteredPivotAoa = useMemo(
    () => selectedLine === "all" ? pivotAoa : filterPivotByLine(pivotAoa, Number(selectedLine)),
    [pivotAoa, selectedLine],
  )
  const headers = useMemo(() => filteredPivotAoa[0]?.map(String) ?? [], [filteredPivotAoa])
  const estimasiSourceColumnIndex = headers.findIndex((header) => header === "Estimasi")
  const styleCssVars = useMemo(() => ({
    "--dt-oven-pct-good-bg": hexToRgba(styleConfig.pctGood.bg, 0.7),
    "--dt-oven-pct-good-text": styleConfig.pctGood.text,
    "--dt-oven-pct-bad-bg": hexToRgba(styleConfig.pctBad.bg, 0.7),
    "--dt-oven-pct-bad-text": styleConfig.pctBad.text,
  }) as unknown as CSSProperties, [styleConfig])
  const configSummaryItems = useMemo(() => [
    density === "compact" ? "Compact" : "Comfortable",
    headerMode === "excel" ? "Excel" : "Sequential",
    dateDisplayMode === "full" ? "Tanggal penuh" : dateDisplayMode === "day" ? "Hari" : "Bulan",
    cutoffDay ? `Cutoff ${cutoffDay}` : "Cutoff Semua",
  ], [cutoffDay, dateDisplayMode, density, headerMode])

  useEffect(() => {
    setVisibleColumnIndexes(headers.map((_, index) => index))
    setColumnWidths([])
  }, [headers, reportMonthKey])

  const visibleIndexes = useMemo(() => {
    const allIndexes = headers.map((_, index) => index)
    const selectedIndexes = visibleColumnIndexes.filter((index) => index < headers.length)
    const fixedIndexes = [0, 1, 2, estimasiSourceColumnIndex].filter((index) => index >= 0)
    return allIndexes.filter((index) => selectedIndexes.includes(index) || fixedIndexes.includes(index))
  }, [estimasiSourceColumnIndex, headers, visibleColumnIndexes])
  const displayAoa = useMemo(
    () => buildVisibleAoa(filteredPivotAoa, visibleIndexes),
    [filteredPivotAoa, visibleIndexes],
  )
  const gridData = useMemo(
    () => buildLightweightSheetPreviewModel(displayAoa, "Downtime Oven"),
    [displayAoa],
  )

  const handleSaveTargets = useCallback(async () => {
    if (!user) return
    const targets = Object.entries(targetInputs).reduce<Record<number, number>>((nextTargets, [line, value]) => {
      const target = parseTarget(value)
      if (target !== null) nextTargets[Number(line)] = target
      return nextTargets
    }, {})
    setIsSavingTargets(true)
    const result = await saveDtOvenEstimations(projectId, reportMonthKey, targets, {
      uid: user.uid,
      fullName: userProfile?.fullName ?? undefined,
    })
    setIsSavingTargets(false)
    if (result.error) {
      toast.error(result.error)
      return
    }
    toast.success("Estimasi Downtime Oven tersimpan")
  }, [projectId, reportMonthKey, targetInputs, user, userProfile?.fullName])

  const handleSaveStyle = useCallback(async () => {
    const normalizedStyle = normalizeDtOvenStyle(styleDraft)
    if (!normalizedStyle) {
      toast.error("Gunakan format warna HEX yang valid, misalnya #15803D.")
      return
    }
    setIsSavingStyle(true)
    const result = await saveDtOvenStyleConfig(projectId, normalizedStyle)
    setIsSavingStyle(false)
    if (result.error) {
      toast.error(result.error)
      return
    }
    setStyleConfig(normalizedStyle)
    setStyleDraft(cloneDtOvenStyle(normalizedStyle))
    setIsStyleOpen(false)
    toast.success("Style Downtime Oven tersimpan")
  }, [projectId, styleDraft])

  const handleAutoFit = useCallback(async () => {
    if (!gridData.preview || !gridData.tableModel || autoFitRef.current) return
    autoFitRef.current = true
    setIsAutoFitting(true)
    try {
      setColumnWidths(await computeAutoFitColumnWidths(
        gridData.preview,
        gridData.tableModel,
        density,
        () => {},
        headerMode,
        dateDisplayMode,
      ))
    } finally {
      autoFitRef.current = false
      setIsAutoFitting(false)
    }
  }, [dateDisplayMode, density, gridData, headerMode])

  const handleExportCsv = useCallback(() => {
    if (isExportingCsv || displayAoa.length === 0) return
    setIsExportingCsv(true)
    try {
      downloadTextFile(
        `${buildExportBaseFilename(`downtime-oven-${reportMonthKey}`, "processing")}.csv`,
        `\uFEFF${buildSanitizedCsv(displayAoa, dateDisplayMode)}`,
        "text/csv;charset=utf-8",
      )
      toast.success("CSV Downtime Oven berhasil diexport")
    } finally {
      setIsExportingCsv(false)
    }
  }, [dateDisplayMode, displayAoa, isExportingCsv, reportMonthKey])

  const handleExportExcel = useCallback(() => {
    if (isExportingExcel || displayAoa.length === 0) return
    setIsExportingExcel(true)
    try {
      const workbook = XLSX.utils.book_new()
      const worksheet = XLSX.utils.aoa_to_sheet(buildDateFormattedAoA(displayAoa, dateDisplayMode))
      XLSX.utils.book_append_sheet(workbook, worksheet, sanitizeSheetNameForExcel("Downtime Oven"))
      XLSX.writeFile(workbook, `${buildExportBaseFilename(`downtime-oven-${reportMonthKey}`, "processing")}.xlsx`)
      toast.success("Excel Downtime Oven berhasil diexport")
    } finally {
      setIsExportingExcel(false)
    }
  }, [dateDisplayMode, displayAoa, isExportingExcel, reportMonthKey])

  const handleExportAllExcel = useCallback(async () => {
    if (isExportingAllExcel || monthKeys.length === 0) return
    setIsExportingAllExcel(true)
    try {
      const workbook = XLSX.utils.book_new()
      const documents = await listDtOvenMonthlyDocuments(projectId)
      const estimationsByMonth = await Promise.all(documents.map(async ({ monthKey }) => ({
        monthKey,
        estimations: await getDtOvenEstimations(projectId, monthKey),
      })))
      const estimationByMonthKey = new Map(estimationsByMonth.map(({ monthKey, estimations }) => [monthKey, estimations]))
      let sheetCount = 0
      for (const { monthKey, data: document } of documents) {
        const rows = buildDtOvenProcessingRows(document.aoa, estimationByMonthKey.get(monthKey)?.targetsByLine ?? {})
        const aoa = buildDtOvenProcessingPivotAoA(rows)
        if (aoa.length === 0) continue
        XLSX.utils.book_append_sheet(
          workbook,
          XLSX.utils.aoa_to_sheet(buildDateFormattedAoA(aoa, "full")),
          sanitizeSheetNameForExcel(`DT Oven ${monthKey}`),
        )
        sheetCount += 1
      }
      if (sheetCount === 0) {
        toast.error("Tidak ada data Downtime Oven untuk diexport.")
        return
      }
      XLSX.writeFile(workbook, `${buildExportBaseFilename("downtime-oven", "all-months")}.xlsx`)
      toast.success(`${sheetCount} bulan Downtime Oven berhasil diexport`)
    } finally {
      setIsExportingAllExcel(false)
    }
  }, [isExportingAllExcel, monthKeys, projectId])

  if (loading) {
    return <Card><CardContent className="flex justify-center py-16"><Loader2 className="h-7 w-7 animate-spin text-muted-foreground" /></CardContent></Card>
  }
  if (!scopedData) {
    return <Card><CardContent className="py-16 text-center text-sm text-muted-foreground">Data Downtime Oven belum tersedia untuk bulan ini.</CardContent></Card>
  }

  return (
    <Tabs defaultValue="processing" className="space-y-4">
      <TabsList>
        <TabsTrigger value="processing">Pengolahan</TabsTrigger>
        <TabsTrigger value="estimation">Estimasi</TabsTrigger>
      </TabsList>
      <TabsContent value="processing" className="space-y-4">
        <Card>
          <CardHeader className="space-y-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <CardTitle>Pengolahan Downtime Oven</CardTitle>
                <CardDescription>Tanggal ditampilkan horizontal. % DT = waktu downtime dibagi rencana produksi.</CardDescription>
              </div>
              <BsMonthCopyDialog
                projectId={projectId}
                sourceMonthKey={reportMonthKey}
                monthOptions={monthKeys}
                scope="dt-oven"
                disabled={!user}
                updatedBy={user ? { uid: user.uid, fullName: userProfile?.fullName ?? user.displayName ?? undefined } : null}
              />
              <div className="flex flex-wrap gap-2">
                <Badge variant="secondary">{lineOptions.length} line</Badge>
                <Badge variant="outline">{Math.max(0, filteredPivotAoa.length - DT_OVEN_HEADER_ROW_COUNT)} baris metrik</Badge>
                <Badge variant="outline">{cutoffDay ? `Cut-Off tgl ${cutoffDay}` : "Semua tanggal"}</Badge>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <Accordion type="single" collapsible className="w-full">
              <AccordionItem value="config" className="rounded-lg border bg-muted/20 px-4">
                <AccordionTrigger className="py-3 hover:no-underline">
                  <div className="min-w-0 space-y-1 text-left">
                    <div className="text-sm font-medium">Konfigurasi Tampilan & Filter</div>
                    <div className="flex flex-wrap gap-x-2 gap-y-1 text-xs text-muted-foreground">
                      {configSummaryItems.map((item) => <span key={item}>{item}</span>)}
                    </div>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="space-y-4 pt-1">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
                    <div className="space-y-1"><Label className="text-xs">Density</Label><Select value={density} onValueChange={(value) => setDensity(value as Density)}><SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="compact">Compact</SelectItem><SelectItem value="comfortable">Comfortable</SelectItem></SelectContent></Select></div>
                    <div className="space-y-1"><Label className="text-xs">Header</Label><Select value={headerMode} onValueChange={(value) => setHeaderMode(value as HeaderMode)}><SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="excel">Excel</SelectItem><SelectItem value="sequential">Sequential</SelectItem></SelectContent></Select></div>
                    <div className="space-y-1"><Label className="text-xs">Format Tanggal</Label><Select value={dateDisplayMode} onValueChange={(value) => setDateDisplayMode(value as DateDisplayMode)}><SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="full">Tanggal penuh</SelectItem><SelectItem value="day">Hari</SelectItem><SelectItem value="month">Bulan</SelectItem></SelectContent></Select></div>
                    <div className="space-y-1"><Label className="text-xs">Jump Row</Label><Input className="h-8 text-xs" value={jumpRowInput} onChange={(event) => setJumpRowInput(event.target.value)} placeholder="Contoh: 10" /></div>
                    <div className="space-y-1"><Label className="text-xs">Jump Col</Label><Input className="h-8 text-xs" value={jumpColInput} onChange={(event) => setJumpColInput(event.target.value)} placeholder="Contoh: 5" /></div>
                    <div className="space-y-1"><Label className="text-xs">Line</Label><Select value={selectedLine} onValueChange={setSelectedLine}><SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Semua line</SelectItem>{lineOptions.map((line) => <SelectItem key={line} value={String(line)}>LINE{String(line).padStart(2, "0")}</SelectItem>)}</SelectContent></Select></div>
                    <div className="space-y-1"><Label className="text-xs" htmlFor="dt-oven-cutoff">Cut-Off s/d Tgl</Label><Input id="dt-oven-cutoff" className="h-8 text-xs" type="number" min={1} max={31} value={cutoffDayInput} placeholder="Semua" onChange={(event) => setCutoffDayInput(event.target.value)} /><p className="text-[10px] text-muted-foreground">{cutoffDay ? `Hingga tanggal ${cutoffDay}.` : "Tampilkan seluruh hari."}</p></div>
                    <div className="flex items-end"><Button variant="outline" size="sm" className="h-8 w-full text-xs" onClick={() => { setSelectedLine("all"); setCutoffDayInput("") }}>Reset Filter</Button></div>
                    <div className="space-y-2 sm:col-span-2 lg:col-span-4 xl:col-span-2"><Label className="text-xs">Kolom Tanggal</Label><div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setVisibleColumnIndexes(headers.map((_, index) => index))}>Tampil semua</Button><Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setVisibleColumnIndexes([0, 1, 2, estimasiSourceColumnIndex])}>Sembunyikan tanggal</Button><Popover><PopoverTrigger asChild><Button variant="outline" size="sm" className="h-8 text-xs"><Columns3 className="mr-1 h-3.5 w-3.5" />Pilih</Button></PopoverTrigger><PopoverContent className="w-64 space-y-2"><div className="max-h-64 space-y-2 overflow-y-auto">{headers.map((header, index) => { const fixed = index < DT_OVEN_DATA_START_COL || index === estimasiSourceColumnIndex; return <Label key={`${header}-${index}`} className="flex items-center gap-2 text-xs"><Checkbox checked={visibleIndexes.includes(index)} disabled={fixed} onCheckedChange={(checked) => setVisibleColumnIndexes((current) => checked ? [...new Set([...current, index])] : current.filter((currentIndex) => currentIndex !== index))} />{header || `Kolom ${index + 1}`}</Label> })}</div></PopoverContent></Popover></div></div>
                  </div>
                </AccordionContent>
              </AccordionItem>
            </Accordion>
            <div className="flex flex-wrap gap-1.5 sm:gap-2">
              <Button variant="outline" size="sm" onClick={handleAutoFit} disabled={isAutoFitting}>{isAutoFitting ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}Auto-fit</Button>
              <Button variant="outline" size="sm" onClick={() => setColumnWidths([])}>Reset</Button>
              <Popover open={isStyleOpen} onOpenChange={setIsStyleOpen}>
                <PopoverTrigger asChild><Button variant="outline" size="sm"><Palette className="mr-1 h-3.5 w-3.5" />Style</Button></PopoverTrigger>
                <PopoverContent align="start" className="w-[min(96vw,460px)] space-y-3">
                  <div><p className="text-sm font-semibold">Style Downtime Oven</p><p className="text-xs text-muted-foreground">Warna cell % DT terhadap Estimasi.</p></div>
                  {(["pctGood", "pctBad"] as const).map((key) => <div key={key} className="space-y-2 rounded-md border p-2.5"><p className="text-xs font-medium">{key === "pctGood" ? "% DT sesuai estimasi" : "% DT melebihi estimasi"}</p>{(["bg", "text"] as const).map((field) => <div key={field} className="space-y-1"><Label className="text-[11px] text-muted-foreground">{field === "bg" ? "Background" : "Font"}</Label><div className="flex gap-2"><Input type="color" className="h-8 w-10 p-1" value={toColorInputHex(styleDraft[key][field], styleConfig[key][field])} onChange={(event) => setStyleDraft((current) => ({ ...current, [key]: { ...current[key], [field]: event.target.value } }))} /><Input className="h-8 text-xs" value={styleDraft[key][field]} onChange={(event) => setStyleDraft((current) => ({ ...current, [key]: { ...current[key], [field]: event.target.value } }))} /></div></div>)}</div>)}
                  <div className="flex justify-end gap-2"><Button variant="outline" size="sm" onClick={() => setStyleDraft(cloneDtOvenStyle(DEFAULT_DT_OVEN_STYLE_CONFIG))}>Default</Button><Button size="sm" onClick={handleSaveStyle} disabled={isSavingStyle}>{isSavingStyle ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}Simpan</Button></div>
                </PopoverContent>
              </Popover>
              <Button variant="outline" size="sm" onClick={handleExportCsv} disabled={isExportingCsv || displayAoa.length === 0}><FileSpreadsheet className="mr-1 h-3.5 w-3.5" />CSV</Button>
              <Button variant="outline" size="sm" onClick={handleExportAllExcel} disabled={isExportingAllExcel || monthKeys.length === 0}>{isExportingAllExcel ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="mr-1 h-3.5 w-3.5" />}Download All</Button>
              <Button variant="outline" size="sm" onClick={handleExportExcel} disabled={isExportingExcel || displayAoa.length === 0}><FileSpreadsheet className="mr-1 h-3.5 w-3.5" />Excel</Button>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div style={styleCssVars}>
            {gridData.preview && gridData.tableModel ? <VirtualizedGrid
              preview={gridData.preview}
              tableModel={gridData.tableModel}
              density={density}
              headerMode={headerMode}
              dateDisplayMode={dateDisplayMode}
              jumpRowInput={jumpRowInput}
              jumpColInput={jumpColInput}
              columnWidths={columnWidths}
              decimalPlaces={2}
              getCellClassName={(rowIndex, columnIndex) => {
                const sourceRowIndex = rowIndex
                const sourceColumnIndex = visibleIndexes[columnIndex]
                if (sourceRowIndex < DT_OVEN_HEADER_ROW_COUNT || sourceColumnIndex < DT_OVEN_DATA_START_COL || sourceColumnIndex === estimasiSourceColumnIndex) return ""
                const sourceRow = filteredPivotAoa[sourceRowIndex]
                if (String(sourceRow?.[1] ?? "") !== "% Down Time") return ""
                const actual = sourceRow?.[sourceColumnIndex]
                const estimation = sourceRow?.[estimasiSourceColumnIndex]
                if (typeof actual !== "number" || typeof estimation !== "number") return ""
                const tint = getDtOvenPercentTint(actual, estimation)
                return tint === "pct-bad"
                  ? "[background-color:var(--dt-oven-pct-bad-bg)] [color:var(--dt-oven-pct-bad-text)]"
                  : tint === "pct-good"
                    ? "[background-color:var(--dt-oven-pct-good-bg)] [color:var(--dt-oven-pct-good-text)]"
                    : ""
              }}
            /> : null}
            </div>
          </CardContent>
        </Card>
      </TabsContent>
      <TabsContent value="estimation">
        <Card>
          <CardHeader>
            <CardTitle>Estimasi % DT per Line</CardTitle>
            <CardDescription>Nilai disimpan per bulan. Cell % DT merah bila melebihi estimasi.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {lineOptions.map((line) => <div key={line} className="space-y-1 rounded-lg border p-3">
                <Label htmlFor={`dt-oven-target-${line}`}>LINE{String(line).padStart(2, "0")} (%)</Label>
                <Input id={`dt-oven-target-${line}`} inputMode="decimal" value={targetInputs[line] ?? ""} placeholder="Contoh: 5" onChange={(event) => setTargetInputs((current) => ({ ...current, [line]: event.target.value }))} />
              </div>)}
            </div>
            <Button onClick={handleSaveTargets} disabled={!user || isSavingTargets}>
              {isSavingTargets ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Settings2 className="mr-2 h-4 w-4" />}
              Simpan Estimasi
            </Button>
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  )
}
