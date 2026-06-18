import type { Dispatch, SetStateAction } from "react";
import { Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { EepeManualAutoAdjustSourceMode, EepeManualEstimationMode, EepeManualEstimationNotice, EepeManualLineTotals, EepeManualModeByLine, EepeManualReferenceHeaderOptions, EepeManualSnapEnabledByLine, EepeManualTotalModeConfigByLine } from "@/features/production-flow/ui/lib/eepe/eepe-manual-bs-processing";
import type { BsDataSource } from "./bs-processing-types";
import { EepeManualLineEstimationCard } from "./bs-processing-estimation-card";

interface BsProcessingEstimationPanelProps {
  source: BsDataSource;
  manualMonthKey: string | null;
  manualLineOrder: string[];
  lineEstimationModes: EepeManualModeByLine;
  lineEstimationInputs: Record<string, string>;
  distributedEstimationTotalsByLine: Record<string, number | null>;
  lineMetricEstimationInputs: Record<string, Record<string, string>>;
  lineMaxThresholdInputs: Record<string, Record<string, string>>;
  lineFixedOverrideInputs: Record<string, Record<string, string>>;
  lineAutoAdjustSourceModeInputs: Record<string, EepeManualAutoAdjustSourceMode>;
  lineAutoAdjustPeriodKeyInputs: Record<string, string>;
  lineAutoAdjustYtdKeyInputs: Record<string, string>;
  selectedReferenceMetricsByLine: Record<string, Partial<Record<string, number>>>;
  estimationWarningsByLine: Record<string, EepeManualEstimationNotice[]>;
  referenceHeaderOptions: EepeManualReferenceHeaderOptions;
  manualMetricOrder: string[];
  previewTotalModeConfigByLine: EepeManualTotalModeConfigByLine;
  handleLineEstimationModeChange: (lineLabel: string, nextMode: EepeManualEstimationMode) => void;
  handleLineEstimationTotalChange: (lineLabel: string, value: string) => void;
  handleAutoAdjustSourceModeChange: (lineLabel: string, nextMode: EepeManualAutoAdjustSourceMode, firstPeriodKey: string, firstYtdKey: string) => void;
  handleAutoAdjustPeriodKeyChange: (lineLabel: string, value: string) => void;
  handleAutoAdjustYtdKeyChange: (lineLabel: string, value: string) => void;
  handleFixedOverrideChange: (lineLabel: string, metric: string, value: string) => void;
  handleMaxThresholdChange: (lineLabel: string, metric: string, value: string) => void;
  handleMetricEstimationChange: (lineLabel: string, metric: string, value: string) => void;
  snapToStepByLine: EepeManualSnapEnabledByLine;
  setSnapToStepByLine: Dispatch<SetStateAction<EepeManualSnapEnabledByLine>>;
  previewLineTotals: EepeManualLineTotals;
  handleLoadEstimationsFromTable: () => void | Promise<void>;
  isLoadingEstimationsFromTable: boolean;
  handleImportFromEstimasiBs: () => void | Promise<void>;
  hasEstimasiBsData: boolean;
  isImportingEstimasiBs: boolean;
  handleSaveEstimations: () => void | Promise<void>;
  hasUser: boolean;
  isSavingEstimations: boolean;
  eepeEstimationsLoading: boolean;
  handleResetEstimationsToDefault: () => void;
}

export function BsProcessingEstimationPanel({
  source, manualMonthKey, manualLineOrder, lineEstimationModes, lineEstimationInputs, distributedEstimationTotalsByLine, lineMetricEstimationInputs, lineMaxThresholdInputs, lineFixedOverrideInputs, lineAutoAdjustSourceModeInputs, lineAutoAdjustPeriodKeyInputs, lineAutoAdjustYtdKeyInputs, selectedReferenceMetricsByLine, estimationWarningsByLine, referenceHeaderOptions, manualMetricOrder, previewTotalModeConfigByLine, handleLineEstimationModeChange, handleLineEstimationTotalChange, handleAutoAdjustSourceModeChange, handleAutoAdjustPeriodKeyChange, handleAutoAdjustYtdKeyChange, handleFixedOverrideChange, handleMaxThresholdChange, handleMetricEstimationChange, snapToStepByLine, setSnapToStepByLine, previewLineTotals, handleLoadEstimationsFromTable, isLoadingEstimationsFromTable, handleImportFromEstimasiBs, hasEstimasiBsData, isImportingEstimasiBs, handleSaveEstimations, hasUser, isSavingEstimations, eepeEstimationsLoading, handleResetEstimationsToDefault,
}: BsProcessingEstimationPanelProps) {
  return (
          <ScrollArea className="h-[60vh] min-h-[400px] rounded-lg border">
            <div className="space-y-3 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium">Estimasi EEPE Manual</p>
                <p className="text-xs text-muted-foreground">
                  Estimasi hanya berlaku untuk RASA TOTAL dan dipakai untuk
                  warna persentase.
                </p>
              </div>
              <Badge variant="outline" className="text-[10px] sm:text-xs">
                {manualMonthKey ?? "-"}
              </Badge>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {manualLineOrder.map((lineLabel) => (
                <EepeManualLineEstimationCard
                  key={`line-estimation-${lineLabel}`}
                  source={source}
                  lineLabel={lineLabel}
                  lineMode={lineEstimationModes[lineLabel] ?? "total"}
                  totalInputValue={lineEstimationInputs[lineLabel] ?? ""}
                  distributedTotal={
                    distributedEstimationTotalsByLine[lineLabel] ?? null
                  }
                  metricRow={lineMetricEstimationInputs[lineLabel] ?? {}}
                  maxThresholdRow={lineMaxThresholdInputs[lineLabel] ?? {}}
                  fixedOverrideRow={lineFixedOverrideInputs[lineLabel] ?? {}}
                  autoAdjustMode={
                    lineAutoAdjustSourceModeInputs[lineLabel] ?? "off"
                  }
                  selectedPeriodKey={
                    lineAutoAdjustPeriodKeyInputs[lineLabel] ?? ""
                  }
                  selectedYtdKey={lineAutoAdjustYtdKeyInputs[lineLabel] ?? ""}
                  referenceMetricRow={
                    selectedReferenceMetricsByLine[lineLabel] ?? {}
                  }
                  lineWarnings={estimationWarningsByLine[lineLabel] ?? []}
                  referenceHeaderOptions={referenceHeaderOptions}
                  manualMetricOrder={manualMetricOrder}
                  autoAdjustConfig={
                    previewTotalModeConfigByLine[lineLabel]?.autoAdjust
                  }
                  onModeChange={handleLineEstimationModeChange}
                  onTotalChange={handleLineEstimationTotalChange}
                  onAutoAdjustSourceModeChange={handleAutoAdjustSourceModeChange}
                  onAutoAdjustPeriodKeyChange={handleAutoAdjustPeriodKeyChange}
                  onAutoAdjustYtdKeyChange={handleAutoAdjustYtdKeyChange}
                  onFixedOverrideChange={handleFixedOverrideChange}
                  onMaxThresholdChange={handleMaxThresholdChange}
                  onMetricEstimationChange={handleMetricEstimationChange}
                  snapToggle={snapToStepByLine[lineLabel] ?? false}
                  onSnapToggleChange={(value) =>
                    setSnapToStepByLine((prev) => ({
                      ...prev,
                      [lineLabel]: value,
                    }))
                  }
                />
              ))}
            </div>

              <div className="rounded-lg border border-dashed p-3 sm:p-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="text-sm font-medium">TOTAL Semua Line</p>
                  <p className="text-[11px] text-muted-foreground">
                    Target global terpisah untuk row TOTAL.
                  </p>
                </div>
                <div className="w-full sm:w-[170px]">
                  <Label className="text-[11px]">Mode TOTAL</Label>
                  <Select
                    value={lineEstimationModes.TOTAL ?? "total"}
                    onValueChange={(value) =>
                      handleLineEstimationModeChange(
                        "TOTAL",
                        value as EepeManualEstimationMode,
                      )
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
                  {(lineEstimationModes.TOTAL ?? "total") === "per-metric" ? (
                    <div className="mt-2 flex items-center gap-2">
                      <Switch
                        id={`snap-toggle-TOTAL-${source}`}
                        checked={snapToStepByLine.TOTAL ?? false}
                        onCheckedChange={(value) =>
                          setSnapToStepByLine((prev) => ({
                            ...prev,
                            TOTAL: value,
                          }))
                        }
                      />
                      <Label
                        htmlFor={`snap-toggle-TOTAL-${source}`}
                        className="cursor-pointer text-xs"
                      >
                        Snap ke 0.05
                      </Label>
                    </div>
                  ) : null}
                </div>
              </div>

              {(lineEstimationModes.TOTAL ?? "total") === "total" ? (
                <div className="mt-3 max-w-sm space-y-1">
                  <Label
                    htmlFor={`estimasi-line-${source}-TOTAL`}
                    className="text-xs"
                  >
                    Total BS Semua Line
                  </Label>
                  <Input
                    id={`estimasi-line-${source}-TOTAL`}
                    inputMode="decimal"
                    className="h-9 text-xs"
                    value={lineEstimationInputs.TOTAL ?? ""}
                    onChange={(event) =>
                      handleLineEstimationTotalChange("TOTAL", event.target.value)
                    }
                    placeholder="0.00"
                  />
                </div>
              ) : (
                <div className="mt-3 space-y-2">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {manualMetricOrder.map((metric) => (
                      <div
                        key={`metric-input-TOTAL-${metric}`}
                        className="space-y-1"
                      >
                        <Label className="text-[11px] leading-tight">
                          {metric}
                        </Label>
                        <Input
                          inputMode="decimal"
                          className="h-9 text-xs"
                          value={lineMetricEstimationInputs.TOTAL?.[metric] ?? ""}
                          onChange={(event) =>
                            handleMetricEstimationChange(
                              "TOTAL",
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
                    TOTAL BS (auto):
                    {previewLineTotals.TOTAL > 0
                      ? ` ${previewLineTotals.TOTAL.toFixed(2)}%`
                      : " -"}
                  </p>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <p className="text-[11px] text-muted-foreground">
                Load dari tabel mengambil nilai dari kolom{" "}
                <span className="font-medium">Estimasi</span>
                yang sedang tampil. Mode total akan mengisi threshold max, mode
                per-metric akan mengisi input metric. Nilai kosong dilewati dan
                tidak menimpa input saat ini.
              </p>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleLoadEstimationsFromTable}
                  disabled={isLoadingEstimationsFromTable}
                  className="h-8"
                >
                  {isLoadingEstimationsFromTable ? (
                    <span className="inline-flex items-center gap-1.5 text-xs">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Memuat...
                    </span>
                  ) : (
                    <span className="text-xs">Load Estimasi dari Tabel</span>
                  )}
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleImportFromEstimasiBs}
                  disabled={!hasEstimasiBsData || isImportingEstimasiBs}
                  className="h-8"
                >
                  {isImportingEstimasiBs ? (
                    <span className="inline-flex items-center gap-1.5 text-xs">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Import...
                    </span>
                  ) : (
                    <span className="text-xs">Import dari Estimasi BS</span>
                  )}
                </Button>

                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveEstimations}
                  disabled={
                    !manualMonthKey ||
                    !hasUser ||
                    isSavingEstimations ||
                    eepeEstimationsLoading
                  }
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
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleResetEstimationsToDefault}
                  className="h-8"
                >
                  <span className="text-xs">Reset ke Baseline</span>
                </Button>
              </div>
            </div>
            </div>
          </ScrollArea>

  );
}
