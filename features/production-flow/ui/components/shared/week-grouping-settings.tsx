"use client"

import { Loader2, RotateCcw, Save } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TabsContent } from "@/components/ui/tabs"
import { type GlobalWeekGroupingMode } from "@/features/production-flow/data/config/week-grouping-config-firestore"
import { DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG } from "@/features/production-flow/input/config"

const WEEK_GROUPING_SUPPORTED_LABELS = [
  "RP",
  "LHP",
  "EEPE",
  "EEPE Per Gramasi",
  "EEPE Manual",
  "BP",
]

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

interface WeekGroupingSettingsProps {
  reportMonthOptions: string[]
  weekGroupingMonth: string
  onWeekGroupingMonthChange: (value: string) => void
  weekGroupingMode: GlobalWeekGroupingMode
  setWeekGroupingMode: (value: GlobalWeekGroupingMode) => void
  weekGroupingCustomEndDaysInput: string
  setWeekGroupingCustomEndDaysInput: (value: string) => void
  weekGroupingUpdatedAt: Date | null
  weekGroupingUpdatedByName: string | null
  isSavingWeekGroupingConfig: boolean
  isWeekGroupingDirty: boolean
  saveWeekGroupingConfig: () => void | Promise<void>
  resetWeekGroupingConfig: () => void
}

export function WeekGroupingSettings({
  reportMonthOptions,
  weekGroupingMonth,
  onWeekGroupingMonthChange,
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
}: WeekGroupingSettingsProps) {
  const weekGroupingUpdatedText = weekGroupingUpdatedAt
    ? new Intl.DateTimeFormat("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(weekGroupingUpdatedAt)
    : "Belum pernah disimpan"

  const [selectedYear = "", selectedMonthNumber = ""] =
    weekGroupingMonth.split("-")
  const reportYearOptions = Array.from(
    new Set(
      reportMonthOptions
        .map((option) => option.split("-")[0])
        .filter((year): year is string => Boolean(year)),
    ),
  ).sort()

  const handleReportYearChange = (year: string) => {
    onWeekGroupingMonthChange(
      year && selectedMonthNumber ? `${year}-${selectedMonthNumber}` : "",
    )
  }

  const handleReportMonthNumberChange = (monthNumber: string) => {
    onWeekGroupingMonthChange(
      selectedYear && monthNumber ? `${selectedYear}-${monthNumber}` : "",
    )
  }

  return (
    <TabsContent value="settings" className="space-y-4">
      <Card className="border-dashed bg-muted/20">
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <CardTitle className="text-base sm:text-lg">
                Konfigurasi Week Grouping Global
              </CardTitle>
              <CardDescription>
                {`Satu konfigurasi dipakai bersama untuk ${WEEK_GROUPING_SUPPORTED_LABELS.join(", ")}.`}
              </CardDescription>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,180px)_minmax(0,220px)]">
            <div className="min-w-0 space-y-1">
              <Label>Tahun</Label>
              <Select value={selectedYear} onValueChange={handleReportYearChange}>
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

          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>Terakhir simpan: {weekGroupingUpdatedText}</span>
            <span>
              {weekGroupingUpdatedByName ? `Oleh ${weekGroupingUpdatedByName}` : "Belum ada penyimpan"}
            </span>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,180px)_minmax(0,1fr)]">
            <div className="min-w-0 space-y-1">
              <Label>Week Grouping</Label>
              <Select
                value={weekGroupingMode}
                onValueChange={(value) => setWeekGroupingMode(value as GlobalWeekGroupingMode)}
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
                disabled={weekGroupingMode !== "custom"}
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
              disabled={isSavingWeekGroupingConfig || !isWeekGroupingDirty}
              className="w-full sm:w-auto"
            >
              {isSavingWeekGroupingConfig ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />Menyimpan...
                </span>
              ) : (
                <span className="inline-flex items-center gap-2">
                  <Save className="h-4 w-4" />Simpan Config
                </span>
              )}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={resetWeekGroupingConfig}
              disabled={isSavingWeekGroupingConfig || !isWeekGroupingDirty}
              className="w-full sm:w-auto"
            >
              <span className="inline-flex items-center gap-2">
                <RotateCcw className="h-4 w-4" />Reset Draft
              </span>
            </Button>
            <p className="text-xs text-muted-foreground">
              {isWeekGroupingDirty
                ? "Ada perubahan draft yang belum disimpan ke Firestore."
                : "Draft sinkron dengan konfigurasi Firestore."}
            </p>
          </div>
        </CardContent>
      </Card>
    </TabsContent>
  )
}
