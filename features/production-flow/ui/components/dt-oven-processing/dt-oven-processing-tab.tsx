"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react"
import { Loader2, Settings2 } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { BsMonthCopyDialog } from "@/features/production-flow/ui/components/bp-bs/bs-month-copy-dialog"
import { DEFAULT_DT_OVEN_TABLE_CONFIG, getDtOvenTableConfig, saveDtOvenTableConfig, subscribeDtOvenTableConfig, type DtOvenTableConfig } from "@/features/production-flow/data/config/dt-oven-table-config-firestore"
import { DEFAULT_DT_OVEN_STYLE_CONFIG, saveDtOvenStyleConfig, subscribeDtOvenStyleConfig, type DtOvenStyleConfig } from "@/features/production-flow/data/config/dt-oven-style-firestore"
import { listDtOvenMonthlyDocuments, subscribeDtOvenByMonth, subscribeDtOvenMonthKeys, type DtOvenSavedDocument } from "@/features/production-flow/data/downtime-oven/dt-oven-firestore"
import { getDtOvenEstimations, saveDtOvenEstimations, subscribeDtOvenEstimations } from "@/features/production-flow/data/downtime-oven/dt-oven-estimation-firestore"
import {
  buildExportBaseFilename,
  buildSanitizedCsv,
  computeAutoFitColumnWidths,
  downloadTextFile,
} from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import { formatDateTimeIndonesia } from "@/features/production-flow/ui/lib/shared/date-display"
import {
  buildDtOvenProcessingPivotAoA,
  buildDtOvenProcessingRows,
  buildDtOvenExportAoA,
  applyDtOvenFixedColumnVisibility,
  DT_OVEN_HEADER_ROW_COUNT,
  filterDtOvenProcessingDisplayMode,
  filterDtOvenProcessingPivotByLine,
  getDtOvenCellTint,
  getDtOvenVisibleColumnIndexes,
  getDtOvenRowTintClass,
} from "@/features/production-flow/ui/lib/dt-oven-processing/dt-oven-processing"
import { buildLightweightSheetPreviewModel } from "@/features/production-flow/ui/lib/shared/lightweight-sheet-preview"
import { applyBsColumnVisibility } from "@/features/production-flow/ui/lib/shared/monthly-cutoff"
import { useAuth } from "@/lib/firebase/auth-context"
import { cloneDtOvenStyle, hexToRgba, normalizeDtOvenStyle } from "./dt-oven-processing-style-utils"
import { DtOvenProcessingConfigPanel } from "./dt-oven-processing-config-panel"
import { DtOvenProcessingGridPreview } from "./dt-oven-processing-grid-preview"
import { DtOvenProcessingToolbar } from "./dt-oven-processing-toolbar"
import { exportStyledDtOvenExcel, exportStyledDtOvenWorkbook } from "./dt-oven-excel-export"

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

