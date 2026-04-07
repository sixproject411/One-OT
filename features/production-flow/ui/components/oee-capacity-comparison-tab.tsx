"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useVirtualizer } from "@tanstack/react-virtual"
import {
  AlertCircle,
  FileSpreadsheet,
  Loader2,
  Settings,
} from "lucide-react"
import { toast } from "sonner"
import * as XLSX from "xlsx-js-style"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"

import { cn } from "@/lib/utils"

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

const ROW_HEIGHT = 60
const OVERSCAN = 8

const STATUS_CONFIG: Record<
  OeeCapacityComparisonStatus,
  { label: string; color: string; badgeVariant: "default" | "secondary" | "destructive" | "outline" }
> = {
  ok: { label: "OK", color: "text-green-600", badgeVariant: "default" },
  mismatch: { label: "Selisih", color: "text-amber-600", badgeVariant: "secondary" },
  "missing-master": { label: "Missing Master", color: "text-red-600", badgeVariant: "destructive" },
  "missing-capacity": { label: "Missing Capacity", color: "text-orange-600", badgeVariant: "outline" },
  "missing-both": { label: "Missing Both", color: "text-gray-600", badgeVariant: "outline" },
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

function StatusBadge({ status, onClick }: { status: OeeCapacityComparisonStatus; onClick?: () => void }) {
  const cfg = STATUS_CONFIG[status]
  return (
    <Badge
      variant={cfg.badgeVariant}
      className={cn(
        "text-xs whitespace-nowrap",
        onClick && "cursor-pointer hover:opacity-80 transition-opacity",
      )}
      onClick={onClick}
    >
      {cfg.label}
    </Badge>
  )
}

// ---------------------------------------------------------------------------
// Virtual table
// ---------------------------------------------------------------------------

const GRID_COLS = "50px 100px 120px 350px repeat(6, 140px) 140px"

interface VirtualTableProps {
  rows: OeeCapacityComparisonRow[]
  thresholds: OeeCapacityComparisonThresholds
}

function VirtualTable({ rows, thresholds }: VirtualTableProps) {
  const headerScrollRef = useRef<HTMLDivElement>(null)
  const bodyScrollRef = useRef<HTMLDivElement>(null)
  const [selectedRow, setSelectedRow] = useState<OeeCapacityComparisonRow | null>(null)

  const handleBodyScroll = useCallback(() => {
    const el = bodyScrollRef.current
    if (!el) return
    if (headerScrollRef.current) headerScrollRef.current.scrollLeft = el.scrollLeft
  }, [])

  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => bodyScrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: OVERSCAN,
  })

  const items = virtualizer.getVirtualItems()

  const colHeaders = [
    { label: "No", title: "Nomor" },
    { label: "Line", title: "Line / Mesin" },
    { label: "Item No", title: "Kode Item" },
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
      {/* Header */}
      <div
        ref={headerScrollRef}
        className="grid bg-muted/50 border-b text-xs font-semibold text-muted-foreground overflow-hidden"
        style={{ gridTemplateColumns: GRID_COLS }}
      >
        {colHeaders.map((col) => (
          <div
            key={col.label}
            className="px-2 py-2 border-r last:border-r-0 flex items-center justify-center text-center cursor-default select-none"
          >
            {col.label}
          </div>
        ))}
      </div>

      {/* Body */}
      <div
        ref={bodyScrollRef}
        className="overflow-auto"
        style={{ height: "55vh" }}
        onScroll={handleBodyScroll}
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
                className={`grid border-b last:border-b-0 text-sm absolute top-0 left-0 ${
                  isEven ? "bg-background" : "bg-muted/20"
                } hover:bg-accent/30 transition-colors`}
                style={{
                  gridTemplateColumns: GRID_COLS,
                  transform: `translateY(${virtualRow.start}px)`,
                  minHeight: ROW_HEIGHT,
                }}
              >
                {/* No */}
                <div className="px-2 py-2 border-r flex items-center justify-center text-xs text-muted-foreground font-mono">
                  {virtualRow.index + 1}
                </div>
                {/* Line */}
                <div className="px-2 py-2 border-r flex items-center justify-center font-mono text-xs whitespace-nowrap text-center">
                  {row.lineLabel}
                </div>
                {/* Item No */}
                <div className="px-2 py-2 border-r flex items-center justify-center font-mono text-xs whitespace-nowrap text-center">
                  {row.itemNo || "—"}
                </div>
                {/* Item */}
                <div className="px-2 py-1 border-r flex items-center text-xs leading-relaxed">
                  <span className="line-clamp-2">{row.item}</span>
                </div>
                {/* Speed */}
                <div className="px-1 py-1 border-r flex items-center justify-center whitespace-nowrap">
                  <MetricCellPair
                    capacityVal={row.capacitySpeed}
                    masterVal={row.masterSpeed}
                    gapVal={row.gapSpeed}
                    threshold={thresholds.speed}
                  />
                </div>
                {/* Sheet */}
                <div className="px-1 py-1 border-r flex items-center justify-center whitespace-nowrap">
                  <MetricCellPair
                    capacityVal={row.capacitySheet}
                    masterVal={row.masterSheet}
                    gapVal={row.gapSheet}
                    threshold={thresholds.sheet}
                  />
                </div>
                {/* Berat Book */}
                <div className="px-1 py-1 border-r flex items-center justify-center whitespace-nowrap">
                  <MetricCellPair
                    capacityVal={row.capacityBeratBook}
                    masterVal={row.masterBeratBook}
                    gapVal={row.gapBeratBook}
                    threshold={thresholds.beratBook}
                  />
                </div>
                {/* Gramasi */}
                <div className="px-1 py-1 border-r flex items-center justify-center whitespace-nowrap">
                  <MetricCellPair
                    capacityVal={row.capacityGramasi}
                    masterVal={row.masterGramasi}
                    gapVal={row.gapGramasi}
                    threshold={thresholds.gramasi}
                  />
                </div>
                {/* Konstanta */}
                <div className="px-1 py-1 border-r flex items-center justify-center whitespace-nowrap">
                  <MetricCellPair
                    capacityVal={row.capacityKonstanta}
                    masterVal={row.masterKonstanta}
                    gapVal={row.gapKonstanta}
                    threshold={thresholds.konstanta}
                  />
                </div>
                {/* Kapasitas */}
                <div className="px-1 py-1 border-r flex items-center justify-center whitespace-nowrap">
                  <MetricCellPair
                    capacityVal={row.capacityKapasitas}
                    masterVal={row.masterKapasitas}
                    gapVal={row.gapKapasitas}
                    threshold={thresholds.kapasitas}
                  />
                </div>
                {/* Status */}
                <div className="px-2 py-2 flex items-center justify-center whitespace-nowrap">
                  <StatusBadge
                    status={row.status}
                    onClick={() => setSelectedRow(row)}
                  />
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

      {/* Detail Dialog */}
      <Dialog open={Boolean(selectedRow)} onOpenChange={(open) => !open && setSelectedRow(null)}>
        <DialogContent className="max-w-lg sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Detail Perbandingan</DialogTitle>
            <DialogDescription>
              {selectedRow ? `${selectedRow.lineLabel} — ${selectedRow.itemNo || "—"}` : ""}
            </DialogDescription>
          </DialogHeader>

          {selectedRow && (
            <div className="space-y-4">
              {/* Item Name */}
              <div className="text-sm font-medium leading-relaxed">
                {selectedRow.item}
              </div>

              <Separator />

              {/* Metric Detail Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-2 pr-2 font-semibold text-muted-foreground">Metric</th>
                      <th className="text-right py-2 px-2 text-muted-foreground">
                        <span className="text-blue-600">Capacity</span>
                      </th>
                      <th className="text-right py-2 px-2 text-muted-foreground">
                        <span className="text-orange-600">Master</span>
                      </th>
                      <th className="text-right py-2 pl-2 text-muted-foreground">Selisih</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedRow.metricDetails.length > 0 ? (
                      selectedRow.metricDetails.map((m) => (
                        <tr key={m.key} className="border-b last:border-b-0">
                          <td className="py-1.5 pr-2 font-medium">{m.label}</td>
                          <td className="py-1.5 px-2 text-right font-mono tabular-nums">
                            {m.capacityValue !== null ? String(m.capacityValue) : "—"}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono tabular-nums">
                            {m.masterValue !== null ? String(m.masterValue) : "—"}
                          </td>
                          <td
                            className={cn(
                              "py-1.5 pl-2 text-right font-mono tabular-nums",
                              m.outcome === "match" ? "text-green-600" :
                              m.outcome === "mismatch" ? "text-amber-600 font-semibold" :
                              "text-muted-foreground",
                            )}
                          >
                            {m.gapValue !== null ? String(m.gapValue) : "—"}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={4} className="py-4 text-center text-muted-foreground">
                          Tidak ada data untuk dibandingkan
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <Separator />

              {/* Status */}
              <div className="flex items-center gap-2">
                <StatusBadge status={selectedRow.status} />
                {selectedRow.notes.length > 0 && (
                  <span className="text-xs text-muted-foreground">{selectedRow.notes[0]}</span>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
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
        <div className="grid grid-cols-3 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {/* Total */}
          <div className="rounded-md border p-2">
            <p className="text-[11px] text-muted-foreground">Total</p>
            {isLoading ? (
              <div className="h-5 w-8 bg-muted animate-pulse rounded mt-1" />
            ) : (
              <p className="text-sm font-semibold">{summary?.totalCount ?? 0}</p>
            )}
          </div>

          {/* OK */}
          <div className="rounded-md border border-green-200 dark:border-green-800 p-2">
            <p className="text-[11px] text-muted-foreground">OK</p>
            {isLoading ? (
              <div className="h-5 w-8 bg-muted animate-pulse rounded mt-1" />
            ) : (
              <p className="text-sm font-semibold text-green-600">{summary?.okCount ?? 0}</p>
            )}
          </div>

          {/* Selisih */}
          <div className="rounded-md border border-amber-200 dark:border-amber-800 p-2">
            <p className="text-[11px] text-muted-foreground">Selisih</p>
            {isLoading ? (
              <div className="h-5 w-8 bg-muted animate-pulse rounded mt-1" />
            ) : (
              <p className="text-sm font-semibold text-amber-600">{summary?.mismatchCount ?? 0}</p>
            )}
          </div>

          {/* Missing Master */}
          <div className="rounded-md border border-red-200 dark:border-red-800 p-2">
            <p className="text-[11px] text-muted-foreground truncate">Miss. Master</p>
            {isLoading ? (
              <div className="h-5 w-8 bg-muted animate-pulse rounded mt-1" />
            ) : (
              <p className="text-sm font-semibold text-red-600">{summary?.missingMasterCount ?? 0}</p>
            )}
          </div>

          {/* Missing Capacity */}
          <div className="rounded-md border border-orange-200 dark:border-orange-800 p-2">
            <p className="text-[11px] text-muted-foreground truncate">Miss. Capacity</p>
            {isLoading ? (
              <div className="h-5 w-8 bg-muted animate-pulse rounded mt-1" />
            ) : (
              <p className="text-sm font-semibold text-orange-600">{summary?.missingMonthlyCount ?? 0}</p>
            )}
          </div>

          {/* Missing Both */}
          <div className="rounded-md border border-gray-200 dark:border-gray-800 p-2">
            <p className="text-[11px] text-muted-foreground truncate">Miss. Both</p>
            {isLoading ? (
              <div className="h-5 w-8 bg-muted animate-pulse rounded mt-1" />
            ) : (
              <p className="text-sm font-semibold text-gray-600">{summary?.missingBothCount ?? 0}</p>
            )}
          </div>
        </div>
      )}

      {/* Toolbar */}
      {hasAllData && !isLoading && (
        <div className="flex flex-wrap items-center gap-2">
          {/* Status filter */}
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="h-8 text-xs font-normal">
                Filter Status
                {statusFilter.size > 0 && (
                  <Badge variant="secondary" className="ml-1 h-4 px-1 text-[10px]">{statusFilter.size}</Badge>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[min(92vw,320px)] p-0">
              <div className="p-3">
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
                </div>
                {statusFilter.size > 0 && (
                  <>
                    <Separator className="my-2" />
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full text-xs"
                      onClick={() => setStatusFilter(new Set())}
                    >
                      Reset filter
                    </Button>
                  </>
                )}
              </div>
            </PopoverContent>
          </Popover>

          {/* Hide OK */}
          <div className="flex items-center gap-2">
            <Switch id="hide-ok-capacity" checked={hideOk} onCheckedChange={setHideOk} />
            <Label htmlFor="hide-ok-capacity" className="cursor-pointer text-xs leading-tight whitespace-nowrap">
              Sembunyikan OK
            </Label>
          </div>

          {/* Export CSV */}
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            disabled={filteredRows.length === 0 || isExporting}
            className="h-8 w-full justify-center gap-1.5 sm:w-auto"
          >
            {isExporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
            <span className="text-xs">Export CSV</span>
          </Button>

          {/* Export Excel */}
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            disabled={filteredRows.length === 0 || isExporting}
            className="h-8 w-full justify-center gap-1.5 sm:w-auto"
          >
            {isExporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
            <span className="text-xs">Export Excel</span>
          </Button>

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
        <VirtualTable rows={filteredRows} thresholds={appliedThresholds} />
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
