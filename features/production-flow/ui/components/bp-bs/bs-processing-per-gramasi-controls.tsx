"use client";

import { FileSpreadsheet, Loader2 } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { PerGramasiCoverageFilter } from "@/features/production-flow/data/config/bs-eepe-per-gramasi-table-config-firestore";
import type { EepeManualTotalPlacement } from "@/features/production-flow/data/config/bs-processing-style-firestore";
import type { EepeManualProcessingDisplayMode, EepeManualRasaMode } from "@/features/production-flow/ui/lib/eepe/eepe-manual-bs-processing";
import type { BsColumnVisibility } from "@/features/production-flow/ui/lib/shared/monthly-cutoff";
import { DATE_DISPLAY_MODE_OPTIONS, type DateDisplayMode } from "@/features/production-flow/ui/lib/shared/date-display";
import type { Density, HeaderMode } from "@/features/production-flow/ui/lib/shared/dashboard-utils";

interface BsProcessingPerGramasiConfigProps {
  density: Density;
  setDensity: (value: Density) => void;
  headerMode: HeaderMode;
  setHeaderMode: (value: HeaderMode) => void;
  dateDisplayMode: DateDisplayMode;
  setDateDisplayMode: (value: DateDisplayMode) => void;
  jumpRowInput: string;
  setJumpRowInput: (value: string) => void;
  jumpColInput: string;
  setJumpColInput: (value: string) => void;
  eepeDisplayMode: EepeManualProcessingDisplayMode;
  setEepeDisplayMode: (value: EepeManualProcessingDisplayMode) => void;
  eepeRasaMode: EepeManualRasaMode;
  setEepeRasaMode: (value: EepeManualRasaMode) => void;
  eepeTotalPlacement: EepeManualTotalPlacement;
  setEepeTotalPlacement: (value: EepeManualTotalPlacement) => void;
  coverageFilter: PerGramasiCoverageFilter;
  setCoverageFilter: (value: PerGramasiCoverageFilter) => void;
  cutoffDay: number | null;
  setCutoffDay: (value: number | null) => void;
  visibleCutoffDayCount: number;
  columnVisibility: BsColumnVisibility;
  setColumnVisibility: (updater: (prev: BsColumnVisibility) => BsColumnVisibility) => void;
  activeColumnVisibilityCount: number;
  showEepeInputOutput: boolean;
  setShowEepeInputOutput: (value: boolean) => void;
  showEepeLineSeparator: boolean;
  setShowEepeLineSeparator: (value: boolean) => void;
  hideEmptyRows: boolean;
  setHideEmptyRows: (value: boolean) => void;
  hiddenRowCount: number;
}

