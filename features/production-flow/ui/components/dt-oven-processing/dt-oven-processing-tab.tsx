"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react"
import * as XLSX from "xlsx-js-style"
import { Loader2, Settings2 } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { BsMonthCopyDialog } from "@/features/production-flow/ui/components/bp-bs/bs-month-copy-dialog"
import { DEFAULT_DT_OVEN_STYLE_CONFIG, saveDtOvenStyleConfig, subscribeDtOvenStyleConfig, type DtOvenStyleConfig } from "@/features/production-flow/data/config/dt-oven-style-firestore"
import { listDtOvenMonthlyDocuments, subscribeDtOvenByMonth, subscribeDtOvenMonthKeys, type DtOvenSavedDocument } from "@/features/production-flow/data/downtime-oven/dt-oven-firestore"
import { getDtOvenEstimations, saveDtOvenEstimations, subscribeDtOvenEstimations } from "@/features/production-flow/data/downtime-oven/dt-oven-estimation-firestore"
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
import { formatDateTimeIndonesia, type DateDisplayMode } from "@/features/production-flow/ui/lib/shared/date-display"
import {
  buildDtOvenProcessingPivotAoA,
  buildDtOvenProcessingRows,
  DT_OVEN_DATA_START_COL,
  DT_OVEN_HEADER_ROW_COUNT,
  getDtOvenPercentTint,
  getDtOvenRowTintClass,
} from "@/features/production-flow/ui/lib/dt-oven-processing/dt-oven-processing"
import { buildLightweightSheetPreviewModel } from "@/features/production-flow/ui/lib/shared/lightweight-sheet-preview"
import { useAuth } from "@/lib/firebase/auth-context"
import { cloneDtOvenStyle, hexToRgba, normalizeDtOvenStyle } from "./dt-oven-processing-style-utils"
import { DtOvenProcessingConfigPanel } from "./dt-oven-processing-config-panel"
import { DtOvenProcessingGridPreview } from "./dt-oven-processing-grid-preview"
import { DtOvenProcessingToolbar } from "./dt-oven-processing-toolbar"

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
    "--dt-row-header-light-bg": hexToRgba(styleConfig.row.headerLight.bg, 1),
    "--dt-row-header-light-text": styleConfig.row.headerLight.text,
    "--dt-row-header-medium-bg": hexToRgba(styleConfig.row.headerMedium.bg, 1),
    "--dt-row-header-medium-text": styleConfig.row.headerMedium.text,
    "--dt-row-subtotal-bg": hexToRgba(styleConfig.row.subtotal.bg, 1),
    "--dt-row-subtotal-text": styleConfig.row.subtotal.text,
    "--dt-row-total-bg": hexToRgba(styleConfig.row.total.bg, 1),
    "--dt-row-total-text": styleConfig.row.total.text,
    "--dt-oven-pct-good-bg": hexToRgba(styleConfig.pctGood.bg, 0.7),
    "--dt-oven-pct-good-text": styleConfig.pctGood.text,
    "--dt-oven-pct-bad-bg": hexToRgba(styleConfig.pctBad.bg, 0.7),
    "--dt-oven-pct-bad-text": styleConfig.pctBad.text,
  }) as unknown as CSSProperties, [styleConfig])
  const rowTintClassByIndex = useMemo(
    () => filteredPivotAoa.map((_, rowIndex) => {
      if (rowIndex === 0) return getDtOvenRowTintClass("header-light")
      if (rowIndex === 1) return getDtOvenRowTintClass("header-medium")
      if (rowIndex <= 3) return getDtOvenRowTintClass("header-light")
      if (rowIndex === 4) return getDtOvenRowTintClass("header-medium")
      return ""
    }),
    [filteredPivotAoa],
  )
  const getRowClassName = useCallback(
    (rowIndex: number) => rowTintClassByIndex[rowIndex] ?? "",
    [rowTintClassByIndex],
  )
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

  const savedAtLabel = scopedData?.savedAt ? formatDateTimeIndonesia(scopedData.savedAt) : "-"
  const savedByLabel = scopedData?.savedBy?.fullName ?? scopedData?.savedBy?.uid ?? "-"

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
                <CardDescription>{scopedData.metadata.fileName ? <>{scopedData.metadata.fileName} &mdash; </> : null}Disimpan {savedAtLabel} oleh {savedByLabel}</CardDescription>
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
            <DtOvenProcessingConfigPanel configSummaryItems={configSummaryItems} density={density} setDensity={setDensity} headerMode={headerMode} setHeaderMode={setHeaderMode} dateDisplayMode={dateDisplayMode} setDateDisplayMode={setDateDisplayMode} jumpRowInput={jumpRowInput} setJumpRowInput={setJumpRowInput} jumpColInput={jumpColInput} setJumpColInput={setJumpColInput} selectedLine={selectedLine} setSelectedLine={setSelectedLine} lineOptions={lineOptions} cutoffDayInput={cutoffDayInput} setCutoffDayInput={setCutoffDayInput} cutoffDay={cutoffDay} headers={headers} visibleIndexes={visibleIndexes} estimasiSourceColumnIndex={estimasiSourceColumnIndex} setVisibleColumnIndexes={setVisibleColumnIndexes} onResetFilter={() => { setSelectedLine("all"); setCutoffDayInput("") }} />
            <DtOvenProcessingToolbar handleAutoFit={handleAutoFit} isAutoFitting={isAutoFitting} resetColumnWidths={() => setColumnWidths([])} isStyleOpen={isStyleOpen} setIsStyleOpen={setIsStyleOpen} styleDraft={styleDraft} activeStyle={styleConfig} updateStyleDraft={(section, key, field, value) => setStyleDraft((current) => section === "row"
  ? { ...current, row: { ...current.row, [key]: { ...current.row[key as keyof typeof current.row], [field]: value } } }
  : { ...current, [key]: { ...current[key as keyof typeof current], [field]: value } }
)} setStyleDraft={setStyleDraft} handleSaveStyle={handleSaveStyle} isSavingStyle={isSavingStyle} handleExportCsv={handleExportCsv} isExportingCsv={isExportingCsv} handleExportAllExcel={handleExportAllExcel} isExportingAllExcel={isExportingAllExcel} handleExportExcel={handleExportExcel} isExportingExcel={isExportingExcel} hasData={displayAoa.length > 0} hasMonthKeys={monthKeys.length > 0} />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <DtOvenProcessingGridPreview preview={gridData.preview} tableModel={gridData.tableModel} styleCssVars={styleCssVars} density={density} jumpRowInput={jumpRowInput} jumpColInput={jumpColInput} headerMode={headerMode} dateDisplayMode={dateDisplayMode} columnWidths={columnWidths} getRowClassName={getRowClassName} getCellClassName={(rowIndex, columnIndex) => {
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
            }} />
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
