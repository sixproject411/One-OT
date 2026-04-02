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
import { type GlobalWeekGroupingMode } from "@/features/production-flow/data/week-grouping-config-firestore"
import {
  DEFAULT_PRODUCTION_FLOW_BUNDLE_SLOT_CONFIGS,
  DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG,
  resolveUploadPolicy,
  type ProductionFlowBundleSlotId,
} from "@/features/production-flow/input/config"
import { type MonthlyPlanPresetId, type MonthlyPlanPresetMode } from "@/features/production-flow/model/presets/preset-registry"
import type { DowntimeSheetName } from "@/features/production-flow/model/presets/downtime-utils"
import { type SanitizerOptions } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { getPresetLabel, toSafeNumber } from "@/features/production-flow/ui/lib/dashboard-utils"
import { cn } from "@/lib/utils"

type LoadStatus = "idle" | "reading" | "ready" | "error"
type SubTab = "upload" | "preview"
type RpPlanSource = "update" | "awal"
type UploadMode = "single" | "bundle"
type BundleSlotStatus = "idle" | "ready" | "saving" | "success" | "error"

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
  lhpSelectedMonth: string
  setLhpSelectedMonth: Dispatch<SetStateAction<string>>
  lhpMonthOptions: string[]
  isExtractingLhp: boolean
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
  eepeSelectedMonth: string
  setEepeSelectedMonth: Dispatch<SetStateAction<string>>
  eepeMonthOptions: string[]
  eepePerGramasiSelectedMonth: string
  setEepePerGramasiSelectedMonth: Dispatch<SetStateAction<string>>
  eepePerGramasiMonthOptions: string[]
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
  eepeManualSelectedMonth: string
  setEepeManualSelectedMonth: Dispatch<SetStateAction<string>>
  eepeManualMonthOptions: string[]
  eepeManualDisplayMode: "detail" | "total"
  setEepeManualDisplayMode: Dispatch<SetStateAction<"detail" | "total">>
  bpSelectedMonth: string
  setBpSelectedMonth: Dispatch<SetStateAction<string>>
  bpMonthOptions: string[]
  rpSelectedMonth: string
  setRpSelectedMonth: Dispatch<SetStateAction<string>>
  rpMonthOptions: string[]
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
  lhpSelectedMonth,
  setLhpSelectedMonth,
  lhpMonthOptions,
  isExtractingLhp,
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
  eepeSelectedMonth,
  setEepeSelectedMonth,
  eepeMonthOptions,
  eepePerGramasiSelectedMonth,
  setEepePerGramasiSelectedMonth,
  eepePerGramasiMonthOptions,
  eepePerGramasiSheetNames,
  eepePerGramasiFileSummaries,
  eepeManualFiles,
  eepeManualFileSummaries,
  eepeManualSelectedMonth,
  setEepeManualSelectedMonth,
  eepeManualMonthOptions,
  eepeManualDisplayMode,
  setEepeManualDisplayMode,
  bpSelectedMonth,
  setBpSelectedMonth,
  bpMonthOptions,
  rpSelectedMonth,
  setRpSelectedMonth,
  rpMonthOptions,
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
  const bundleProgressValue = bundleProgress && bundleProgress.total > 0
    ? (bundleProgress.processed / bundleProgress.total) * 100
    : 0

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
                    <span className="font-medium text-foreground">Bundle Upload</span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Upload banyak dataset sekaligus. Tidak ada preview tabel; hasil dicek dari status slot dan Rekap Data.
                  </p>
                </div>
                <Badge variant="outline">Cepat</Badge>
              </div>
              <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                <span>Batch save langsung ke Firebase</span>
              </div>
            </Label>
          </RadioGroup>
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

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
                {DEFAULT_PRODUCTION_FLOW_BUNDLE_SLOT_CONFIGS.map((slot) => {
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
                })}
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
                      <SelectItem value="rp-wafer">RP Wafer</SelectItem>
                      <SelectItem value="lhp-input-fg">LHP Oracle - Input FG</SelectItem>
                      <SelectItem value="eepe">EEPE</SelectItem>
                      <SelectItem value="eepe-per-gramasi">EEPE Per Gramasi</SelectItem>
                      <SelectItem value="eepe-manual">EEPE Manual</SelectItem>
                    <SelectItem value="bp-rekap-bs">BP Packing - REKAP_BS</SelectItem>
                    <SelectItem value="oee-entry">OEE Entry</SelectItem>
                    <SelectItem value="oee-report">OEE Report</SelectItem>
                    <SelectItem value="downtime">Downtime</SelectItem>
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
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,220px)_minmax(0,1fr)]">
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
                  <div className="space-y-1">
                    <Label>Dominant Month</Label>
                    <Select value={lhpSelectedMonth || undefined} onValueChange={setLhpSelectedMonth} disabled={lhpMonthOptions.length === 0 || isExtractingLhp}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select month" />
                      </SelectTrigger>
                      <SelectContent>
                        {lhpMonthOptions.map((month) => (
                          <SelectItem key={month} value={month}>{month}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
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
                  <div className="space-y-1">
                    <Label>Month</Label>
                    <Select
                      value={isEepeManual ? eepeManualSelectedMonth || undefined : eepeSelectedMonth || undefined}
                      onValueChange={isEepeManual ? setEepeManualSelectedMonth : setEepeSelectedMonth}
                      disabled={(isEepeManual ? eepeManualMonthOptions.length : eepeMonthOptions.length) === 0 || status === "reading"}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select month" />
                      </SelectTrigger>
                      <SelectContent>
                        {(isEepeManual ? eepeManualMonthOptions : eepeMonthOptions).map((month) => (
                          <SelectItem key={month} value={month}>{month}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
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
                  <div className="space-y-1">
                    <Label>Month</Label>
                    <Select
                      value={eepePerGramasiSelectedMonth || undefined}
                      onValueChange={setEepePerGramasiSelectedMonth}
                      disabled={eepePerGramasiMonthOptions.length === 0 || status === "reading"}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select month" />
                      </SelectTrigger>
                      <SelectContent>
                        {eepePerGramasiMonthOptions.map((month) => (
                          <SelectItem key={month} value={month}>{month}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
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
                  <div className="space-y-1">
                    <Label>Month Override</Label>
                    <Select value={bpSelectedMonth || undefined} onValueChange={setBpSelectedMonth} disabled={bpMonthOptions.length === 0 || status === "reading"}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select month" />
                      </SelectTrigger>
                      <SelectContent>
                        {bpMonthOptions.map((month) => (
                          <SelectItem key={month} value={month}>{month}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1 text-xs text-muted-foreground">
                    <Label className="text-xs font-medium text-foreground">Mode</Label>
                    <p>Auto detect month dari nama file, bisa override manual.</p>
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
                    <div className="space-y-1">
                      <Label>Dominant Month</Label>
                      <Select value={rpSelectedMonth || undefined} onValueChange={setRpSelectedMonth}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select month" />
                        </SelectTrigger>
                        <SelectContent>
                          {rpMonthOptions.map((month) => (
                            <SelectItem key={month} value={month}>{month}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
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