export function BsProcessingPerGramasiConfig({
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
  eepeDisplayMode,
  setEepeDisplayMode,
  eepeRasaMode,
  setEepeRasaMode,
  eepeTotalPlacement,
  setEepeTotalPlacement,
  coverageFilter,
  setCoverageFilter,
  cutoffDay,
  setCutoffDay,
  visibleCutoffDayCount,
  columnVisibility,
  setColumnVisibility,
  activeColumnVisibilityCount,
  showEepeInputOutput,
  setShowEepeInputOutput,
  showEepeLineSeparator,
  setShowEepeLineSeparator,
  hideEmptyRows,
  setHideEmptyRows,
  hiddenRowCount,
}: BsProcessingPerGramasiConfigProps) {
  return (
    <Accordion type="single" collapsible className="w-full">
      <AccordionItem
        value="config-eepe-manual-per-gramasi"
        className="rounded-lg border bg-muted/20 px-4"
      >
        <AccordionTrigger className="py-3 hover:no-underline">
          <div className="min-w-0 space-y-1 text-left">
            <div className="text-sm font-medium">Konfigurasi Tampilan & Filter</div>
            <div className="flex flex-wrap gap-x-2 gap-y-1 text-xs text-muted-foreground">
              <span>{density === "compact" ? "Compact" : "Comfortable"}</span>
              <span>{headerMode === "excel" ? "Excel" : "Sequential"}</span>
              <span>
                {DATE_DISPLAY_MODE_OPTIONS.find(
                  (option) => option.value === dateDisplayMode,
                )?.label ?? "Tanggal"}
              </span>
              <span>
                {eepeDisplayMode === "all"
                  ? "Nilai + Persentase"
                  : eepeDisplayMode === "values"
                    ? "Nilai saja"
                    : "Persentase saja"}
              </span>
              <span>{cutoffDay ? `Cutoff ${cutoffDay}` : "Cutoff Semua"}</span>
              <span>{eepeRasaMode === "detail" ? "Rasa + Total" : "Total saja"}</span>
              <span>{eepeTotalPlacement === "top" ? "Total di Atas" : "Total di Bawah"}</span>
              <span>{showEepeInputOutput ? "Input/Output On" : "Input/Output Off"}</span>
              <span>{showEepeLineSeparator ? "Pisah Line On" : "Pisah Line Off"}</span>
              <span>{coverageFilter === "all" ? "Semua Konteks" : "Konteks Tandem"}</span>
              <span>{hideEmptyRows ? "Hide Empty On" : "Hide Empty Off"}</span>
            </div>
          </div>
        </AccordionTrigger>
        <AccordionContent className="space-y-4 pt-1">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
            <div className="space-y-1">
              <Label className="text-xs">Density</Label>
              <Select value={density} onValueChange={(value) => setDensity(value as Density)}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="compact">Compact</SelectItem>
                  <SelectItem value="comfortable">Comfortable</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Header</Label>
              <Select value={headerMode} onValueChange={(value) => setHeaderMode(value as HeaderMode)}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="excel">Excel</SelectItem>
                  <SelectItem value="sequential">Sequential</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Format Tanggal</Label>
              <Select
                value={dateDisplayMode}
                onValueChange={(value) => setDateDisplayMode(value as DateDisplayMode)}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DATE_DISPLAY_MODE_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Jump Row</Label>
              <Input
                className="h-8 min-w-0 text-xs"
                value={jumpRowInput}
                onChange={(event) => setJumpRowInput(event.target.value)}
                placeholder="e.g. 10"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Jump Col</Label>
              <Input
                className="h-8 min-w-0 text-xs"
                value={jumpColInput}
                onChange={(event) => setJumpColInput(event.target.value)}
                placeholder="e.g. 15"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Tampilan</Label>
              <Select
                value={eepeDisplayMode}
                onValueChange={(value) =>
                  setEepeDisplayMode(value as EepeManualProcessingDisplayMode)
                }
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Nilai + Persentase</SelectItem>
                  <SelectItem value="values">Nilai saja</SelectItem>
                  <SelectItem value="percent">Persentase saja</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Mode Rasa</Label>
              <Select
                value={eepeRasaMode}
                onValueChange={(value) => setEepeRasaMode(value as EepeManualRasaMode)}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="detail">Rasa + Total</SelectItem>
                  <SelectItem value="total">Total saja</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Posisi Total BS</Label>
              <Select
                value={eepeTotalPlacement}
                onValueChange={(value) =>
                  setEepeTotalPlacement(value as EepeManualTotalPlacement)
                }
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="bottom">Bawah per satuan</SelectItem>
                  <SelectItem value="top">Atas per satuan</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Filter Konteks</Label>
              <Select
                value={coverageFilter}
                onValueChange={(value) => setCoverageFilter(value as PerGramasiCoverageFilter)}
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua</SelectItem>
                  <SelectItem value="tandem">Tandem</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="cutoff-day-bs-per-gramasi" className="text-xs">
                Cut-Off s/d tgl
              </Label>
              <Input
                id="cutoff-day-bs-per-gramasi"
                type="number"
                min={1}
                max={31}
                placeholder="Semua"
                value={cutoffDay ?? ""}
                onChange={(event) => {
                  const value = event.target.value;
                  if (value === "") {
                    setCutoffDay(null);
                    return;
                  }
                  const parsed = Number.parseInt(value, 10);
                  if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 31) {
                    setCutoffDay(parsed);
                  }
                }}
                className="h-8 min-w-0 text-xs [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <p className="text-[10px] text-muted-foreground">
                {cutoffDay
                  ? `Menampilkan ${visibleCutoffDayCount} kolom harian hingga tanggal ${cutoffDay}.`
                  : "Tampilkan seluruh hari pada bulan aktif."}
              </p>
            </div>

            <div className="space-y-2 sm:col-span-2 lg:col-span-4 xl:col-span-2">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs">Kolom Data</Label>
                <Badge variant="outline" className="text-[10px] sm:text-xs">
                  {Object.values(columnVisibility).filter(Boolean).length}/4 aktif
                </Badge>
              </div>
              <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-2">
                {[
                  { key: "daily", label: "Tanggal" },
                  { key: "period", label: "P" },
                  { key: "ytd", label: "YTD" },
                  { key: "grand", label: "GRAND" },
                ].map((item) => (
                  <label
                    key={`column-visibility-per-gramasi-${item.key}`}
                    className="flex min-h-10 items-center gap-2 rounded-md border bg-background px-3 py-2 text-xs"
                  >
                    <Checkbox
                      checked={columnVisibility[item.key as keyof BsColumnVisibility]}
                      disabled={
                        columnVisibility[item.key as keyof BsColumnVisibility] &&
                        activeColumnVisibilityCount <= 1
                      }
                      onCheckedChange={(value) =>
                        setColumnVisibility((prev) => {
                          const checked = value === true;
                          if (
                            !checked &&
                            prev[item.key as keyof BsColumnVisibility] &&
                            activeColumnVisibilityCount <= 1
                          ) {
                            return prev;
                          }
                          return {
                            ...prev,
                            [item.key]: checked,
                          };
                        })
                      }
                    />
                    <span className="font-medium">{item.label}</span>
                  </label>
                ))}
              </div>
              <p className="text-[10px] text-muted-foreground sm:text-[11px]">
                Minimal 1 grup kolom tetap aktif. Cut-Off memengaruhi hari aktif
                dan agregat P/YTD/GRAND yang dihitung dari hari tersebut.
              </p>
            </div>

            <div className="flex items-center gap-2 self-end pb-1">
              <Switch
                id="show-eepe-input-output-per-gramasi"
                checked={showEepeInputOutput}
                onCheckedChange={setShowEepeInputOutput}
              />
              <Label
                htmlFor="show-eepe-input-output-per-gramasi"
                className="cursor-pointer text-xs leading-tight"
              >
                Tampilkan INPUT/OUTPUT
              </Label>
            </div>

            <div className="flex items-center gap-2 self-end pb-1">
              <Switch
                id="show-eepe-line-separator-per-gramasi"
                checked={showEepeLineSeparator}
                onCheckedChange={setShowEepeLineSeparator}
              />
              <Label
                htmlFor="show-eepe-line-separator-per-gramasi"
                className="cursor-pointer text-xs leading-tight"
              >
                Pisah antar line (1 baris kosong)
              </Label>
            </div>

            <div className="flex items-center gap-2 self-end pb-1">
              <Switch
                id="hide-empty-rows-bs-per-gramasi"
                checked={hideEmptyRows}
                onCheckedChange={setHideEmptyRows}
              />
              <Label
                htmlFor="hide-empty-rows-bs-per-gramasi"
                className="cursor-pointer text-xs leading-tight"
              >
                Sembunyikan baris kosong{hiddenRowCount > 0 ? ` (${hiddenRowCount})` : ""}
              </Label>
            </div>
          </div>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

interface BsProcessingPerGramasiToolbarProps {
  isAutoFitting: boolean;
  isExportingCsv: boolean;
  isExportingAllExcel: boolean;
  isExportingExcel: boolean;
  onAutoFit: () => void;
  onResetWidths: () => void;
  onExportCsv: () => void;
  onExportAllExcel: () => void;
  onExportExcel: () => void;
}

export function BsProcessingPerGramasiToolbar({
  isAutoFitting,
  isExportingCsv,
  isExportingAllExcel,
  isExportingExcel,
  onAutoFit,
  onResetWidths,
  onExportCsv,
  onExportAllExcel,
  onExportExcel,
}: BsProcessingPerGramasiToolbarProps) {
  return (
    <div className="flex flex-wrap gap-1.5 sm:gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onAutoFit}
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
        onClick={onResetWidths}
        className="h-8 gap-1.5 px-2 sm:px-3"
      >
        <span className="text-xs">Reset</span>
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onExportCsv}
        disabled={isExportingCsv}
        className="h-8 gap-1.5 px-2 sm:px-3"
      >
        {isExportingCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
        <span className="text-xs">Export CSV</span>
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onExportAllExcel}
        disabled={isExportingAllExcel}
        className="h-8 gap-1.5 px-2 sm:px-3"
      >
        {isExportingAllExcel ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <FileSpreadsheet className="h-3.5 w-3.5" />
        )}
        <span className="text-xs">Download All</span>
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onExportExcel}
        disabled={isExportingExcel}
        className="h-8 gap-1.5 px-2 sm:px-3"
      >
        {isExportingExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
        <FileSpreadsheet className="h-3.5 w-3.5" />
        <span className="text-xs">Export Excel</span>
      </Button>
    </div>
  );
}
