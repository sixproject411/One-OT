"use client"

import * as XLSX from "xlsx-js-style"
import { useCallback, useMemo, useState } from "react"
import { AlertCircle, Database, FileSpreadsheet, Loader2 } from "lucide-react"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { TabsContent } from "@/components/ui/tabs"
import { type GlobalWeekGroupingMode } from "@/features/production-flow/data/config/week-grouping-config-firestore"
import { saveLhpInputFgByMonth } from "@/features/production-flow/data/lhp/lhp-input-fg-firestore"
import { saveLhpCodingGrByMonth } from "@/features/production-flow/data/lhp/lhp-coding-gr-firestore"
import { saveLhpInputFgPershiftByMonth } from "@/features/production-flow/data/lhp/lhp-input-fg-pershift-firestore"
import { saveEepePerGramasiMonthlyByMonth } from "@/features/production-flow/data/eepe/eepe-per-gramasi-monthly-firestore"
import { saveEepeManualMonthlyByMonth } from "@/features/production-flow/data/eepe/eepe-manual-monthly-firestore"
import { saveEepeManualPpicPershiftMonthlyByMonth } from "@/features/production-flow/data/eepe/eepe-manual-ppic-pershift-monthly-firestore"
import { saveEepeManualPershiftMonthlyByMonth } from "@/features/production-flow/data/eepe/eepe-manual-pershift-monthly-firestore"
import { saveEepePershiftMonthlyByMonth } from "@/features/production-flow/data/eepe/eepe-pershift-monthly-firestore"
import {
  extractUniqueItems,
  saveLhpInputFgItems,
  saveRpWaferAwalItems,
  saveRpWaferItems,
} from "@/features/production-flow/data/master/production-items-firestore"
import { saveRpWaferAwalByMonth } from "@/features/production-flow/data/rp-wafer/rp-wafer-awal-firestore"
import { saveRpWaferByMonth, serializeAoa } from "@/features/production-flow/data/rp-wafer/rp-wafer-firestore"
import { saveAttendanceByMonth } from "@/features/production-flow/data/attendance/attendance-firestore"
import { saveAttendanceManualByMonth } from "@/features/production-flow/data/attendance/attendance-manual-firestore"
import { saveEmployeeDatabaseByMonth } from "@/features/production-flow/data/master/employee-database-firestore"
import { saveBpRekapBsByMonth } from "@/features/production-flow/data/bp-bs/bp-rekap-bs-firestore"
import { saveEstimasiBsByMonth } from "@/features/production-flow/data/estimasi-bs/estimasi-bs-firestore"
import { saveDowntimeByMonth } from "@/features/production-flow/data/downtime/downtime-firestore"
import { saveDtOvenByMonth } from "@/features/production-flow/data/downtime-oven/dt-oven-firestore"
import { saveMppRencanaByMonth } from "@/features/production-flow/data/mpp/mpp-rencana-firestore"
import { saveMppRealByMonth } from "@/features/production-flow/data/mpp/mpp-real-firestore"
import { saveOeeEntryByMonth } from "@/features/production-flow/data/oee/oee-entry-firestore"
import { saveOeeCapacityByMonth } from "@/features/production-flow/data/oee/oee-capacity-firestore"
import { saveOeeReportByMonth } from "@/features/production-flow/data/oee/oee-report-firestore"
import { saveOeeMasterCapacityByMonth } from "@/features/production-flow/data/oee/oee-master-capacity-firestore"
import { deriveMonthKeyFromAttendanceAoA } from "@/features/production-flow/model/presets/attendance-preset"
import { parseMonthFromFilename } from "@/features/production-flow/model/presets/downtime-utils"
import { buildDowntimeAoA, type DowntimeSheetData } from "@/features/production-flow/model/presets/downtime-utils"
import { buildDtOvenAoA, hasDtOvenSheet, parseDtOvenSheet } from "@/features/production-flow/model/presets/dt-oven-utils"
import type { MonthlyPlanPresetId } from "@/features/production-flow/model/presets/preset-registry"
import { buildMppMonthlyPivot, type MppExtractResult } from "@/features/production-flow/model/presets/mpp-preset"
import { buildAoAFromLhpCodingGrRows, extractLhpCodingGrRows } from "@/features/production-flow/model/presets/lhp-input-fg-extractor"
import type { SanitizedSheetPreview } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { VirtualizedGrid } from "@/features/production-flow/ui/components/shared/virtualized-grid"
import { DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG, hasMonthlyDataRows } from "@/features/production-flow/input/config"
import {
  buildDateFormattedAoA,
  buildExportBaseFilename,
  buildSanitizedCsv,
  buildOeeCapacityAoAFromPreview,
  downloadTextFile,
  deriveSingleMonthKeyFromOeeReportAoA,
  parseMonthKeyFromFilename,
  type CellValue,
  type Density,
  type HeaderMode,
  type PreviewTableModel,
} from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import {
  DATE_DISPLAY_MODE_OPTIONS,
  type DateDisplayMode,
} from "@/features/production-flow/ui/lib/shared/date-display"

interface RencanaProduksiPreviewPaneProps {
  projectId: string
  status: "idle" | "reading" | "ready" | "error"
  canPreview: boolean
  active: SanitizedSheetPreview | undefined
  activePreset: MonthlyPlanPresetId
  isEepeMonthlyPivot: boolean
  isEepePerGramasiMonthlyPivot: boolean
  isEepeManualMonthlyPivot: boolean
  tablePreviewModel: PreviewTableModel | null
  fileName: string
  user: { uid: string } | null
  userProfile: { fullName?: string } | null | undefined
  sheet: string
  setSheet: (value: string) => void
  order: string[]
  density: Density
  setDensity: (value: Density) => void
  headerMode: HeaderMode
  setHeaderMode: (value: HeaderMode) => void
  dateDisplayMode: DateDisplayMode
  setDateDisplayMode: (value: DateDisplayMode) => void
  jumpRowInput: string
  setJumpRowInput: (value: string) => void
  jumpColInput: string
  setJumpColInput: (value: string) => void
  weekGroupingMode: GlobalWeekGroupingMode
  weekGroupingCustomEndDaysInput: string
  weekGroupingCustomEndDays: number[]
  weekGroupingUpdatedAt: Date | null
  weekGroupingUpdatedByName: string | null
  isWeekGroupingDirty: boolean
  reportMonth: string
  workbook: XLSX.WorkBook | null
  lhpPershiftTableData: {
    preview: SanitizedSheetPreview
    aoa: CellValue[][]
  } | null
  eepeManualDisplayMode: "detail" | "total"
  eepeManualPershiftTableData: {
    preview: SanitizedSheetPreview
    aoa: CellValue[][]
  } | null
  eepeManualPpicPershiftTableData: {
    preview: SanitizedSheetPreview
    aoa: CellValue[][]
  } | null
  setEepeManualDisplayMode: (value: "detail" | "total") => void
  rpPlanSource: "update" | "awal"
  rpNeedsResanitize: boolean
  mppExtractionResult: MppExtractResult | null
  downtimeSheetsData: DowntimeSheetData[]
  handleAutoFitColumns: () => void
  handleResetColumnWidths: () => void
  handleExportCsv: (aoaOverride?: CellValue[][]) => void
  handleExportExcel: (aoaOverride?: CellValue[][]) => void
  isAutoFitting: boolean
  autoFitProgress: { processed: number; total: number } | null
  columnWidths: number[] | undefined
  isExportingCsv: boolean
  isExportingExcel: boolean
  isSavingToDb: boolean
  setIsSavingToDb: (value: boolean) => void
  capacityPreview?: SanitizedSheetPreview
}

