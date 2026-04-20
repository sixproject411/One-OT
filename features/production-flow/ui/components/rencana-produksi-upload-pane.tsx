"use client"

import { type ChangeEvent, type Dispatch, type DragEvent, type RefObject, type SetStateAction } from "react"
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Database,
  FileStack,
  Loader2,
  UploadCloud,
} from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TabsContent } from "@/components/ui/tabs"
import { type BundleSlotGroup } from "@/features/production-flow/data/bundle-slot-grouping-config-firestore"
import { type GlobalWeekGroupingMode } from "@/features/production-flow/data/week-grouping-config-firestore"
import {
  DEFAULT_PRODUCTION_FLOW_BUNDLE_SLOT_CONFIG_BY_ID,
  DEFAULT_PRODUCTION_FLOW_BUNDLE_SLOT_CONFIGS,
  DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG,
  resolveUploadPolicy,
  type ProductionFlowBundleSlotId,
  type ProductionFlowPresetId,
  type ProductionFlowBundleSlotConfig,
} from "@/features/production-flow/input/config"
import { type MonthlyPlanPresetId, type MonthlyPlanPresetMode } from "@/features/production-flow/model/presets/preset-registry"
import type { DowntimeSheetName } from "@/features/production-flow/model/presets/downtime-utils"
import { type SanitizerOptions } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { getPresetLabel, toSafeNumber } from "@/features/production-flow/ui/lib/dashboard-utils"
import { cn } from "@/lib/utils"

type LoadStatus = "idle" | "reading" | "ready" | "error"
type SubTab = "upload" | "preview" | "settings"
type RpPlanSource = "update" | "awal"
type UploadMode = "single" | "bundle"
type BundleSlotStatus = "idle" | "ready" | "saving" | "success" | "error"

const MONTH_SELECT_OPTIONS = [
  { value: "01", label: "Januari" },
  { value: "02", label: "Februari" },
  { value: "03", label: "Maret" },
  { value: "04", label: "April" },
  { value: "05", label: "Mei" },
  { value: "06", label: "Juni" },
  { value: "07", label: "Juli" },
  { value: "08", label: "Agustus" },
  { value: "09", label: "September" },
  { value: "10", label: "Oktober" },
  { value: "11", label: "November" },
  { value: "12", label: "Desember" },
] as const

const WEEK_GROUPING_SUPPORTED_PRESETS = [
  "rp-wafer",
  "lhp-input-fg",
  "eepe",
  "eepe-per-gramasi",
  "eepe-manual",
  "bp-rekap-bs",
] as const

const WEEK_GROUPING_SUPPORTED_LABELS = [
  "RP",
  "LHP",
  "EEPE",
  "EEPE Per Gramasi",
  "EEPE Manual",
  "BP",
]

interface BundleSlotSummary {
  monthKey?: string
  rowCount?: number
  colCount?: number
  savedCount?: number
  sheetCount?: number
  detectedPreset?: MonthlyPlanPresetId
  message: string
}

interface BundleSlotState {
  files: File[]
  status: BundleSlotStatus
  error: string | null
  summary: BundleSlotSummary | null
}

interface RencanaProduksiUploadPaneProps {
  uploadMode: UploadMode
  setUploadMode: Dispatch<SetStateAction<UploadMode>>
  inputRef: RefObject<HTMLInputElement | null>
  dragActive: boolean
  setDragActive: Dispatch<SetStateAction<boolean>>
  handleFiles: (files: FileList | null) => Promise<void>
  clear: () => void
  bundleSlots: Record<ProductionFlowBundleSlotId, BundleSlotState>
  bundleProgress: { processed: number; total: number } | null
  bundleFilledCount: number
  bundleStatusCounts: Record<BundleSlotStatus, number>
  bundleSlotGroupingDraft: BundleSlotGroup[]
  isSavingBundle: boolean
  handleBundleSlotFiles: (slotId: ProductionFlowBundleSlotId, files: FileList | null) => void
  clearBundleSlot: (slotId: ProductionFlowBundleSlotId) => void
  clearBundleAll: () => void
  handleSaveBundle: () => void | Promise<void>
  status: LoadStatus
  canPreview: boolean
  setTab: Dispatch<SetStateAction<SubTab>>
  presetMode: MonthlyPlanPresetMode
  setPresetMode: Dispatch<SetStateAction<MonthlyPlanPresetMode>>
  detectedPreset: MonthlyPlanPresetId
  fileName: string
  error: string | null
  activePreset: MonthlyPlanPresetId
  isExtractingLhp: boolean
  reportMonth: string
  setReportMonth: Dispatch<SetStateAction<string>>
  reportMonthOptions: string[]
  weekGroupingMode: GlobalWeekGroupingMode
  setWeekGroupingMode: Dispatch<SetStateAction<GlobalWeekGroupingMode>>
  weekGroupingCustomEndDaysInput: string
  setWeekGroupingCustomEndDaysInput: Dispatch<SetStateAction<string>>
  weekGroupingUpdatedAt: Date | null
  weekGroupingUpdatedByName: string | null
  isSavingWeekGroupingConfig: boolean
  isWeekGroupingDirty: boolean
  saveWeekGroupingConfig: () => void | Promise<void>
  resetWeekGroupingConfig: () => void
  eepeFiles: File[]
  eepeFileSummaries: Array<{
    fileName: string
    dateKey?: string
    monthKey?: string
    lineLabel?: string
    rasa?: string
    status: "ok" | "skipped" | "duplicate"
    reason?: string
  }>
  eepePerGramasiSheetNames: string[]
  eepePerGramasiFileSummaries: Array<{
    fileName: string
    monthKey?: string
    status: "ok" | "skipped"
    reason?: string
  }>
  eepeManualFiles: File[]
  eepeManualFileSummaries: Array<{
    fileName: string
    lineLabel?: string
    rasa?: string
    monthKey?: string
    status: "ok" | "skipped" | "duplicate"
    reason?: string
  }>
  eepeManualDisplayMode: "detail" | "total"
  setEepeManualDisplayMode: Dispatch<SetStateAction<"detail" | "total">>
  rpPlanSource: RpPlanSource
  setRpPlanSource: Dispatch<SetStateAction<RpPlanSource>>
  options: SanitizerOptions
  setOptions: Dispatch<SetStateAction<SanitizerOptions>>
  resanitize: () => void
  hasWorkbook: boolean
  activeLineLabels: string[]
  downtimeSelectedSheet: DowntimeSheetName | ""
  setDowntimeSelectedSheet: Dispatch<SetStateAction<DowntimeSheetName | "">>
  downtimeSheetOptions: DowntimeSheetName[]
  enabledPresets: Set<ProductionFlowPresetId>
}

