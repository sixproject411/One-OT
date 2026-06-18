import type { Dispatch, SetStateAction } from "react";
import { Loader2 } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { EepeManualTotalPlacement } from "@/features/production-flow/data/config/bs-processing-style-firestore";
import { DATE_DISPLAY_MODE_OPTIONS, type DateDisplayMode } from "@/features/production-flow/ui/lib/shared/date-display";
import type { Density, HeaderMode } from "@/features/production-flow/ui/lib/shared/dashboard-utils";
import type { BpDisplayMode, BpSectionMode } from "@/features/production-flow/ui/lib/bp-bs/bp-bs-processing";
import type { EepeManualProcessingDisplayMode, EepeManualRasaMode } from "@/features/production-flow/ui/lib/eepe/eepe-manual-bs-processing";
import type { BsColumnVisibility } from "@/features/production-flow/ui/lib/shared/monthly-cutoff";
import type { BsDataSource } from "./bs-processing-types";

interface BsProcessingConfigPanelProps {
  source: BsDataSource;
  configSummaryItems: string[];
  density: Density;
  setDensity: Dispatch<SetStateAction<Density>>;
  headerMode: HeaderMode;
  setHeaderMode: Dispatch<SetStateAction<HeaderMode>>;
  dateDisplayMode: DateDisplayMode;
  setDateDisplayMode: Dispatch<SetStateAction<DateDisplayMode>>;
  jumpRowInput: string;
  setJumpRowInput: Dispatch<SetStateAction<string>>;
  jumpColInput: string;
  setJumpColInput: Dispatch<SetStateAction<string>>;
  cutoffDay: number | null;
  setCutoffDay: Dispatch<SetStateAction<number | null>>;
  visibleCutoffDayCount: number;
  activeColumnVisibilityCount: number;
  columnVisibility: BsColumnVisibility;
  handleColumnVisibilityChange: (key: keyof BsColumnVisibility, checked: boolean) => void;
  bpDisplayMode: BpDisplayMode;
  setBpDisplayMode: Dispatch<SetStateAction<BpDisplayMode>>;
  eepeDisplayMode: EepeManualProcessingDisplayMode;
  setEepeDisplayMode: Dispatch<SetStateAction<EepeManualProcessingDisplayMode>>;
  sectionModeLine: BpSectionMode;
  setSectionModeLine: Dispatch<SetStateAction<BpSectionMode>>;
  sectionModeTotal: BpSectionMode;
  setSectionModeTotal: Dispatch<SetStateAction<BpSectionMode>>;
  showBpLineSeparator: boolean;
  setShowBpLineSeparator: Dispatch<SetStateAction<boolean>>;
  showBpSummaryMetrics: boolean;
  setShowBpSummaryMetrics: Dispatch<SetStateAction<boolean>>;
  eepeRasaMode: EepeManualRasaMode;
  setEepeRasaMode: Dispatch<SetStateAction<EepeManualRasaMode>>;
  eepeTotalPlacement: EepeManualTotalPlacement;
  setEepeTotalPlacement: Dispatch<SetStateAction<EepeManualTotalPlacement>>;
  showEepeInputOutput: boolean;
  setShowEepeInputOutput: Dispatch<SetStateAction<boolean>>;
  showEepeLineSeparator: boolean;
  setShowEepeLineSeparator: Dispatch<SetStateAction<boolean>>;
  hideEmptyRows: boolean;
  setHideEmptyRows: Dispatch<SetStateAction<boolean>>;
  hiddenRowCount: number;
  bpMonthKey: string | null;
  bpAlluInput: string;
  setBpAlluInput: Dispatch<SetStateAction<string>>;
  bpNonAlluInput: string;
  setBpNonAlluInput: Dispatch<SetStateAction<string>>;
  handleSaveBpEstimations: () => void | Promise<void>;
  hasUser: boolean;
  isSavingBpEstimation: boolean;
  bpEstimationLoading: boolean;
  handleResetBpEstimations: () => void;
}

