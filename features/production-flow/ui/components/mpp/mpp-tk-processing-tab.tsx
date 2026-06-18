"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import * as XLSX from "xlsx-js-style"
import { AlertTriangle, Database, FileSpreadsheet, Loader2, Rows3 } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { buildMppTkClusterAoa, type MppTkClusterBuildResult } from "@/features/production-flow/data/mpp/mpp-tk-cluster-builder"
import {
  subscribeItemMappingGroups,
  type ItemMappingByLine,
} from "@/features/production-flow/data/item-mapping/item-mapping-by-line-firestore"
import {
  subscribeLhpInputFgByMonth,
  type LhpInputFgSavedDocument,
} from "@/features/production-flow/data/lhp/lhp-input-fg-firestore"
import {
  subscribeItemMappingClusters,
  type ItemMappingCluster,
} from "@/features/production-flow/data/item-mapping/item-mapping-cluster-firestore"
import { subscribeMppTkByMonth, type MppTkSavedDocument } from "@/features/production-flow/data/mpp/mpp-tk-firestore"
import { buildPlanVsActualAoaDualPlan } from "@/features/production-flow/data/pva/plan-vs-actual-builder"
import { subscribeRpWaferAwalByMonth, type RpWaferAwalSavedDocument } from "@/features/production-flow/data/rp-wafer/rp-wafer-awal-firestore"
import { subscribeRpWaferByMonth, type RpWaferSavedDocument } from "@/features/production-flow/data/rp-wafer/rp-wafer-firestore"
import { VirtualizedGrid } from "@/features/production-flow/ui/components/shared/virtualized-grid"
import {
  buildDateFormattedAoA,
  buildSanitizedCsv,
  computeAutoFitColumnWidths,
  downloadTextFile,
  pxToWch,
  sanitizeSheetNameForExcel,
  type CellValue,
  type Density,
  type HeaderMode,
} from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import {
  DATE_DISPLAY_MODE_OPTIONS,
  formatDateTimeIndonesia,
  type DateDisplayMode,
} from "@/features/production-flow/ui/lib/shared/date-display"
import { buildLightweightSheetPreviewModel } from "@/features/production-flow/ui/lib/shared/lightweight-sheet-preview"
import { buildMppTkDisplayModel } from "@/features/production-flow/ui/lib/mpp/mpp-tk-display"

interface MppTkProcessingTabProps {
  projectId: string
  reportMonthKey: string
}

type MppTkViewTab = "raw" | "cluster"

function buildExportFileBaseName(view: MppTkViewTab): string {
  return view === "cluster" ? "MPP TK Cluster" : "MPP TK"
}

function buildSheetName(view: MppTkViewTab): string {
  return view === "cluster" ? "Pengolahan MPP TK Cluster" : "Pengolahan MPP TK"
}

function getTotalLineCount(aoa: CellValue[][] | null): number {
  if (!aoa) return 0
  return aoa.slice(3).filter((row) => String(row[0] ?? "").startsWith("TOTAL LINE ")).length
}

function getSummaryRowCount(aoa: CellValue[][] | null, label: string): number {
  if (!aoa) return 0
  return aoa.slice(3).filter((row) => String(row[0] ?? "") === label).length
}

function isAmberItemLabel(label: string): boolean {
  return label === "TKL In Line" || label === "TKL Alokasi" || label === "TKL Total"
}

function isVioletItemLabel(label: string): boolean {
  return label === "Borongan In Line" || label === "Borongan Alokasi" || label === "Borongan Total"
}

function isAmberGrandTotalRow(label: string): boolean {
  return label === "TOTAL TKL In Line" || label === "TOTAL TKL Alokasi" || label === "TOTAL TKL"
}

function isVioletGrandTotalRow(label: string): boolean {
  return label === "TOTAL Borongan In Line" || label === "TOTAL Borongan Alokasi" || label === "TOTAL Borongan"
}