export function DtOvenProcessingTab({ projectId, reportMonthKey }: DtOvenProcessingTabProps) {
  const { user, userProfile } = useAuth()
  const snapshotKey = reportMonthKey ? `${projectId}:${reportMonthKey}` : ""
  const [data, setData] = useState<DtOvenSavedDocument | null>(null)
  const [dataSnapshotKey, setDataSnapshotKey] = useState("")
  const [tableConfig, setTableConfig] = useState<DtOvenTableConfig>(DEFAULT_DT_OVEN_TABLE_CONFIG)
  const [tableConfigSnapshotKey, setTableConfigSnapshotKey] = useState("")
  const [savedTargets, setSavedTargets] = useState<Record<number, number>>({})
  const [savedTotalTarget, setSavedTotalTarget] = useState<number | null>(null)
  const [targetInputs, setTargetInputs] = useState<Record<number, string>>({})
  const [totalTargetInput, setTotalTargetInput] = useState("")
  const [selectedLine, setSelectedLine] = useState("all")
  const [cutoffDayInput, setCutoffDayInput] = useState("")
  const [jumpRowInput, setJumpRowInput] = useState("1")
  const [jumpColInput, setJumpColInput] = useState("1")
  const [columnWidths, setColumnWidths] = useState<number[]>([])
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
  const tableConfigCurrentSignatureRef = useRef(JSON.stringify(DEFAULT_DT_OVEN_TABLE_CONFIG))
  const tableConfigDirtyRef = useRef(false)
  const activeTableConfigKeyRef = useRef("")

  const updateTableConfig = useCallback((updater: (current: DtOvenTableConfig) => DtOvenTableConfig) => {
    setTableConfig((current) => {
      const nextConfig = updater(current)
      tableConfigCurrentSignatureRef.current = JSON.stringify(nextConfig)
      tableConfigDirtyRef.current = true
      return nextConfig
    })
  }, [])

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
      setTableConfig(DEFAULT_DT_OVEN_TABLE_CONFIG)
      setTableConfigSnapshotKey("")
      tableConfigCurrentSignatureRef.current = JSON.stringify(DEFAULT_DT_OVEN_TABLE_CONFIG)
      tableConfigDirtyRef.current = false
      activeTableConfigKeyRef.current = ""
      setCutoffDayInput("")
      return () => {}
    }
    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    activeTableConfigKeyRef.current = currentSnapshotKey
    tableConfigCurrentSignatureRef.current = JSON.stringify(DEFAULT_DT_OVEN_TABLE_CONFIG)
    tableConfigDirtyRef.current = false
    setTableConfig(DEFAULT_DT_OVEN_TABLE_CONFIG)
    setTableConfigSnapshotKey("")
    setCutoffDayInput("")
    return subscribeDtOvenTableConfig(projectId, reportMonthKey, (document) => {
      if (activeTableConfigKeyRef.current !== currentSnapshotKey) return
      const nextConfig = document?.config ?? DEFAULT_DT_OVEN_TABLE_CONFIG
      const nextSignature = JSON.stringify(nextConfig)
      setTableConfigSnapshotKey(currentSnapshotKey)
      if (tableConfigDirtyRef.current && nextSignature !== tableConfigCurrentSignatureRef.current) return
      if (document?.metadata.hasPendingWrites && nextSignature === tableConfigCurrentSignatureRef.current) return
      tableConfigCurrentSignatureRef.current = nextSignature
      tableConfigDirtyRef.current = false
      setTableConfig(nextConfig)
      setCutoffDayInput(nextConfig.cutoffDay === null ? "" : String(nextConfig.cutoffDay))
    })
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) {
      setSavedTargets({})
      setSavedTotalTarget(null)
      setTargetInputs({})
      setTotalTargetInput("")
      return () => {}
    }
    return subscribeDtOvenEstimations(projectId, reportMonthKey, (document) => {
      const targets = document?.targetsByLine ?? {}
      setSavedTargets(targets)
      setSavedTotalTarget(document?.totalTarget ?? null)
      setTargetInputs(Object.fromEntries(Object.entries(targets).map(([line, target]) => [Number(line), String(target)])))
      setTotalTargetInput(document?.totalTarget === null || document?.totalTarget === undefined ? "" : String(document.totalTarget))
    })
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey || !user || !tableConfigDirtyRef.current || tableConfigSnapshotKey !== `${projectId}:${reportMonthKey}`) return
    const timer = window.setTimeout(() => {
      void saveDtOvenTableConfig(projectId, {
        monthKey: reportMonthKey,
        config: tableConfig,
        updatedBy: { uid: user.uid, fullName: userProfile?.fullName ?? user.displayName ?? undefined },
      }).then((result) => {
        if (result.error) {
          toast.error(result.error)
          return
        }
      })
    }, 600)
    return () => window.clearTimeout(timer)
  }, [projectId, reportMonthKey, tableConfig, tableConfigSnapshotKey, user, userProfile?.fullName, user?.displayName])

  const scopedData = dataSnapshotKey === snapshotKey ? data : null
  const loading = Boolean(snapshotKey) && dataSnapshotKey !== snapshotKey
  const { density, headerMode, dateDisplayMode } = tableConfig
  const allRows = useMemo(
    () => buildDtOvenProcessingRows(scopedData?.aoa ?? [], savedTargets),
    [savedTargets, scopedData],
  )
  const lineOptions = useMemo(
    () => [...new Set(allRows.map((row) => row.line))].sort((left, right) => left - right),
    [allRows],
  )
  const cutoffDay = tableConfig.cutoffDay
  const pivotAoa = useMemo(
    () => buildDtOvenProcessingPivotAoA(allRows, { cutoffDay, totalEstimation: savedTotalTarget, columnLayout: tableConfig.columnLayout }),
    [allRows, cutoffDay, savedTotalTarget, tableConfig.columnLayout],
  )
  const availablePeriods = useMemo(
    () => [...new Set((pivotAoa[0] ?? []).flatMap((value) => {
      const match = String(value ?? "").trim().match(/^P(\d+)$/i)
      return match ? [Number(match[1])] : []
    }))].sort((left, right) => left - right),
    [pivotAoa],
  )
  const visibilityAoa = useMemo(
    () => applyBsColumnVisibility(pivotAoa, {
      headerRowCount: DT_OVEN_HEADER_ROW_COUNT,
      dataStartCol: 4,
      visibility: tableConfig.columnVisibility,
      selectedPeriods: tableConfig.periodFilter,
    }),
    [pivotAoa, tableConfig.columnVisibility, tableConfig.periodFilter],
  )
  const displayModeAoa = useMemo(
    () => filterDtOvenProcessingDisplayMode(visibilityAoa, tableConfig.displayMode),
    [tableConfig.displayMode, visibilityAoa],
  )
  const lineFilteredAoa = useMemo(
    () => selectedLine === "all" ? displayModeAoa : filterDtOvenProcessingPivotByLine(displayModeAoa, Number(selectedLine)),
    [displayModeAoa, selectedLine],
  )
  const fixedColumnIndexes = useMemo(
    () => getDtOvenVisibleColumnIndexes(lineFilteredAoa, tableConfig.fixedVisibility),
    [lineFilteredAoa, tableConfig.fixedVisibility],
  )
  const filteredPivotAoa = useMemo(
    () => applyDtOvenFixedColumnVisibility(lineFilteredAoa, tableConfig.fixedVisibility),
    [lineFilteredAoa, tableConfig.fixedVisibility],
  )
  const visibleCutoffDayCount = useMemo(() => {
    const dates = new Set(allRows.map((row) => row.dateKey))
    return cutoffDay === null ? dates.size : [...dates].filter((dateKey) => Number(dateKey.slice(-2)) <= cutoffDay).length
  }, [allRows, cutoffDay])
  const activeColumnVisibilityCount = useMemo(
    () => Object.values(tableConfig.columnVisibility).filter(Boolean).length,
    [tableConfig.columnVisibility],
  )

  useEffect(() => {
    setColumnWidths([])
    setJumpRowInput("1")
    setJumpColInput("1")
  }, [tableConfig.columnLayout, tableConfig.columnVisibility, tableConfig.cutoffDay, tableConfig.displayMode, tableConfig.fixedVisibility])
  const styleCssVars = useMemo(() => ({
    "--dt-row-header-light-bg": hexToRgba(styleConfig.row.headerLight.bg, 1),
    "--dt-row-header-light-text": styleConfig.row.headerLight.text,
    "--dt-row-header-medium-bg": hexToRgba(styleConfig.row.headerMedium.bg, 1),
    "--dt-row-header-medium-text": styleConfig.row.headerMedium.text,
    "--dt-row-subtotal-bg": hexToRgba(styleConfig.row.subtotal.bg, 1),
    "--dt-row-subtotal-text": styleConfig.row.subtotal.text,
    "--dt-row-total-bg": hexToRgba(styleConfig.row.total.bg, 1),
    "--dt-row-total-text": styleConfig.row.total.text,
    "--dt-oven-period-bg": hexToRgba(styleConfig.period.bg, 0.7),
    "--dt-oven-period-text": styleConfig.period.text,
    "--dt-oven-ytd-bg": hexToRgba(styleConfig.ytd.bg, 0.7),
    "--dt-oven-ytd-text": styleConfig.ytd.text,
    "--dt-oven-grand-bg": hexToRgba(styleConfig.grand.bg, 0.7),
    "--dt-oven-grand-text": styleConfig.grand.text,
    "--dt-oven-pct-zero-bg": hexToRgba(styleConfig.pctZero.bg, 0.7),
    "--dt-oven-pct-zero-text": styleConfig.pctZero.text,
    "--dt-oven-pct-good-bg": hexToRgba(styleConfig.pctGood.bg, 0.7),
    "--dt-oven-pct-good-text": styleConfig.pctGood.text,
    "--dt-oven-pct-equal-bg": hexToRgba(styleConfig.pctEqual.bg, 0.7),
    "--dt-oven-pct-equal-text": styleConfig.pctEqual.text,
    "--dt-oven-pct-bad-bg": hexToRgba(styleConfig.pctBad.bg, 0.7),
    "--dt-oven-pct-bad-text": styleConfig.pctBad.text,
  }) as unknown as CSSProperties, [styleConfig])
  const rowTintClassByIndex = useMemo(
    () => filteredPivotAoa.map((_, rowIndex) => {
      if (rowIndex === 0) return getDtOvenRowTintClass("header-light")
      if (rowIndex === 1) return getDtOvenRowTintClass("header-medium")
      if (rowIndex <= 3) return getDtOvenRowTintClass("header-light")
      if (rowIndex === 4) return getDtOvenRowTintClass("header-medium")
      if (filteredPivotAoa[rowIndex]?.[0] === "Total") return getDtOvenRowTintClass("total")
      return ""
    }),
    [filteredPivotAoa],
  )
  const getRowClassName = useCallback(
    (rowIndex: number) => rowTintClassByIndex[rowIndex] ?? "",
    [rowTintClassByIndex],
  )
  const configSummaryItems = useMemo(() => [
    tableConfig.density === "compact" ? "Compact" : "Comfortable",
    tableConfig.headerMode === "excel" ? "Excel" : "Sequential",
    tableConfig.dateDisplayMode === "full" ? "Tanggal penuh" : tableConfig.dateDisplayMode === "day" ? "Hari" : "Bulan",
    tableConfig.columnLayout === "interleaved" ? "Urutan per period" : "Urutan dikelompokkan",
    cutoffDay ? `Cutoff ${cutoffDay}` : "Cutoff Semua",
  ], [cutoffDay, tableConfig.columnLayout, tableConfig.dateDisplayMode, tableConfig.density, tableConfig.headerMode])

  const displayAoa = filteredPivotAoa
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
    const totalTarget = parseTarget(totalTargetInput)
    setIsSavingTargets(true)
    const result = await saveDtOvenEstimations(projectId, reportMonthKey, targets, totalTarget, {
      uid: user.uid,
      fullName: userProfile?.fullName ?? undefined,
    })
    setIsSavingTargets(false)
    if (result.error) {
      toast.error(result.error)
      return
    }
    toast.success("Estimasi Downtime Oven tersimpan")
  }, [projectId, reportMonthKey, targetInputs, totalTargetInput, user, userProfile?.fullName])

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

  const handleExportExcel = useCallback(async () => {
    if (isExportingExcel || displayAoa.length === 0) return
    setIsExportingExcel(true)
    try {
      await exportStyledDtOvenExcel(
        buildExportBaseFilename(`downtime-oven-${reportMonthKey}`, "processing"),
        buildDtOvenExportAoA(displayAoa, dateDisplayMode),
        styleConfig,
        {
          sourceAoa: buildDtOvenExportAoA(lineFilteredAoa, dateDisplayMode),
          sourceColumnIndexes: fixedColumnIndexes,
        },
      )
      toast.success("Excel Downtime Oven berhasil diexport")
    } finally {
      setIsExportingExcel(false)
    }
  }, [dateDisplayMode, displayAoa, fixedColumnIndexes, isExportingExcel, lineFilteredAoa, reportMonthKey, styleConfig])

  const handleExportAllExcel = useCallback(async () => {
    if (isExportingAllExcel || monthKeys.length === 0) return
    setIsExportingAllExcel(true)
    try {
      const documents = await listDtOvenMonthlyDocuments(projectId)
      const monthSettings = await Promise.all(documents.map(async ({ monthKey }) => ({
        monthKey,
        estimations: await getDtOvenEstimations(projectId, monthKey),
        tableConfig: await getDtOvenTableConfig(projectId, monthKey),
      })))
      const settingsByMonthKey = new Map(monthSettings.map(({ monthKey, estimations, tableConfig: monthTableConfig }) => [monthKey, {
        estimations,
        tableConfig: monthTableConfig?.config ?? DEFAULT_DT_OVEN_TABLE_CONFIG,
      }]))
      const sheets = documents.flatMap(({ monthKey, data: document }) => {
        const settings = settingsByMonthKey.get(monthKey)
        const rows = buildDtOvenProcessingRows(document.aoa, settings?.estimations?.targetsByLine ?? {})
        const pivot = buildDtOvenProcessingPivotAoA(rows, {
          cutoffDay: settings?.tableConfig.cutoffDay,
          totalEstimation: settings?.estimations?.totalTarget ?? null,
          columnLayout: settings?.tableConfig.columnLayout ?? DEFAULT_DT_OVEN_TABLE_CONFIG.columnLayout,
        })
        const visible = applyBsColumnVisibility(pivot, {
          headerRowCount: DT_OVEN_HEADER_ROW_COUNT,
          dataStartCol: 4,
          visibility: settings?.tableConfig.columnVisibility ?? DEFAULT_DT_OVEN_TABLE_CONFIG.columnVisibility,
          selectedPeriods: settings?.tableConfig.periodFilter ?? DEFAULT_DT_OVEN_TABLE_CONFIG.periodFilter,
        })
        const display = filterDtOvenProcessingDisplayMode(visible, settings?.tableConfig.displayMode ?? DEFAULT_DT_OVEN_TABLE_CONFIG.displayMode)
        const fixedVisibility = settings?.tableConfig.fixedVisibility ?? DEFAULT_DT_OVEN_TABLE_CONFIG.fixedVisibility
        const sourceAoa = buildDtOvenExportAoA(display, settings?.tableConfig.dateDisplayMode ?? "full")
        const aoa = applyDtOvenFixedColumnVisibility(sourceAoa, fixedVisibility)
        const sourceColumnIndexes = getDtOvenVisibleColumnIndexes(sourceAoa, fixedVisibility)
        return aoa.length > 0 ? [{ aoa, sheetName: `DT Oven ${monthKey}`, sourceAoa, sourceColumnIndexes }] : []
      })
      if (sheets.length === 0) {
        toast.error("Tidak ada data Downtime Oven untuk diexport.")
        return
      }
      await exportStyledDtOvenWorkbook(buildExportBaseFilename("downtime-oven", "all-months"), sheets, styleConfig)
      toast.success(`${sheets.length} bulan Downtime Oven berhasil diexport`)
    } finally {
      setIsExportingAllExcel(false)
    }
  }, [isExportingAllExcel, monthKeys, projectId, styleConfig])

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
            <DtOvenProcessingConfigPanel
              configSummaryItems={configSummaryItems}
              density={density}
              setDensity={(value) => updateTableConfig((current) => ({ ...current, density: value }))}
              headerMode={headerMode}
              setHeaderMode={(value) => updateTableConfig((current) => ({ ...current, headerMode: value }))}
              dateDisplayMode={dateDisplayMode}
              setDateDisplayMode={(value) => updateTableConfig((current) => ({ ...current, dateDisplayMode: value }))}
              jumpRowInput={jumpRowInput}
              setJumpRowInput={setJumpRowInput}
              jumpColInput={jumpColInput}
              setJumpColInput={setJumpColInput}
              selectedLine={selectedLine}
              setSelectedLine={setSelectedLine}
              lineOptions={lineOptions}
              cutoffDayInput={cutoffDayInput}
              setCutoffDayInput={(value) => {
                setCutoffDayInput(value)
                if (!value.trim() || parseCutoffDay(value) !== null) {
                  updateTableConfig((current) => ({ ...current, cutoffDay: parseCutoffDay(value) }))
                }
              }}
              cutoffDay={cutoffDay}
              visibleCutoffDayCount={visibleCutoffDayCount}
              columnVisibility={tableConfig.columnVisibility}
              activeColumnVisibilityCount={activeColumnVisibilityCount}
              handleColumnVisibilityChange={(key, checked) => updateTableConfig((current) => ({
                ...current,
                columnVisibility: { ...current.columnVisibility, [key]: checked },
                periodFilter: key === "period" || checked ? [] : current.periodFilter,
              }))}
              fixedVisibility={tableConfig.fixedVisibility}
              handleFixedVisibilityChange={(key, checked) => updateTableConfig((current) => ({
                ...current,
                fixedVisibility: { ...current.fixedVisibility, [key]: checked },
              }))}
              displayMode={tableConfig.displayMode}
              setDisplayMode={(value) => updateTableConfig((current) => ({ ...current, displayMode: value }))}
              columnLayout={tableConfig.columnLayout}
              setColumnLayout={(value) => updateTableConfig((current) => ({ ...current, columnLayout: value }))}
              availablePeriods={availablePeriods}
              selectedPeriods={tableConfig.periodFilter}
              setSelectedPeriods={(value) => updateTableConfig((current) => ({ ...current, periodFilter: value }))}
              onResetFilter={() => {
                setSelectedLine("all")
                setCutoffDayInput("")
                updateTableConfig((current) => ({ ...current, cutoffDay: null }))
              }}
            />
            <DtOvenProcessingToolbar handleAutoFit={handleAutoFit} isAutoFitting={isAutoFitting} resetColumnWidths={() => setColumnWidths([])} isStyleOpen={isStyleOpen} setIsStyleOpen={setIsStyleOpen} styleDraft={styleDraft} activeStyle={styleConfig} updateStyleDraft={(section, key, field, value) => setStyleDraft((current) => section === "row"
  ? { ...current, row: { ...current.row, [key]: { ...current.row[key as keyof typeof current.row], [field]: value } } }
  : { ...current, [key]: { ...current[key as keyof Omit<typeof current, "font" | "row">], [field]: value } }
)} setStyleDraft={setStyleDraft} handleSaveStyle={handleSaveStyle} isSavingStyle={isSavingStyle} handleExportCsv={handleExportCsv} isExportingCsv={isExportingCsv} handleExportAllExcel={handleExportAllExcel} isExportingAllExcel={isExportingAllExcel} handleExportExcel={handleExportExcel} isExportingExcel={isExportingExcel} hasData={displayAoa.length > 0} hasMonthKeys={monthKeys.length > 0} />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <DtOvenProcessingGridPreview
              preview={gridData.preview}
              tableModel={gridData.tableModel}
              styleCssVars={styleCssVars}
              density={density}
              jumpRowInput={jumpRowInput}
              jumpColInput={jumpColInput}
              headerMode={headerMode}
              dateDisplayMode={dateDisplayMode}
              columnWidths={columnWidths}
              wrapCellContent
              rowHeightMultiplier={1.2}
              getRowClassName={getRowClassName}
              getCellClassName={(rowIndex, columnIndex) => {
                const sourceColumnIndex = fixedColumnIndexes[columnIndex] ?? columnIndex
                const tint = getDtOvenCellTint(lineFilteredAoa, rowIndex, sourceColumnIndex)
                switch (tint) {
                  case "total": return getDtOvenRowTintClass("total")
                  case "period": return "[background-color:var(--dt-oven-period-bg)] [color:var(--dt-oven-period-text)]"
                  case "ytd": return "[background-color:var(--dt-oven-ytd-bg)] [color:var(--dt-oven-ytd-text)]"
                  case "grand": return "[background-color:var(--dt-oven-grand-bg)] [color:var(--dt-oven-grand-text)]"
                  case "pct-zero": return "[background-color:var(--dt-oven-pct-zero-bg)] [color:var(--dt-oven-pct-zero-text)]"
                  case "pct-good": return "[background-color:var(--dt-oven-pct-good-bg)] [color:var(--dt-oven-pct-good-text)]"
                  case "pct-equal": return "[background-color:var(--dt-oven-pct-equal-bg)] [color:var(--dt-oven-pct-equal-text)]"
                  case "pct-bad": return "[background-color:var(--dt-oven-pct-bad-bg)] [color:var(--dt-oven-pct-bad-text)]"
                  default: return ""
                }
              }}
            />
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
              <div className="space-y-1 rounded-lg border p-3">
                <Label htmlFor="dt-oven-target-total">TOTAL (%)</Label>
                <Input id="dt-oven-target-total" inputMode="decimal" value={totalTargetInput} placeholder="Contoh: 5" onChange={(event) => setTotalTargetInput(event.target.value)} />
              </div>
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
