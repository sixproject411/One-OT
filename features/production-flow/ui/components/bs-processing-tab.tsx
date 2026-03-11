"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import * as XLSX from "xlsx-js-style"
import { Database, FileSpreadsheet, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { useAuth } from "@/lib/firebase/auth-context"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import {
  saveBpBsEstimations,
  subscribeBpBsEstimations,
  type BpBsEstimationDocument,
} from "@/features/production-flow/data/bp-bs-estimation-firestore"
import {
  subscribeBpRekapBsByMonth,
  type BpRekapBsSavedDocument,
} from "@/features/production-flow/data/bp-rekap-bs-firestore"
import {
  subscribeEepeManualMonthlyByMonth,
  type EepeManualSavedDocument,
} from "@/features/production-flow/data/eepe-manual-monthly-firestore"
import {
  saveEepeManualEstimations,
  subscribeEepeManualEstimations,
  type EepeManualEstimationDocument,
} from "@/features/production-flow/data/eepe-manual-estimation-firestore"
import { type SanitizedSheetPreview } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { VirtualizedGrid } from "@/features/production-flow/ui/components/virtualized-grid"
import {
  buildExportBaseFilename,
  buildSanitizedCsv,
  computeAutoFitColumnWidths,
  downloadTextFile,
  sanitizeSheetNameForExcel,
  type CellValue,
  type Density,
  type HeaderMode,
  type PreviewTableModel,
} from "@/features/production-flow/ui/lib/dashboard-utils"
import {
  filterBpRows,
  injectBpAggregateRows,
  injectBpEstimasiColumn,
  parsePercentValue,
  type BpBsThresholds,
  type BpDisplayMode,
  type BpSectionMode,
} from "@/features/production-flow/ui/lib/bp-bs-processing"
import {
  filterEepeManualRows,
  getDefaultEepeManualLineTotals,
  getDefaultEepeManualMetricsByLine,
  getEepeManualEstimationMetricOrder,
  getEepeManualLineOrder,
  injectEepeManualAllLinesTotalRows,
  injectEepeManualEstimasiColumn,
  injectEepeManualPercentRows,
  resolveEepeManualSchema,
  type EepeManualLineTotals,
  type EepeManualMetricsByLine,
  type EepeManualEstimationMode,
  type EepeManualProcessingDisplayMode,
  type EepeManualRasaMode,
} from "@/features/production-flow/ui/lib/eepe-manual-bs-processing"

interface BsProcessingTabProps {
  projectId: string
  reportMonthKey: string
}

type BsDataSource = "bp" | "eepe-manual"

type BsRowTint = "none" | "header-light" | "header-medium" | "total" | "subtotal"
type BsCellTint = "none" | "period" | "ytd" | "grand" | "pct-bad" | "pct-good"

function getBsRowTint(rowIndex: number, row: CellValue[]): BsRowTint {
  if (rowIndex <= 1) return "header-light"
  if (rowIndex === 2) return "header-medium"

  const lineLabel = String(row[0] ?? "").trim()
  const itemLabel = String(row[3] ?? "").trim()
  const isBlueTotalItem =
    itemLabel === "Total Pakai" ||
    itemLabel === "Total BS" ||
    itemLabel === "Total % BS (Overall)" ||
    itemLabel === "Persentase BS Total Allu" ||
    itemLabel === "Persentase BS Total Non-Allu"

  if (lineLabel === "TOTAL") return "total"
  if (isBlueTotalItem) return "subtotal"
  return "none"
}

function getBsCellTint(filteredAoa: CellValue[][], rowIndex: number, colIndex: number, _grandColIndex: number): BsCellTint {
  const row = filteredAoa[rowIndex]
  if (!row) return "none"
  if (colIndex < 5) return "none"

  if (rowIndex <= 2) {
    const headerVal = String(filteredAoa[0]?.[colIndex] ?? "").trim()
    if (/^P[1-5]$/.test(headerVal)) return "period"
    if (headerVal.startsWith("YTD")) return "ytd"
    if (headerVal === "GRAND") return "grand"
    return "none"
  }

  if (String(row[1] ?? "").trim() !== "%") return "none"

  const estimasiValue = parsePercentValue(row[4] ?? null)
  if (estimasiValue === null) return "none"
  const actualPercent = parsePercentValue(row[colIndex] ?? null)
  if (actualPercent === null) return "none"
  return actualPercent >= estimasiValue ? "pct-bad" : "pct-good"
}

function getBsRowTintClass(tint: BsRowTint): string {
  switch (tint) {
    case "header-light":
      return "bg-primary/5"
    case "header-medium":
      return "bg-primary/10 font-medium"
    case "total":
      return "bg-blue-200 dark:bg-blue-900/60 font-semibold"
    case "subtotal":
      return "bg-blue-100 dark:bg-blue-900/40 font-medium"
    default:
      return ""
  }
}

function getBsCellTintClass(tint: BsCellTint): string {
  switch (tint) {
    case "period":
      return "bg-blue-50/70 dark:bg-blue-950/20"
    case "ytd":
      return "bg-green-50/70 dark:bg-green-950/20"
    case "grand":
      return "bg-amber-50/70 dark:bg-amber-950/20"
    case "pct-bad":
      return "bg-red-100/70 text-red-700 dark:bg-red-950/30 dark:text-red-400"
    case "pct-good":
      return "bg-green-100/70 text-green-700 dark:bg-green-950/30 dark:text-green-400"
    default:
      return ""
  }
}

export function BsProcessingTab({ projectId, reportMonthKey }: BsProcessingTabProps) {
  const [bpData, setBpData] = useState<BpRekapBsSavedDocument | null>(null)
  const [bpSnapshotKey, setBpSnapshotKey] = useState("")
  const [eepeManualData, setEepeManualData] = useState<EepeManualSavedDocument | null>(null)
  const [eepeManualSnapshotKey, setEepeManualSnapshotKey] = useState("")

  const activeMonthSnapshotKey = reportMonthKey ? `${projectId}:${reportMonthKey}` : ""

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeBpRekapBsByMonth(
      projectId,
      reportMonthKey,
      (data) => {
        setBpData(data)
        setBpSnapshotKey(snapshotKey)
      },
      () => {
        setBpData(null)
        setBpSnapshotKey(snapshotKey)
      },
    )

    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeEepeManualMonthlyByMonth(
      projectId,
      reportMonthKey,
      (data) => {
        setEepeManualData(data)
        setEepeManualSnapshotKey(snapshotKey)
      },
      () => {
        setEepeManualData(null)
        setEepeManualSnapshotKey(snapshotKey)
      },
    )

    return unsub
  }, [projectId, reportMonthKey])

  const scopedBpData = bpSnapshotKey === activeMonthSnapshotKey ? bpData : null
  const scopedEepeManualData = eepeManualSnapshotKey === activeMonthSnapshotKey ? eepeManualData : null

  const bpLoading = Boolean(activeMonthSnapshotKey) && bpSnapshotKey !== activeMonthSnapshotKey
  const eepeManualLoading = Boolean(activeMonthSnapshotKey) && eepeManualSnapshotKey !== activeMonthSnapshotKey

  return (
    <div className="space-y-6">
      <BsProcessingPanel source="bp" data={scopedBpData} loading={bpLoading} projectId={projectId} />
      <BsProcessingPanel source="eepe-manual" data={scopedEepeManualData} loading={eepeManualLoading} projectId={projectId} />
    </div>
  )
}