function getRawRowClassName(aoa: CellValue[][] | null, rowIndex: number): string {
  const firstCell = String(aoa?.[rowIndex]?.[0] ?? "")
  if (rowIndex <= 1) return "bg-slate-50 font-semibold dark:bg-slate-900/50"
  if (rowIndex === 2) return "bg-slate-100 font-semibold dark:bg-slate-900/70"
  if (firstCell === "TOTAL") return "bg-blue-200 font-semibold dark:bg-blue-900/60"
  if (isAmberGrandTotalRow(firstCell)) return "bg-amber-200 font-semibold dark:bg-amber-900/45"
  if (isVioletGrandTotalRow(firstCell)) return "bg-violet-200 font-semibold dark:bg-violet-900/45"
  if (isAmberItemLabel(firstCell)) return "bg-amber-100 font-medium dark:bg-amber-900/30"
  if (isVioletItemLabel(firstCell)) return "bg-violet-100 font-medium dark:bg-violet-900/30"
  if (firstCell.startsWith("TOTAL LINE ")) return "bg-blue-100 font-medium dark:bg-blue-900/40"
  return ""
}

function getClusterRowClassName(aoa: CellValue[][] | null, rowIndex: number): string {
  const lineLabel = String(aoa?.[rowIndex]?.[0] ?? "")
  const itemLabel = String(aoa?.[rowIndex]?.[2] ?? "")
  if (rowIndex <= 1) return "bg-slate-50 font-semibold dark:bg-slate-900/50"
  if (rowIndex === 2) return "bg-slate-100 font-semibold dark:bg-slate-900/70"
  if (lineLabel === "OUTLINE") {
    if (isAmberItemLabel(itemLabel)) return "bg-amber-200/80 font-medium dark:bg-amber-900/40"
    if (isVioletItemLabel(itemLabel)) return "bg-violet-200/80 font-medium dark:bg-violet-900/40"
    return "bg-slate-100 font-medium dark:bg-slate-900/60"
  }
  if (isAmberItemLabel(itemLabel)) return "bg-amber-100 font-medium dark:bg-amber-900/30"
  if (isVioletItemLabel(itemLabel)) return "bg-violet-100 font-medium dark:bg-violet-900/30"
  return ""
}

interface ExportRowStyle {
  fillColor?: string
  isBold: boolean
}

function getExportRowStyle(view: MppTkViewTab, aoa: CellValue[][], rowIndex: number): ExportRowStyle {
  const firstCell = String(aoa[rowIndex]?.[0] ?? "")
  const itemLabel = String(aoa[rowIndex]?.[2] ?? "")

  if (rowIndex <= 1) return { fillColor: "EBF5FF", isBold: true }
  if (rowIndex === 2) return { fillColor: "DBEAFE", isBold: true }

  if (view === "raw") {
    if (firstCell === "TOTAL") return { fillColor: "BFDBFE", isBold: true }
    if (isAmberGrandTotalRow(firstCell)) return { fillColor: "FDE68A", isBold: true }
    if (isVioletGrandTotalRow(firstCell)) return { fillColor: "DDD6FE", isBold: true }
    if (isAmberItemLabel(firstCell)) return { fillColor: "FEF3C7", isBold: true }
    if (isVioletItemLabel(firstCell)) return { fillColor: "EDE9FE", isBold: true }
    if (firstCell.startsWith("TOTAL LINE ")) return { fillColor: "DBEAFE", isBold: true }
    return { isBold: false }
  }

  if (firstCell === "OUTLINE") {
    if (isAmberItemLabel(itemLabel)) return { fillColor: "FDE68A", isBold: true }
    if (isVioletItemLabel(itemLabel)) return { fillColor: "DDD6FE", isBold: true }
    return { fillColor: "E2E8F0", isBold: true }
  }
  if (isAmberItemLabel(itemLabel)) return { fillColor: "FEF3C7", isBold: true }
  if (isVioletItemLabel(itemLabel)) return { fillColor: "EDE9FE", isBold: true }
  return { isBold: false }
}