export function RencanaProduksiPreviewPane({
  projectId,
  status,
  canPreview,
  active,
  activePreset,
  isEepeMonthlyPivot,
  isEepePerGramasiMonthlyPivot,
  isEepeManualMonthlyPivot,
  tablePreviewModel,
  fileName,
  user,
  userProfile,
  sheet,
  setSheet,
  order,
  density,
  setDensity,
  headerMode,
  setHeaderMode,
  dateDisplayMode,
  setDateDisplayMode,
  jumpRowInput,
  setJumpRowInput,
  jumpColInput,
  setJumpColInput,
  weekGroupingMode,
  weekGroupingCustomEndDaysInput,
  weekGroupingCustomEndDays,
  weekGroupingUpdatedAt,
  weekGroupingUpdatedByName,
  isWeekGroupingDirty,
  reportMonth,
  workbook,
  lhpPershiftTableData,
  eepeManualDisplayMode,
  eepeManualPershiftTableData,
  eepeManualPpicPershiftTableData,
  setEepeManualDisplayMode,
  rpPlanSource,
  rpNeedsResanitize,
  mppExtractionResult,
  downtimeSheetsData,
  handleAutoFitColumns,
  handleResetColumnWidths,
  handleExportCsv,
  handleExportExcel,
  isAutoFitting,
  autoFitProgress,
  columnWidths,
  isExportingCsv,
  isExportingExcel,
  isSavingToDb,
  setIsSavingToDb,
  capacityPreview,
}: RencanaProduksiPreviewPaneProps) {
  const report = active?.report
  const aoa = tablePreviewModel?.aoa
  const hasColoring = activePreset !== "none" && !!aoa
  const hasDataRows = Boolean(tablePreviewModel && hasMonthlyDataRows(activePreset, tablePreviewModel.aoa))
  const hasMppExtraction = activePreset === "mpp" && mppExtractionResult !== null
  const supportsGlobalWeekGrouping = ["rp-wafer", "lhp-input-fg", "eepe", "eepe-per-gramasi", "eepe-manual", "bp-rekap-bs"].includes(activePreset)
  const verifiedMonthLabel = reportMonth || "Belum dipilih"
  const weekGroupingUpdatedText = weekGroupingUpdatedAt
    ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(weekGroupingUpdatedAt)
    : "Belum pernah disimpan"

  // ---------------------------------------------------------------------------
  // Hide empty rows & display mode (BP Rekap BS only)
  // ---------------------------------------------------------------------------
  const [hideEmptyRows, setHideEmptyRows] = useState(false)
  const [displayMode, setDisplayMode] = useState<"all" | "values" | "percent">("all")
  const [sectionModeLine, setSectionModeLine] = useState<"all" | "total" | "gramasi">("all")
  const [sectionModeTotal, setSectionModeTotal] = useState<"all" | "total" | "gramasi">("all")
  const [isExportingAllCsv, setIsExportingAllCsv] = useState(false)
  const [isExportingAllExcel, setIsExportingAllExcel] = useState(false)
  const downtimeSheetsWithData = useMemo(
    () =>
      downtimeSheetsData
        .map((downtimeSheet) => ({
          sheetName: downtimeSheet.sheetName,
          aoa: buildDowntimeAoA(downtimeSheet.records),
        }))
        .filter(({ aoa }) => hasMonthlyDataRows("downtime", aoa)),
    [downtimeSheetsData],
  )
  const dtOvenAoa = useMemo(() => {
    if (!workbook || !hasDtOvenSheet(workbook)) return null
    return buildDtOvenAoA(parseDtOvenSheet(workbook))
  }, [workbook])

  const { filteredPreview, hiddenRowCount } = useMemo(() => {
    const isBp = activePreset === "bp-rekap-bs"
    const needsFilter = isBp && (hideEmptyRows || displayMode !== "all" || sectionModeLine !== "all" || sectionModeTotal !== "all")
    if (!needsFilter || !active || !aoa) {
      return { filteredPreview: active, hiddenRowCount: 0 }
    }
    const bpSchema = DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.pivotSchemas["bp-rekap-bs"]
    const headerRowCount = bpSchema.headerRowCount
    const metaColCount = bpSchema.metaColCount
    const excludedRows = new Set<number>()
    for (let r = headerRowCount; r < aoa.length; r += 1) {
      const row = aoa[r]
      if (!row) { excludedRows.add(r); continue }
      const isTotalBlock = String(row[0] ?? "").trim() === "TOTAL"
      const isPersentase = String(row[1] ?? "").trim() === "%"
      const infoVal = String(row[2] ?? "").trim()
      const sectionMode = isTotalBlock ? sectionModeTotal : sectionModeLine
      // Display mode filtering (applies to all rows including TOTAL block)
      if (displayMode === "values" && isPersentase) {
        excludedRows.add(r)
        continue
      }
      if (displayMode === "percent" && !isPersentase) {
        excludedRows.add(r)
        continue
      }
      // Section filtering (Total vs Per Gramasi)
      if (sectionMode === "total" && infoVal === "Per Gramasi") {
        excludedRows.add(r)
        continue
      }
      if (sectionMode === "gramasi" && infoVal === "Total") {
        excludedRows.add(r)
        continue
      }
      // Hide empty rows when toggle is on
      if (hideEmptyRows) {
        let hasValue = false
        for (let c = metaColCount; c < row.length; c += 1) {
          const v = row[c]
          if (v !== null && v !== undefined && v !== "" && v !== 0) {
            hasValue = true
            break
          }
        }
        if (!hasValue) excludedRows.add(r)
      }
    }
    if (excludedRows.size === 0) {
      return { filteredPreview: active, hiddenRowCount: 0 }
    }
    const filteredVisibleRows = active.visibleRows.filter((r) => !excludedRows.has(r))
    return {
      filteredPreview: { ...active, visibleRows: filteredVisibleRows },
      hiddenRowCount: excludedRows.size,
    }
  }, [hideEmptyRows, displayMode, sectionModeLine, sectionModeTotal, activePreset, active, aoa])

  /** AOA filtered for export (only when filtering is active for BP preset). */
  const filteredAoa = useMemo((): CellValue[][] | undefined => {
    const isBp = activePreset === "bp-rekap-bs"
    const needsFilter = isBp && (hideEmptyRows || displayMode !== "all" || sectionModeLine !== "all" || sectionModeTotal !== "all")
    if (!needsFilter || !aoa || hiddenRowCount === 0) return undefined
    const bpSchema = DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.pivotSchemas["bp-rekap-bs"]
    const headerRowCount = bpSchema.headerRowCount
    const metaColCount = bpSchema.metaColCount
    return aoa.filter((row, rowIdx) => {
      if (rowIdx < headerRowCount) return true
      if (!row) return false
      const isTotalBlock = String(row[0] ?? "").trim() === "TOTAL"
      const isPersentase = String(row[1] ?? "").trim() === "%"
      const infoVal = String(row[2] ?? "").trim()
      const sectionMode = isTotalBlock ? sectionModeTotal : sectionModeLine
      if (displayMode === "values" && isPersentase) return false
      if (displayMode === "percent" && !isPersentase) return false
      if (sectionMode === "total" && infoVal === "Per Gramasi") return false
      if (sectionMode === "gramasi" && infoVal === "Total") return false
      if (hideEmptyRows) {
        for (let c = metaColCount; c < row.length; c += 1) {
          const v = row[c]
          if (v !== null && v !== undefined && v !== "" && v !== 0) return true
        }
        return false
      }
      return true
    })
  }, [hideEmptyRows, displayMode, sectionModeLine, sectionModeTotal, activePreset, aoa, hiddenRowCount])

  const previewGetRowClassName = useCallback(
    (rowIndex: number): string => {
      if (!hasColoring || !aoa) return ""
      if (rowIndex <= 1) return "bg-primary/5"
      if (rowIndex === 2) return "bg-primary/10 font-medium"
      const firstCell = aoa[rowIndex]?.[0]
      if (typeof firstCell === "string") {
        if (firstCell === "TOTAL") return "bg-blue-200 dark:bg-blue-900/60 font-semibold"
        if (firstCell.startsWith("TOTAL LINE")) return "bg-blue-100 dark:bg-blue-900/40 font-medium"
      }
      return ""
    },
    [hasColoring, aoa],
  )

  const previewGetCellClassName = useCallback(
    (_rowIndex: number, colIndex: number): string => {
      if (!hasColoring || !aoa) return ""
      const headerVal = aoa[0]?.[colIndex]
      if (typeof headerVal !== "string") return ""
      if (/^P[1-5]$/.test(headerVal)) return "bg-blue-50/70 dark:bg-blue-950/20"
      if (headerVal.startsWith("YTD")) return "bg-green-50/70 dark:bg-green-950/20"
      if (headerVal === "GRAND") return "bg-amber-50/70 dark:bg-amber-950/20"
      return ""
    },
    [hasColoring, aoa],
  )

  return (
    <TabsContent value="preview" className="space-y-4">
      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-muted-foreground" />
            <CardTitle className="text-base sm:text-lg">Preview Table</CardTitle>
            {status === "reading" ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /> : null}
          </div>
          <CardDescription>Semua hasil sanitizer ditampilkan penuh dengan virtualized grid.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!canPreview || !active ? (
            <div className="rounded-lg border border-dashed px-4 py-12 text-center text-sm text-muted-foreground">Upload file pada tab Input terlebih dahulu untuk melihat preview.</div>
          ) : (
            <>
              {activePreset === "mpp" ? (
                <Alert>
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>MPP satu sumber, dua output</AlertTitle>
                  <AlertDescription>
                    Upload tunggal akan disimpan ke {"MPP Rencana"} dan {"MPP Real"} dengan month key yang sama.
                  </AlertDescription>
                </Alert>
              ) : null}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                <div className="space-y-1"><Label>Sheet</Label><Select value={sheet} onValueChange={(value) => { setSheet(value); setJumpRowInput("1"); setJumpColInput("1") }}><SelectTrigger><SelectValue placeholder="Pilih sheet" /></SelectTrigger><SelectContent>{order.map((name) => <SelectItem key={name} value={name}>{name}</SelectItem>)}</SelectContent></Select></div>
                <div className="space-y-1"><Label>Density</Label><Select value={density} onValueChange={(v) => setDensity(v as Density)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="compact">Compact</SelectItem><SelectItem value="comfortable">Comfortable</SelectItem></SelectContent></Select></div>
                <div className="space-y-1"><Label>Format Tanggal</Label><Select value={dateDisplayMode} onValueChange={(value) => setDateDisplayMode(value as DateDisplayMode)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{DATE_DISPLAY_MODE_OPTIONS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent></Select></div>
                {supportsGlobalWeekGrouping ? (
                  <div className="space-y-1">
                    <Label>Bulan Verifikasi</Label>
                    <div className="flex min-h-9 items-center rounded-md border bg-muted/30 px-3 text-sm text-foreground">
                      {verifiedMonthLabel}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1"><Label>Header Mode</Label><Select value={headerMode} onValueChange={(v) => setHeaderMode(v as HeaderMode)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="sequential">Sequential</SelectItem><SelectItem value="excel">Excel</SelectItem></SelectContent></Select></div>
                )}
                {activePreset === "eepe-manual" ? (
                  <>
                    <div className="space-y-1"><Label>Tampilan</Label><Select value={eepeManualDisplayMode} onValueChange={(value) => setEepeManualDisplayMode(value as "detail" | "total")}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="detail">Rasa + Total</SelectItem><SelectItem value="total">Total saja</SelectItem></SelectContent></Select></div>
                  </>
                ) : null}
                <div className="space-y-1"><Label htmlFor="jump-row">Jump Row (visible)</Label><Input id="jump-row" inputMode="numeric" value={jumpRowInput} onChange={(e) => setJumpRowInput(e.target.value)} /></div>
                <div className="space-y-1"><Label htmlFor="jump-col">Jump Col (visible)</Label><Input id="jump-col" inputMode="numeric" value={jumpColInput} onChange={(e) => setJumpColInput(e.target.value)} /></div>
                {activePreset === "bp-rekap-bs" && aoa ? (
                  <>
                    <div className="space-y-1">
                      <Label>Tampilan</Label>
                      <Select value={displayMode} onValueChange={(v) => setDisplayMode(v as "all" | "values" | "percent")}>
                        <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">Semua</SelectItem>
                          <SelectItem value="values">Nilai saja</SelectItem>
                          <SelectItem value="percent">Persentase saja</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label>Section Line</Label>
                      <Select value={sectionModeLine} onValueChange={(v) => setSectionModeLine(v as "all" | "total" | "gramasi")}>
                        <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">Semua</SelectItem>
                          <SelectItem value="total">Total saja</SelectItem>
                          <SelectItem value="gramasi">Per Gramasi saja</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label>Section Total</Label>
                      <Select value={sectionModeTotal} onValueChange={(v) => setSectionModeTotal(v as "all" | "total" | "gramasi")}>
                        <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">Semua</SelectItem>
                          <SelectItem value="total">Total saja</SelectItem>
                          <SelectItem value="gramasi">Per Gramasi saja</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex items-center gap-2 self-end pb-1">
                      <Switch id="hide-empty-rows-preview" checked={hideEmptyRows} onCheckedChange={setHideEmptyRows} />
                      <Label htmlFor="hide-empty-rows-preview" className="cursor-pointer text-xs leading-tight">
                        Sembunyikan baris kosong{hiddenRowCount > 0 ? ` (${hiddenRowCount})` : ""}
                      </Label>
                    </div>
                  </>
                ) : null}
              </div>

              {supportsGlobalWeekGrouping ? (
                <div className="rounded-lg border bg-muted/20 p-3 sm:p-4">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="space-y-1">
                      <p className="text-sm font-medium">Week Grouping Global</p>
                      <p className="text-xs text-muted-foreground">
                        Preview ini memakai konfigurasi global yang sama untuk preset mingguan.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary">{weekGroupingMode === "custom" ? "Custom" : "Auto"}</Badge>
                      {isWeekGroupingDirty ? <Badge variant="outline">Draft belum disimpan</Badge> : null}
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-3 text-xs text-muted-foreground sm:grid-cols-2 xl:grid-cols-3">
                    <div className="space-y-1">
                      <p className="font-medium text-foreground">Custom End Days</p>
                      <p>{weekGroupingMode === "custom" ? weekGroupingCustomEndDaysInput || DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.customEndDaysInputDefault : "Auto (Mon-Sun)"}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="font-medium text-foreground">Normalisasi Aktif</p>
                      <p>{weekGroupingMode === "custom" ? (weekGroupingCustomEndDays.join(", ") || "Tidak ada") : "Tidak digunakan"}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="font-medium text-foreground">Tersimpan di Firestore</p>
                      <p>{weekGroupingUpdatedText}{weekGroupingUpdatedByName ? ` • ${weekGroupingUpdatedByName}` : ""}</p>
                    </div>
                  </div>
                </div>
              ) : null}

              {activePreset === "eepe-manual" ? (
                <Alert>
                  <Database className="h-4 w-4" />
                  <AlertTitle>Simpan Ganda EEPE Manual</AlertTitle>
                  <AlertDescription>
                    Sekali simpan akan membuat tiga section di Rekap Data: <strong>EEPE Manual</strong>, <strong>EEPE Manual (Pershift)</strong>, dan <strong>EEPE Pershift PPIC</strong>.
                  </AlertDescription>
                </Alert>
              ) : null}

              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={handleAutoFitColumns} disabled={isAutoFitting} className="w-full justify-center sm:w-auto">
                  {isAutoFitting ? (
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" /> Auto-fitting...
                    </span>
                  ) : (
                    "Auto-fit Columns (All Sanitized)"
                  )}
                </Button>
                <Button type="button" variant="ghost" onClick={handleResetColumnWidths} disabled={isAutoFitting || !columnWidths} className="w-full justify-center sm:w-auto">
                  Reset Widths
                </Button>
                <Button type="button" variant="outline" onClick={() => handleExportCsv(filteredAoa)} disabled={isExportingCsv || isAutoFitting} className="w-full justify-center sm:w-auto">
                  {isExportingCsv ? (
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" /> Exporting CSV...
                    </span>
                  ) : (
                    "Export CSV"
                  )}
                </Button>
                <Button type="button" variant="outline" onClick={() => handleExportExcel(filteredAoa)} disabled={isExportingExcel || isAutoFitting} className="w-full justify-center sm:w-auto">
                  {isExportingExcel ? (
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" /> Exporting Excel...
                    </span>
                  ) : (
                    "Export Excel"
                  )}
                </Button>
                {activePreset === "downtime" && downtimeSheetsData.length > 0 ? (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={async () => {
                        if (isExportingAllCsv) return
                        if (downtimeSheetsWithData.length === 0) {
                          toast.error("Tidak ada sheet downtime berisi data untuk diexport")
                          return
                        }

                        setIsExportingAllCsv(true)
                        try {
                          for (const downtimeSheet of downtimeSheetsWithData) {
                            const csv = buildSanitizedCsv(downtimeSheet.aoa, dateDisplayMode)
                            const filename = buildExportBaseFilename(fileName, downtimeSheet.sheetName)
                            downloadTextFile(`${filename}.csv`, `\uFEFF${csv}`, "text/csv;charset=utf-8")
                            await new Promise<void>((resolve) => {
                              window.setTimeout(resolve, 150)
                            })
                          }

                          toast.success("Semua file CSV downtime berhasil diexport", {
                            description: `${downtimeSheetsWithData.length} file diproses satu per satu`,
                          })
                        } finally {
                          setIsExportingAllCsv(false)
                        }
                      }}
                      disabled={isExportingAllCsv || isAutoFitting || downtimeSheetsWithData.length === 0}
                      className="w-full justify-center sm:w-auto"
                    >
                      {isExportingAllCsv ? (
                        <span className="inline-flex items-center gap-2">
                          <Loader2 className="h-4 w-4 animate-spin" /> Exporting All CSV...
                        </span>
                      ) : (
                        "Export All CSV"
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={async () => {
                        if (isExportingAllExcel) return
                        if (downtimeSheetsWithData.length === 0) {
                          toast.error("Tidak ada sheet downtime berisi data untuk diexport")
                          return
                        }

                        setIsExportingAllExcel(true)
                        try {
                          for (const downtimeSheet of downtimeSheetsWithData) {
                            const worksheet = XLSX.utils.aoa_to_sheet(buildDateFormattedAoA(downtimeSheet.aoa, dateDisplayMode))
                            const workbook = XLSX.utils.book_new()
                            XLSX.utils.book_append_sheet(workbook, worksheet, downtimeSheet.sheetName)
                            const filename = buildExportBaseFilename(fileName, downtimeSheet.sheetName)
                            XLSX.writeFile(workbook, `${filename}.xlsx`)
                            await new Promise<void>((resolve) => {
                              window.setTimeout(resolve, 150)
                            })
                          }

                          toast.success("Semua file Excel downtime berhasil diexport", {
                            description: `${downtimeSheetsWithData.length} file diproses satu per satu`,
                          })
                        } finally {
                          setIsExportingAllExcel(false)
                        }
                      }}
                      disabled={isExportingAllExcel || isAutoFitting || downtimeSheetsWithData.length === 0}
                      className="w-full justify-center sm:w-auto"
                    >
                      {isExportingAllExcel ? (
                        <span className="inline-flex items-center gap-2">
                          <Loader2 className="h-4 w-4 animate-spin" /> Exporting All Excel...
                        </span>
                      ) : (
                        "Export All Excel"
                      )}
                    </Button>
                  </>
                ) : null}
                {activePreset === "rp-wafer" && tablePreviewModel ? (
                  <Button
                    type="button"
                    variant="default"
                    onClick={async () => {
                      if (!user || !tablePreviewModel) return
                      setIsSavingToDb(true)
                      if (!reportMonth) {
                        toast.error("Pilih bulan verifikasi terlebih dahulu")
                        setIsSavingToDb(false)
                        return
                      }
                      if (rpNeedsResanitize) {
                        toast.error("Preview RP belum sinkron. Klik Apply Sanitizer dulu.")
                        setIsSavingToDb(false)
                        return
                      }
                      if (!hasDataRows) {
                        toast.error("Tidak ada data pada bulan ini. Simpan diblokir.")
                        setIsSavingToDb(false)
                        return
                      }

                      const payload = {
                        aoa: serializeAoa(tablePreviewModel.aoa as unknown[][]),
                        metadata: {
                          fileName: fileName,
                          presetId: activePreset,
                          monthKey: reportMonth,
                          weekMode: weekGroupingMode,
                          customEndDays: weekGroupingMode === "custom" ? weekGroupingCustomEndDays : [],
                          sheetName: sheet,
                          rowCount: tablePreviewModel.aoa.length,
                          colCount: tablePreviewModel.aoa.length > 0 ? tablePreviewModel.aoa[0].length : 0,
                        },
                        savedBy: {
                          uid: user.uid,
                          fullName: userProfile?.fullName ?? undefined,
                        },
                      }
                      const { error } =
                        rpPlanSource === "awal"
                          ? await saveRpWaferAwalByMonth(projectId, reportMonth, payload)
                          : await saveRpWaferByMonth(projectId, reportMonth, payload)
                      setIsSavingToDb(false)
                      if (error) {
                        toast.error("Gagal menyimpan ke database", { description: error })
                      } else {
                        toast.success(`Data ${rpPlanSource === "awal" ? "RP Awal" : "RP Update"} berhasil disimpan ke database`)
                        const serializedAoaData = serializeAoa(tablePreviewModel.aoa as unknown[][])
                        const items = extractUniqueItems(serializedAoaData)
                        const saveItems = rpPlanSource === "awal" ? saveRpWaferAwalItems : saveRpWaferItems
                        saveItems(projectId, {
                          items,
                          metadata: { presetId: activePreset, fileName, monthKey: reportMonth, itemCount: items.length },
                          savedBy: { uid: user.uid, fullName: userProfile?.fullName ?? undefined },
                        }).catch(() => toast.error("Gagal menyimpan item database"))
                      }
                    }}
                    disabled={isSavingToDb || !user || !hasDataRows || rpNeedsResanitize}
                    className="w-full justify-center sm:w-auto"
                  >
                    {isSavingToDb ? (
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" /> Menyimpan...
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-2">
                        <Database className="h-4 w-4" /> Simpan {rpPlanSource === "awal" ? "RP Awal" : "RP Update"}
                      </span>
                    )}
                  </Button>
                ) : null}
                {activePreset === "lhp-input-fg" && tablePreviewModel ? (
                  <Button
                    type="button"
                    variant="default"
                    onClick={async () => {
                      if (!user || !tablePreviewModel || !lhpPershiftTableData) return
                      setIsSavingToDb(true)
                      if (!reportMonth) {
                        toast.error("Pilih bulan verifikasi terlebih dahulu")
                        setIsSavingToDb(false)
                        return
                      }
                      if (!hasDataRows) {
                        toast.error("Tidak ada data pada bulan ini. Simpan diblokir.")
                        setIsSavingToDb(false)
                        return
                      }
                      const savedBy = {
                        uid: user.uid,
                        fullName: userProfile?.fullName ?? undefined,
                      }
                      const saveOperations = [
                        saveLhpInputFgByMonth(projectId, reportMonth, {
                          aoa: serializeAoa(tablePreviewModel.aoa as unknown[][]),
                          metadata: {
                            fileName: fileName,
                            presetId: activePreset,
                            monthKey: reportMonth,
                            weekMode: weekGroupingMode,
                            customEndDays: weekGroupingMode === "custom" ? weekGroupingCustomEndDays : [],
                            sheetName: sheet,
                            rowCount: tablePreviewModel.aoa.length,
                            colCount: tablePreviewModel.aoa.length > 0 ? tablePreviewModel.aoa[0].length : 0,
                          },
                          savedBy,
                        }),
                        saveLhpInputFgPershiftByMonth(projectId, reportMonth, {
                          aoa: serializeAoa(lhpPershiftTableData.aoa as unknown[][]),
                          metadata: {
                            fileName: fileName,
                            presetId: activePreset,
                            monthKey: reportMonth,
                            weekMode: weekGroupingMode,
                            customEndDays: weekGroupingMode === "custom" ? weekGroupingCustomEndDays : [],
                            sheetName: lhpPershiftTableData.preview.sheetName,
                            rowCount: lhpPershiftTableData.aoa.length,
                            colCount: lhpPershiftTableData.aoa[0]?.length ?? 0,
                          },
                          savedBy,
                        }),
                      ]
                      if (workbook) {
                        const codingGrRows = await extractLhpCodingGrRows(workbook)
                        if (codingGrRows.length > 0) {
                          const codingGrAoa = buildAoAFromLhpCodingGrRows(codingGrRows)
                          saveOperations.push(
                            saveLhpCodingGrByMonth(projectId, reportMonth, {
                              aoa: codingGrAoa,
                              metadata: {
                                fileName,
                                presetId: activePreset,
                                monthKey: reportMonth,
                                sheetName: "coding gr",
                                rowCount: codingGrAoa.length,
                                colCount: codingGrAoa[0]?.length ?? 0,
                              },
                              savedBy,
                            }),
                          )
                        }
                      }
                      const results = await Promise.all(saveOperations)
                      setIsSavingToDb(false)
                      const saveError = results.find((result) => result.error)?.error
                      if (saveError) {
                        toast.error("Gagal menyimpan ke database", { description: saveError })
                      } else {
                        toast.success("Data LHP Input FG, Pershift, dan Coding GR berhasil disimpan ke Rekap Data")
                        const serializedAoaData = serializeAoa(tablePreviewModel.aoa as unknown[][])
                        const items = extractUniqueItems(serializedAoaData)
                        saveLhpInputFgItems(projectId, {
                          items,
                          metadata: { presetId: activePreset, fileName, monthKey: reportMonth, itemCount: items.length },
                          savedBy,
                        }).catch(() => toast.error("Gagal menyimpan item database"))
                      }
                    }}
                    disabled={isSavingToDb || !user || !hasDataRows || !lhpPershiftTableData}
                    className="w-full justify-center sm:w-auto"
                  >
                    {isSavingToDb ? (
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" /> Menyimpan...
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-2">
                        <Database className="h-4 w-4" /> Simpan LHP + Pershift
                      </span>
                    )}
                  </Button>
                ) : null}
                {activePreset === "eepe" && isEepeMonthlyPivot && tablePreviewModel ? (
                  <Button
                    type="button"
                    variant="default"
                    onClick={async () => {
                      if (!user || !tablePreviewModel) return
                      setIsSavingToDb(true)
                      if (!reportMonth) {
                        toast.error("Pilih bulan verifikasi terlebih dahulu")
                        setIsSavingToDb(false)
                        return
                      }
                      if (!hasDataRows) {
                        toast.error("Tidak ada data pada bulan ini. Simpan diblokir.")
                        setIsSavingToDb(false)
                        return
                      }
                      const { error } = await saveEepePershiftMonthlyByMonth(projectId, reportMonth, {
                        aoa: serializeAoa(tablePreviewModel.aoa as unknown[][]),
                        metadata: {
                          fileName: fileName,
                          presetId: activePreset,
                          monthKey: reportMonth,
                          weekMode: weekGroupingMode,
                          customEndDays: weekGroupingMode === "custom" ? weekGroupingCustomEndDays : [],
                          sheetName: sheet,
                          rowCount: tablePreviewModel.aoa.length,
                          colCount: tablePreviewModel.aoa.length > 0 ? tablePreviewModel.aoa[0].length : 0,
                        },
                        savedBy: {
                          uid: user.uid,
                          fullName: userProfile?.fullName ?? undefined,
                        },
                      })
                      setIsSavingToDb(false)
                      if (error) {
                        toast.error("Gagal menyimpan ke database", { description: error })
                      } else {
                        toast.success("Data EEPE berhasil disimpan ke database")
                      }
                    }}
                    disabled={isSavingToDb || !user || !hasDataRows}
                    className="w-full justify-center sm:w-auto"
                  >
                    {isSavingToDb ? (
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" /> Menyimpan...
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-2">
                        <Database className="h-4 w-4" /> Simpan ke Database
                      </span>
                    )}
                  </Button>
                ) : null}
                {activePreset === "eepe-per-gramasi" && isEepePerGramasiMonthlyPivot && tablePreviewModel ? (
                  <Button
                    type="button"
                    variant="default"
                    onClick={async () => {
                      if (!user || !tablePreviewModel) return
                      setIsSavingToDb(true)
                      if (!reportMonth) {
                        toast.error("Pilih bulan verifikasi terlebih dahulu")
                        setIsSavingToDb(false)
                        return
                      }
                      if (!hasDataRows) {
                        toast.error("Tidak ada data pada bulan ini. Simpan diblokir.")
                        setIsSavingToDb(false)
                        return
                      }
                      const { error } = await saveEepePerGramasiMonthlyByMonth(projectId, reportMonth, {
                        aoa: serializeAoa(tablePreviewModel.aoa as unknown[][]),
                        metadata: {
                          fileName,
                          presetId: activePreset,
                          monthKey: reportMonth,
                          weekMode: weekGroupingMode,
                          customEndDays: weekGroupingMode === "custom" ? weekGroupingCustomEndDays : [],
                          sheetName: sheet,
                          rowCount: tablePreviewModel.aoa.length,
                          colCount: tablePreviewModel.aoa[0]?.length ?? 0,
                        },
                        savedBy: {
                          uid: user.uid,
                          fullName: userProfile?.fullName ?? undefined,
                        },
                      })
                      setIsSavingToDb(false)
                      if (error) {
                        toast.error("Gagal menyimpan ke database", { description: error })
                      } else {
                        toast.success("Data EEPE Per Gramasi berhasil disimpan ke database")
                      }
                    }}
                    disabled={isSavingToDb || !user || !hasDataRows}
                    className="w-full justify-center sm:w-auto"
                  >
                    {isSavingToDb ? (
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" /> Menyimpan...
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-2">
                        <Database className="h-4 w-4" /> Simpan ke Database
                      </span>
                    )}
                  </Button>
                ) : null}
                {activePreset === "eepe-manual" && isEepeManualMonthlyPivot && tablePreviewModel ? (
                  <Button
                    type="button"
                    variant="default"
                    onClick={async () => {
                      if (!user || !tablePreviewModel || !eepeManualPershiftTableData || !eepeManualPpicPershiftTableData) return
                      setIsSavingToDb(true)
                      if (!reportMonth) {
                        toast.error("Pilih bulan verifikasi terlebih dahulu")
                        setIsSavingToDb(false)
                        return
                      }
                      if (!hasDataRows) {
                        toast.error("Tidak ada data pada bulan ini. Simpan diblokir.")
                        setIsSavingToDb(false)
                        return
                      }
                      const [manualResult, pershiftResult, ppicResult] = await Promise.all([
                        saveEepeManualMonthlyByMonth(projectId, reportMonth, {
                          aoa: serializeAoa(tablePreviewModel.aoa as unknown[][]),
                          metadata: {
                            fileName: fileName,
                            presetId: activePreset,
                            monthKey: reportMonth,
                            weekMode: weekGroupingMode,
                            customEndDays: weekGroupingMode === "custom" ? weekGroupingCustomEndDays : [],
                            sheetName: sheet,
                            rowCount: tablePreviewModel.aoa.length,
                            colCount: tablePreviewModel.aoa.length > 0 ? tablePreviewModel.aoa[0].length : 0,
                          },
                          savedBy: {
                            uid: user.uid,
                            fullName: userProfile?.fullName ?? undefined,
                          },
                        }),
                        saveEepeManualPershiftMonthlyByMonth(projectId, reportMonth, {
                          aoa: serializeAoa(eepeManualPershiftTableData.aoa as unknown[][]),
                          metadata: {
                            fileName: fileName,
                            presetId: activePreset,
                            monthKey: reportMonth,
                            weekMode: weekGroupingMode,
                            customEndDays: weekGroupingMode === "custom" ? weekGroupingCustomEndDays : [],
                            sheetName: eepeManualPershiftTableData.preview.sheetName,
                            rowCount: eepeManualPershiftTableData.aoa.length,
                            colCount: eepeManualPershiftTableData.aoa.length > 0 ? eepeManualPershiftTableData.aoa[0].length : 0,
                          },
                          savedBy: {
                            uid: user.uid,
                            fullName: userProfile?.fullName ?? undefined,
                          },
                        }),
                        saveEepeManualPpicPershiftMonthlyByMonth(projectId, reportMonth, {
                          aoa: serializeAoa(eepeManualPpicPershiftTableData.aoa as unknown[][]),
                          metadata: {
                            fileName: fileName,
                            presetId: activePreset,
                            monthKey: reportMonth,
                            weekMode: weekGroupingMode,
                            customEndDays: weekGroupingMode === "custom" ? weekGroupingCustomEndDays : [],
                            sheetName: eepeManualPpicPershiftTableData.preview.sheetName,
                            rowCount: eepeManualPpicPershiftTableData.aoa.length,
                            colCount: eepeManualPpicPershiftTableData.aoa.length > 0 ? eepeManualPpicPershiftTableData.aoa[0].length : 0,
                          },
                          savedBy: {
                            uid: user.uid,
                            fullName: userProfile?.fullName ?? undefined,
                          },
                        }),
                      ])
                      setIsSavingToDb(false)
                      if (manualResult.error || pershiftResult.error || ppicResult.error) {
                        toast.error("Gagal menyimpan ke database", {
                          description: manualResult.error ?? pershiftResult.error ?? ppicResult.error ?? undefined,
                        })
                      } else {
                        toast.success("Data EEPE Manual, EEPE Manual (Pershift), dan EEPE Pershift PPIC berhasil disimpan ke database")
                      }
                    }}
                    disabled={isSavingToDb || !user || !hasDataRows || !eepeManualPershiftTableData || !eepeManualPpicPershiftTableData}
                    className="w-full justify-center sm:w-auto"
                  >
                    {isSavingToDb ? (
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" /> Menyimpan...
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-2">
                        <Database className="h-4 w-4" /> Simpan Manual + Pershift + PPIC
                      </span>
                    )}
                  </Button>
                ) : null}
                {activePreset === "bp-rekap-bs" && tablePreviewModel ? (
                  <Button
                    type="button"
                    variant="default"
                    onClick={async () => {
                      if (!user || !tablePreviewModel) return
                      setIsSavingToDb(true)
                      if (!reportMonth) {
                        toast.error("Pilih bulan verifikasi terlebih dahulu")
                        setIsSavingToDb(false)
                        return
                      }
                      if (!hasDataRows) {
                        toast.error("Tidak ada data pada bulan ini. Simpan diblokir.")
                        setIsSavingToDb(false)
                        return
                      }
                      const { error } = await saveBpRekapBsByMonth(projectId, reportMonth, {
                        aoa: serializeAoa(tablePreviewModel.aoa as unknown[][]),
                        metadata: {
                          fileName: fileName,
                          presetId: activePreset,
                          monthKey: reportMonth,
                          weekMode: weekGroupingMode,
                          customEndDays: weekGroupingMode === "custom" ? weekGroupingCustomEndDays : [],
                          sheetName: sheet,
                          rowCount: tablePreviewModel.aoa.length,
                          colCount: tablePreviewModel.aoa.length > 0 ? tablePreviewModel.aoa[0].length : 0,
                        },
                        savedBy: {
                          uid: user.uid,
                          fullName: userProfile?.fullName ?? undefined,
                        },
                      })
                      setIsSavingToDb(false)
                      if (error) {
                        toast.error("Gagal menyimpan ke database", { description: error })
                      } else {
                        toast.success("Data BP Rekap BS berhasil disimpan ke database")
                      }
                    }}
                    disabled={isSavingToDb || !user || !hasDataRows}
                    className="w-full justify-center sm:w-auto"
                  >
                    {isSavingToDb ? (
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" /> Menyimpan...
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-2">
                        <Database className="h-4 w-4" /> Simpan ke Database
                      </span>
                    )}
                  </Button>
                ) : null}
                {activePreset === "estimasi-bs" && tablePreviewModel ? (
                  <Button
                    type="button"
                    variant="default"
                    onClick={async () => {
                      if (!user || !tablePreviewModel) return
                      setIsSavingToDb(true)
                      if (!reportMonth) {
                        toast.error("Pilih bulan verifikasi terlebih dahulu")
                        setIsSavingToDb(false)
                        return
                      }
                      if (!hasDataRows) {
                        toast.error("Tidak ada data pada bulan ini. Simpan diblokir.")
                        setIsSavingToDb(false)
                        return
                      }
                      const { error } = await saveEstimasiBsByMonth(projectId, reportMonth, {
                        aoa: serializeAoa(tablePreviewModel.aoa as unknown[][]),
                        metadata: {
                          fileName: fileName,
                          presetId: activePreset,
                          monthKey: reportMonth,
                          sheetName: sheet,
                          rowCount: tablePreviewModel.aoa.length,
                          colCount: tablePreviewModel.aoa.length > 0 ? tablePreviewModel.aoa[0].length : 0,
                        },
                        savedBy: {
                          uid: user.uid,
                          fullName: userProfile?.fullName ?? undefined,
                        },
                      })
                      setIsSavingToDb(false)
                      if (error) {
                        toast.error("Gagal menyimpan ke database", { description: error })
                      } else {
                        toast.success("Data Estimasi BS berhasil disimpan ke database")
                      }
                    }}
                    disabled={isSavingToDb || !user || !hasDataRows}
                    className="w-full justify-center sm:w-auto"
                  >
                    {isSavingToDb ? (
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" /> Menyimpan...
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-2">
                        <Database className="h-4 w-4" /> Simpan ke Database
                      </span>
                    )}
                  </Button>
                ) : null}
                {activePreset === "mpp" && hasMppExtraction ? (
                  <Button
                    type="button"
                    variant="default"
                    onClick={async () => {
                      if (!user || !mppExtractionResult) return
                      setIsSavingToDb(true)
                      try {
                        const monthKey = mppExtractionResult.monthKey
                        if (!monthKey) {
                          toast.error("Month MPP tidak valid")
                          return
                        }

                        if (reportMonth && reportMonth !== monthKey) {
                          toast.error("Month MPP tidak sinkron dengan bulan verifikasi")
                          return
                        }

                        if (!mppExtractionResult.rows.length) {
                          toast.error("Tidak ada data MPP NJP (karton) yang valid untuk disimpan")
                          return
                        }

                        if (!reportMonth) {
                          toast.error("Pilih bulan verifikasi terlebih dahulu")
                          return
                        }

                        const savedBy = {
                          uid: user.uid,
                          fullName: userProfile?.fullName ?? undefined,
                        }
                        const rencanaRows = mppExtractionResult.datasets["MPP Rencana"]
                        const realRows = mppExtractionResult.datasets["MPP Real"]

                        const rencanaPivot = buildMppMonthlyPivot(rencanaRows, {
                          monthKey,
                          datasetName: "MPP Rencana",
                          weeklyOptions: {
                            mode: weekGroupingMode,
                            customEndDays: weekGroupingMode === "custom" ? weekGroupingCustomEndDays : [],
                          },
                        })

                        const realPivot = buildMppMonthlyPivot(realRows, {
                          monthKey,
                          datasetName: "MPP Real",
                          weeklyOptions: {
                            mode: weekGroupingMode,
                            customEndDays: weekGroupingMode === "custom" ? weekGroupingCustomEndDays : [],
                          },
                        })

                        const rencanaResult = await saveMppRencanaByMonth(projectId, monthKey, {
                          aoa: serializeAoa(rencanaPivot.aoa as unknown[][]),
                          metadata: {
                            fileName,
                            presetId: "mpp",
                            monthKey,
                            weekMode: weekGroupingMode,
                            customEndDays: weekGroupingMode === "custom" ? weekGroupingCustomEndDays : [],
                            sheetName: mppExtractionResult.sheetName,
                            rowCount: rencanaPivot.rowCount,
                            colCount: rencanaPivot.colCount,
                          },
                          savedBy,
                        })
                        const realResult = await saveMppRealByMonth(projectId, monthKey, {
                          aoa: serializeAoa(realPivot.aoa as unknown[][]),
                          metadata: {
                            fileName,
                            presetId: "mpp",
                            monthKey,
                            weekMode: weekGroupingMode,
                            customEndDays: weekGroupingMode === "custom" ? weekGroupingCustomEndDays : [],
                            sheetName: mppExtractionResult.sheetName,
                            rowCount: realPivot.rowCount,
                            colCount: realPivot.colCount,
                          },
                          savedBy,
                        })
                        if (rencanaResult.error && realResult.error) {
                          toast.error("Gagal menyimpan MPP Rencana dan MPP Real", {
                            description: `${rencanaResult.error} | ${realResult.error}`,
                          })
                          return
                        }

                        if (rencanaResult.error) {
                          toast.error("MPP Real berhasil disimpan, tetapi gagal menyimpan MPP Rencana", {
                            description: rencanaResult.error,
                          })
                          return
                        }

                        if (realResult.error) {
                          toast.error("MPP Rencana berhasil disimpan, tetapi gagal menyimpan MPP Real", {
                            description: realResult.error,
                          })
                          return
                        }

                        toast.success("Data MPP Rencana dan MPP Real berhasil disimpan ke database")
                      } catch (saveError) {
                        toast.error("Gagal memproses simpan MPP. Periksa marker/header MPP Real dan MPP Rencana, lalu coba lagi.", {
                          description: saveError instanceof Error ? saveError.message : "Terjadi error saat memproses data MPP",
                        })
                      } finally {
                        setIsSavingToDb(false)
                      }
                    }}
                    disabled={isSavingToDb || !user || !hasMppExtraction}
                    className="w-full justify-center sm:w-auto"
                  >
                    {isSavingToDb ? (
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" /> Menyimpan...
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-2">
                        <Database className="h-4 w-4" /> Simpan MPP Rencana + MPP Real
                      </span>
                    )}
                  </Button>
                ) : null}
                {activePreset === "attendance" && tablePreviewModel ? (
                  <Button
                    type="button"
                    variant="default"
                    onClick={async () => {
                      if (!user || !tablePreviewModel) return
                      setIsSavingToDb(true)
                      const monthKey = deriveMonthKeyFromAttendanceAoA(tablePreviewModel.aoa as unknown as (string | number | null)[][]) ?? reportMonth
                      if (!monthKey) {
                        toast.error("Tidak dapat menentukan bulan dari data Attendance")
                        setIsSavingToDb(false)
                        return
                      }
                      const savedBy = {
                        uid: user.uid,
                        fullName: userProfile?.fullName ?? undefined,
                      }
                      const { error } = await saveAttendanceByMonth(projectId, monthKey, {
                        aoa: serializeAoa(tablePreviewModel.aoa as unknown[][]),
                        metadata: {
                          fileName,
                          presetId: activePreset,
                          monthKey,
                          weekMode: "auto",
                          customEndDays: [],
                          sheetName: sheet,
                          rowCount: tablePreviewModel.aoa.length,
                          colCount: tablePreviewModel.aoa.length > 0 ? tablePreviewModel.aoa[0].length : 0,
                        },
                        savedBy,
                      })
                      setIsSavingToDb(false)
                      if (error) {
                        toast.error("Gagal menyimpan ke database", { description: error })
                      } else {
                        toast.success("Data Attendance berhasil disimpan ke database")
                      }
                    }}
                    disabled={isSavingToDb || !user || !hasDataRows}
                    className="w-full justify-center sm:w-auto"
                  >
                    {isSavingToDb ? (
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" /> Menyimpan...
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-2">
                        <Database className="h-4 w-4" /> Simpan ke Database
                      </span>
                    )}
                  </Button>
                ) : null}
                {activePreset === "attendance-manual" && tablePreviewModel ? (
                  <Button
                    type="button"
                    variant="default"
                    onClick={async () => {
                      if (!user || !tablePreviewModel) return
                      setIsSavingToDb(true)
                      if (!reportMonth) {
                        toast.error("Pilih bulan verifikasi terlebih dahulu")
                        setIsSavingToDb(false)
                        return
                      }
                      const savedBy = {
                        uid: user.uid,
                        fullName: userProfile?.fullName ?? undefined,
                      }
                      const { error } = await saveAttendanceManualByMonth(projectId, reportMonth, {
                        aoa: serializeAoa(tablePreviewModel.aoa as unknown[][]),
                        metadata: {
                          fileName,
                          presetId: activePreset,
                          monthKey: reportMonth,
                          weekMode: "auto",
                          customEndDays: [],
                          sheetName: sheet,
                          rowCount: tablePreviewModel.aoa.length,
                          colCount: tablePreviewModel.aoa.length > 0 ? tablePreviewModel.aoa[0].length : 0,
                        },
                        savedBy,
                      })
                      setIsSavingToDb(false)
                      if (error) {
                        toast.error("Gagal menyimpan ke database", { description: error })
                      } else {
                        toast.success("Data Attendance Manual berhasil disimpan ke database")
                      }
                    }}
                    disabled={isSavingToDb || !user || !hasDataRows}
                    className="w-full justify-center sm:w-auto"
                  >
                    {isSavingToDb ? (
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" /> Menyimpan...
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-2">
                        <Database className="h-4 w-4" /> Simpan ke Database
                      </span>
                    )}
                  </Button>
                ) : null}
                {activePreset === "employee-database" && tablePreviewModel ? (
                  <Button
                    type="button"
                    variant="default"
                    onClick={async () => {
                      if (!user || !tablePreviewModel) return
                      setIsSavingToDb(true)
                      const monthKey = reportMonth || new Date().toISOString().slice(0, 7)
                      const savedBy = {
                        uid: user.uid,
                        fullName: userProfile?.fullName ?? undefined,
                      }
                      const { error } = await saveEmployeeDatabaseByMonth(projectId, monthKey, {
                        aoa: serializeAoa(tablePreviewModel.aoa as unknown[][]),
                        metadata: {
                          fileName,
                          presetId: activePreset,
                          monthKey,
                          weekMode: "auto",
                          customEndDays: [],
                          sheetName: sheet,
                          rowCount: tablePreviewModel.aoa.length,
                          colCount: tablePreviewModel.aoa.length > 0 ? tablePreviewModel.aoa[0].length : 0,
                        },
                        savedBy,
                      })
                      setIsSavingToDb(false)
                      if (error) {
                        toast.error("Gagal menyimpan ke database", { description: error })
                      } else {
                        toast.success("Data Employee Database berhasil disimpan ke database")
                      }
                    }}
                    disabled={isSavingToDb || !user || !hasDataRows}
                    className="w-full justify-center sm:w-auto"
                  >
                    {isSavingToDb ? (
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" /> Menyimpan...
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-2">
                        <Database className="h-4 w-4" /> Simpan Employee Database
                      </span>
                    )}
                  </Button>
                ) : null}
                {activePreset === "oee-entry" && tablePreviewModel ? (
                  <Button
                    type="button"
                    variant="default"
                    onClick={async () => {
                      if (!user || !tablePreviewModel) return
                      setIsSavingToDb(true)
                      if (!reportMonth) {
                        toast.error("Pilih bulan verifikasi terlebih dahulu")
                        setIsSavingToDb(false)
                        return
                      }
                      if (!hasDataRows) {
                        toast.error("Tidak ada data pada bulan ini. Simpan diblokir.")
                        setIsSavingToDb(false)
                        return
                      }
                      const detectedMonth = parseMonthKeyFromFilename(fileName)
                      if (detectedMonth !== reportMonth) {
                        toast.error("Month OEE Entry tidak sinkron dengan bulan verifikasi")
                        setIsSavingToDb(false)
                        return
                      }
                      const savedBy = {
                        uid: user.uid,
                        fullName: userProfile?.fullName ?? undefined,
                      }
                      const { error } = await saveOeeEntryByMonth(projectId, reportMonth, {
                        aoa: serializeAoa(tablePreviewModel.aoa as unknown[][]),
                        metadata: {
                          fileName: fileName,
                          presetId: activePreset,
                          monthKey: reportMonth,
                          weekMode: "auto",
                          customEndDays: [],
                          sheetName: sheet,
                          rowCount: tablePreviewModel.aoa.length,
                          colCount: tablePreviewModel.aoa.length > 0 ? tablePreviewModel.aoa[0].length : 0,
                        },
                        savedBy,
                      })
                      if (error) {
                        setIsSavingToDb(false)
                        toast.error("Gagal menyimpan ke database", { description: error })
                        return
                      }
                      // Save Capacity sheet if available — non-blocking (Entry already saved)
                      if (capacityPreview) {
                        const capacityAoa = buildOeeCapacityAoAFromPreview(capacityPreview).aoa
                        const { error: capacityError } = await saveOeeCapacityByMonth(projectId, reportMonth, {
                          aoa: serializeAoa(capacityAoa as unknown[][]),
                          metadata: {
                            fileName,
                            presetId: activePreset,
                            monthKey: reportMonth,
                            sheetName: capacityPreview.sheetName,
                            rowCount: capacityAoa.length,
                            colCount: capacityAoa.length > 0 ? capacityAoa[0].length : 0,
                          },
                          savedBy,
                        })
                        if (capacityError) {
                          console.error("saveOeeCapacityByMonth error:", capacityError)
                          toast.success("Data OEE Entry berhasil disimpan", {
                            description: "Capacity gagal disimpan: " + capacityError,
                          })
                          setIsSavingToDb(false)
                          return
                        }
                        setIsSavingToDb(false)
                        toast.success("Data OEE Entry & Capacity berhasil disimpan ke database")
                        return
                      }
                      setIsSavingToDb(false)
                      toast.success("Data OEE Entry berhasil disimpan ke database")
                    }}
                    disabled={isSavingToDb || !user || !hasDataRows}
                    className="w-full justify-center sm:w-auto"
                  >
                    {isSavingToDb ? (
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" /> Menyimpan...
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-2">
                        <Database className="h-4 w-4" /> Simpan ke Database
                      </span>
                    )}
                  </Button>
                ) : null}
                {activePreset === "oee-report" && tablePreviewModel ? (
                  <Button
                    type="button"
                    variant="default"
                    onClick={async () => {
                      if (!user || !tablePreviewModel) return
                      setIsSavingToDb(true)
                      if (!reportMonth) {
                        toast.error("Pilih bulan verifikasi terlebih dahulu")
                        setIsSavingToDb(false)
                        return
                      }
                      const { monthKey: selectedMonth, error: monthError } = deriveSingleMonthKeyFromOeeReportAoA(
                        tablePreviewModel.aoa,
                      )
                      if (!selectedMonth) {
                        toast.error(monthError ?? "Month OEE Report tidak ditemukan dari TrxTgl")
                        setIsSavingToDb(false)
                        return
                      }
                      if (selectedMonth !== reportMonth) {
                        toast.error("Month OEE Report tidak sinkron dengan bulan verifikasi")
                        setIsSavingToDb(false)
                        return
                      }
                      if (!hasDataRows) {
                        toast.error("Tidak ada data pada bulan ini. Simpan diblokir.")
                        setIsSavingToDb(false)
                        return
                      }
                      const { error } = await saveOeeReportByMonth(projectId, reportMonth, {
                        aoa: serializeAoa(tablePreviewModel.aoa as unknown[][]),
                        metadata: {
                          fileName: fileName,
                          presetId: activePreset,
                          monthKey: reportMonth,
                          weekMode: "auto",
                          customEndDays: [],
                          sheetName: sheet,
                          rowCount: tablePreviewModel.aoa.length,
                          colCount: tablePreviewModel.aoa.length > 0 ? tablePreviewModel.aoa[0].length : 0,
                        },
                        savedBy: {
                          uid: user.uid,
                          fullName: userProfile?.fullName ?? undefined,
                        },
                      })
                      setIsSavingToDb(false)
                      if (error) {
                        toast.error("Gagal menyimpan ke database", { description: error })
                      } else {
                        toast.success("Data OEE Report berhasil disimpan ke database")
                      }
                    }}
                    disabled={isSavingToDb || !user || !hasDataRows}
                    className="w-full justify-center sm:w-auto"
                  >
                    {isSavingToDb ? (
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" /> Menyimpan...
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-2">
                        <Database className="h-4 w-4" /> Simpan ke Database
                      </span>
                    )}
                  </Button>
                ) : null}
                {activePreset === "oee-master-capacity" && tablePreviewModel ? (
                  <Button
                    type="button"
                    variant="default"
                    onClick={async () => {
                      if (!user || !tablePreviewModel) return
                      setIsSavingToDb(true)
                      if (!reportMonth) {
                        toast.error("Pilih bulan verifikasi terlebih dahulu")
                        setIsSavingToDb(false)
                        return
                      }
                      if (!hasDataRows) {
                        toast.error("Tidak ada data pada bulan ini. Simpan diblokir.")
                        setIsSavingToDb(false)
                        return
                      }
                      const { error } = await saveOeeMasterCapacityByMonth(projectId, reportMonth, {
                        aoa: serializeAoa(tablePreviewModel.aoa as unknown[][]),
                        metadata: {
                          fileName: fileName,
                          presetId: activePreset,
                          monthKey: reportMonth,
                          sheetName: sheet,
                          rowCount: tablePreviewModel.aoa.length,
                          colCount: tablePreviewModel.aoa.length > 0 ? tablePreviewModel.aoa[0].length : 0,
                        },
                        savedBy: {
                          uid: user.uid,
                          fullName: userProfile?.fullName ?? undefined,
                        },
                      })
                      setIsSavingToDb(false)
                      if (error) {
                        toast.error("Gagal menyimpan ke database", { description: error })
                      } else {
                        toast.success("Data OEE Master Capacity berhasil disimpan ke database")
                      }
                    }}
                    disabled={isSavingToDb || !user || !hasDataRows}
                    className="w-full justify-center sm:w-auto"
                  >
                    {isSavingToDb ? (
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" /> Menyimpan...
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-2">
                        <Database className="h-4 w-4" /> Simpan ke Database
                      </span>
                    )}
                  </Button>
                ) : null}
                {activePreset === "downtime" && tablePreviewModel ? (
                  <Button
                    type="button"
                    variant="default"
                    onClick={async () => {
                      if (!user || !tablePreviewModel) return
                      setIsSavingToDb(true)
                      if (!reportMonth) {
                        toast.error("Pilih bulan verifikasi terlebih dahulu")
                        setIsSavingToDb(false)
                        return
                      }
                      const monthKey = parseMonthFromFilename(fileName)
                      if (!monthKey) {
                        toast.error("Month downtime tidak ditemukan dari nama file")
                        setIsSavingToDb(false)
                        return
                      }
                      if (monthKey !== reportMonth) {
                        toast.error("Month downtime tidak sinkron dengan bulan verifikasi")
                        setIsSavingToDb(false)
                        return
                      }

                      if (downtimeSheetsData.length === 0) {
                        toast.error("Data downtime tidak ditemukan. Upload ulang file terlebih dahulu.")
                        setIsSavingToDb(false)
                        return
                      }

                      if (downtimeSheetsWithData.length === 0) {
                        toast.error("Semua sheet downtime kosong. Simpan diblokir.")
                        setIsSavingToDb(false)
                        return
                      }

                      const results = await Promise.all(
                        downtimeSheetsWithData.map(async ({ sheetName: downtimeSheetName, aoa: downtimeAoa }) => {
                          const { error } = await saveDowntimeByMonth(projectId, monthKey, {
                            aoa: serializeAoa(downtimeAoa as unknown[][]),
                            metadata: {
                              fileName,
                              presetId: activePreset,
                              monthKey,
                              weekMode: "auto",
                              sheetName: downtimeSheetName,
                              rowCount: downtimeAoa.length,
                              colCount: downtimeAoa[0]?.length ?? 0,
                            },
                            savedBy: {
                              uid: user.uid,
                              fullName: userProfile?.fullName ?? undefined,
                            },
                          })

                          return {
                            sheetName: downtimeSheetName,
                            error,
                          }
                        }),
                      )
                      const dtOvenResult = dtOvenAoa
                        ? await saveDtOvenByMonth(projectId, monthKey, {
                          aoa: dtOvenAoa,
                          metadata: {
                            fileName,
                            presetId: activePreset,
                            monthKey,
                            sheetName: "DT Oven",
                            rowCount: dtOvenAoa.length,
                            colCount: dtOvenAoa[0]?.length ?? 0,
                          },
                          savedBy: {
                            uid: user.uid,
                            fullName: userProfile?.fullName ?? undefined,
                          },
                        })
                        : null

                      setIsSavingToDb(false)

                      const failedSheets = results.filter((result) => result.error)
                      const successCount = results.length - failedSheets.length
                      const skippedCount = downtimeSheetsData.length - downtimeSheetsWithData.length

                      if (successCount > 0) {
                        const summary = [
                          `${successCount} sheet berhasil disimpan`,
                          dtOvenResult && !dtOvenResult.error ? "Downtime Oven tersimpan" : null,
                          skippedCount > 0 ? `${skippedCount} sheet kosong dilewati` : null,
                          failedSheets.length > 0 ? `${failedSheets.length} sheet gagal` : null,
                        ]
                          .filter(Boolean)
                          .join(", ")

                        toast.success("Data downtime berhasil diproses", {
                          description: summary,
                        })
                      }

                      if (failedSheets.length > 0) {
                        toast.error("Sebagian sheet downtime gagal disimpan", {
                          description: failedSheets.map((result) => `${result.sheetName}: ${result.error}`).join(" | "),
                        })
                      }
                      if (dtOvenResult?.error) {
                        toast.error("Downtime Oven gagal disimpan", { description: dtOvenResult.error })
                      }
                    }}
                    disabled={isSavingToDb || !user || downtimeSheetsData.length === 0}
                    className="w-full justify-center sm:w-auto"
                  >
                    {isSavingToDb ? (
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" /> Menyimpan...
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-2">
                        <Database className="h-4 w-4" /> Simpan Semua Downtime
                      </span>
                    )}
                  </Button>
                ) : null}
              </div>

              {autoFitProgress ? (
                <p className="text-xs text-muted-foreground">
                  Auto-fit progress: {autoFitProgress.processed.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / {autoFitProgress.total.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} rows
                </p>
              ) : null}

              {activePreset === "rp-wafer" && rpNeedsResanitize ? (
                <Alert>
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>Preview RP belum sinkron</AlertTitle>
                  <AlertDescription>Pengaturan month/week berubah. Jalankan Apply Sanitizer sebelum simpan ke database.</AlertDescription>
                </Alert>
              ) : null}

              {!hasDataRows ? (
                  <Alert>
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Data bulan kosong</AlertTitle>
                    <AlertDescription>Tidak ada baris data untuk bulan verifikasi. Tombol simpan dinonaktifkan.</AlertDescription>
                  </Alert>
                ) : null}

              {report && report.formulaCellsWithoutCachedValue > 0 ? (
                <Alert><AlertCircle className="h-4 w-4" /><AlertTitle>Formula cached value missing</AlertTitle><AlertDescription>Ditemukan {report.formulaCellsWithoutCachedValue.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} formula cells tanpa cached value.</AlertDescription></Alert>
              ) : null}

              {report ? (
                <Card className="bg-muted/20"><CardHeader className="pb-3"><CardTitle className="text-sm sm:text-base">Sanitizer Report - {report.sheetName}</CardTitle></CardHeader><CardContent><dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-3 sm:text-sm"><Stat label="Rows Written" value={report.rowsWritten} /><Stat label="Cols Written" value={report.colsWritten} /><Stat label="Hidden Rows" value={report.hiddenRowsSkipped} /><Stat label="Hidden Cols" value={report.hiddenColsSkipped} /><Stat label="Empty Dropped" value={report.emptyRowsDropped} /><Stat label="Error Blanked" value={report.errorCellsBlanked} /></dl></CardContent></Card>
              ) : null}

              <VirtualizedGrid
                preview={filteredPreview!}
                density={density}
                jumpRowInput={jumpRowInput}
                jumpColInput={jumpColInput}
                headerMode={headerMode}
                dateDisplayMode={dateDisplayMode}
                columnWidths={columnWidths}
                tableModel={tablePreviewModel}
                getRowClassName={previewGetRowClassName}
                getCellClassName={previewGetCellClassName}
              />
            </>
          )}
        </CardContent>
      </Card>
    </TabsContent>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium text-foreground">{value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</dd>
    </>
  )
}
