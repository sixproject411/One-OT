"use client"

import { type ChangeEvent, type Dispatch, type DragEvent, type RefObject, type SetStateAction } from "react"
import { AlertCircle, ArrowRight, Loader2, UploadCloud } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TabsContent } from "@/components/ui/tabs"
import { DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG, resolveUploadPolicy } from "@/features/production-flow/input/config"
import { type BpWeekMode } from "@/features/production-flow/model/presets/bp-rekap-bs-preset"
import { type EepeWeekMode } from "@/features/production-flow/model/presets/eepe-monthly-pivot"
import { type LhpWeekMode } from "@/features/production-flow/model/presets/lhp-input-fg-extractor"
import { type MonthlyPlanPresetId, type MonthlyPlanPresetMode } from "@/features/production-flow/model/presets/preset-registry"
import { type RpWaferWeekMode } from "@/features/production-flow/model/presets/rp-wafer-preset"
import type { DowntimeSheetName } from "@/features/production-flow/model/presets/downtime-utils"
import { type SanitizerOptions } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { getPresetLabel, toSafeNumber } from "@/features/production-flow/ui/lib/dashboard-utils"
import { cn } from "@/lib/utils"

type LoadStatus = "idle" | "reading" | "ready" | "error"
type SubTab = "upload" | "preview"
type RpPlanSource = "update" | "awal"

interface RencanaProduksiUploadPaneProps {
  inputRef: RefObject<HTMLInputElement | null>
  dragActive: boolean
  setDragActive: Dispatch<SetStateAction<boolean>>
  handleFiles: (files: FileList | null) => Promise<void>
  clear: () => void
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
  lhpWeekMode: LhpWeekMode
  setLhpWeekMode: Dispatch<SetStateAction<LhpWeekMode>>
  lhpCustomEndDaysInput: string
  setLhpCustomEndDaysInput: Dispatch<SetStateAction<string>>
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
  eepeWeekMode: EepeWeekMode
  setEepeWeekMode: Dispatch<SetStateAction<EepeWeekMode>>
  eepeCustomEndDaysInput: string
  setEepeCustomEndDaysInput: Dispatch<SetStateAction<string>>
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
  eepeManualWeekMode: EepeWeekMode
  setEepeManualWeekMode: Dispatch<SetStateAction<EepeWeekMode>>
  eepeManualCustomEndDaysInput: string
  setEepeManualCustomEndDaysInput: Dispatch<SetStateAction<string>>
  eepeManualDisplayMode: "detail" | "total"
  setEepeManualDisplayMode: Dispatch<SetStateAction<"detail" | "total">>
  bpSelectedMonth: string
  setBpSelectedMonth: Dispatch<SetStateAction<string>>
  bpMonthOptions: string[]
  bpWeekMode: BpWeekMode
  setBpWeekMode: Dispatch<SetStateAction<BpWeekMode>>
  bpCustomEndDaysInput: string
  setBpCustomEndDaysInput: Dispatch<SetStateAction<string>>
  rpSelectedMonth: string
  setRpSelectedMonth: Dispatch<SetStateAction<string>>
  rpMonthOptions: string[]
  rpWeekMode: RpWaferWeekMode
  setRpWeekMode: Dispatch<SetStateAction<RpWaferWeekMode>>
  rpPlanSource: RpPlanSource
  setRpPlanSource: Dispatch<SetStateAction<RpPlanSource>>
  rpCustomEndDaysInput: string
  setRpCustomEndDaysInput: Dispatch<SetStateAction<string>>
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
  inputRef,
  dragActive,
  setDragActive,
  handleFiles,
  clear,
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
  lhpWeekMode,
  setLhpWeekMode,
  lhpCustomEndDaysInput,
  setLhpCustomEndDaysInput,
  eepeFiles,
  eepeFileSummaries,
  eepeSelectedMonth,
  setEepeSelectedMonth,
  eepeMonthOptions,
  eepeWeekMode,
  setEepeWeekMode,
  eepeCustomEndDaysInput,
  setEepeCustomEndDaysInput,
  eepeManualFiles,
  eepeManualFileSummaries,
  eepeManualSelectedMonth,
  setEepeManualSelectedMonth,
  eepeManualMonthOptions,
  eepeManualWeekMode,
  setEepeManualWeekMode,
  eepeManualCustomEndDaysInput,
  setEepeManualCustomEndDaysInput,
  eepeManualDisplayMode,
  setEepeManualDisplayMode,
  bpSelectedMonth,
  setBpSelectedMonth,
  bpMonthOptions,
  bpWeekMode,
  setBpWeekMode,
  bpCustomEndDaysInput,
  setBpCustomEndDaysInput,
  rpSelectedMonth,
  setRpSelectedMonth,
  rpMonthOptions,
  rpWeekMode,
  setRpWeekMode,
  rpPlanSource,
  setRpPlanSource,
  rpCustomEndDaysInput,
  setRpCustomEndDaysInput,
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
  const isAutoMode = presetMode === "auto"
  const uploadPolicy = resolveUploadPolicy(isAutoMode ? "auto" : activePreset)
  const isEepeLike = uploadPolicy.multiple