interface BsProcessingPanelProps {
  source: BsDataSource
  data: BpRekapBsSavedDocument | EepeManualSavedDocument | null
  loading: boolean
  projectId: string
}

function BsProcessingPanel({ source, data, loading, projectId }: BsProcessingPanelProps) {
  const { user, userProfile } = useAuth()
  const [density, setDensity] = useState<Density>("compact")
  const [headerMode, setHeaderMode] = useState<HeaderMode>("excel")
  const [jumpRowInput, setJumpRowInput] = useState("")
  const [jumpColInput, setJumpColInput] = useState("")
  const [columnWidths, setColumnWidths] = useState<number[]>([])
  const [isAutoFitting, setIsAutoFitting] = useState(false)
  const [isExportingCsv, setIsExportingCsv] = useState(false)
  const [isExportingExcel, setIsExportingExcel] = useState(false)

  const [hideEmptyRows, setHideEmptyRows] = useState(false)
  const [bpDisplayMode, setBpDisplayMode] = useState<BpDisplayMode>("all")
  const [sectionModeLine, setSectionModeLine] = useState<BpSectionMode>("all")
  const [sectionModeTotal, setSectionModeTotal] = useState<BpSectionMode>("all")
  const [bpEstimationDoc, setBpEstimationDoc] = useState<BpBsEstimationDocument | null>(null)
  const [bpEstimationLoading, setBpEstimationLoading] = useState(false)
  const [bpAlluInput, setBpAlluInput] = useState("3.00")
  const [bpNonAlluInput, setBpNonAlluInput] = useState("0.50")
  const [isSavingBpEstimation, setIsSavingBpEstimation] = useState(false)
  const [eepeDisplayMode, setEepeDisplayMode] = useState<EepeManualProcessingDisplayMode>("all")
  const [eepeRasaMode, setEepeRasaMode] = useState<EepeManualRasaMode>("detail")
  const [eepeEstimationMode, setEepeEstimationMode] = useState<EepeManualEstimationMode>("total")
  const [eepeEstimationsDoc, setEepeEstimationsDoc] = useState<EepeManualEstimationDocument | null>(null)
  const [eepeEstimationsLoading, setEepeEstimationsLoading] = useState(false)
  const [lineEstimationInputs, setLineEstimationInputs] = useState<Record<string, string>>({})
  const [lineMetricEstimationInputs, setLineMetricEstimationInputs] = useState<
    Record<string, Record<string, string>>
  >({})
  const [isSavingEstimations, setIsSavingEstimations] = useState(false)

  const manualLineOrder = useMemo(() => getEepeManualLineOrder(), [])
  const manualMetricOrder = useMemo(() => getEepeManualEstimationMetricOrder(), [])
  const defaultLineTotals = useMemo(() => getDefaultEepeManualLineTotals(), [])
  const defaultMetricsByLine = useMemo(() => getDefaultEepeManualMetricsByLine(), [])
  const manualMonthKey = source === "eepe-manual" ? data?.metadata.monthKey ?? null : null

  useEffect(() => {
    if (source !== "eepe-manual" || !manualMonthKey) {
      setEepeEstimationsDoc(null)
      setEepeEstimationsLoading(false)
      return
    }

    setEepeEstimationsLoading(true)
    const unsub = subscribeEepeManualEstimations(
      projectId,
      manualMonthKey,
      (doc) => {
        setEepeEstimationsDoc(doc)
        setEepeEstimationsLoading(false)
      },
      () => {
        setEepeEstimationsDoc(null)
        setEepeEstimationsLoading(false)
      },
    )

    return unsub
  }, [manualMonthKey, projectId, source])

  const effectiveLineTotals = useMemo<EepeManualLineTotals>(() => {
    const merged: EepeManualLineTotals = { ...defaultLineTotals }
    if (eepeEstimationsDoc?.totalsByLine) {
      Object.entries(eepeEstimationsDoc.totalsByLine).forEach(([line, value]) => {
        if (typeof value === "number" && Number.isFinite(value)) {
          merged[line] = value
        }
      })
    }
    return merged
  }, [defaultLineTotals, eepeEstimationsDoc])

  const effectiveMetricsByLine = useMemo<EepeManualMetricsByLine>(() => {
    const merged: EepeManualMetricsByLine = {}
    if (eepeEstimationsDoc?.metricsByLine) {
      Object.entries(eepeEstimationsDoc.metricsByLine).forEach(([line, metrics]) => {
        merged[line] = { ...(metrics ?? {}) }
      })
    }
    return merged
  }, [eepeEstimationsDoc])

  useEffect(() => {
    if (source !== "eepe-manual") return
    setEepeEstimationMode(eepeEstimationsDoc?.mode ?? "total")
  }, [eepeEstimationsDoc?.mode, source])

  useEffect(() => {
    if (source !== "eepe-manual") {
      return
    }

    const nextInputs: Record<string, string> = {}
    manualLineOrder.forEach((lineLabel) => {
      const value = effectiveLineTotals[lineLabel]
      nextInputs[lineLabel] = typeof value === "number" && Number.isFinite(value) ? value.toFixed(2) : ""
    })
    const totalValue = effectiveLineTotals.TOTAL
    nextInputs.TOTAL = typeof totalValue === "number" && Number.isFinite(totalValue) ? totalValue.toFixed(2) : ""
    setLineEstimationInputs(nextInputs)
  }, [effectiveLineTotals, manualLineOrder, source])

  useEffect(() => {
    if (source !== "eepe-manual") {
      return
    }

    const nextMetricInputs: Record<string, Record<string, string>> = {}
    manualLineOrder.forEach((lineLabel) => {
      const row: Record<string, string> = {}
      manualMetricOrder.forEach((metric) => {
        const value = effectiveMetricsByLine[lineLabel]?.[metric]
        row[metric] = typeof value === "number" && Number.isFinite(value) ? value.toFixed(2) : ""
      })
      nextMetricInputs[lineLabel] = row
    })
    setLineMetricEstimationInputs(nextMetricInputs)
  }, [effectiveMetricsByLine, manualLineOrder, manualMetricOrder, source])

  const bpMonthKey = source === "bp" ? data?.metadata.monthKey ?? null : null

  useEffect(() => {
    if (source !== "bp" || !bpMonthKey) {
      setBpEstimationDoc(null)
      setBpEstimationLoading(false)
      return
    }

    setBpEstimationLoading(true)
    const unsub = subscribeBpBsEstimations(
      projectId,
      bpMonthKey,
      (doc) => {
        setBpEstimationDoc(doc)
        setBpEstimationLoading(false)
      },
      () => {
        setBpEstimationDoc(null)
        setBpEstimationLoading(false)
      },
    )

    return unsub
  }, [bpMonthKey, projectId, source])

  const effectiveBpThresholds = useMemo<BpBsThresholds>(
    () => ({
      allu:
        typeof bpEstimationDoc?.alluThresholdPct === "number" && Number.isFinite(bpEstimationDoc.alluThresholdPct)
          ? bpEstimationDoc.alluThresholdPct
          : 3,
      nonAllu:
        typeof bpEstimationDoc?.nonAlluThresholdPct === "number" &&
        Number.isFinite(bpEstimationDoc.nonAlluThresholdPct)
          ? bpEstimationDoc.nonAlluThresholdPct
          : 0.5,
    }),
    [bpEstimationDoc?.alluThresholdPct, bpEstimationDoc?.nonAlluThresholdPct],
  )

  useEffect(() => {
    if (source !== "bp") return
    setBpAlluInput(effectiveBpThresholds.allu.toFixed(2))
    setBpNonAlluInput(effectiveBpThresholds.nonAllu.toFixed(2))
  }, [effectiveBpThresholds.allu, effectiveBpThresholds.nonAllu, source])

  const sourceAoa = useMemo<CellValue[][]>(() => {
    if (!data?.aoa) return []
    return data.aoa as CellValue[][]
  }, [data])

  const previewBpThresholds = useMemo<BpBsThresholds>(() => {
    const parseWithFallback = (raw: string, fallback: number) => {
      const normalized = raw.trim()
      if (!normalized) return fallback
      const parsed = Number.parseFloat(normalized.replace(/,/g, "."))
      if (!Number.isFinite(parsed) || parsed < 0) return fallback
      return parsed
    }

    return {
      allu: parseWithFallback(bpAlluInput, effectiveBpThresholds.allu),
      nonAllu: parseWithFallback(bpNonAlluInput, effectiveBpThresholds.nonAllu),
    }
  }, [bpAlluInput, bpNonAlluInput, effectiveBpThresholds.allu, effectiveBpThresholds.nonAllu])

  const aoaWithEstimasi = useMemo(
    () => (source === "bp" ? injectBpEstimasiColumn(sourceAoa, previewBpThresholds) : sourceAoa),
    [previewBpThresholds, source, sourceAoa],
  )
  const aoaWithAggregates = useMemo(
    () =>
      source === "bp"
        ? injectBpAggregateRows(aoaWithEstimasi, previewBpThresholds)
        : aoaWithEstimasi,
    [aoaWithEstimasi, previewBpThresholds, source],
  )
  const aoaWithEepePercent = useMemo(
    () => (source === "eepe-manual" ? injectEepeManualPercentRows(sourceAoa) : sourceAoa),
    [source, sourceAoa],
  )
  const aoaWithEepeTotalGroup = useMemo(
    () => (source === "eepe-manual" ? injectEepeManualAllLinesTotalRows(aoaWithEepePercent) : aoaWithEepePercent),
    [aoaWithEepePercent, source],
  )

  const previewLineTotals = useMemo<EepeManualLineTotals>(() => {
    const nextTotals: EepeManualLineTotals = { ...effectiveLineTotals }
    if (source !== "eepe-manual") return nextTotals

    manualLineOrder.forEach((lineLabel) => {
      const fallback = nextTotals[lineLabel] ?? defaultLineTotals[lineLabel] ?? 0
      nextTotals[lineLabel] = parseLineTotalInput(lineEstimationInputs[lineLabel] ?? "", fallback)
    })

    const totalFallback =
      typeof nextTotals.TOTAL === "number" && Number.isFinite(nextTotals.TOTAL) ? nextTotals.TOTAL : 0
    nextTotals.TOTAL = parseLineTotalInput(lineEstimationInputs.TOTAL ?? "", totalFallback)

    return nextTotals
  }, [defaultLineTotals, effectiveLineTotals, lineEstimationInputs, manualLineOrder, source])

  const previewMetricsByLine = useMemo<EepeManualMetricsByLine>(() => {
    if (source !== "eepe-manual") return {}

    const next: EepeManualMetricsByLine = {}
    manualLineOrder.forEach((lineLabel) => {
      const row = lineMetricEstimationInputs[lineLabel] ?? {}
      const parsed: Record<string, number> = {}
      manualMetricOrder.forEach((metric) => {
        const parsedValue = parseMetricInput(row[metric] ?? "")
        if (parsedValue !== null) {
          parsed[metric] = parsedValue
        }
      })
      next[lineLabel] = parsed
    })

    return next
  }, [lineMetricEstimationInputs, manualLineOrder, manualMetricOrder, source])

  const eepeEstimasiResult = useMemo(
    () =>
      source === "eepe-manual"
        ? injectEepeManualEstimasiColumn(aoaWithEepeTotalGroup, previewLineTotals, eepeEstimationMode, previewMetricsByLine)
        : { aoa: aoaWithEepeTotalGroup, missingBaselineLines: [] },
    [aoaWithEepeTotalGroup, eepeEstimationMode, previewLineTotals, previewMetricsByLine, source],
  )
  const aoaWithEepeEstimasi = eepeEstimasiResult.aoa
  const missingBaselineLines = eepeEstimasiResult.missingBaselineLines

  const filteredAoa = useMemo(() => {
    if (source === "bp") {
      if (aoaWithAggregates.length === 0) return []
      return filterBpRows(aoaWithAggregates, 3, 5, hideEmptyRows, bpDisplayMode, sectionModeLine, sectionModeTotal)
    }

    if (aoaWithEepeEstimasi.length === 0) return []
    return filterEepeManualRows(aoaWithEepeEstimasi, hideEmptyRows, eepeDisplayMode, eepeRasaMode)
  }, [
    aoaWithAggregates,
    aoaWithEepeEstimasi,
    bpDisplayMode,
    eepeDisplayMode,
    eepeRasaMode,
    hideEmptyRows,
    sectionModeLine,
    sectionModeTotal,
    source,
  ])

  const hiddenRowCount = Math.max(
    0,
    (source === "bp" ? aoaWithAggregates.length : aoaWithEepeEstimasi.length) - filteredAoa.length,
  )

  const defaultSheetName = source === "bp" ? "BP_BS" : "EEPE_MANUAL_MONTHLY"

  const preview = useMemo((): SanitizedSheetPreview | null => {
    if (filteredAoa.length === 0) return null
    const maxRow = filteredAoa.length
    const maxCol = filteredAoa[0]?.length ?? 0
    const worksheet = XLSX.utils.aoa_to_sheet(filteredAoa)
    return {
      sheetName: data?.metadata.sheetName || defaultSheetName,
      worksheet,
      visibleRows: Array.from({ length: maxRow }, (_, i) => i),
      visibleCols: Array.from({ length: maxCol }, (_, i) => i),
      report: {
        sheetName: data?.metadata.sheetName || defaultSheetName,
        sourceMaxRow: maxRow,
        sourceMaxCol: maxCol,
        effectiveMaxRow: maxRow,
        hiddenRowsSkipped: 0,
        hiddenColsSkipped: 0,
        rowsWritten: maxRow,
        colsWritten: maxCol,
        emptyRowsDropped: 0,
        errorCellsBlanked: 0,
        cellsWrittenNonEmpty: filteredAoa.reduce(
          (sum, row) => sum + row.filter((cell) => cell !== null && cell !== "").length,
          0,
        ),
        formulaCellsWithoutCachedValue: 0,
      },
    }
  }, [data?.metadata.sheetName, defaultSheetName, filteredAoa])

  const tableModel = useMemo((): PreviewTableModel | null => {
    if (filteredAoa.length === 0) return null
    return {
      aoa: filteredAoa,
      rowPosByActual: new Map(filteredAoa.map((_, i) => [i, i])),
      colPosByActual: new Map((filteredAoa[0] ?? []).map((_, i) => [i, i])),
    }
  }, [filteredAoa])

  useEffect(() => {
    if (!preview || !tableModel) return
    let cancelled = false

    computeAutoFitColumnWidths(preview, tableModel, density, () => {}, headerMode).then((widths) => {
      if (!cancelled) setColumnWidths(widths)
    })

    return () => {
      cancelled = true
    }
  }, [density, headerMode, preview, tableModel])

  const eepeSchema = useMemo(() => resolveEepeManualSchema(filteredAoa), [filteredAoa])

  const getRowClassName = useCallback(
    (rowIndex: number) => {
      const row = filteredAoa[rowIndex] ?? []
      if (source === "bp") {
        return getBsRowTintClass(getBsRowTint(rowIndex, row))
      }

      if (rowIndex <= 1) return getBsRowTintClass("header-light")
      if (rowIndex === 2) return getBsRowTintClass("header-medium")

      if (eepeSchema.rasaCol !== null) {
        const lineLabel = String(row[eepeSchema.lineCol] ?? "").trim().toUpperCase()
        if (lineLabel === "TOTAL") return getBsRowTintClass("total")
        const rasa = String(row[eepeSchema.rasaCol] ?? "").trim().toUpperCase()
        if (rasa === "TOTAL") return getBsRowTintClass("subtotal")
      }

      return ""
    },
    [eepeSchema.lineCol, eepeSchema.rasaCol, filteredAoa, source],
  )

  const grandColIndex = useMemo(
    () => (filteredAoa[0] ?? []).findIndex((value) => String(value ?? "").trim() === "GRAND"),
    [filteredAoa],
  )

  const getCellClassName = useCallback(
    (rowIndex: number, colIndex: number) => {
      if (source === "bp") {
        return getBsCellTintClass(getBsCellTint(filteredAoa, rowIndex, colIndex, grandColIndex))
      }

      if (colIndex < eepeSchema.dataStartCol) return ""
      if (rowIndex <= 2) {
        const headerVal = String(filteredAoa[0]?.[colIndex] ?? "").trim()
        if (/^P[1-5]$/.test(headerVal)) return getBsCellTintClass("period")
        if (headerVal.startsWith("YTD")) return getBsCellTintClass("ytd")
        if (headerVal === "GRAND") return getBsCellTintClass("grand")
      }

      const row = filteredAoa[rowIndex] ?? []
      if (eepeSchema.rasaCol !== null && eepeSchema.estimasiCol !== null) {
        const rasa = String(row[eepeSchema.rasaCol] ?? "").trim().toUpperCase()
        const metric = String(row[eepeSchema.metricCol] ?? "").trim()
        if (rasa === "TOTAL" && metric.endsWith("(%)")) {
          const estimasi = parsePercentValue(row[eepeSchema.estimasiCol] ?? null)
          const actual = parsePercentValue(row[colIndex] ?? null)
          if (estimasi !== null && actual !== null) {
            return getBsCellTintClass(actual >= estimasi ? "pct-bad" : "pct-good")
          }
        }
      }

      return ""
    },
    [eepeSchema.dataStartCol, eepeSchema.estimasiCol, eepeSchema.metricCol, eepeSchema.rasaCol, filteredAoa, grandColIndex, source],
  )

  function parseLineTotalInput(raw: string, fallback: number) {
    const normalized = raw.trim()
    if (!normalized) {
      return fallback
    }

    const parsed = Number.parseFloat(normalized.replace(/,/g, "."))
    if (!Number.isFinite(parsed) || parsed < 0) {
      return fallback
    }

    return parsed
  }

  function parseMetricInput(raw: string) {
    const normalized = raw.trim()
    if (!normalized) {
      return null
    }

    const parsed = Number.parseFloat(normalized.replace(/,/g, "."))
    if (!Number.isFinite(parsed) || parsed < 0) {
      return null
    }

    return parsed
  }

  function parseBpThresholdInput(raw: string, fallback: number) {
    const normalized = raw.trim()
    if (!normalized) {
      return fallback
    }

    const parsed = Number.parseFloat(normalized.replace(/,/g, "."))
    if (!Number.isFinite(parsed) || parsed < 0) {
      return fallback
    }

    return parsed
  }

  async function handleSaveBpEstimations() {
    if (source !== "bp" || !bpMonthKey || !user) {
      return
    }

    const payload: BpBsThresholds = {
      allu: parseBpThresholdInput(bpAlluInput, effectiveBpThresholds.allu),
      nonAllu: parseBpThresholdInput(bpNonAlluInput, effectiveBpThresholds.nonAllu),
    }

    setIsSavingBpEstimation(true)
    const { error } = await saveBpBsEstimations(projectId, {
      monthKey: bpMonthKey,
      alluThresholdPct: payload.allu,
      nonAlluThresholdPct: payload.nonAllu,
      updatedBy: {
        uid: user.uid,
        fullName: userProfile?.fullName ?? undefined,
      },
    })
    setIsSavingBpEstimation(false)

    if (error) {
      toast.error("Gagal menyimpan estimasi BP", { description: error })
      return
    }

    toast.success("Estimasi BP berhasil disimpan")
  }

  function handleResetBpEstimations() {
    setBpAlluInput("3.00")
    setBpNonAlluInput("0.50")
  }

  async function handleSaveEstimations() {
    if (source !== "eepe-manual" || !manualMonthKey || !user) {
      return
    }

    const nextTotals: EepeManualLineTotals = { ...previewLineTotals }
    const nextMetrics: Record<string, Record<string, number>> = {}

    if (eepeEstimationMode === "per-metric") {
      manualLineOrder.forEach((lineLabel) => {
        const row = previewMetricsByLine[lineLabel] ?? {}
        const cleanRow: Record<string, number> = {}
        Object.entries(row).forEach(([metric, value]) => {
          if (typeof value === "number" && Number.isFinite(value)) {
            cleanRow[metric] = value
          }
        })
        nextMetrics[lineLabel] = cleanRow
      })
    }

    setIsSavingEstimations(true)
    const { error } = await saveEepeManualEstimations(projectId, {
      monthKey: manualMonthKey,
      mode: eepeEstimationMode,
      totalsByLine: nextTotals,
      metricsByLine: nextMetrics,
      updatedBy: {
        uid: user.uid,
        fullName: userProfile?.fullName ?? undefined,
      },
    })
    setIsSavingEstimations(false)

    if (error) {
      toast.error("Gagal menyimpan estimasi EEPE Manual", { description: error })
      return
    }

    toast.success("Estimasi EEPE Manual berhasil disimpan")
  }

  function handleResetEstimationsToDefault() {
    if (eepeEstimationMode === "per-metric") {
      const nextMetricInputs: Record<string, Record<string, string>> = {}
      manualLineOrder.forEach((lineLabel) => {
        const row: Record<string, string> = {}
        manualMetricOrder.forEach((metric) => {
          const value = defaultMetricsByLine[lineLabel]?.[metric]
          row[metric] = typeof value === "number" && Number.isFinite(value) ? value.toFixed(2) : ""
        })
        nextMetricInputs[lineLabel] = row
      })
      setLineMetricEstimationInputs(nextMetricInputs)
      return
    }

    const nextInputs: Record<string, string> = {}
    manualLineOrder.forEach((lineLabel) => {
      const value = defaultLineTotals[lineLabel]
      nextInputs[lineLabel] = typeof value === "number" && Number.isFinite(value) ? value.toFixed(2) : ""
    })
    nextInputs.TOTAL = ""
    setLineEstimationInputs(nextInputs)
  }

  async function handleAutoFit() {
    if (!preview || !tableModel) return
    setIsAutoFitting(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    const widths = await computeAutoFitColumnWidths(preview, tableModel, density, () => {}, headerMode)
    setColumnWidths(widths)
    setIsAutoFitting(false)
  }

  async function handleExportCsv() {
    if (!data || filteredAoa.length === 0) return
    setIsExportingCsv(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    const csv = buildSanitizedCsv(filteredAoa)
    const sheetLabel = data.metadata.sheetName || defaultSheetName
    const baseFileName = buildExportBaseFilename(data.metadata.fileName, `${sheetLabel} - Pengolahan BS`)
    downloadTextFile(`${baseFileName}.csv`, `\uFEFF${csv}`, "text/csv;charset=utf-8")
    setIsExportingCsv(false)
    toast.success("CSV berhasil di-export")
  }

  async function handleExportExcel() {
    if (!data || filteredAoa.length === 0) return
    setIsExportingExcel(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    const wb = XLSX.utils.book_new()
    const ws = XLSX.utils.aoa_to_sheet(filteredAoa)
    const rows = filteredAoa.length
    const cols = filteredAoa[0]?.length ?? 0

    const border = {
      top: { style: "thin" as const, color: { rgb: "B0B0B0" } },
      bottom: { style: "thin" as const, color: { rgb: "B0B0B0" } },
      left: { style: "thin" as const, color: { rgb: "B0B0B0" } },
      right: { style: "thin" as const, color: { rgb: "B0B0B0" } },
    }
    const headerFont = { bold: true, sz: 10, color: { rgb: "1E3A5F" } }
    const centerAlign = { horizontal: "center" as const, vertical: "center" as const, wrapText: true }
    const fillHeaderL = { fgColor: { rgb: "EBF5FF" } }
    const fillHeaderM = { fgColor: { rgb: "DBEAFE" } }
    const fillSubtotal = { fgColor: { rgb: "DBEAFE" } }
    const fillTotal = { fgColor: { rgb: "BFDBFE" } }
    const fillPeriod = { fgColor: { rgb: "EFF6FF" } }
    const fillYtd = { fgColor: { rgb: "F0FDF4" } }
    const fillGrand = { fgColor: { rgb: "FFFBEB" } }
    const fillPctBad = { fgColor: { rgb: "FEE2E2" } }
    const fillPctGood = { fgColor: { rgb: "DCFCE7" } }

    for (let r = 0; r < rows; r++) {
      const rowTint =
        source === "bp"
          ? getBsRowTint(r, filteredAoa[r] ?? [])
          : r <= 1
            ? "header-light"
            : r === 2
              ? "header-medium"
              : eepeSchema.rasaCol !== null
                ? (() => {
                    const lineLabel = String(filteredAoa[r]?.[eepeSchema.lineCol] ?? "").trim().toUpperCase()
                    if (lineLabel === "TOTAL") return "total" as const
                    const rasaLabel = String(filteredAoa[r]?.[eepeSchema.rasaCol] ?? "").trim().toUpperCase()
                    if (rasaLabel === "TOTAL") return "subtotal" as const
                    return "none" as const
                  })()
                : "none"

      for (let c = 0; c < cols; c++) {
        const ref = XLSX.utils.encode_cell({ r, c })
        if (!ws[ref]) ws[ref] = { t: "s", v: "" }

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const s: Record<string, any> = { border }

        if (rowTint === "header-light") {
          s.fill = fillHeaderL
          s.font = headerFont
          s.alignment = centerAlign
        } else if (rowTint === "header-medium") {
          s.fill = fillHeaderM
          s.font = headerFont
          s.alignment = centerAlign
        } else if (rowTint === "total") {
          s.fill = fillTotal
          s.font = { bold: true, sz: 10 }
        } else if (rowTint === "subtotal") {
          s.fill = fillSubtotal
          s.font = { bold: true, sz: 10 }
        }

        const cellTint =
          source === "bp"
            ? getBsCellTint(filteredAoa, r, c, grandColIndex)
            : c < eepeSchema.dataStartCol
              ? "none"
              : r <= 2
                ? (() => {
                    const headerVal = String(filteredAoa[0]?.[c] ?? "").trim()
                    if (/^P[1-5]$/.test(headerVal)) return "period" as const
                    if (headerVal.startsWith("YTD")) return "ytd" as const
                    if (headerVal === "GRAND") return "grand" as const
                    return "none" as const
                  })()
                : (() => {
                    if (eepeSchema.rasaCol === null || eepeSchema.estimasiCol === null) return "none" as const
                    const rasa = String(filteredAoa[r]?.[eepeSchema.rasaCol] ?? "").trim().toUpperCase()
                    const metric = String(filteredAoa[r]?.[eepeSchema.metricCol] ?? "").trim()
                    if (rasa !== "TOTAL" || !metric.endsWith("(%)")) return "none" as const

                    const estimasi = parsePercentValue(filteredAoa[r]?.[eepeSchema.estimasiCol] ?? null)
                    const actual = parsePercentValue(filteredAoa[r]?.[c] ?? null)
                    if (estimasi === null || actual === null) return "none" as const
                    return actual >= estimasi ? ("pct-bad" as const) : ("pct-good" as const)
                  })()

        if (cellTint !== "none") {
          if (cellTint === "period") s.fill = fillPeriod
          else if (cellTint === "ytd") s.fill = fillYtd
          else if (cellTint === "grand") s.fill = fillGrand
          else if (cellTint === "pct-bad") {
            s.fill = fillPctBad
            s.font = { ...(s.font ?? {}), color: { rgb: "B91C1C" } }
          } else if (cellTint === "pct-good") {
            s.fill = fillPctGood
            s.font = { ...(s.font ?? {}), color: { rgb: "15803D" } }
          }

          if (r <= 2) {
            s.font = headerFont
            s.alignment = centerAlign
          }
        }

        ws[ref].s = s
      }
    }

    const colInfos: XLSX.ColInfo[] = []
    for (let c = 0; c < cols; c++) {
      let max = 8
      for (let r = 0; r < rows; r++) {
        const len = String(filteredAoa[r]?.[c] ?? "").length
        if (len + 2 > max) max = len + 2
      }
      colInfos.push({ wch: Math.min(max, 40) })
    }
    ws["!cols"] = colInfos
    ws["!freeze"] = { xSplit: 0, ySplit: 3 }

    const sheetLabel = data.metadata.sheetName || defaultSheetName
    const sheetName = sanitizeSheetNameForExcel(`${sheetLabel}_Olah`)
    XLSX.utils.book_append_sheet(wb, ws, sheetName)
    const baseFileName = buildExportBaseFilename(data.metadata.fileName, `${sheetLabel} - Pengolahan BS`)
    XLSX.writeFile(wb, `${baseFileName}.xlsx`)
    setIsExportingExcel(false)
    toast.success("Excel berhasil di-export")
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16 sm:py-20">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              Memuat data {source === "bp" ? "BP Rekap BS" : "EEPE Manual"}...
            </p>
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!data) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16 sm:py-20">
          <div className="flex flex-col items-center gap-4 text-center">
            <Database className="h-12 w-12 text-muted-foreground/50" />
            <div className="space-y-1.5">
              <p className="text-base font-medium text-muted-foreground">
                {source === "bp" ? "Data BP Rekap BS belum tersedia" : "Data EEPE Manual belum tersedia"}
              </p>
              <p className="max-w-sm text-sm text-muted-foreground/70">
                {source === "bp"
                  ? "Simpan data BP Rekap BS di tab Input -> Preview terlebih dahulu."
                  : "Simpan data EEPE Manual di tab Input -> Preview terlebih dahulu."}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    )
  }

  const savedAtLabel = data.savedAt
    ? new Intl.DateTimeFormat("en-US", {
        dateStyle: "long",
        timeStyle: "short",
        timeZone: "Asia/Jakarta",
      }).format(data.savedAt)
    : "-"
  const savedByLabel = data.savedBy?.fullName ?? data.savedBy?.uid ?? "-"

  return (
    <Card>
      <CardHeader className="space-y-3 pb-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <CardTitle className="break-words text-sm leading-snug sm:text-base lg:text-lg">
              {source === "bp" ? "Pengolahan BS - BP Rekap BS" : "Pengolahan BS - EEPE Manual"}
            </CardTitle>
            <CardDescription className="break-words text-[11px] leading-relaxed sm:text-xs">
              {data.metadata.fileName ? <>{data.metadata.fileName} &mdash; </> : null}
              Disimpan {savedAtLabel} oleh {savedByLabel}
            </CardDescription>
          </div>
        </div>

        <div className="flex flex-wrap gap-1 sm:gap-1.5">
          {data.metadata.monthKey ? (
            <Badge variant="secondary" className="text-[10px] sm:text-xs">
              {data.metadata.monthKey}
            </Badge>
          ) : null}
          {source === "eepe-manual" ? (
            <Badge variant="secondary" className="text-[10px] sm:text-xs">
              Mode: {eepeEstimationMode === "total" ? "Total saja" : "Per-metric"}
            </Badge>
          ) : null}
          {source === "bp" ? (
            <Badge variant="secondary" className="text-[10px] sm:text-xs">
              Estimasi Allu {previewBpThresholds.allu.toFixed(2)}% · Non-Allu {previewBpThresholds.nonAllu.toFixed(2)}%
            </Badge>
          ) : null}
          <Badge variant="secondary" className="text-[10px] sm:text-xs">
            {data.metadata.weekMode === "auto" ? "Auto" : "Custom"}
          </Badge>
          <Badge variant="outline" className="text-[10px] sm:text-xs">
            {data.metadata.rowCount}&times;{data.metadata.colCount}
          </Badge>
          {data.metadata.sheetName ? (
            <Badge variant="outline" className="max-w-[12rem] truncate text-[10px] sm:max-w-none sm:text-xs">
              {data.metadata.sheetName}
            </Badge>
          ) : null}
          {source === "eepe-manual" && missingBaselineLines.length > 0 ? (
            <Badge variant="destructive" className="text-[10px] sm:text-xs">
              Baseline kosong: {missingBaselineLines.join(", ")}
            </Badge>
          ) : null}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
            <Label className="text-xs">Jump Row</Label>
            <Input
              className="h-8 min-w-0 text-xs"
              type="text"
              value={jumpRowInput}
              onChange={(event) => setJumpRowInput(event.target.value)}
              placeholder="e.g. 10"
            />
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Jump Col</Label>
            <Input
              className="h-8 min-w-0 text-xs"
              type="text"
              value={jumpColInput}
              onChange={(event) => setJumpColInput(event.target.value)}
              placeholder="e.g. 5"
            />
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Tampilan</Label>
            {source === "bp" ? (
              <Select value={bpDisplayMode} onValueChange={(value) => setBpDisplayMode(value as BpDisplayMode)}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Nilai + Persentase</SelectItem>
                  <SelectItem value="values">Nilai saja</SelectItem>
                  <SelectItem value="percent">Persentase saja</SelectItem>
                </SelectContent>
              </Select>
            ) : (
              <Select
                value={eepeDisplayMode}
                onValueChange={(value) => setEepeDisplayMode(value as EepeManualProcessingDisplayMode)}
              >
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Nilai + Persentase</SelectItem>
                  <SelectItem value="values">Nilai saja</SelectItem>
                  <SelectItem value="percent">Persentase saja</SelectItem>
                </SelectContent>
              </Select>
            )}
          </div>

          {source === "bp" ? (
            <>
              <div className="space-y-1">
                <Label className="text-xs">Section Line</Label>
                <Select value={sectionModeLine} onValueChange={(value) => setSectionModeLine(value as BpSectionMode)}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Semua</SelectItem>
                    <SelectItem value="total">Total saja</SelectItem>
                    <SelectItem value="gramasi">Per Gramasi saja</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Section Total</Label>
                <Select value={sectionModeTotal} onValueChange={(value) => setSectionModeTotal(value as BpSectionMode)}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Semua</SelectItem>
                    <SelectItem value="total">Total saja</SelectItem>
                    <SelectItem value="gramasi">Per Gramasi saja</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </>
          ) : (
            <div className="space-y-1">
              <Label className="text-xs">Mode Rasa</Label>
              <Select value={eepeRasaMode} onValueChange={(value) => setEepeRasaMode(value as EepeManualRasaMode)}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="detail">Rasa + Total</SelectItem>
                  <SelectItem value="total">Total saja</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="flex items-center gap-2 self-end pb-1">
            <Switch
              id={`hide-empty-rows-bs-processing-${source}`}
              checked={hideEmptyRows}
              onCheckedChange={setHideEmptyRows}
            />
            <Label
              htmlFor={`hide-empty-rows-bs-processing-${source}`}
              className="cursor-pointer text-xs leading-tight"
            >
              Sembunyikan baris kosong{hiddenRowCount > 0 ? ` (${hiddenRowCount})` : ""}
            </Label>
          </div>
        </div>

        {source === "bp" ? (
          <div className="space-y-3 rounded-lg border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium">Estimasi BP (Allu / Non-Allu)</p>
                <p className="text-xs text-muted-foreground">
                  Digunakan untuk kolom Estimasi dan pewarnaan persentase pada Pengolahan BS BP.
                </p>
              </div>
              <Badge variant="outline" className="text-[10px] sm:text-xs">
                {bpMonthKey ?? "-"}
              </Badge>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <Label htmlFor={`bp-allu-estimasi-${source}`} className="text-xs">
                  Allu (%)
                </Label>
                <Input
                  id={`bp-allu-estimasi-${source}`}
                  inputMode="decimal"
                  className="h-8 text-xs"
                  value={bpAlluInput}
                  onChange={(event) => setBpAlluInput(event.target.value)}
                  placeholder="3.00"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor={`bp-nonallu-estimasi-${source}`} className="text-xs">
                  Non-Allu (%)
                </Label>
                <Input
                  id={`bp-nonallu-estimasi-${source}`}
                  inputMode="decimal"
                  className="h-8 text-xs"
                  value={bpNonAlluInput}
                  onChange={(event) => setBpNonAlluInput(event.target.value)}
                  placeholder="0.50"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                onClick={handleSaveBpEstimations}
                disabled={!bpMonthKey || !user || isSavingBpEstimation || bpEstimationLoading}
                className="h-8"
              >
                {isSavingBpEstimation ? (
                  <span className="inline-flex items-center gap-1.5 text-xs">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Menyimpan...
                  </span>
                ) : (
                  <span className="text-xs">Simpan Estimasi</span>
                )}
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={handleResetBpEstimations} className="h-8">
                <span className="text-xs">Reset Default</span>
              </Button>
            </div>
          </div>
        ) : null}

        {source === "eepe-manual" ? (
          <div className="space-y-3 rounded-lg border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium">Estimasi EEPE Manual</p>
                <p className="text-xs text-muted-foreground">
                  Estimasi hanya berlaku untuk RASA TOTAL dan dipakai untuk warna persentase.
                </p>
              </div>
              <Badge variant="outline" className="text-[10px] sm:text-xs">
                {manualMonthKey ?? "-"}
              </Badge>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <Label className="text-xs">Mode Estimasi</Label>
                <Select
                  value={eepeEstimationMode}
                  onValueChange={(value) => setEepeEstimationMode(value as EepeManualEstimationMode)}
                >
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="total">Total saja</SelectItem>
                    <SelectItem value="per-metric">Isi per-metric</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {eepeEstimationMode === "total" ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {manualLineOrder.map((lineLabel) => (
                  <div key={lineLabel} className="space-y-1">
                    <Label htmlFor={`estimasi-line-${source}-${lineLabel}`} className="text-xs">
                      Line {lineLabel}
                    </Label>
                    <Input
                      id={`estimasi-line-${source}-${lineLabel}`}
                      inputMode="decimal"
                      className="h-8 text-xs"
                      value={lineEstimationInputs[lineLabel] ?? ""}
                      onChange={(event) =>
                        setLineEstimationInputs((prev) => ({
                          ...prev,
                          [lineLabel]: event.target.value,
                        }))
                      }
                      placeholder="0.00"
                    />
                  </div>
                ))}
                <div className="space-y-1">
                  <Label htmlFor={`estimasi-line-${source}-TOTAL`} className="text-xs">
                    TOTAL Semua Line
                  </Label>
                  <Input
                    id={`estimasi-line-${source}-TOTAL`}
                    inputMode="decimal"
                    className="h-8 text-xs"
                    value={lineEstimationInputs.TOTAL ?? ""}
                    onChange={(event) =>
                      setLineEstimationInputs((prev) => ({
                        ...prev,
                        TOTAL: event.target.value,
                      }))
                    }
                    placeholder="0.00"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {manualLineOrder.map((lineLabel) => {
                  const metricRow = lineMetricEstimationInputs[lineLabel] ?? {}
                  const autoTotal = manualMetricOrder.reduce((sum, metric) => {
                    const parsed = parseMetricInput(metricRow[metric] ?? "")
                    return parsed === null ? sum : sum + parsed
                  }, 0)

                  return (
                    <div key={`line-metric-${lineLabel}`} className="space-y-2 rounded-md border p-2">
                      <p className="text-xs font-medium">Line {lineLabel}</p>
                      <div className="grid grid-cols-1 gap-2">
                        {manualMetricOrder.map((metric) => (
                          <div key={`metric-input-${lineLabel}-${metric}`} className="space-y-1">
                            <Label className="text-[11px] leading-tight">{metric}</Label>
                            <Input
                              inputMode="decimal"
                              className="h-8 text-xs"
                              value={metricRow[metric] ?? ""}
                              onChange={(event) =>
                                setLineMetricEstimationInputs((prev) => ({
                                  ...prev,
                                  [lineLabel]: {
                                    ...(prev[lineLabel] ?? {}),
                                    [metric]: event.target.value,
                                  },
                                }))
                              }
                              placeholder="0.00"
                            />
                          </div>
                        ))}
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        TOTAL BS (auto): {autoTotal > 0 ? `${autoTotal.toFixed(2)}%` : "-"}
                      </p>
                    </div>
                  )
                })}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                onClick={handleSaveEstimations}
                disabled={!manualMonthKey || !user || isSavingEstimations || eepeEstimationsLoading}
                className="h-8"
              >
                {isSavingEstimations ? (
                  <span className="inline-flex items-center gap-1.5 text-xs">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Menyimpan...
                  </span>
                ) : (
                  <span className="text-xs">Simpan Estimasi</span>
                )}
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={handleResetEstimationsToDefault} className="h-8">
                <span className="text-xs">Reset ke Baseline</span>
              </Button>
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap gap-1.5 sm:gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleAutoFit}
            disabled={isAutoFitting}
            className="h-8 gap-1.5 px-2 sm:px-3"
          >
            {isAutoFitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            <span className="text-xs">Auto-fit</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setColumnWidths([])}
            className="h-8 gap-1.5 px-2 sm:px-3"
          >
            <span className="text-xs">Reset</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            disabled={isExportingCsv}
            className="h-8 gap-1.5 px-2 sm:px-3"
          >
            {isExportingCsv ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-3.5 w-3.5" />
            )}
            <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">CSV</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            disabled={isExportingExcel}
            className="h-8 gap-1.5 px-2 sm:px-3"
          >
            {isExportingExcel ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-3.5 w-3.5" />
            )}
            <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">Excel</span>
          </Button>
        </div>

        {preview && tableModel ? (
          <VirtualizedGrid
            preview={preview}
            density={density}
            jumpRowInput={jumpRowInput}
            jumpColInput={jumpColInput}
            headerMode={headerMode}
            columnWidths={columnWidths}
            tableModel={tableModel}
            getRowClassName={getRowClassName}
            getCellClassName={getCellClassName}
          />
        ) : (
          <div className="rounded-lg border border-dashed px-4 py-12 text-center text-sm text-muted-foreground">
            Tidak ada data yang bisa ditampilkan untuk filter saat ini.
          </div>
        )}
      </CardContent>
    </Card>
  )
}
