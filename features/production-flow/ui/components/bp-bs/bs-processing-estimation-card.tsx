"use client";

import { memo, useMemo } from "react";
import { Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { BpMetricGroup } from "@/features/production-flow/ui/lib/bp-bs/bp-metric-filter";
import type { EepeManualAutoAdjustConfig, EepeManualAutoAdjustSourceMode, EepeManualEstimationMode, EepeManualEstimationNotice, EepeManualReferenceHeaderOptions } from "@/features/production-flow/ui/lib/eepe/eepe-manual-bs-processing";
import type { BsDataSource } from "./bs-processing-types";
import { formatEepeAutoAdjustSourceLabel, getEepeNoticeLabel, getEepeNoticeTone, parseMetricInput } from "./bs-processing-utils";

interface EepeManualLineEstimationCardProps {
  source: BsDataSource;
  lineLabel: string;
  lineMode: EepeManualEstimationMode;
  totalInputValue: string;
  /** Actual distributed TOTAL BS% for this line from the processed estimasi column. */
  distributedTotal: number | null;
  metricRow: Record<string, string>;
  maxThresholdRow: Record<string, string>;
  fixedOverrideRow: Record<string, string>;
  autoAdjustMode: EepeManualAutoAdjustSourceMode;
  selectedPeriodKey: string;
  selectedYtdKey: string;
  referenceMetricRow: Partial<Record<string, number>>;
  lineWarnings: EepeManualEstimationNotice[];
  referenceHeaderOptions: EepeManualReferenceHeaderOptions;
  manualMetricOrder: string[];
  autoAdjustConfig: EepeManualAutoAdjustConfig | undefined;
  onModeChange: (lineLabel: string, mode: EepeManualEstimationMode) => void;
  onTotalChange: (lineLabel: string, value: string) => void;
  onAutoAdjustSourceModeChange: (
    lineLabel: string,
    mode: EepeManualAutoAdjustSourceMode,
    firstPeriodKey: string,
    firstYtdKey: string,
  ) => void;
  onAutoAdjustPeriodKeyChange: (lineLabel: string, value: string) => void;
  onAutoAdjustYtdKeyChange: (lineLabel: string, value: string) => void;
  onFixedOverrideChange: (
    lineLabel: string,
    metric: string,
    value: string,
  ) => void;
  onMaxThresholdChange: (
    lineLabel: string,
    metric: string,
    value: string,
  ) => void;
  onMetricEstimationChange: (
    lineLabel: string,
    metric: string,
    value: string,
  ) => void;
  snapToggle?: boolean;
  onSnapToggleChange?: (value: boolean) => void;
}

export const EepeManualLineEstimationCard = memo(
  function EepeManualLineEstimationCard({
    source,
    lineLabel,
    lineMode,
    totalInputValue,
    distributedTotal,
    metricRow,
    maxThresholdRow,
    fixedOverrideRow,
    autoAdjustMode,
    selectedPeriodKey,
    selectedYtdKey,
    referenceMetricRow,
    lineWarnings,
    referenceHeaderOptions,
    manualMetricOrder,
    autoAdjustConfig,
    onModeChange,
    onTotalChange,
    onAutoAdjustSourceModeChange,
    onAutoAdjustPeriodKeyChange,
    onAutoAdjustYtdKeyChange,
    onFixedOverrideChange,
    onMaxThresholdChange,
    onMetricEstimationChange,
    snapToggle = false,
    onSnapToggleChange,
  }: EepeManualLineEstimationCardProps) {
    const referenceLabel = useMemo(
      () => formatEepeAutoAdjustSourceLabel(autoAdjustConfig),
      [autoAdjustConfig],
    );

    const autoTotal = useMemo(
      () =>
        manualMetricOrder.reduce((sum, metric) => {
          const parsed = parseMetricInput(metricRow[metric] ?? "");
          return parsed === null ? sum : sum + parsed;
        }, 0),
      [manualMetricOrder, metricRow],
    );

    const overrideTotal = useMemo(
      () =>
        manualMetricOrder.reduce((sum, metric) => {
          const parsed = parseMetricInput(fixedOverrideRow[metric] ?? "");
          return parsed === null ? sum : sum + parsed;
        }, 0),
      [fixedOverrideRow, manualMetricOrder],
    );

    const lineWarningSummary = useMemo(
      () =>
        lineWarnings.reduce(
          (acc, notice) => {
            acc[notice.level] += 1;
            return acc;
          },
          { info: 0, warning: 0, critical: 0 },
        ),
      [lineWarnings],
    );

    const totalTarget = parseMetricInput(totalInputValue);
    const remainingOverrideBudget =
      totalTarget === null ? null : totalTarget - overrideTotal;

    // Difference between user's target and the actual distributed total from
    // the algorithm (after snapping, caps, fixed overrides, balancing).
    const distributedDiff = useMemo(() => {
      if (totalTarget === null || distributedTotal === null) return null;
      return totalTarget - distributedTotal;
    }, [totalTarget, distributedTotal]);

    const distributedDiffClass = useMemo(() => {
      if (distributedDiff === null) return "";
      const abs = Math.abs(distributedDiff);
      if (abs <= 0.05) return "text-green-600 dark:text-green-400";
      if (abs <= 0.5) return "text-yellow-600 dark:text-yellow-400";
      return "text-red-600 dark:text-red-400";
    }, [distributedDiff]);

    return (
      <div className="space-y-3 rounded-lg border bg-background p-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-sm font-medium">Line {lineLabel}</p>
            <p className="text-[11px] text-muted-foreground">
              {lineMode === "total"
                ? "1 input total, dibagi otomatis dari baseline dan bisa diarahkan P/YTD/GRAND + threshold."
                : "Input metric manual per line."}
            </p>
          </div>
          <div className="w-full sm:w-[170px]">
            <Label className="text-[11px]">Mode Line</Label>
            <Select
              value={lineMode}
              onValueChange={(value) =>
                onModeChange(lineLabel, value as EepeManualEstimationMode)
              }
            >
              <SelectTrigger className="mt-1 h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="total">Total saja</SelectItem>
                <SelectItem value="per-metric">Isi per-metric</SelectItem>
              </SelectContent>
            </Select>
            {lineMode === "per-metric" && (
              <div className="mt-2 flex items-center gap-2">
                <Switch
                  id={`snap-toggle-${lineLabel}`}
                  checked={snapToggle}
                  onCheckedChange={onSnapToggleChange}
                />
                <Label
                  htmlFor={`snap-toggle-${lineLabel}`}
                  className="cursor-pointer text-xs"
                >
                  Snap ke 0.05
                </Label>
              </div>
            )}
          </div>
        </div>

        {lineMode === "total" ? (
          <div className="space-y-3">
            <div className="space-y-1">
              <Label
                htmlFor={`estimasi-line-${source}-${lineLabel}`}
                className="text-xs"
              >
                Target Total BS Line {lineLabel}
              </Label>
              <Input
                id={`estimasi-line-${source}-${lineLabel}`}
                inputMode="decimal"
                className="h-9 text-xs"
                value={totalInputValue}
                onChange={(event) =>
                  onTotalChange(lineLabel, event.target.value)
                }
                placeholder="0.00"
              />
              {distributedTotal !== null && (
                <div className="flex items-center gap-1.5 text-[11px]">
                  <span className="text-muted-foreground">
                    Hasil distribusi:
                  </span>
                  <span className="font-medium tabular-nums">
                    {distributedTotal.toFixed(2)}%
                  </span>
                  {distributedDiff !== null && (
                    <span className={distributedDiffClass}>
                      ({distributedDiff > 0 ? "+" : ""}
                      {distributedDiff.toFixed(2)}%)
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-2 rounded-md border bg-muted/30 p-3">
              <div className="space-y-0.5">
                <Label className="text-xs">Acuan auto-adjust</Label>
                <p className="text-[11px] text-muted-foreground">
                  Pilih satu acuan: Off, P tertentu, YTD tertentu, atau GRAND.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-[11px]">Sumber acuan</Label>
                  <Select
                    value={autoAdjustMode}
                    onValueChange={(value) =>
                      onAutoAdjustSourceModeChange(
                        lineLabel,
                        value as EepeManualAutoAdjustSourceMode,
                        referenceHeaderOptions.periodKeys[0] ?? "",
                        referenceHeaderOptions.ytdKeys[0] ?? "",
                      )
                    }
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="off">Off</SelectItem>
                      <SelectItem value="period">P</SelectItem>
                      <SelectItem value="ytd">YTD</SelectItem>
                      <SelectItem value="grand">GRAND</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {autoAdjustMode === "period" ? (
                  <div className="space-y-1">
                    <Label className="text-[11px]">P acuan</Label>
                    <Select
                      value={selectedPeriodKey || undefined}
                      onValueChange={(value) =>
                        onAutoAdjustPeriodKeyChange(lineLabel, value)
                      }
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue placeholder="Pilih P" />
                      </SelectTrigger>
                      <SelectContent>
                        {referenceHeaderOptions.periodKeys.length > 0 ? (
                          referenceHeaderOptions.periodKeys.map((periodKey) => (
                            <SelectItem
                              key={`${lineLabel}-${periodKey}`}
                              value={periodKey}
                            >
                              {periodKey}
                            </SelectItem>
                          ))
                        ) : (
                          <SelectItem value="__no-period" disabled>
                            Tidak ada P
                          </SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                ) : null}

                {autoAdjustMode === "ytd" ? (
                  <div className="space-y-1">
                    <Label className="text-[11px]">YTD acuan</Label>
                    <Select
                      value={selectedYtdKey || undefined}
                      onValueChange={(value) =>
                        onAutoAdjustYtdKeyChange(lineLabel, value)
                      }
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue placeholder="Pilih YTD" />
                      </SelectTrigger>
                      <SelectContent>
                        {referenceHeaderOptions.ytdKeys.length > 0 ? (
                          referenceHeaderOptions.ytdKeys.map((ytdKey) => (
                            <SelectItem
                              key={`${lineLabel}-${ytdKey}`}
                              value={ytdKey}
                            >
                              {ytdKey}
                            </SelectItem>
                          ))
                        ) : (
                          <SelectItem value="__no-ytd" disabled>
                            Tidak ada YTD
                          </SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                ) : null}
              </div>

              <div className="rounded-md border border-dashed bg-background/70 px-3 py-2">
                <p className="text-[11px] text-muted-foreground">
                  {autoAdjustMode === "off"
                    ? "Off = distribusi baseline historis + threshold max saja."
                    : `Best effort agar nilai ${referenceLabel} per metric tidak jauh di atas estimasi.`}
                </p>
              </div>
            </div>

            <div className="space-y-2 rounded-md border border-dashed p-3">
              <div>
                <p className="text-xs font-medium">Target/Override per Metric</p>
                <p className="text-[11px] text-muted-foreground">
                  Kosong = tidak dikunci. Jika diisi, metric dipaksa mengikuti
                  nilai ini dan override jadi prioritas tertinggi.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {manualMetricOrder.map((metric) => (
                  <div
                    key={`metric-override-${lineLabel}-${metric}`}
                    className="space-y-1"
                  >
                    <Label className="text-[11px] leading-tight">{metric}</Label>
                    <Input
                      inputMode="decimal"
                      className="h-9 text-xs"
                      value={fixedOverrideRow[metric] ?? ""}
                      onChange={(event) =>
                        onFixedOverrideChange(
                          lineLabel,
                          metric,
                          event.target.value,
                        )
                      }
                      placeholder="Override %"
                    />
                  </div>
                ))}
              </div>
              <div className="rounded-md border border-dashed bg-background/70 px-3 py-2">
                <p className="text-[11px] text-muted-foreground">
                  Total override: {overrideTotal.toFixed(2)}%
                  {remainingOverrideBudget !== null
                    ? ` · Sisa untuk metric lain: ${remainingOverrideBudget.toFixed(2)}%`
                    : " · Isi target total untuk lihat sisa budget."}
                </p>
              </div>
            </div>

            <div className="space-y-2 rounded-md border border-dashed p-3">
              <div>
                <p className="text-xs font-medium">Threshold Max per Metric</p>
                <p className="text-[11px] text-muted-foreground">
                  Kosong = tanpa limit max. Saat satu metric mentok, sisa
                  dialihkan ke metric lain.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {manualMetricOrder.map((metric) => (
                  <div
                    key={`metric-threshold-${lineLabel}-${metric}`}
                    className="space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Label className="text-[11px] leading-tight">{metric}</Label>
                      <span className="text-[10px] text-muted-foreground">
                        {referenceLabel}{" "}
                        {(() => {
                          const referenceValue = referenceMetricRow[metric];
                          return typeof referenceValue === "number" &&
                            Number.isFinite(referenceValue)
                            ? `${referenceValue.toFixed(2)}%`
                            : "-";
                        })()}
                      </span>
                    </div>
                    <Input
                      inputMode="decimal"
                      className="h-9 text-xs"
                      value={maxThresholdRow[metric] ?? ""}
                      onChange={(event) =>
                        onMaxThresholdChange(
                          lineLabel,
                          metric,
                          event.target.value,
                        )
                      }
                      placeholder="Max %"
                    />
                  </div>
                ))}
              </div>
            </div>

            {lineWarnings.length > 0 ? (
              <div className="space-y-2 rounded-md border p-3 text-[11px]">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">Status estimasi</p>
                  <Badge variant="outline" className="text-[10px]">
                    {lineWarningSummary.critical} critical
                  </Badge>
                  <Badge variant="outline" className="text-[10px]">
                    {lineWarningSummary.warning} warning
                  </Badge>
                  <Badge variant="outline" className="text-[10px]">
                    {lineWarningSummary.info} info
                  </Badge>
                </div>
                <div className="space-y-2">
                  {lineWarnings.map((warning, warningIndex) => (
                    <div
                      key={`warning-${lineLabel}-${warningIndex}`}
                      className={`rounded-md border px-3 py-2 ${getEepeNoticeTone(warning.level)}`}
                    >
                      <p className="font-medium">
                        {getEepeNoticeLabel(warning.level)}
                      </p>
                      <p>{warning.message}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {manualMetricOrder.map((metric) => (
                <div
                  key={`metric-input-${lineLabel}-${metric}`}
                  className="space-y-1"
                >
                  <Label className="text-[11px] leading-tight">{metric}</Label>
                  <Input
                    inputMode="decimal"
                    className="h-9 text-xs"
                    value={metricRow[metric] ?? ""}
                    onChange={(event) =>
                      onMetricEstimationChange(
                        lineLabel,
                        metric,
                        event.target.value,
                      )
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
        )}
      </div>
    );
  },
);

// ---------------------------------------------------------------------------
// BpMetricSettingsPanel component
// ---------------------------------------------------------------------------
// BpMetricSettingsPanel
// ---------------------------------------------------------------------------
interface BpMetricSettingsPanelProps {
  groups: BpMetricGroup[];
  allMetricKeys: string[];
  disabledMetrics: Set<string>;
  loading: boolean;
  saving: boolean;
  onToggleMetric: (metricKey: string) => void;
  onToggleGroup: (group: BpMetricGroup, checked: boolean) => void;
  onSelectAll: () => void;
  onDeselectAll: () => void;
  onSave: () => void;
}

export function BpMetricSettingsPanel({
  groups,
  allMetricKeys,
  disabledMetrics,
  loading,
  saving,
  onToggleMetric,
  onToggleGroup,
  onSelectAll,
  onDeselectAll,
  onSave,
}: BpMetricSettingsPanelProps) {
  const enabledCount = allMetricKeys.length - disabledMetrics.size;
  const totalCount = allMetricKeys.length;

  if (loading) {
    return (
      <div className="flex h-40 items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Memuat pengaturan...
      </div>
    );
  }

  if (groups.length === 0) {
    return (
      <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">
        Tidak ada metric yang tersedia. Upload data BP terlebih dahulu.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="space-y-1">
        <p className="text-sm font-medium">Pengaturan Tampilan Metric</p>
        <p className="text-[11px] text-muted-foreground">
          Pilih metric yang ingin ditampilkan di preview dan export.
          Perubahan hanya memengaruhi tampilan — tidak mengubah hitungan.
        </p>
      </div>

      {/* Summary + quick actions */}
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary" className="text-[10px]">
          {enabledCount} / {totalCount} aktif
        </Badge>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 px-2 text-xs"
          onClick={onSelectAll}
          disabled={disabledMetrics.size === 0}
        >
          Aktifkan Semua
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 px-2 text-xs"
          onClick={onDeselectAll}
          disabled={disabledMetrics.size === allMetricKeys.length}
        >
          Nonaktifkan Semua
        </Button>
      </div>

      {/* Metric groups — grouped by material (Allu, Kotak, Karton, …) */}
      <ScrollArea className="h-[50vh] min-h-[200px] rounded-md border">
        <div className="space-y-2 p-3">
          {groups.map((group) => {
            const groupKeys = group.metrics.map((m) => m.metricKey);
            const enabledInGroup = groupKeys.filter((k) => !disabledMetrics.has(k)).length;
            const allEnabled = enabledInGroup === groupKeys.length;
            const noneEnabled = enabledInGroup === 0;
            const isIndeterminate = !allEnabled && !noneEnabled;

            return (
              <div
                key={group.materialKey}
                className="rounded-lg border bg-muted/20 px-3 py-2"
              >
                {/* Group header — material name with parent checkbox */}
                <div className="flex items-center gap-2">
                  <Checkbox
                    id={`bp-group-${group.materialKey}`}
                    checked={isIndeterminate ? "indeterminate" : allEnabled}
                    onCheckedChange={(checked) =>
                      onToggleGroup(group, Boolean(checked))
                    }
                    className="h-4 w-4 shrink-0"
                  />
                  <label
                    htmlFor={`bp-group-${group.materialKey}`}
                    className="cursor-pointer select-none text-sm font-semibold leading-none"
                  >
                    {group.displayName}
                    <span className="ml-1.5 text-[10px] font-normal text-muted-foreground">
                      {enabledInGroup}/{groupKeys.length}
                    </span>
                  </label>
                </div>

                {/* All metrics for this material — flat list, responsive grid */}
                <div className="mt-2 grid grid-cols-1 gap-0.5 sm:grid-cols-2 lg:grid-cols-3">
                  {group.metrics.map((metric) => {
                    const isEnabled = !disabledMetrics.has(metric.metricKey);
                    return (
                      <div
                        key={metric.metricKey}
                        className="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-background"
                      >
                        <Checkbox
                          id={`bp-metric-${metric.metricKey}`}
                          checked={isEnabled}
                          onCheckedChange={() => onToggleMetric(metric.metricKey)}
                          className="h-3.5 w-3.5 shrink-0"
                        />
                        <label
                          htmlFor={`bp-metric-${metric.metricKey}`}
                          className="cursor-pointer select-none truncate text-[11px] leading-none text-muted-foreground"
                          title={metric.displayName}
                        >
                          {metric.displayName}
                        </label>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </ScrollArea>

      {/* Save */}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          size="sm"
          onClick={onSave}
          disabled={saving}
          className="gap-1.5"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
          {saving ? "Menyimpan..." : "Simpan Pengaturan"}
        </Button>
        <p className="text-[11px] text-muted-foreground">
          {disabledMetrics.size > 0
            ? `${disabledMetrics.size} metric disembunyikan dari preview & export.`
            : "Semua metric ditampilkan."}
        </p>
      </div>
    </div>
  );
}