  return (
      <TabsContent value="upload" className="space-y-4">
        <Card>
          <CardHeader><CardTitle className="text-base sm:text-lg">Upload File</CardTitle><CardDescription>Drag &amp; drop file {uploadPolicy.accept}. Data akan diproses otomatis — hanya nilai final yang diambil, baris dan kolom tersembunyi dilewati.</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            <div
              role="button"
              tabIndex={0}
              onDragOver={(e) => { e.preventDefault(); setDragActive(true) }}
              onDragLeave={() => setDragActive(false)}
              onDrop={async (e: DragEvent<HTMLDivElement>) => { e.preventDefault(); setDragActive(false); await handleFiles(e.dataTransfer.files) }}
              onClick={() => inputRef.current?.click()}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); inputRef.current?.click() } }}
              className={cn("rounded-xl border border-dashed p-5 text-center transition-colors", dragActive ? "border-primary bg-primary/5" : "border-border hover:border-primary/50")}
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
                  onChange={async (e: ChangeEvent<HTMLInputElement>) => handleFiles(e.target.files)}
                />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" onClick={() => inputRef.current?.click()} className="w-full justify-center sm:w-auto">{uploadPolicy.browseLabel}</Button>
              <Button variant="ghost" onClick={clear} disabled={status === "reading"} className="w-full justify-center sm:w-auto">Clear</Button>
              <Button onClick={() => setTab("preview")} disabled={!canPreview} className="w-full justify-center sm:ml-auto sm:w-auto">Lihat Preview <ArrowRight className="ml-2 h-4 w-4" /></Button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[220px_1fr] sm:items-end">
              <div className="space-y-1">
                <Label>Preset</Label>
                <Select value={presetMode} onValueChange={(value) => setPresetMode(value as MonthlyPlanPresetMode)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="auto">Auto (Recommended)</SelectItem>
                    <SelectItem value="rp-wafer">RP Wafer</SelectItem>
                    <SelectItem value="lhp-input-fg">LHP Oracle - Input FG</SelectItem>
                    <SelectItem value="eepe">EEPE</SelectItem>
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
              <p className="mt-1">Status: {status === "reading" ? "Membaca & sanitize..." : status === "ready" ? "Siap" : status === "error" ? "Error" : "Idle"}</p>
            </div>

            {status === "error" && error ? (<Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertTitle>Sanitizer Error</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>) : null}

            {activePreset === "lhp-input-fg" ? (
              <div className="space-y-3 rounded-lg border p-3">
                <p className="text-sm font-medium">Input FG Extractor</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Dominant Month</Label>
                    <Select value={lhpSelectedMonth || undefined} onValueChange={setLhpSelectedMonth} disabled={lhpMonthOptions.length === 0 || isExtractingLhp}>
                      <SelectTrigger><SelectValue placeholder="Select month" /></SelectTrigger>
                      <SelectContent>
                        {lhpMonthOptions.map((month) => (
                          <SelectItem key={month} value={month}>{month}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>LHP Week Grouping</Label>
                    <Select value={lhpWeekMode} onValueChange={(value) => setLhpWeekMode(value as LhpWeekMode)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="auto">Auto (Mon-Sun)</SelectItem>
                        <SelectItem value="custom">Custom (End Days)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label htmlFor="lhp-custom-end-days">Custom End Days</Label>
                    <Input
                      id="lhp-custom-end-days"
                      value={lhpCustomEndDaysInput}
                      onChange={(event) => setLhpCustomEndDaysInput(event.target.value)}
                      placeholder={DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.customEndDaysInputPlaceholder}
                      disabled={lhpWeekMode !== "custom"}
                    />
                      <p className="text-[11px] text-muted-foreground">{DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.customEndDaysInputHelpText}</p>
                  </div>
                  <div className="space-y-1 text-xs text-muted-foreground">
                    <Label className="text-xs font-medium text-foreground">Active Line Filter</Label>
                    <p>{activeLineLabels.length > 0 ? activeLineLabels.join(", ") : "Belum ada LINE aktif"}</p>
                    <p>Actual Qty minus diperlakukan sebagai kosong.</p>
                  </div>
                </div>
                <Button onClick={resanitize} disabled={!hasWorkbook || status === "reading" || isExtractingLhp} className="w-full">
                  {status === "reading" || isExtractingLhp ? <span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Extracting Input FG...</span> : "Run Input FG Extract"}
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
                      <SelectTrigger><SelectValue placeholder="Select month" /></SelectTrigger>
                      <SelectContent>
                        {(isEepeManual ? eepeManualMonthOptions : eepeMonthOptions).map((month) => (
                          <SelectItem key={month} value={month}>{month}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>{isEepeManual ? "EEPE Manual Week Grouping" : "EEPE Week Grouping"}</Label>
                    <Select
                      value={isEepeManual ? eepeManualWeekMode : eepeWeekMode}
                      onValueChange={(value) => (isEepeManual ? setEepeManualWeekMode(value as EepeWeekMode) : setEepeWeekMode(value as EepeWeekMode))}
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="auto">Auto (Mon-Sun)</SelectItem>
                        <SelectItem value="custom">Custom (End Days)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label htmlFor={isEepeManual ? "eepe-manual-custom-end-days" : "eepe-custom-end-days"}>Custom End Days</Label>
                    <Input
                      id={isEepeManual ? "eepe-manual-custom-end-days" : "eepe-custom-end-days"}
                      value={isEepeManual ? eepeManualCustomEndDaysInput : eepeCustomEndDaysInput}
                      onChange={(event) => (isEepeManual ? setEepeManualCustomEndDaysInput(event.target.value) : setEepeCustomEndDaysInput(event.target.value))}
                      placeholder={DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.customEndDaysInputPlaceholder}
                      disabled={(isEepeManual ? eepeManualWeekMode : eepeWeekMode) !== "custom"}
                    />
                    <p className="text-[11px] text-muted-foreground">{DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.customEndDaysInputHelpText}</p>
                  </div>
                  {isEepeManual ? (
                    <div className="space-y-1 sm:col-span-2 md:col-span-1">
                      <Label>Tampilan EEPE Manual</Label>
                      <Select value={eepeManualDisplayMode} onValueChange={(value) => setEepeManualDisplayMode(value as "detail" | "total")}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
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
                    {(isEepeManual ? eepeManualFileSummaries.length : eepeFileSummaries.length) > 0 ? (
                      <div className="mt-2 max-h-40 space-y-2 overflow-auto rounded-md border bg-muted/30 p-2">
                        {(isEepeManual ? eepeManualFileSummaries : eepeFileSummaries).map((summary) => (
                          <div key={summary.fileName} className="flex flex-col gap-1 text-[11px] sm:flex-row sm:items-center sm:justify-between">
                            <span className="font-medium text-foreground">{summary.fileName}</span>
                            <span className={cn(
                              "inline-flex items-center gap-1 rounded-full px-2 py-0.5",
                              summary.status === "ok" ? "bg-emerald-500/10 text-emerald-700" :
                              summary.status === "duplicate" ? "bg-amber-500/10 text-amber-700" :
                              "bg-rose-500/10 text-rose-700"
                            )}>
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
                  {status === "reading" ? <span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Building Pivot...</span> : isEepeManual ? "Build EEPE Manual Monthly Pivot" : "Build EEPE Monthly Pivot"}
                </Button>
              </div>
            ) : activePreset === "bp-rekap-bs" ? (
              <div className="space-y-3 rounded-lg border p-3">
                <p className="text-sm font-medium">BP REKAP_BS Pivot</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Month Override</Label>
                    <Select value={bpSelectedMonth || undefined} onValueChange={setBpSelectedMonth} disabled={bpMonthOptions.length === 0 || status === "reading"}>
                      <SelectTrigger><SelectValue placeholder="Select month" /></SelectTrigger>
                      <SelectContent>
                        {bpMonthOptions.map((month) => (
                          <SelectItem key={month} value={month}>{month}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>BP Week Grouping</Label>
                    <Select value={bpWeekMode} onValueChange={(value) => setBpWeekMode(value as BpWeekMode)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="auto">Auto (Mon-Sun)</SelectItem>
                        <SelectItem value="custom">Custom (End Days)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label htmlFor="bp-custom-end-days">Custom End Days</Label>
                    <Input
                      id="bp-custom-end-days"
                      value={bpCustomEndDaysInput}
                      onChange={(event) => setBpCustomEndDaysInput(event.target.value)}
                      placeholder={DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.customEndDaysInputPlaceholder}
                      disabled={bpWeekMode !== "custom"}
                    />
                    <p className="text-[11px] text-muted-foreground">{DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.customEndDaysInputHelpText}</p>
                  </div>
                  <div className="space-y-1 text-xs text-muted-foreground">
                    <Label className="text-xs font-medium text-foreground">Mode</Label>
                    <p>Auto detect month dari nama file, bisa override manual.</p>
                    <p>Output mengikuti format pivot RP/LHP (single table).</p>
                  </div>
                </div>
                <Button onClick={resanitize} disabled={!hasWorkbook || status === "reading"} className="w-full">
                  {status === "reading" ? <span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Building BP Pivot...</span> : "Build BP REKAP_BS Pivot"}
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
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="update">RP Update (Default)</SelectItem>
                        <SelectItem value="awal">RP Awal</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>Dominant Month</Label>
                    <Select value={rpSelectedMonth || undefined} onValueChange={setRpSelectedMonth}>
                      <SelectTrigger><SelectValue placeholder="Select month" /></SelectTrigger>
                      <SelectContent>
                        {rpMonthOptions.map((month) => (
                          <SelectItem key={month} value={month}>{month}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>RP Week Grouping</Label>
                    <Select value={rpWeekMode} onValueChange={(value) => setRpWeekMode(value as RpWaferWeekMode)}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="auto">Auto (Mon-Sun)</SelectItem>
                          <SelectItem value="custom">Custom (End Days)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="rp-custom-end-days">Custom End Days</Label>
                      <Input
                        id="rp-custom-end-days"
                        value={rpCustomEndDaysInput}
                        onChange={(event) => setRpCustomEndDaysInput(event.target.value)}
                        placeholder={DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.customEndDaysInputPlaceholder}
                        disabled={rpWeekMode !== "custom"}
                      />
                      <p className="text-[11px] text-muted-foreground">{DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.customEndDaysInputHelpText}</p>
                    </div>
                  </div>
                ) : activePreset === "downtime" ? (
                  <div className="space-y-3 rounded-lg border p-3">
                    <p className="text-sm font-medium">Downtime</p>
                    <div className="space-y-1">
                      <Label>Sheet</Label>
                      <Select value={downtimeSelectedSheet || undefined} onValueChange={(value) => setDowntimeSelectedSheet(value as DowntimeSheetName)} disabled={downtimeSheetOptions.length === 0}>
                        <SelectTrigger><SelectValue placeholder="Select sheet" /></SelectTrigger>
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
                  <ControlInput id="scan-col" label="Row Scan Col" value={options.rowScanCol} min={0} onChange={(v) => setOptions((p) => ({ ...p, rowScanCol: v }))} />
                  <ControlInput id="streak" label="Empty Streak Stop" value={options.rowEmptyStreakStop} min={1} onChange={(v) => setOptions((p) => ({ ...p, rowEmptyStreakStop: Math.max(1, v) }))} />
                  <ControlInput id="buffer" label="Row Buffer" value={options.rowBuffer} min={0} onChange={(v) => setOptions((p) => ({ ...p, rowBuffer: Math.max(0, v) }))} />
                  <ControlInput id="max-source" label="Max Source Rows" value={options.maxSourceRows} min={0} onChange={(v) => setOptions((p) => ({ ...p, maxSourceRows: Math.max(0, v) }))} />
                </div>
                <Button onClick={resanitize} disabled={!hasWorkbook || status === "reading"} className="w-full">
                  {status === "reading" ? <span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Processing...</span> : "Apply Sanitizer"}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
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