function getUniqueClusterCount(aoa: CellValue[][] | null): number {
  if (!aoa) return 0
  return new Set(
    aoa
      .slice(3)
      .map((row) => ({ line: String(row[0] ?? ""), cluster: String(row[1] ?? "") }))
      .filter((entry) => entry.line !== "OUTLINE" && entry.cluster && entry.cluster !== "-")
      .map((entry) => `${entry.line}::${entry.cluster}`),
  ).size
}

function getOutlineClusterRowCount(aoa: CellValue[][] | null): number {
  if (!aoa) return 0
  return aoa.slice(3).filter((row) => String(row[0] ?? "") === "OUTLINE").length
}

export function MppTkProcessingTab({ projectId, reportMonthKey }: MppTkProcessingTabProps) {
  const snapshotKey = reportMonthKey ? `${projectId}:${reportMonthKey}` : ""
  const [activeTab, setActiveTab] = useState<MppTkViewTab>("raw")
  const [mppTkData, setMppTkData] = useState<MppTkSavedDocument | null>(null)
  const [mppTkSnapshotKey, setMppTkSnapshotKey] = useState("")
  const [mappings, setMappings] = useState<ItemMappingByLine[]>([])
  const [mappingsSnapshotKey, setMappingsSnapshotKey] = useState("")
  const [clusters, setClusters] = useState<ItemMappingCluster[]>([])
  const [clustersSnapshotKey, setClustersSnapshotKey] = useState("")
  const [rpUpdateData, setRpUpdateData] = useState<RpWaferSavedDocument | null>(null)
  const [rpUpdateSnapshotKey, setRpUpdateSnapshotKey] = useState("")
  const [rpAwalData, setRpAwalData] = useState<RpWaferAwalSavedDocument | null>(null)
  const [rpAwalSnapshotKey, setRpAwalSnapshotKey] = useState("")
  const [lhpData, setLhpData] = useState<LhpInputFgSavedDocument | null>(null)
  const [lhpSnapshotKey, setLhpSnapshotKey] = useState("")
  const [density, setDensity] = useState<Density>("compact")
  const [headerMode, setHeaderMode] = useState<HeaderMode>("excel")
  const [dateDisplayMode, setDateDisplayMode] = useState<DateDisplayMode>("day")
  const [jumpRowInput, setJumpRowInput] = useState("1")
  const [jumpColInput, setJumpColInput] = useState("1")
  const [columnWidths, setColumnWidths] = useState<number[]>([])
  const [isAutoFitting, setIsAutoFitting] = useState(false)
  const [isExportingCsv, setIsExportingCsv] = useState(false)
  const [isExportingExcel, setIsExportingExcel] = useState(false)

  useEffect(() => {
    if (!reportMonthKey) return

    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    const unsubscribe = subscribeMppTkByMonth(
      projectId,
      reportMonthKey,
      (data) => {
        setMppTkData(data)
        setMppTkSnapshotKey(currentSnapshotKey)
      },
      () => {
        setMppTkData(null)
        setMppTkSnapshotKey(currentSnapshotKey)
      },
    )

    return unsubscribe
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}

    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    const unsubscribe = subscribeRpWaferByMonth(
      projectId,
      reportMonthKey,
      (data) => {
        setRpUpdateData(data)
        setRpUpdateSnapshotKey(currentSnapshotKey)
      },
      () => {
        setRpUpdateData(null)
        setRpUpdateSnapshotKey(currentSnapshotKey)
      },
    )

    return unsubscribe
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}

    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    const unsubscribe = subscribeRpWaferAwalByMonth(
      projectId,
      reportMonthKey,
      (data) => {
        setRpAwalData(data)
        setRpAwalSnapshotKey(currentSnapshotKey)
      },
      () => {
        setRpAwalData(null)
        setRpAwalSnapshotKey(currentSnapshotKey)
      },
    )

    return unsubscribe
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}

    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    const unsubscribe = subscribeItemMappingGroups(projectId, reportMonthKey, (data) => {
      setMappings(data)
      setMappingsSnapshotKey(currentSnapshotKey)
    })

    return unsubscribe
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}

    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    const unsubscribe = subscribeItemMappingClusters(projectId, reportMonthKey, (data) => {
      setClusters(data)
      setClustersSnapshotKey(currentSnapshotKey)
    })

    return unsubscribe
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}

    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    const unsubscribe = subscribeLhpInputFgByMonth(
      projectId,
      reportMonthKey,
      (data) => {
        setLhpData(data)
        setLhpSnapshotKey(currentSnapshotKey)
      },
      () => {
        setLhpData(null)
        setLhpSnapshotKey(currentSnapshotKey)
      },
    )

    return unsubscribe
  }, [projectId, reportMonthKey])

  const scopedData = useMemo(
    () => (mppTkSnapshotKey === snapshotKey ? mppTkData : null),
    [mppTkData, mppTkSnapshotKey, snapshotKey],
  )
  const scopedMappings = useMemo(
    () => (mappingsSnapshotKey === snapshotKey ? mappings : []),
    [mappings, mappingsSnapshotKey, snapshotKey],
  )
  const scopedClusters = useMemo(
    () => (clustersSnapshotKey === snapshotKey ? clusters : []),
    [clusters, clustersSnapshotKey, snapshotKey],
  )
  const scopedRpUpdateData = useMemo(
    () => (rpUpdateSnapshotKey === snapshotKey ? rpUpdateData : null),
    [rpUpdateData, rpUpdateSnapshotKey, snapshotKey],
  )
  const scopedRpAwalData = useMemo(
    () => (rpAwalSnapshotKey === snapshotKey ? rpAwalData : null),
    [rpAwalData, rpAwalSnapshotKey, snapshotKey],
  )
  const scopedLhpData = useMemo(
    () => (lhpSnapshotKey === snapshotKey ? lhpData : null),
    [lhpData, lhpSnapshotKey, snapshotKey],
  )
  const mergedAoa = useMemo(() => {
    if (!scopedLhpData && !scopedRpAwalData && !scopedRpUpdateData) return null
    const result = buildPlanVsActualAoaDualPlan(
      scopedRpAwalData?.aoa ?? [],
      scopedRpUpdateData?.aoa ?? [],
      scopedLhpData?.aoa ?? [],
      scopedMappings,
      undefined,
      reportMonthKey,
    )
    return result.length > 0 ? result : null
  }, [reportMonthKey, scopedLhpData, scopedMappings, scopedRpAwalData, scopedRpUpdateData])

  const loading = Boolean(snapshotKey) && mppTkSnapshotKey !== snapshotKey
  const clusterLoading =
    activeTab === "cluster" &&
    Boolean(snapshotKey) &&
    (
      mappingsSnapshotKey !== snapshotKey ||
      clustersSnapshotKey !== snapshotKey ||
      lhpSnapshotKey !== snapshotKey ||
      rpAwalSnapshotKey !== snapshotKey ||
      rpUpdateSnapshotKey !== snapshotKey
    )

  const rawDisplayModel = useMemo(() => buildMppTkDisplayModel(scopedData?.aoa ?? null), [scopedData])
  const rawDisplayAoa = rawDisplayModel.displayAoa
  const clusterBuildResult = useMemo<MppTkClusterBuildResult>(
    () => buildMppTkClusterAoa(scopedData?.aoa ?? null, scopedMappings, scopedClusters, mergedAoa, reportMonthKey),
    [scopedData, scopedMappings, scopedClusters, mergedAoa, reportMonthKey],
  )
  const clusterDisplayAoa = clusterBuildResult.aoa
  const clusterWarnings = clusterBuildResult.warnings
  const activeDisplayAoa = activeTab === "cluster" ? clusterDisplayAoa : rawDisplayAoa
  const activePreviewModel = useMemo(
    () => (activeDisplayAoa ? buildLightweightSheetPreviewModel(activeDisplayAoa, buildSheetName(activeTab)) : { preview: null, tableModel: null }),
    [activeDisplayAoa, activeTab],
  )
  const activePreview = activePreviewModel.preview
  const activeTableModel = activePreviewModel.tableModel

  const totalDataRows = Math.max(0, (scopedData?.aoa.length ?? 0) - 3)
  const totalTklInlineRows = getSummaryRowCount(rawDisplayAoa, "TKL In Line")
  const totalBoronganInlineRows = getSummaryRowCount(rawDisplayAoa, "Borongan In Line")
  const totalTklAlokasiRows = getSummaryRowCount(rawDisplayAoa, "TKL Alokasi")
  const totalBoronganAlokasiRows = getSummaryRowCount(rawDisplayAoa, "Borongan Alokasi")
  const totalTklRows = getSummaryRowCount(rawDisplayAoa, "TKL Total")
  const totalBoronganRows = getSummaryRowCount(rawDisplayAoa, "Borongan Total")
  const totalGrandTklRows = getSummaryRowCount(rawDisplayAoa, "TOTAL TKL")
  const totalGrandBoronganRows = getSummaryRowCount(rawDisplayAoa, "TOTAL Borongan")
  const totalLineRows = getTotalLineCount(rawDisplayAoa)
  const clusterRowCount = Math.max(0, (clusterDisplayAoa?.length ?? 0) - 3)
  const clusterCount = getUniqueClusterCount(clusterDisplayAoa)
  const outlineClusterRowCount = getOutlineClusterRowCount(clusterDisplayAoa)
  const savedAtLabel = scopedData?.savedAt ? formatDateTimeIndonesia(scopedData.savedAt) : "-"
  const savedByLabel = scopedData?.savedBy?.fullName ?? scopedData?.savedBy?.uid ?? "-"
  const effectiveColumnWidths = columnWidths.length === (activeDisplayAoa?.[0]?.length ?? 0) ? columnWidths : []

  const getRowClassName = useCallback(
    (rowIndex: number): string => (activeTab === "cluster" ? getClusterRowClassName(activeDisplayAoa, rowIndex) : getRawRowClassName(activeDisplayAoa, rowIndex)),
    [activeDisplayAoa, activeTab],
  )

  async function handleAutoFit() {
    if (!activePreviewModel.preview || !activePreviewModel.tableModel) return

    setIsAutoFitting(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    const widths = await computeAutoFitColumnWidths(
      activePreviewModel.preview,
      activePreviewModel.tableModel,
      density,
      () => {},
      headerMode,
      dateDisplayMode,
    )
    setColumnWidths(widths)
    setIsAutoFitting(false)
  }

  async function handleExportCsv() {
    if (!activeDisplayAoa) return

    setIsExportingCsv(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    const csv = buildSanitizedCsv(activeDisplayAoa, dateDisplayMode)
    downloadTextFile(`${buildExportFileBaseName(activeTab)}.csv`, `\uFEFF${csv}`, "text/csv;charset=utf-8")
    setIsExportingCsv(false)
    toast.success(`CSV ${buildExportFileBaseName(activeTab)} berhasil di-export`)
  }

  async function handleExportExcel() {
    if (!activeDisplayAoa) return

    setIsExportingExcel(true)
    await new Promise((resolve) => setTimeout(resolve, 50))

    const workbook = XLSX.utils.book_new()
    const exportAoa = buildDateFormattedAoA(activeDisplayAoa, dateDisplayMode)
    const worksheet = XLSX.utils.aoa_to_sheet(exportAoa)
    const rows = exportAoa.length
    const cols = exportAoa[0]?.length ?? 0

    worksheet["!freeze"] = { xSplit: 3, ySplit: 3 }
    worksheet["!cols"] = (effectiveColumnWidths.length > 0 ? effectiveColumnWidths : Array.from({ length: cols }, () => 120)).map((width) => ({ wch: pxToWch(width) }))

    for (let rowIndex = 0; rowIndex < rows; rowIndex += 1) {
      const rowStyle = getExportRowStyle(activeTab, activeDisplayAoa, rowIndex)

      for (let colIndex = 0; colIndex < cols; colIndex += 1) {
        const address = XLSX.utils.encode_cell({ r: rowIndex, c: colIndex })
        const cell = worksheet[address]
        if (!cell) continue

        cell.s = {
          border: {
            top: { style: "thin", color: { rgb: "B0B0B0" } },
            bottom: { style: "thin", color: { rgb: "B0B0B0" } },
            left: { style: "thin", color: { rgb: "B0B0B0" } },
            right: { style: "thin", color: { rgb: "B0B0B0" } },
          },
          alignment: { horizontal: "center", vertical: "center", wrapText: true },
          font: {
            bold: rowStyle.isBold,
            color: { rgb: "1E3A5F" },
          },
          fill: rowStyle.fillColor ? { patternType: "solid", fgColor: { rgb: rowStyle.fillColor } } : undefined,
        }
      }
    }

    XLSX.utils.book_append_sheet(workbook, worksheet, sanitizeSheetNameForExcel(buildSheetName(activeTab)))
    XLSX.writeFile(workbook, `${buildExportFileBaseName(activeTab)}.xlsx`)
    setIsExportingExcel(false)
    toast.success(`Excel ${buildExportFileBaseName(activeTab)} berhasil di-export`)
  }

  async function handleCopyClusterWarnings() {
    if (clusterWarnings.length === 0) return

    try {
      await navigator.clipboard.writeText(clusterWarnings.join("\n"))
      toast.success("Peringatan alokasi TK berhasil disalin")
    } catch (error) {
      console.error(error)
      toast.error("Gagal menyalin peringatan alokasi TK")
    }
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="flex min-h-[220px] items-center justify-center">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Memuat data MPP TK...
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!rawDisplayAoa || !scopedData) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Database className="h-4 w-4" />
            Pengolahan MPP TK
          </CardTitle>
          <CardDescription>
            Data MPP TK untuk bulan ini belum tersedia di Rekap Data.
          </CardDescription>
        </CardHeader>
      </Card>
    )
  }

  const showGrid = Boolean(activeDisplayAoa && activePreview && activeTableModel)

  return (
    <Card>
      <CardHeader className="gap-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-1.5">
            <CardTitle className="flex items-center gap-2 text-base">
              <Rows3 className="h-4 w-4" />
              Pengolahan MPP TK
            </CardTitle>
            <CardDescription>
              {activeTab === "cluster"
                ? "Menampilkan data MPP TK yang direplikasi ke cluster PvA berdasarkan line. OUTLINE tetap berdiri sendiri."
                : "Menampilkan tabel MPP TK dengan subtotal per line dan total keseluruhan seperti pola Plan vs Actual."}
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary">Month: {reportMonthKey}</Badge>
            {activeTab === "cluster" ? (
              <>
                <Badge variant="outline">Rows Cluster: {clusterRowCount}</Badge>
                <Badge variant="outline">Clusters: {clusterCount}</Badge>
                <Badge variant="outline">Outline Rows: {outlineClusterRowCount}</Badge>
              </>
            ) : (
              <>
                <Badge variant="outline">Rows Data: {totalDataRows}</Badge>
                <Badge variant="outline">TKL In Line: {totalTklInlineRows}</Badge>
                <Badge variant="outline">Bor. In Line: {totalBoronganInlineRows}</Badge>
                <Badge variant="outline">TKL Alokasi: {totalTklAlokasiRows}</Badge>
                <Badge variant="outline">Bor. Alokasi: {totalBoronganAlokasiRows}</Badge>
                <Badge variant="outline">TKL: {totalTklRows}</Badge>
                <Badge variant="outline">Borongan: {totalBoronganRows}</Badge>
                <Badge variant="outline">Total TKL: {totalGrandTklRows}</Badge>
                <Badge variant="outline">Total Borongan: {totalGrandBoronganRows}</Badge>
                <Badge variant="outline">Subtotal: {totalLineRows}</Badge>
              </>
            )}
          </div>
        </div>
        <div className="grid gap-2 text-xs text-muted-foreground sm:grid-cols-2 lg:grid-cols-4">
          <div>Source: {scopedData.metadata.fileName || "MPP TK"}</div>
          <div>Sheet: {buildSheetName(activeTab)}</div>
          <div>Saved At: {savedAtLabel}</div>
          <div>Saved By: {savedByLabel}</div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as MppTkViewTab)}>
          <TabsList className="h-auto w-full justify-start overflow-x-auto rounded-xl border border-border/60 bg-muted/40 p-1">
            <TabsTrigger value="raw" className="px-3 py-1.5 text-[10px] sm:text-xs">Raw Data</TabsTrigger>
            <TabsTrigger value="cluster" className="px-3 py-1.5 text-[10px] sm:text-xs">Cluster</TabsTrigger>
          </TabsList>
        </Tabs>

        {activeTab === "cluster" && clusterWarnings.length > 0 ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-800 dark:bg-amber-950/30">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                <AlertTriangle className="h-3.5 w-3.5" />
                {clusterWarnings.length} peringatan alokasi TK
              </div>
              <Button type="button" variant="outline" size="sm" onClick={handleCopyClusterWarnings} className="h-7 border-amber-300 bg-transparent px-2 text-[11px] text-amber-700 hover:bg-amber-100 dark:border-amber-700 dark:text-amber-300 dark:hover:bg-amber-900/40">
                Copy
              </Button>
            </div>
            <ul className="max-h-48 space-y-0.5 overflow-y-auto pr-1 text-xs text-amber-600 dark:text-amber-300">
              {clusterWarnings.map((warning, index) => (
                <li key={`${warning}-${index}`}>{warning}</li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="grid gap-3 rounded-lg border bg-muted/20 p-3 md:grid-cols-2 xl:grid-cols-6">
          <div className="space-y-1">
            <Label className="text-xs">Density</Label>
            <Select value={density} onValueChange={(value) => setDensity(value as Density)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="compact">Compact</SelectItem>
                <SelectItem value="comfortable">Comfortable</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Header</Label>
            <Select value={headerMode} onValueChange={(value) => setHeaderMode(value as HeaderMode)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="excel">Excel</SelectItem>
                <SelectItem value="sequential">Sequential</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Format Tanggal</Label>
            <Select value={dateDisplayMode} onValueChange={(value) => setDateDisplayMode(value as DateDisplayMode)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {DATE_DISPLAY_MODE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Jump Row</Label>
            <Input className="h-8 text-xs" value={jumpRowInput} onChange={(event) => setJumpRowInput(event.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Jump Col</Label>
            <Input className="h-8 text-xs" value={jumpColInput} onChange={(event) => setJumpColInput(event.target.value)} />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={handleAutoFit} disabled={isAutoFitting || !showGrid} className="h-8 gap-1.5 px-3">
            {isAutoFitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            <span className="text-xs">Auto-fit</span>
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setColumnWidths([])} className="h-8 gap-1.5 px-3">
            <span className="text-xs">Reset</span>
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={handleExportCsv} disabled={isExportingCsv || !showGrid} className="h-8 gap-1.5 px-3">
            {isExportingCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
            <span className="text-xs">Export CSV</span>
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={handleExportExcel} disabled={isExportingExcel || !showGrid} className="h-8 gap-1.5 px-3">
            {isExportingExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
            <span className="text-xs">Export Excel</span>
          </Button>
        </div>

        {activeTab === "cluster" && clusterLoading ? (
          <div className="flex min-h-[220px] items-center justify-center rounded-lg border text-sm text-muted-foreground">
            <div className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Memuat mapping dan cluster PvA...
            </div>
          </div>
        ) : showGrid ? (
          <VirtualizedGrid
            preview={activePreview!}
            density={density}
            jumpRowInput={jumpRowInput}
            jumpColInput={jumpColInput}
            headerMode={headerMode}
            dateDisplayMode={dateDisplayMode}
            columnWidths={effectiveColumnWidths}
            tableModel={activeTableModel!}
            getRowClassName={getRowClassName}
          />
        ) : activeTab === "cluster" ? (
          <div className="flex min-h-[220px] items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
            Belum ada cluster PvA aktif untuk dijadikan referensi MPP TK pada bulan ini.
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