export function RencanaProduksiUploadPane({
  uploadMode,
  setUploadMode,
  inputRef,
  dragActive,
  setDragActive,
  handleFiles,
  clear,
  bundleSlots,
  bundleProgress,
  bundleFilledCount,
  bundleStatusCounts,
  bundleSlotGroupingDraft,
  isSavingBundle,
  handleBundleSlotFiles,
  clearBundleSlot,
  clearBundleAll,
  handleSaveBundle,
  status,
  canPreview,
  setTab,
  presetMode,
  setPresetMode,
  detectedPreset,
  fileName,
  error,
  activePreset,
  isExtractingLhp,
  reportMonth,
  setReportMonth,
  reportMonthOptions,
  weekGroupingMode,
  setWeekGroupingMode,
  weekGroupingCustomEndDaysInput,
  setWeekGroupingCustomEndDaysInput,
  weekGroupingUpdatedAt,
  weekGroupingUpdatedByName,
  isSavingWeekGroupingConfig,
  isWeekGroupingDirty,
  saveWeekGroupingConfig,
  resetWeekGroupingConfig,
  eepeFiles,
  eepeFileSummaries,
  eepePerGramasiSheetNames,
  eepePerGramasiFileSummaries,
  eepeManualFiles,
  eepeManualFileSummaries,
  eepeManualDisplayMode,
  setEepeManualDisplayMode,
  rpPlanSource,
  setRpPlanSource,
  options,
  setOptions,
  resanitize,
  hasWorkbook,
  activeLineLabels,
  downtimeSelectedSheet,
  setDowntimeSelectedSheet,
  downtimeSheetOptions,
  enabledPresets,
}: RencanaProduksiUploadPaneProps) {
  const isEepeManual = activePreset === "eepe-manual"
  const isEepePerGramasi = activePreset === "eepe-per-gramasi"
  const isAutoMode = presetMode === "auto"
  const uploadPolicy = resolveUploadPolicy(isAutoMode ? "auto" : activePreset)
  const isEepeLike = uploadPolicy.multiple
  const isWeekGroupingSupported = WEEK_GROUPING_SUPPORTED_PRESETS.includes(activePreset as typeof WEEK_GROUPING_SUPPORTED_PRESETS[number])
  const weekGroupingUpdatedText = weekGroupingUpdatedAt
    ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(weekGroupingUpdatedAt)
    : "Belum pernah disimpan"
  const verificationMonthLabel = reportMonth || "Belum dipilih"
  const [selectedYear = "", selectedMonthNumber = ""] = reportMonth.split("-")
  const reportYearOptions = Array.from(
    new Set(
      reportMonthOptions
        .map((option) => option.split("-")[0])
        .filter(Boolean),
    ),
  ).sort()
  const handleReportYearChange = (year: string) => {
    setReportMonth(year && selectedMonthNumber ? `${year}-${selectedMonthNumber}` : "")
  }
  const handleReportMonthNumberChange = (monthNumber: string) => {
    setReportMonth(selectedYear && monthNumber ? `${selectedYear}-${monthNumber}` : "")
  }
  const bundleProgressValue = bundleProgress && bundleProgress.total > 0
    ? (bundleProgress.processed / bundleProgress.total) * 100
    : 0
  const groupedBundleSlots = bundleSlotGroupingDraft
    .map((group) => ({
      ...group,
      slots: group.slotIds
        .map((slotId) => DEFAULT_PRODUCTION_FLOW_BUNDLE_SLOT_CONFIG_BY_ID[slotId])
        .filter((slot) => enabledPresets.has(slot.expectedPreset as ProductionFlowPresetId)),
    }))
    .filter((group) => group.slots.length > 0)

  const renderBundleSlotCard = (slot: ProductionFlowBundleSlotConfig) => {
    const slotState = bundleSlots[slot.id]
    const slotPolicy = resolveUploadPolicy(slot.uploadModeKey)
    const statusTone =
      slotState.status === "success"
        ? "border-emerald-500/40 bg-emerald-500/5"
        : slotState.status === "error"
          ? "border-rose-500/40 bg-rose-500/5"
          : slotState.status === "saving"
            ? "border-primary/40 bg-primary/5"
            : "border-border"

    return (
      <Card key={slot.id} className={cn("overflow-hidden", statusTone)}>
        <CardHeader className="space-y-3 pb-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <CardTitle className="text-sm sm:text-base">{slot.label}</CardTitle>
              <CardDescription>{slot.description}</CardDescription>
            </div>
            <BundleStatusBadge status={slotState.status} />
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <Badge variant="secondary">{slotPolicy.multiple ? "Multi-file" : "Single-file"}</Badge>
            <Badge variant="outline">{slotPolicy.accept}</Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="rounded-lg border bg-muted/20 p-3 text-xs text-muted-foreground">
            <p className="font-medium text-foreground">Target simpan</p>
            <p className="mt-1">{slot.saveTargetLabel}</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor={`bundle-slot-${slot.id}`}>File Upload</Label>
            <Input
              id={`bundle-slot-${slot.id}`}
              type="file"
              accept={slotPolicy.accept}
              multiple={slotPolicy.multiple}
              disabled={isSavingBundle || slotState.status === "saving"}
              onChange={(event) => handleBundleSlotFiles(slot.id, event.target.files)}
            />
            <p className="text-[11px] text-muted-foreground">
              {slotPolicy.multiple ? "Bisa pilih beberapa file sekaligus." : "Gunakan satu file per slot."}
            </p>
          </div>

          {slot.id === "eepe-manual" ? (
            <div className="space-y-2">
              <Label>Tampilan EEPE Manual</Label>
              <Select value={eepeManualDisplayMode} onValueChange={(value) => setEepeManualDisplayMode(value as "detail" | "total") }>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="detail">Rasa + Total</SelectItem>
                  <SelectItem value="total">Total saja</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ) : null}

          <div className="space-y-2 rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-foreground">Ringkasan</span>
              <span>{slotState.files.length} file</span>
            </div>
            {slotState.files.length > 0 ? (
              <div className="space-y-1">
                {slotState.files.slice(0, 4).map((file) => (
                  <p key={file.name} className="truncate">{file.name}</p>
                ))}
                {slotState.files.length > 4 ? <p>+{slotState.files.length - 4} file lainnya</p> : null}
              </div>
            ) : (
              <p>Belum ada file dipilih.</p>
            )}
            {slotState.summary ? (
              <div className="space-y-1 border-t pt-2">
                <p>{slotState.summary.message}</p>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
                  {slotState.summary.monthKey ? <span>Bulan: {slotState.summary.monthKey}</span> : null}
                  {slotState.summary.rowCount ? <span>Rows: {slotState.summary.rowCount}</span> : null}
                  {slotState.summary.colCount ? <span>Cols: {slotState.summary.colCount}</span> : null}
                  {slotState.summary.sheetCount ? <span>Sheets: {slotState.summary.sheetCount}</span> : null}
                  {slotState.summary.savedCount ? <span>Tersimpan: {slotState.summary.savedCount}</span> : null}
                  {slotState.summary.detectedPreset ? <span>Preset: {getPresetLabel(slotState.summary.detectedPreset)}</span> : null}
                </div>
              </div>
            ) : null}
          </div>

          {slotState.error ? (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>{slot.label} gagal diproses</AlertTitle>
              <AlertDescription>{slotState.error}</AlertDescription>
            </Alert>
          ) : null}

          <div className="flex flex-col gap-2 sm:flex-row">
            <Button type="button" variant="outline" onClick={() => clearBundleSlot(slot.id)} disabled={isSavingBundle} className="w-full sm:flex-1">
              Reset Slot
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <TabsContent value="upload" className="space-y-4">
      <Card>
        <CardHeader className="space-y-4">
          <div className="space-y-1">
            <CardTitle className="text-base sm:text-lg">Workflow Upload</CardTitle>
            <CardDescription>
              Pilih mode kerja yang paling nyaman: preview penuh untuk upload satuan, atau bundle upload langsung ke Rekap Data.
            </CardDescription>
          </div>

          <RadioGroup
            value={uploadMode}
            onValueChange={(value) => setUploadMode(value as UploadMode)}
            className="grid grid-cols-1 gap-3 md:grid-cols-2"
          >
            <Label
              htmlFor="upload-mode-single"
              className={cn(
                "flex cursor-pointer flex-col gap-3 rounded-xl border p-4 transition-colors",
                uploadMode === "single" ? "border-primary bg-primary/5" : "border-border hover:border-primary/40",
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <RadioGroupItem id="upload-mode-single" value="single" />
                    <span className="font-medium text-foreground">Single Upload + Preview</span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Cocok untuk cek tabel detail, atur sanitizer, lalu simpan manual per dataset.
                  </p>
                </div>
                <Badge variant="secondary">Preview</Badge>
              </div>
              <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                <span>RP / LHP / EEPE / BP / OEE / Downtime</span>
              </div>
            </Label>

            <Label
              htmlFor="upload-mode-bundle"
              className={cn(
                "flex cursor-pointer flex-col gap-3 rounded-xl border p-4 transition-colors",
                uploadMode === "bundle" ? "border-primary bg-primary/5" : "border-border hover:border-primary/40",
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <RadioGroupItem id="upload-mode-bundle" value="bundle" />
                    <span className="font-medium text-foreground">Bundle Upload Langsung</span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Langsung proses dan simpan ke Firestore untuk semua slot yang terisi.
                  </p>
                </div>
                <Badge variant="outline">Direct</Badge>
              </div>
              <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                <span>{DEFAULT_PRODUCTION_FLOW_BUNDLE_SLOT_CONFIGS.length} Slot: Attendance, Employee DB, RP, LHP, EEPE, BP, OEE, Downtime, dan MPP</span>
              </div>
            </Label>
          </RadioGroup>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,180px)_minmax(0,220px)]">
            <div className="min-w-0 space-y-1">
              <Label>Tahun</Label>
              <Select
                value={selectedYear}
                onValueChange={handleReportYearChange}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Pilih tahun" />
                </SelectTrigger>
                <SelectContent>
                  {reportYearOptions.map((year) => (
                    <SelectItem key={year} value={year}>
                      {year}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="min-w-0 space-y-1">
              <Label>Bulan</Label>
              <Select
                value={selectedMonthNumber}
                onValueChange={handleReportMonthNumberChange}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Pilih bulan" />
                </SelectTrigger>
                <SelectContent>
                  {MONTH_SELECT_OPTIONS.map((month) => (
                    <SelectItem key={month.value} value={month.value}>
                      {month.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
      </Card>

      {uploadMode === "bundle" ? (
        <>
          <Card>
            <CardHeader className="gap-3">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div className="space-y-1">
                  <CardTitle className="text-base sm:text-lg">Bundle Upload ke Rekap Data</CardTitle>
                  <CardDescription>
                    Semua slot ditampilkan agar operator bisa unggah RP Wafer, LHP Oracle, EEPE, EEPE Manual, BP, OEE, dan Downtime dalam satu layar yang responsif.
                  </CardDescription>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Badge variant="secondary">Terisi {bundleFilledCount}</Badge>
                  <Badge variant="outline">Berhasil {bundleStatusCounts.success}</Badge>
                  <Badge variant="outline">Error {bundleStatusCounts.error}</Badge>
                </div>
              </div>

              {bundleProgress ? (
                <div className="space-y-2 rounded-lg border bg-muted/30 p-3">
                  <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                    <span>Progress bundle</span>
                    <span>
                      {bundleProgress.processed}/{bundleProgress.total} slot
                    </span>
                  </div>
                  <Progress value={bundleProgressValue} className="h-2" />
                </div>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                <Button
                  type="button"
                  onClick={() => void handleSaveBundle()}
                  disabled={isSavingBundle || bundleFilledCount === 0}
                  className="w-full sm:w-auto"
                >
                  {isSavingBundle ? (
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" /> Proses & Simpan...
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-2">
                      <Database className="h-4 w-4" /> Proses & Simpan Slot Terisi
                    </span>
                  )}
                </Button>
                <Button type="button" variant="outline" onClick={clearBundleAll} disabled={isSavingBundle} className="w-full sm:w-auto">
                  Clear Semua Slot
                </Button>
                <p className="text-xs text-muted-foreground">
                  Slot yang gagal tidak memblokir slot lain. Verifikasi akhir dilakukan lewat tab Rekap Data.
                </p>
              </div>

              <div className="space-y-4">
                {groupedBundleSlots.length > 0 ? (
                  groupedBundleSlots.map((group) => (
                    <div key={group.id} className="space-y-3 rounded-xl border p-3 sm:p-4">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div className="space-y-1">
                          <h3 className="text-sm font-semibold sm:text-base">{group.name}</h3>
                          <p className="text-xs text-muted-foreground">
                            {group.slots.length} slot aktif di grup ini.
                          </p>
                        </div>
                        <Badge variant="outline" className="w-fit">{group.slots.length} slot</Badge>
                      </div>
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
                        {group.slots.map((slot) => renderBundleSlotCard(slot))}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
                    Tidak ada slot bundle aktif. Periksa preset visibility atau grouping di tab Settings.
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-base sm:text-lg">Upload File</CardTitle>
            <CardDescription>
              Drag &amp; drop file {uploadPolicy.accept}. Data akan diproses otomatis - hanya nilai final yang diambil, baris dan kolom tersembunyi dilewati.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div
              role="button"
              tabIndex={0}
              onDragOver={(event) => {
                event.preventDefault()
                setDragActive(true)
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={async (event: DragEvent<HTMLDivElement>) => {
                event.preventDefault()
                setDragActive(false)
                await handleFiles(event.dataTransfer.files)
              }}
              onClick={() => inputRef.current?.click()}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault()
                  inputRef.current?.click()
                }
              }}
              className={cn(
                "rounded-xl border border-dashed p-5 text-center transition-colors",
                dragActive ? "border-primary bg-primary/5" : "border-border hover:border-primary/50",
              )}
            >
              <UploadCloud className="mx-auto h-6 w-6 text-muted-foreground" />
              <p className="mt-3 text-sm font-medium">Drop file {uploadPolicy.accept} di sini</p>
              <p className="text-xs text-muted-foreground">atau klik untuk pilih file</p>
              <input
                ref={inputRef}
                type="file"
                accept={uploadPolicy.accept}
                multiple={uploadPolicy.multiple}
                className="hidden"
                onChange={async (event: ChangeEvent<HTMLInputElement>) => handleFiles(event.target.files)}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" onClick={() => inputRef.current?.click()} className="w-full justify-center sm:w-auto">
                {uploadPolicy.browseLabel}
              </Button>
              <Button variant="ghost" onClick={clear} disabled={status === "reading"} className="w-full justify-center sm:w-auto">
                Clear
              </Button>
              <Button onClick={() => setTab("preview")} disabled={!canPreview} className="w-full justify-center sm:ml-auto sm:w-auto">
                Lihat Preview <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[220px_1fr] sm:items-end">
              <div className="space-y-1">
                <Label>Preset</Label>
                <Select value={presetMode} onValueChange={(value) => setPresetMode(value as MonthlyPlanPresetMode)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="auto">Auto (Recommended)</SelectItem>
                      {enabledPresets.has("attendance") ? <SelectItem value="attendance">Attendance</SelectItem> : null}
                      {enabledPresets.has("attendance-manual") ? <SelectItem value="attendance-manual">Attendance Manual</SelectItem> : null}
                      {enabledPresets.has("rp-wafer") ? <SelectItem value="rp-wafer">RP Wafer</SelectItem> : null}
                      {enabledPresets.has("lhp-input-fg") ? <SelectItem value="lhp-input-fg">LHP Oracle - Input FG</SelectItem> : null}
                      {enabledPresets.has("eepe") ? <SelectItem value="eepe">EEPE</SelectItem> : null}
                      {enabledPresets.has("eepe-per-gramasi") ? <SelectItem value="eepe-per-gramasi">EEPE Per Gramasi</SelectItem> : null}
                      {enabledPresets.has("eepe-manual") ? <SelectItem value="eepe-manual">EEPE Manual</SelectItem> : null}
                      {enabledPresets.has("bp-rekap-bs") ? <SelectItem value="bp-rekap-bs">BP Packing - REKAP_BS</SelectItem> : null}
                      {enabledPresets.has("oee-entry") ? <SelectItem value="oee-entry">OEE Entry</SelectItem> : null}
                      {enabledPresets.has("oee-report") ? <SelectItem value="oee-report">OEE Report</SelectItem> : null}
                      {enabledPresets.has("downtime") ? <SelectItem value="downtime">Downtime</SelectItem> : null}
                      <SelectItem value="none">None (Raw Sanitized)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="text-xs text-muted-foreground">
                Detected preset: <span className="font-medium text-foreground">{getPresetLabel(detectedPreset)}</span>
              </div>
            </div>

            <div className="rounded-md border bg-muted/30 p-3 text-xs text-muted-foreground">
              <p className="font-medium text-foreground">{fileName || "Belum ada file dipilih"}</p>
              <p className="mt-1">
                Status: {status === "reading" ? "Membaca & sanitize..." : status === "ready" ? "Siap" : status === "error" ? "Error" : "Idle"}
              </p>
            </div>

            {status === "error" && error ? (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>Sanitizer Error</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}

            {detectedPreset !== "none" && !enabledPresets.has(detectedPreset as ProductionFlowPresetId) ? (
              <Alert>
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>Preset dinonaktifkan</AlertTitle>
                <AlertDescription>
                  File ini terdeteksi sebagai <span className="font-medium">{getPresetLabel(detectedPreset)}</span>, namun preset tersebut sedang dinonaktifkan.
                  Aktifkan preset di tab <span className="font-medium">Settings</span> untuk menggunakan preset ini.
                </AlertDescription>
              </Alert>
            ) : null}

            <Card className={cn("border-dashed bg-muted/20", !isWeekGroupingSupported && "opacity-60")}>
              <CardHeader className="pb-3">
                <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
                  <div className="space-y-1">
                    <CardTitle className="text-sm sm:text-base">Konfigurasi Week Grouping Global</CardTitle>
                    <CardDescription>
                      {isWeekGroupingSupported
                        ? `Satu konfigurasi dipakai bersama untuk ${WEEK_GROUPING_SUPPORTED_LABELS.join(", ")}.`
                        : `Week grouping tidak tersedia untuk preset "${getPresetLabel(activePreset)}".`}
                    </CardDescription>
                  </div>
                  <div className="text-xs text-muted-foreground md:text-right">
                    <p>Terakhir simpan: {weekGroupingUpdatedText}</p>
                    <p>{weekGroupingUpdatedByName ? `Oleh ${weekGroupingUpdatedByName}` : "Belum ada penyimpan"}</p>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  Konfigurasi untuk bulan: <span className="font-medium text-foreground">{reportMonth}</span>
                </p>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-[minmax(0,180px)_minmax(0,1fr)]">
                  <div className="min-w-0 space-y-1">
                    <Label>Week Grouping</Label>
                    <Select
                      value={weekGroupingMode}
                      onValueChange={(value) => setWeekGroupingMode(value as GlobalWeekGroupingMode)}
                      disabled={!isWeekGroupingSupported}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="auto">Auto (Mon-Sun)</SelectItem>
                        <SelectItem value="custom">Custom (End Days)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="min-w-0 space-y-1">
                    <Label htmlFor="global-custom-end-days">Custom End Days</Label>
                    <Input
                      id="global-custom-end-days"
                      value={weekGroupingCustomEndDaysInput}
                      onChange={(event) => setWeekGroupingCustomEndDaysInput(event.target.value)}
                      placeholder={DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.customEndDaysInputPlaceholder}
                      disabled={!isWeekGroupingSupported || weekGroupingMode !== "custom"}
                    />
                    <p className="text-[11px] text-muted-foreground">
                      {DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.customEndDaysInputHelpText}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                  <Button
                    type="button"
                    onClick={() => void saveWeekGroupingConfig()}
                    disabled={isSavingWeekGroupingConfig || !isWeekGroupingDirty || !isWeekGroupingSupported}
                    className="w-full sm:w-auto"
                  >
                    {isSavingWeekGroupingConfig ? (
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" />Menyimpan...
                      </span>
                    ) : (
                      "Simpan Config"
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={resetWeekGroupingConfig}
                    disabled={isSavingWeekGroupingConfig || !isWeekGroupingDirty || !isWeekGroupingSupported}
                    className="w-full sm:w-auto"
                  >
                    Reset Draft
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    {!isWeekGroupingSupported
                      ? "Week grouping dikunci karena preset tidak mendukung fitur ini."
                      : isWeekGroupingDirty
                        ? "Ada perubahan draft yang belum disimpan ke Firestore."
                        : "Draft sinkron dengan konfigurasi Firestore."}
                  </p>
                </div>
              </CardContent>
            </Card>

            {activePreset === "lhp-input-fg" ? (
              <div className="space-y-3 rounded-lg border p-3">
                <p className="text-sm font-medium">Input FG Extractor</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1 text-xs text-muted-foreground">
                    <Label className="text-xs font-medium text-foreground">Bulan Verifikasi</Label>
                    <p>{verificationMonthLabel}</p>
                    <p>File hanya boleh menghasilkan tepat satu bulan dan harus cocok dengan bulan verifikasi.</p>
                  </div>
                  <div className="space-y-1 text-xs text-muted-foreground">
                    <Label className="text-xs font-medium text-foreground">Active Line Filter</Label>
                    <p>{activeLineLabels.length > 0 ? activeLineLabels.join(", ") : "Belum ada LINE aktif"}</p>
                    <p>Actual Qty minus diperlakukan sebagai kosong.</p>
                    <p>Week grouping mengikuti konfigurasi global.</p>
                  </div>
                </div>
                <Button onClick={resanitize} disabled={!hasWorkbook || status === "reading" || isExtractingLhp} className="w-full">
                  {status === "reading" || isExtractingLhp ? (
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />Extracting Input FG...
                    </span>
                  ) : (
                    "Run Input FG Extract"
                  )}
                </Button>
              </div>
            ) : isEepeLike ? (
              <div className="space-y-3 rounded-lg border p-3">
                <p className="text-sm font-medium">{isEepeManual ? "EEPE Manual Monthly Pivot (REKAP)" : "EEPE Monthly Pivot (PERSHIFT)"}</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1 text-xs text-muted-foreground">
                    <Label className="text-xs font-medium text-foreground">Bulan Verifikasi</Label>
                    <p>{verificationMonthLabel}</p>
                    <p>Semua file akan divalidasi lebih awal dan mismatch bulan langsung ditolak.</p>
                  </div>
                  {isEepeManual ? (
                    <div className="space-y-1 sm:col-span-2 md:col-span-1">
                      <Label>Tampilan EEPE Manual</Label>
                      <Select value={eepeManualDisplayMode} onValueChange={(value) => setEepeManualDisplayMode(value as "detail" | "total")}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="detail">Rasa + Total</SelectItem>
                          <SelectItem value="total">Total saja</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  ) : null}
                  <div className="space-y-1 text-xs text-muted-foreground sm:col-span-2">
                    <Label className="text-xs font-medium text-foreground">{isEepeManual ? "File EEPE Manual" : "File EEPE"}</Label>
                    <p>{(isEepeManual ? eepeManualFiles.length : eepeFiles.length) > 0 ? `${isEepeManual ? eepeManualFiles.length : eepeFiles.length} file dipilih` : "Belum ada file dipilih"}</p>
                    <p>Week grouping mengikuti konfigurasi global.</p>
                    {(isEepeManual ? eepeManualFileSummaries : eepeFileSummaries).length > 0 ? (
                      <div className="mt-2 max-h-40 space-y-2 overflow-auto rounded-md border bg-muted/30 p-2">
                        {(isEepeManual ? eepeManualFileSummaries : eepeFileSummaries).map((summary) => (
                          <div key={summary.fileName} className="flex flex-col gap-1 text-[11px] sm:flex-row sm:items-center sm:justify-between">
                            <span className="font-medium text-foreground">{summary.fileName}</span>
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full px-2 py-0.5",
                                summary.status === "ok"
                                  ? "bg-emerald-500/10 text-emerald-700"
                                  : summary.status === "duplicate"
                                    ? "bg-amber-500/10 text-amber-700"
                                    : "bg-rose-500/10 text-rose-700",
                              )}
                            >
                              {summary.status === "ok" ? "OK" : summary.status === "duplicate" ? "Duplikat" : "Skipped"}
                              {summary.monthKey ? ` • ${summary.monthKey}` : ""}
                              {summary.lineLabel ? ` • LINE ${summary.lineLabel}` : ""}
                              {summary.rasa ? ` • ${summary.rasa}` : ""}
                            </span>
                            {summary.reason ? <span className="text-muted-foreground">{summary.reason}</span> : null}
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
                <Button onClick={resanitize} disabled={(isEepeManual ? eepeManualFiles.length : eepeFiles.length) === 0 || status === "reading"} className="w-full">
                  {status === "reading" ? (
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />Building Pivot...
                    </span>
                  ) : isEepeManual ? (
                    "Build EEPE Manual Monthly Pivot"
                  ) : (
                    "Build EEPE Monthly Pivot"
                  )}
                </Button>
              </div>
            ) : isEepePerGramasi ? (
              <div className="space-y-3 rounded-lg border p-3">
                <p className="text-sm font-medium">EEPE Per Gramasi Monthly Pivot</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1 text-xs text-muted-foreground">
                    <Label className="text-xs font-medium text-foreground">Bulan Verifikasi</Label>
                    <p>{verificationMonthLabel}</p>
                    <p>Workbook gramasi harus mengandung tepat satu bulan yang sama dengan verifikasi global.</p>
                  </div>
                  <div className="space-y-1 text-xs text-muted-foreground">
                    <Label className="text-xs font-medium text-foreground">Sheet Gramasi Aktif</Label>
                    <p>{eepePerGramasiSheetNames.length > 0 ? `${eepePerGramasiSheetNames.length} sheet terdeteksi` : "Belum ada sheet gramasi terdeteksi"}</p>
                    <p>Extractor membaca semua sheet `Gramasi Pershift Lx` yang berisi data.</p>
                  </div>
                  <div className="space-y-1 text-xs text-muted-foreground sm:col-span-2">
                    <Label className="text-xs font-medium text-foreground">Ringkasan File</Label>
                    {eepePerGramasiFileSummaries.length > 0 ? (
                      <div className="mt-2 space-y-2 rounded-md border bg-muted/30 p-2">
                        {eepePerGramasiFileSummaries.map((summary) => (
                          <div key={summary.fileName} className="flex flex-col gap-1 text-[11px] sm:flex-row sm:items-center sm:justify-between">
                            <span className="font-medium text-foreground">{summary.fileName}</span>
                            <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5", summary.status === "ok" ? "bg-emerald-500/10 text-emerald-700" : "bg-rose-500/10 text-rose-700")}>
                              {summary.status === "ok" ? "OK" : "Skipped"}
                              {summary.monthKey ? ` • ${summary.monthKey}` : ""}
                            </span>
                            {summary.reason ? <span className="text-muted-foreground">{summary.reason}</span> : null}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p>Upload satu workbook `.xlsx`, lalu build pivot bulanan per gramasi.</p>
                    )}
                  </div>
                </div>
                <Button onClick={resanitize} disabled={!hasWorkbook || status === "reading"} className="w-full">
                  {status === "reading" ? (
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />Building Pivot...
                    </span>
                  ) : (
                    "Build EEPE Per Gramasi Monthly Pivot"
                  )}
                </Button>
              </div>
            ) : activePreset === "bp-rekap-bs" ? (
              <div className="space-y-3 rounded-lg border p-3">
                <p className="text-sm font-medium">BP REKAP_BS Pivot</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1 text-xs text-muted-foreground">
                    <Label className="text-xs font-medium text-foreground">Bulan Verifikasi</Label>
                    <p>{verificationMonthLabel}</p>
                    <p>Bulan dibaca dari nama file dan tidak bisa dioverride lagi.</p>
                  </div>
                  <div className="space-y-1 text-xs text-muted-foreground">
                    <Label className="text-xs font-medium text-foreground">Mode</Label>
                    <p>Auto detect month dari nama file lalu divalidasi terhadap bulan verifikasi.</p>
                    <p>Output mengikuti format pivot RP/LHP (single table).</p>
                    <p>Week grouping mengikuti konfigurasi global.</p>
                  </div>
                </div>
                <Button onClick={resanitize} disabled={!hasWorkbook || status === "reading"} className="w-full">
                  {status === "reading" ? (
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />Building BP Pivot...
                    </span>
                  ) : (
                    "Build BP REKAP_BS Pivot"
                  )}
                </Button>
              </div>
            ) : (
              <div className="space-y-3 rounded-lg border p-3">
                <p className="text-sm font-medium">Sanitizer Controls</p>
                {activePreset === "rp-wafer" ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label>Tipe RP</Label>
                      <Select value={rpPlanSource} onValueChange={(value) => setRpPlanSource(value as RpPlanSource)}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="update">RP Update (Default)</SelectItem>
                          <SelectItem value="awal">RP Awal</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1 text-xs text-muted-foreground">
                      <Label className="text-xs font-medium text-foreground">Bulan Verifikasi</Label>
                      <p>{verificationMonthLabel}</p>
                      <p>RP hanya boleh berisi satu bulan dan tidak lagi memakai dominant month.</p>
                    </div>
                    <div className="space-y-1 text-xs text-muted-foreground sm:col-span-2">
                      <Label className="text-xs font-medium text-foreground">Week Grouping</Label>
                      <p>RP menggunakan konfigurasi week grouping global.</p>
                    </div>
                  </div>
                ) : activePreset === "downtime" ? (
                  <div className="space-y-3 rounded-lg border p-3">
                    <p className="text-sm font-medium">Downtime</p>
                    <div className="space-y-1">
                      <Label>Sheet</Label>
                      <Select value={downtimeSelectedSheet || undefined} onValueChange={(value) => setDowntimeSelectedSheet(value as DowntimeSheetName)} disabled={downtimeSheetOptions.length === 0}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select sheet" />
                        </SelectTrigger>
                        <SelectContent>
                          {downtimeSheetOptions.map((sheet) => (
                            <SelectItem key={sheet} value={sheet}>{sheet}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <p className="text-xs text-muted-foreground">Pilih sheet yang ingin ditampilkan. Available: {downtimeSheetOptions.join(", ") || "None"}</p>
                  </div>
                ) : null}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <ControlInput id="scan-col" label="Row Scan Col" value={options.rowScanCol} min={0} onChange={(value) => setOptions((previous) => ({ ...previous, rowScanCol: value }))} />
                  <ControlInput id="streak" label="Empty Streak Stop" value={options.rowEmptyStreakStop} min={1} onChange={(value) => setOptions((previous) => ({ ...previous, rowEmptyStreakStop: Math.max(1, value) }))} />
                  <ControlInput id="buffer" label="Row Buffer" value={options.rowBuffer} min={0} onChange={(value) => setOptions((previous) => ({ ...previous, rowBuffer: Math.max(0, value) }))} />
                  <ControlInput id="max-source" label="Max Source Rows" value={options.maxSourceRows} min={0} onChange={(value) => setOptions((previous) => ({ ...previous, maxSourceRows: Math.max(0, value) }))} />
                </div>

                <Button onClick={resanitize} disabled={!hasWorkbook || status === "reading"} className="w-full">
                  {status === "reading" ? (
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />Processing...
                    </span>
                  ) : (
                    "Apply Sanitizer"
                  )}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </TabsContent>
  )
}

function ControlInput({ id, label, value, min, onChange }: { id: string; label: string; value: number; min: number; onChange: (value: number) => void }) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="number" min={min} value={value} onChange={(event) => onChange(toSafeNumber(event.target.value, value))} />
    </div>
  )
}

function BundleStatusBadge({ status }: { status: BundleSlotStatus }) {
  if (status === "success") {
    return (
      <Badge className="gap-1 bg-emerald-600 text-white hover:bg-emerald-600">
        <CheckCircle2 className="h-3.5 w-3.5" /> Success
      </Badge>
    )
  }

  if (status === "error") {
    return <Badge variant="destructive">Error</Badge>
  }

  if (status === "saving") {
    return (
      <Badge variant="secondary" className="gap-1">
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving
      </Badge>
    )
  }

  if (status === "ready") {
    return (
      <Badge variant="outline" className="gap-1">
        <FileStack className="h-3.5 w-3.5" /> Ready
      </Badge>
    )
  }

  return <Badge variant="outline">Idle</Badge>
}
