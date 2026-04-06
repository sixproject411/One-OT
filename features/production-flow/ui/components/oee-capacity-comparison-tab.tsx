"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useVirtualizer } from "@tanstack/react-virtual"
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Database,
  Download,
  Loader2,
  Settings,
  XCircle,
} from "lucide-react"
import { toast } from "sonner"
import * as XLSX from "xlsx-js-style"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"

import {
  subscribeOeeCapacityByMonth,
  type OeeCapacitySavedDocument,
} from "@/features/production-flow/data/oee-capacity-firestore"
import {
  subscribeOeeMasterCapacityByMonth,
  type OeeMasterCapacitySavedDocument,
} from "@/features/production-flow/data/oee-master-capacity-firestore"
import {
  subscribeLhpInputFgItemsByMonth,
  type ProductionItemsDocument,
} from "@/features/production-flow/data/production-items-firestore"
import {
  saveOeeCapacityComparisonThresholdConfig,
  subscribeOeeCapacityComparisonThresholdConfig,
  type OeeCapacityComparisonThresholdConfig,
} from "@/features/production-flow/data/oee-capacity-comparison-threshold-firestore"
import {
  buildOeeCapacityComparison,
  buildOeeCapacityComparisonCsvRows,
  DEFAULT_OEE_CAPACITY_COMPARISON_THRESHOLDS,
  filterOeeCapacityComparisonRows,
  OEE_CAPACITY_THRESHOLD_KEYS,
  OEE_CAPACITY_THRESHOLD_LABELS,
  OEE_CAPACITY_THRESHOLD_UNITS,
  type OeeCapacityComparisonRow,
  type OeeCapacityComparisonStatus,
  type OeeCapacityComparisonThresholdKey,
  type OeeCapacityComparisonThresholds,
} from "@/features/production-flow/ui/lib/oee-capacity-comparison"
import type { CellValue } from "@/features/production-flow/ui/lib/dashboard-utils"

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const ROW_HEIGHT = 44
const OVERSCAN = 8

const STATUS_CONFIG: Record<
  OeeCapacityComparisonStatus,
  { label: string; color: string; badgeVariant: "default" | "secondary" | "destructive" | "outline" }