export function BsProcessingConfigPanel({
  source, configSummaryItems, density, setDensity, headerMode, setHeaderMode, dateDisplayMode, setDateDisplayMode, jumpRowInput, setJumpRowInput, jumpColInput, setJumpColInput, cutoffDay, setCutoffDay, visibleCutoffDayCount, activeColumnVisibilityCount, columnVisibility, handleColumnVisibilityChange, bpDisplayMode, setBpDisplayMode, eepeDisplayMode, setEepeDisplayMode, sectionModeLine, setSectionModeLine, sectionModeTotal, setSectionModeTotal, showBpLineSeparator, setShowBpLineSeparator, showBpSummaryMetrics, setShowBpSummaryMetrics, eepeRasaMode, setEepeRasaMode, eepeTotalPlacement, setEepeTotalPlacement, showEepeInputOutput, setShowEepeInputOutput, showEepeLineSeparator, setShowEepeLineSeparator, hideEmptyRows, setHideEmptyRows, hiddenRowCount, bpMonthKey, bpAlluInput, setBpAlluInput, bpNonAlluInput, setBpNonAlluInput, handleSaveBpEstimations, hasUser, isSavingBpEstimation, bpEstimationLoading, handleResetBpEstimations,
}: BsProcessingConfigPanelProps) {
  return (
          <Accordion type="single" collapsible className="w-full">
            <AccordionItem value={`config-${source}`} className="rounded-lg border bg-muted/20 px-4">
              <AccordionTrigger className="py-3 hover:no-underline">
                <div className="min-w-0 space-y-1 text-left">
                  <div className="text-sm font-medium">Konfigurasi Tampilan & Filter</div>
                  <div className="flex flex-wrap gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    {configSummaryItems.map((item) => (
                      <span key={`${source}-${item}`}>{item}</span>
                    ))}
                  </div>
                </div>
              </AccordionTrigger>
              <AccordionContent className="space-y-4 pt-1">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
                  <div className="space-y-1">
                    <Label className="text-xs">Density</Label>
                    <Select
                      value={density}
                      onValueChange={(value) => setDensity(value as Density)}
                    >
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
                    <Select
                      value={headerMode}
                      onValueChange={(value) => setHeaderMode(value as HeaderMode)}
                    >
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
                      onValueChange={(value) =>
                        setDateDisplayMode(value as DateDisplayMode)
                      }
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
                    <Label htmlFor={`cutoff-day-bs-${source}`} className="text-xs">
                      Cut-Off s/d tgl
                    </Label>
                    <Input
                      id={`cutoff-day-bs-${source}`}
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
                        {activeColumnVisibilityCount}/4 aktif
                      </Badge>
                    </div>
                    <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-2">
                      {[
                        { key: "daily", label: "Tanggal" },
                        { key: "period", label: "P" },
                        { key: "ytd", label: "YTD" },
                        { key: "grand", label: "GRAND" },
                      ].map((item) => {
                        const checked =
                          columnVisibility[item.key as keyof BsColumnVisibility];
                        const disableToggle =
                          checked && activeColumnVisibilityCount <= 1;

                        return (
                          <label
                            key={`column-visibility-${item.key}`}
                            className="flex min-h-10 items-center gap-2 rounded-md border bg-background px-3 py-2 text-xs"
                          >
                            <Checkbox
                              checked={checked}
                              disabled={disableToggle}
                              onCheckedChange={(value) =>
                                handleColumnVisibilityChange(
                                  item.key as keyof BsColumnVisibility,
                                  value === true,
                                )
                              }
                            />
                            <span className="font-medium">{item.label}</span>
                          </label>
                        );
                      })}
                    </div>
                    <p className="text-[10px] text-muted-foreground sm:text-[11px]">
                      Minimal 1 grup kolom tetap aktif. Cut-Off memengaruhi hari aktif
                      dan agregat P/YTD/GRAND yang dihitung dari hari tersebut.
                    </p>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-xs">Tampilan</Label>
                    {source === "bp" ? (
                      <Select
                        value={bpDisplayMode}
                        onValueChange={(value) =>
                          setBpDisplayMode(value as BpDisplayMode)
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
                    ) : (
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
                    )}
                  </div>

                  {source === "bp" ? (
                    <>
                      <div className="space-y-1">
                        <Label className="text-xs">Section Line</Label>
                        <Select
                          value={sectionModeLine}
                          onValueChange={(value) =>
                            setSectionModeLine(value as BpSectionMode)
                          }
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">Semua</SelectItem>
                            <SelectItem value="total">Total saja</SelectItem>
                            <SelectItem value="gramasi">Per Gramasi saja</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-xs">Section Total</Label>
                        <Select
                          value={sectionModeTotal}
                          onValueChange={(value) =>
                            setSectionModeTotal(value as BpSectionMode)
                          }
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">Semua</SelectItem>
                            <SelectItem value="total">Total saja</SelectItem>
                            <SelectItem value="gramasi">Per Gramasi saja</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="flex items-center gap-2 self-end pb-1">
                        <Switch
                          id={`show-bp-line-separator-${source}`}
                          checked={showBpLineSeparator}
                          onCheckedChange={setShowBpLineSeparator}
                        />
                        <Label
                          htmlFor={`show-bp-line-separator-${source}`}
                          className="cursor-pointer text-xs leading-tight"
                        >
                          Pisah antar line (1 baris kosong)
                        </Label>
                      </div>

                      <div className="flex items-center gap-2 self-end pb-1">
                        <Switch
                          id={`show-bp-summary-metrics-${source}`}
                          checked={showBpSummaryMetrics}
                          onCheckedChange={setShowBpSummaryMetrics}
                        />
                        <Label
                          htmlFor={`show-bp-summary-metrics-${source}`}
                          className="cursor-pointer text-xs leading-tight"
                        >
                          Tampilkan metric ringkasan TOTAL
                        </Label>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="space-y-1">
                        <Label className="text-xs">Mode Rasa</Label>
                        <Select
                          value={eepeRasaMode}
                          onValueChange={(value) =>
                            setEepeRasaMode(value as EepeManualRasaMode)
                          }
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

                      <div className="flex items-center gap-2 self-end pb-1">
                        <Switch
                          id={`show-eepe-input-output-${source}`}
                          checked={showEepeInputOutput}
                          onCheckedChange={setShowEepeInputOutput}
                        />
                        <Label
                          htmlFor={`show-eepe-input-output-${source}`}
                          className="cursor-pointer text-xs leading-tight"
                        >
                          Tampilkan INPUT/OUTPUT
                        </Label>
                      </div>

                      <div className="flex items-center gap-2 self-end pb-1">
                        <Switch
                          id={`show-eepe-line-separator-${source}`}
                          checked={showEepeLineSeparator}
                          onCheckedChange={setShowEepeLineSeparator}
                        />
                        <Label
                          htmlFor={`show-eepe-line-separator-${source}`}
                          className="cursor-pointer text-xs leading-tight"
                        >
                          Pisah antar line (1 baris kosong)
                        </Label>
                      </div>
                    </>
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
                      Sembunyikan baris kosong
                      {hiddenRowCount > 0 ? ` (${hiddenRowCount})` : ""}
                    </Label>
                  </div>
                </div>

                {source === "bp" ? (
                  <div className="space-y-3 rounded-lg border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium">
                  Estimasi BP (Allu / Non-Allu)
                </p>
                <p className="text-xs text-muted-foreground">
                  Digunakan untuk kolom Estimasi dan pewarnaan persentase pada
                  Pengolahan BS BP.
                </p>
              </div>
              <Badge variant="outline" className="text-[10px] sm:text-xs">
                {bpMonthKey ?? "-"}
              </Badge>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <Label
                  htmlFor={`bp-allu-estimasi-${source}`}
                  className="text-xs"
                >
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
                <Label
                  htmlFor={`bp-nonallu-estimasi-${source}`}
                  className="text-xs"
                >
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
                disabled={
                  !bpMonthKey ||
                  !hasUser ||
                  isSavingBpEstimation ||
                  bpEstimationLoading
                }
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
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleResetBpEstimations}
                className="h-8"
              >
                <span className="text-xs">Reset Default</span>
              </Button>
            </div>
                  </div>
                ) : null}
              </AccordionContent>
            </AccordionItem>
          </Accordion>

  );
}