> = {
  ok: { label: "OK", color: "text-green-600", badgeVariant: "default" },
  mismatch: { label: "Selisih", color: "text-amber-600", badgeVariant: "secondary" },
  "missing-master": { label: "Missing Master", color: "text-red-600", badgeVariant: "destructive" },
  "missing-monthly": { label: "Missing Bulanan", color: "text-blue-600", badgeVariant: "outline" },
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface OeeCapacityComparisonTabProps {
  projectId: string
  reportMonthKey: string
}

// ---------------------------------------------------------------------------
// Metric cell rendering
// ---------------------------------------------------------------------------

const US_FMT = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

function MetricCellPair({
  capacityVal,
  masterVal,
  gapVal,
  threshold,
}: {
  capacityVal: number | null
  masterVal: number | null
  gapVal: number | null
  threshold: number
}) {
  const hasMismatch =
    gapVal !== null && Math.abs(gapVal) > threshold
  const isMissing = capacityVal === null || masterVal === null

  const fmtNum = (n: number | null) =>
    n === null ? <span className="text-muted-foreground">—</span> : <span>{US_FMT.format(n)}</span>

  const gapColor =
    hasMismatch ? "text-amber-600 font-semibold" :
    isMissing ? "text-muted-foreground" :
    "text-green-600"

  const gapStr = gapVal !== null
    ? `${gapVal >= 0 ? "+" : ""}${US_FMT.format(gapVal)}`
    : "—"

  return (
    <div className="flex flex-col items-center justify-center gap-0.5 text-xs leading-tight">
      <div className="flex gap-1">
        {fmtNum(capacityVal)}
        <span className="text-muted-foreground">/</span>
        {fmtNum(masterVal)}
      </div>
      <div className={gapColor}>
        {gapStr}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Status badge
// ---------------------------------------------------------------------------

function StatusBadge({ status }: { status: OeeCapacityComparisonStatus }) {
  const cfg = STATUS_CONFIG[status]
  return (
    <Badge variant={cfg.badgeVariant} className="text-xs whitespace-nowrap">
      {cfg.label}
    </Badge>
  )
}

// ---------------------------------------------------------------------------
// Virtual table
// ---------------------------------------------------------------------------

const GRID_COLS = "minmax(70px,0.5fr) minmax(160px,2fr) repeat(6, minmax(80px,1fr)) minmax(110px,0.8fr)"

interface VirtualTableProps {
  rows: OeeCapacityComparisonRow[]
  thresholds: OeeCapacityComparisonThresholds
}

function VirtualTable({ rows, thresholds }: VirtualTableProps) {
  const parentRef = useRef<HTMLDivElement>(null)

  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: OVERSCAN,
  })

  const items = virtualizer.getVirtualItems()

  const colHeaders = [
    { label: "Line", title: "Line / Mesin" },
    { label: "Item", title: "Nama Item" },
    { label: "Speed", title: "Speed (C/M/Δ)" },
    { label: "Sheet/Book", title: "Sheet/Book (C/M/Δ)" },
    { label: "Berat Book", title: "Berat Book (g) (C/M/Δ)" },
    { label: "Gramasi", title: "Gramasi (g) (C/M/Δ)" },
    { label: "Konstanta", title: "Konstanta (C/M/Δ)" },
    { label: "Kapasitas", title: "Kapasitas Terpasang kg/mnt (C/M/Δ)" },
    { label: "Status", title: "Status" },
  ]

  return (
    <div className="rounded-md border overflow-hidden">
      <div className="overflow-x-auto w-full">
        <div className="min-w-[960px]">
          {/* Header */}
          <div
            className="grid bg-muted/50 border-b text-xs font-semibold text-muted-foreground sticky top-0 z-10"
            style={{ gridTemplateColumns: GRID_COLS }}
          >
            {colHeaders.map((col) => (
              <TooltipProvider key={col.label}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className="px-2 py-2 truncate border-r last:border-r-0 cursor-default select-none">
                      {col.label}
                    </div>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">{col.title}</TooltipContent>
                </Tooltip>
              </TooltipProvider>
            ))}
          </div>

          {/* Sub-header: C = Capacity, M = Master */}
          <div
            className="grid bg-muted/30 border-b text-xs text-muted-foreground"
            style={{ gridTemplateColumns: GRID_COLS }}
          >
            <div className="px-2 py-1 border-r" />
            <div className="px-2 py-1 border-r" />
            {["Speed", "Sheet/Book", "Berat Book", "Gramasi", "Konstanta", "Kapasitas"].map((m) => (
              <div key={m} className="px-2 py-1 border-r last:border-r-0 text-center">
                <span className="text-blue-600">C</span>
                <span className="mx-1 text-muted-foreground">/</span>
                <span className="text-orange-600">M</span>
                <span className="mx-1 text-muted-foreground">/</span>
                <span>Δ</span>
              </div>
            ))}
            <div className="px-2 py-1" />
          </div>

          {/* Body */}
          <div
            ref={parentRef}
            className="overflow-auto"
            style={{ height: "55vh" }}
          >
            <div style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
              {items.map((virtualRow) => {
                const row = rows[virtualRow.index]
                const isEven = virtualRow.index % 2 === 0
                return (
                  <div
                    key={virtualRow.key}
                    data-index={virtualRow.index}
                    ref={virtualizer.measureElement}
                    className={`grid border-b last:border-b-0 text-sm absolute top-0 left-0 w-full ${
                      isEven ? "bg-background" : "bg-muted/20"
                    } hover:bg-accent/30 transition-colors`}
                    style={{
                      gridTemplateColumns: GRID_COLS,
                      transform: `translateY(${virtualRow.start}px)`,
                      minHeight: ROW_HEIGHT,
                    }}
                  >
                    {/* Line */}
                    <div className="px-2 py-2 border-r flex items-center font-mono text-xs truncate">
                      {row.lineLabel}
                    </div>
                    {/* Item */}
                    <div className="px-2 py-2 border-r flex items-center text-xs">
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className="truncate cursor-help block w-full">{row.item}</span>
                          </TooltipTrigger>
                          <TooltipContent side="top" className="max-w-xs text-xs">
                            {row.item}
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    </div>
                    {/* Speed */}
                    <div className="px-1 py-1 border-r flex items-center justify-center">
                      <MetricCellPair
                        capacityVal={row.capacitySpeed}
                        masterVal={row.masterSpeed}
                        gapVal={row.gapSpeed}
                        threshold={thresholds.speed}
                      />
                    </div>
                    {/* Sheet */}
                    <div className="px-1 py-1 border-r flex items-center justify-center">
                      <MetricCellPair
                        capacityVal={row.capacitySheet}
                        masterVal={row.masterSheet}
                        gapVal={row.gapSheet}
                        threshold={thresholds.sheet}
                      />
                    </div>
                    {/* Berat Book */}
                    <div className="px-1 py-1 border-r flex items-center justify-center">
                      <MetricCellPair
                        capacityVal={row.capacityBeratBook}
                        masterVal={row.masterBeratBook}
                        gapVal={row.gapBeratBook}
                        threshold={thresholds.beratBook}
                      />
                    </div>
                    {/* Gramasi */}
                    <div className="px-1 py-1 border-r flex items-center justify-center">
                      <MetricCellPair
                        capacityVal={row.capacityGramasi}
                        masterVal={row.masterGramasi}
                        gapVal={row.gapGramasi}
                        threshold={thresholds.gramasi}
                      />
                    </div>
                    {/* Konstanta */}
                    <div className="px-1 py-1 border-r flex items-center justify-center">
                      <MetricCellPair
                        capacityVal={row.capacityKonstanta}
                        masterVal={row.masterKonstanta}
                        gapVal={row.gapKonstanta}
                        threshold={thresholds.konstanta}
                      />
                    </div>
                    {/* Kapasitas */}
                    <div className="px-1 py-1 border-r flex items-center justify-center">
                      <MetricCellPair
                        capacityVal={row.capacityKapasitas}
                        masterVal={row.masterKapasitas}
                        gapVal={row.gapKapasitas}
                        threshold={thresholds.kapasitas}
                      />
                    </div>
                    {/* Status */}
                    <div className="px-2 py-2 flex items-center justify-center">
                      <StatusBadge status={row.status} />
                    </div>
                  </div>
                )
              })}
              {rows.length === 0 && (
                <div className="flex items-center justify-center h-32 text-muted-foreground text-sm">
                  Tidak ada data
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Settings Popover
// ---------------------------------------------------------------------------

interface SettingsPopoverProps {
  thresholds: OeeCapacityComparisonThresholds
  thresholdInputs: Record<OeeCapacityComparisonThresholdKey, string>
  setThresholdInputs: React.Dispatch<React.SetStateAction<Record<OeeCapacityComparisonThresholdKey, string>>>
  onApply: () => void
  onSave: () => void
  onReset: () => void
  isSaving: boolean
  hasPendingChanges: boolean
}

function SettingsPopover({
  thresholdInputs,
  setThresholdInputs,
  onApply,
  onSave,
  onReset,
  isSaving,
  hasPendingChanges,
}: SettingsPopoverProps) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <Settings className="h-4 w-4" />
          <span className="hidden sm:inline">Pengaturan</span>
          {hasPendingChanges && (
            <span className="h-2 w-2 rounded-full bg-amber-500" />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80" align="end">
        <div className="space-y-3">
          <div>
            <p className="font-semibold text-sm">Threshold Selisih</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Nilai selisih yang diperbolehkan per metric.
            </p>
          </div>
          <Separator />
          <div className="grid grid-cols-2 gap-2">
            {OEE_CAPACITY_THRESHOLD_KEYS.map((key) => (
              <div key={key} className="space-y-1">
                <Label className="text-xs">
                  {OEE_CAPACITY_THRESHOLD_LABELS[key]}
                  {OEE_CAPACITY_THRESHOLD_UNITS[key] && (
                    <span className="text-muted-foreground ml-1">({OEE_CAPACITY_THRESHOLD_UNITS[key]})</span>
                  )}
                </Label>
                <Input
                  type="number"
                  min={0}
                  step={key === "konstanta" ? 0.001 : key === "kapasitas" ? 0.1 : 1}
                  value={thresholdInputs[key]}
                  onChange={(e) =>
                    setThresholdInputs((prev) => ({ ...prev, [key]: e.target.value }))
                  }
                  className="h-7 text-xs"
                />
              </div>
            ))}
          </div>
          <Separator />
          <div className="flex flex-wrap gap-2 justify-end">
            <Button variant="ghost" size="sm" onClick={onReset} className="text-xs">
              Reset default
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={onApply}
              disabled={!hasPendingChanges}
              className="text-xs"
            >
              Terapkan
            </Button>
            <Button
              size="sm"
              onClick={onSave}
              disabled={isSaving}
              className="text-xs"
            >
              {isSaving ? (
                <Loader2 className="h-3 w-3 animate-spin mr-1" />
              ) : null}
              Simpan
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function OeeCapacityComparisonTab({
  projectId,
  reportMonthKey,
}: OeeCapacityComparisonTabProps) {
  // ---------------------------------------------------------------------------
  // Subscriptions
  // ---------------------------------------------------------------------------

  const [capacityData, setCapacityData] = useState<OeeCapacitySavedDocument | null>(null)
  const [capacitySnapshotKey, setCapacitySnapshotKey] = useState("")

  const [masterCapacityData, setMasterCapacityData] = useState<OeeMasterCapacitySavedDocument | null>(null)
  const [masterSnapshotKey, setMasterSnapshotKey] = useState("")

  const [lhpItemsDoc, setLhpItemsDoc] = useState<ProductionItemsDocument | null>(null)
  const [lhpSnapshotKey, setLhpSnapshotKey] = useState("")

  const [thresholdConfig, setThresholdConfig] = useState<OeeCapacityComparisonThresholdConfig>({
    thresholds: { ...DEFAULT_OEE_CAPACITY_COMPARISON_THRESHOLDS },
    updatedAt: null,
  })

  const activeMonthSnapshotKey = useMemo(
    () => (reportMonthKey ? `${projectId}:${reportMonthKey}` : ""),
    [projectId, reportMonthKey],
  )

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const key = `${projectId}:${reportMonthKey}`
    return subscribeOeeCapacityByMonth(projectId, reportMonthKey, (data) => {
      setCapacityData(data)
      setCapacitySnapshotKey(key)
    })
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const key = `${projectId}:${reportMonthKey}`
    return subscribeOeeMasterCapacityByMonth(projectId, reportMonthKey, (data) => {
      setMasterCapacityData(data)
      setMasterSnapshotKey(key)
    })
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const key = `${projectId}:${reportMonthKey}`
    return subscribeLhpInputFgItemsByMonth(projectId, reportMonthKey, (data) => {
      setLhpItemsDoc(data)
      setLhpSnapshotKey(key)
    })
  }, [projectId, reportMonthKey])

  useEffect(() => {
    return subscribeOeeCapacityComparisonThresholdConfig(projectId, (config) => {
      setThresholdConfig(config)
    })
  }, [projectId])

  // ---------------------------------------------------------------------------
  // Scoped / loading
  // ---------------------------------------------------------------------------

  const capacityLoading = Boolean(activeMonthSnapshotKey) && capacitySnapshotKey !== activeMonthSnapshotKey
  const masterLoading = Boolean(activeMonthSnapshotKey) && masterSnapshotKey !== activeMonthSnapshotKey
  const lhpLoading = Boolean(activeMonthSnapshotKey) && lhpSnapshotKey !== activeMonthSnapshotKey
  const isLoading = capacityLoading || masterLoading || lhpLoading

  const scopedCapacityData = capacitySnapshotKey === activeMonthSnapshotKey ? capacityData : null
  const scopedMasterData = masterSnapshotKey === activeMonthSnapshotKey ? masterCapacityData : null
  const scopedLhpItemsDoc = lhpSnapshotKey === activeMonthSnapshotKey ? lhpItemsDoc : null

  // ---------------------------------------------------------------------------
  // Threshold state & inputs
  // ---------------------------------------------------------------------------

  const [appliedThresholds, setAppliedThresholds] = useState<OeeCapacityComparisonThresholds>(
    () => ({ ...DEFAULT_OEE_CAPACITY_COMPARISON_THRESHOLDS }),
  )
  const [thresholdInputs, setThresholdInputs] = useState<Record<OeeCapacityComparisonThresholdKey, string>>(
    () => {
      const init = {} as Record<OeeCapacityComparisonThresholdKey, string>
      OEE_CAPACITY_THRESHOLD_KEYS.forEach((k) => {
        init[k] = String(DEFAULT_OEE_CAPACITY_COMPARISON_THRESHOLDS[k])
      })
      return init
    },
  )
  const [isSavingThresholds, setIsSavingThresholds] = useState(false)

  // Sync inputs when firestore config changes
  useEffect(() => {
    const t = thresholdConfig.thresholds
    setThresholdInputs(
      OEE_CAPACITY_THRESHOLD_KEYS.reduce<Record<OeeCapacityComparisonThresholdKey, string>>(
        (acc, k) => { acc[k] = String(t[k]); return acc },
        {} as Record<OeeCapacityComparisonThresholdKey, string>,
      ),
    )
    setAppliedThresholds({ ...t })
  }, [thresholdConfig])

  const parsedInputThresholds = useMemo((): OeeCapacityComparisonThresholds => {
    return OEE_CAPACITY_THRESHOLD_KEYS.reduce<OeeCapacityComparisonThresholds>(
      (acc, k) => {
        const v = parseFloat(thresholdInputs[k])
        acc[k] = Number.isFinite(v) && v >= 0 ? v : DEFAULT_OEE_CAPACITY_COMPARISON_THRESHOLDS[k]
        return acc
      },
      { ...DEFAULT_OEE_CAPACITY_COMPARISON_THRESHOLDS },
    )
  }, [thresholdInputs])

  const hasPendingChanges = useMemo(() => {
    return OEE_CAPACITY_THRESHOLD_KEYS.some((k) => parsedInputThresholds[k] !== appliedThresholds[k])
  }, [parsedInputThresholds, appliedThresholds])

  const handleApplyThresholds = useCallback(() => {
    setAppliedThresholds(parsedInputThresholds)
  }, [parsedInputThresholds])

  const handleSaveThresholds = useCallback(async () => {
    setIsSavingThresholds(true)
    const { error } = await saveOeeCapacityComparisonThresholdConfig(projectId, parsedInputThresholds)
    setIsSavingThresholds(false)
    if (error) {
      toast.error("Gagal menyimpan threshold", { description: error })
    } else {
      setAppliedThresholds(parsedInputThresholds)
      toast.success("Threshold berhasil disimpan")
    }
  }, [parsedInputThresholds, projectId])

  const handleResetThresholds = useCallback(() => {
    const init = OEE_CAPACITY_THRESHOLD_KEYS.reduce<Record<OeeCapacityComparisonThresholdKey, string>>(
      (acc, k) => { acc[k] = String(DEFAULT_OEE_CAPACITY_COMPARISON_THRESHOLDS[k]); return acc },
      {} as Record<OeeCapacityComparisonThresholdKey, string>,
    )
    setThresholdInputs(init)
  }, [])

  // ---------------------------------------------------------------------------
  // Filter state
  // ---------------------------------------------------------------------------

  const [hideOk, setHideOk] = useState(false)
  const [statusFilter, setStatusFilter] = useState<Set<OeeCapacityComparisonStatus>>(new Set())

  // ---------------------------------------------------------------------------
  // Comparison engine
  // ---------------------------------------------------------------------------

  const comparisonResult = useMemo(() => {
    if (!scopedCapacityData?.aoa || !scopedMasterData?.aoa || !scopedLhpItemsDoc) return null
    return buildOeeCapacityComparison({
      capacityAoa: scopedCapacityData.aoa as CellValue[][],
      masterCapacityAoa: scopedMasterData.aoa as CellValue[][],
      lhpItems: scopedLhpItemsDoc.items,
      thresholds: appliedThresholds,
    })
  }, [scopedCapacityData?.aoa, scopedMasterData?.aoa, scopedLhpItemsDoc, appliedThresholds])

  const allRows = useMemo(() => comparisonResult?.rows ?? [], [comparisonResult?.rows])
  const summary = comparisonResult?.summary

  const filteredRows = useMemo(() => {
    return filterOeeCapacityComparisonRows(allRows, {
      hideOk,
      statusFilter: statusFilter.size > 0 ? statusFilter : undefined,
    })
  }, [allRows, hideOk, statusFilter])

  // ---------------------------------------------------------------------------
  // Export
  // ---------------------------------------------------------------------------

  const [isExporting, setIsExporting] = useState(false)

  const handleExportCsv = useCallback(() => {
    if (filteredRows.length === 0) {
      toast.error("Tidak ada data untuk diexport")
      return
    }
    setIsExporting(true)
    try {
      const csvRows = buildOeeCapacityComparisonCsvRows(filteredRows)
      const csv = csvRows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n")
      const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" })
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `OEE_Capacity_Comparison_${reportMonthKey}.csv`
      a.click()
      URL.revokeObjectURL(url)
      toast.success("Export CSV berhasil")
    } catch (err) {
      toast.error("Gagal export CSV", { description: String(err) })
    } finally {
      setIsExporting(false)
    }
  }, [filteredRows, reportMonthKey])

  const handleExportExcel = useCallback(() => {
    if (filteredRows.length === 0) {
      toast.error("Tidak ada data untuk diexport")
      return
    }
    setIsExporting(true)
    try {
      const csvRows = buildOeeCapacityComparisonCsvRows(filteredRows)
      const wb = XLSX.utils.book_new()
      const ws = XLSX.utils.aoa_to_sheet(csvRows)
      XLSX.utils.book_append_sheet(wb, ws, "OEE Capacity Compare")
      XLSX.writeFile(wb, `OEE_Capacity_Comparison_${reportMonthKey}.xlsx`)
      toast.success("Export Excel berhasil")
    } catch (err) {
      toast.error("Gagal export Excel", { description: String(err) })
    } finally {
      setIsExporting(false)
    }
  }, [filteredRows, reportMonthKey])

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  const hasCapacity = Boolean(scopedCapacityData)
  const hasMaster = Boolean(scopedMasterData)
  const hasLhp = Boolean(scopedLhpItemsDoc)
  const hasAllData = hasCapacity && hasMaster && hasLhp

  return (
    <div className="space-y-4">
      {/* Data availability warnings */}
      {!isLoading && !hasAllData && reportMonthKey && (
        <div className="flex flex-wrap gap-2">
          {!hasCapacity && (
            <div className="flex items-center gap-2 text-sm text-amber-600 bg-amber-50 dark:bg-amber-950/20 px-3 py-2 rounded-md border border-amber-200 dark:border-amber-800">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Data OEE Capacity belum tersedia untuk bulan ini</span>
            </div>
          )}
          {!hasMaster && (
            <div className="flex items-center gap-2 text-sm text-amber-600 bg-amber-50 dark:bg-amber-950/20 px-3 py-2 rounded-md border border-amber-200 dark:border-amber-800">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Data OEE Master Capacity belum tersedia untuk bulan ini</span>
            </div>
          )}
          {!hasLhp && (
            <div className="flex items-center gap-2 text-sm text-amber-600 bg-amber-50 dark:bg-amber-950/20 px-3 py-2 rounded-md border border-amber-200 dark:border-amber-800">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Data LHP Input FG belum tersedia untuk bulan ini</span>
            </div>
          )}
        </div>
      )}

      {/* Summary cards */}
      {(isLoading || hasAllData) && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {/* LHP Items */}
          <Card className="p-3">
            <div className="text-xs text-muted-foreground mb-1 truncate">Item LHP</div>
            {isLoading ? (
              <div className="h-7 w-12 bg-muted animate-pulse rounded" />
            ) : (
              <div className="text-2xl font-bold text-foreground">{summary?.lhpFilteredCount ?? 0}</div>
            )}
          </Card>

          {/* OK */}
          <Card className="p-3 border-green-200 dark:border-green-800">
            <div className="flex items-center gap-1.5 mb-1">
              <CheckCircle2 className="h-3 w-3 text-green-600" />
              <span className="text-xs text-muted-foreground">OK</span>
            </div>
            {isLoading ? (
              <div className="h-7 w-12 bg-muted animate-pulse rounded" />
            ) : (
              <div className="text-2xl font-bold text-green-600">{summary?.okCount ?? 0}</div>
            )}
          </Card>

          {/* Selisih */}
          <Card className="p-3 border-amber-200 dark:border-amber-800">
            <div className="flex items-center gap-1.5 mb-1">
              <AlertCircle className="h-3 w-3 text-amber-600" />
              <span className="text-xs text-muted-foreground">Selisih</span>
            </div>
            {isLoading ? (
              <div className="h-7 w-12 bg-muted animate-pulse rounded" />
            ) : (
              <div className="text-2xl font-bold text-amber-600">{summary?.mismatchCount ?? 0}</div>
            )}
          </Card>

          {/* Missing Master */}
          <Card className="p-3 border-red-200 dark:border-red-800">
            <div className="flex items-center gap-1.5 mb-1">
              <XCircle className="h-3 w-3 text-red-600" />
              <span className="text-xs text-muted-foreground truncate">Miss. Master</span>
            </div>
            {isLoading ? (
              <div className="h-7 w-12 bg-muted animate-pulse rounded" />
            ) : (
              <div className="text-2xl font-bold text-red-600">{summary?.missingMasterCount ?? 0}</div>
            )}
          </Card>

          {/* Missing Monthly */}
          <Card className="p-3 border-blue-200 dark:border-blue-800">
            <div className="flex items-center gap-1.5 mb-1">
              <Database className="h-3 w-3 text-blue-600" />
              <span className="text-xs text-muted-foreground truncate">Miss. Bulanan</span>
            </div>
            {isLoading ? (
              <div className="h-7 w-12 bg-muted animate-pulse rounded" />
            ) : (
              <div className="text-2xl font-bold text-blue-600">{summary?.missingMonthlyCount ?? 0}</div>
            )}
          </Card>
        </div>
      )}

      {/* Toolbar */}
      {hasAllData && !isLoading && (
        <div className="flex flex-wrap items-center gap-2">
          {/* Status filter */}
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="gap-2">
                <span className="text-xs">Filter Status</span>
                {statusFilter.size > 0 && (
                  <Badge variant="secondary" className="text-xs h-4 px-1">{statusFilter.size}</Badge>
                )}
                <ChevronDown className="h-3 w-3" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-48" align="start">
              <div className="space-y-2">
                {(Object.keys(STATUS_CONFIG) as OeeCapacityComparisonStatus[]).map((status) => (
                  <label key={status} className="flex items-center gap-2 cursor-pointer text-sm">
                    <input
                      type="checkbox"
                      checked={statusFilter.has(status)}
                      onChange={(e) => {
                        setStatusFilter((prev) => {
                          const next = new Set(prev)
                          if (e.target.checked) next.add(status)
                          else next.delete(status)
                          return next
                        })
                      }}
                      className="accent-primary"
                    />
                    <StatusBadge status={status} />
                  </label>
                ))}
                {statusFilter.size > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full text-xs mt-1"
                    onClick={() => setStatusFilter(new Set())}
                  >
                    Reset filter
                  </Button>
                )}
              </div>
            </PopoverContent>
          </Popover>

          {/* Hide OK toggle */}
          <Button
            variant={hideOk ? "secondary" : "outline"}
            size="sm"
            className="text-xs gap-2"
            onClick={() => setHideOk((v) => !v)}
          >
            {hideOk ? <CheckCircle2 className="h-3 w-3 text-green-600" /> : null}
            {hideOk ? "Tampilkan OK" : "Sembunyikan OK"}
          </Button>

          <div className="ml-auto flex gap-2">
            {/* Export */}
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="gap-2" disabled={isExporting}>
                  {isExporting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                  <span className="hidden sm:inline">Export</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-36 p-2" align="end">
                <div className="space-y-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full justify-start text-xs"
                    onClick={handleExportCsv}
                  >
                    Export CSV
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full justify-start text-xs"
                    onClick={handleExportExcel}
                  >
                    Export Excel
                  </Button>
                </div>
              </PopoverContent>
            </Popover>

            {/* Settings */}
            <SettingsPopover
              thresholds={appliedThresholds}
              thresholdInputs={thresholdInputs}
              setThresholdInputs={setThresholdInputs}
              onApply={handleApplyThresholds}
              onSave={handleSaveThresholds}
              onReset={handleResetThresholds}
              isSaving={isSavingThresholds}
              hasPendingChanges={hasPendingChanges}
            />
          </div>
        </div>
      )}

      {/* Legend */}
      {hasAllData && !isLoading && (
        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <span className="text-blue-600 font-semibold">C</span> = OEE Capacity (bulanan)
          </span>
          <span className="flex items-center gap-1">
            <span className="text-orange-600 font-semibold">M</span> = OEE Master Capacity
          </span>
          <span className="flex items-center gap-1">
            <span className="font-semibold">Δ</span> = Selisih (C − M)
          </span>
          <span>Total: {filteredRows.length} dari {allRows.length} item</span>
        </div>
      )}

      {/* Loading state */}
      {isLoading && (
        <div className="flex items-center justify-center h-32 gap-3 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span className="text-sm">Memuat data...</span>
        </div>
      )}

      {/* Virtual Table */}
      {hasAllData && !isLoading && (
        <ScrollArea className="w-full">
          <VirtualTable rows={filteredRows} thresholds={appliedThresholds} />
        </ScrollArea>
      )}

      {/* Empty state */}
      {!isLoading && !reportMonthKey && (
        <div className="flex items-center justify-center h-32 text-muted-foreground text-sm">
          Pilih bulan untuk melihat data
        </div>
      )}
    </div>
  )
}
