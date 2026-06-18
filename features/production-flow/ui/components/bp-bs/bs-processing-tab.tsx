"use client";

import {
  type CSSProperties,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import type { Alignment, Borders, Fill, Font, Workbook } from "exceljs";
import * as XLSX from "xlsx-js-style";
import { Copy, Database, FileSpreadsheet, Loader2, Palette } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/firebase/auth-context";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Switch } from "@/components/ui/switch";
import {
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  BS_COPY_DOCUMENT_OPTIONS,
  copyBsMonthData,
  type BsCopyDocumentId,
  type BsCopyScope,
} from "@/features/production-flow/data/config/bs-copy-month-firestore";
import {
  DEFAULT_BS_PROCESSING_STYLE_CONFIG,
  saveBsProcessingStyleConfig,
  subscribeBsProcessingStyleConfig,
  type BsProcessingStyleConfig,
  type BsProcessingTableCellStyleConfig,
  type BsProcessingTableRowStyleConfig,
  type BsProcessingTableStyleConfig,
  type EepeManualTotalPlacement,
} from "@/features/production-flow/data/config/bs-processing-style-firestore";
import {
  DEFAULT_BS_BP_TABLE_CONFIG,
  getBsBpTableConfig,
  saveBsBpTableConfig,
  subscribeBsBpTableConfig,
  type BsBpTableConfig,
} from "@/features/production-flow/data/config/bs-bp-table-config-firestore";
import {
  DEFAULT_BS_EEPE_TABLE_CONFIG,
  getBsEepeTableConfig,
  saveBsEepeTableConfig,
  subscribeBsEepeTableConfig,
  type BsEepeTableConfig,
} from "@/features/production-flow/data/config/bs-eepe-table-config-firestore";
import {
  DEFAULT_BS_EEPE_PER_GRAMASI_TABLE_CONFIG,
  getBsEepePerGramasiTableConfig,
  saveBsEepePerGramasiTableConfig,
  subscribeBsEepePerGramasiTableConfig,
  type BsEepePerGramasiTableConfig,
  type PerGramasiCoverageFilter,
} from "@/features/production-flow/data/config/bs-eepe-per-gramasi-table-config-firestore";
import {
  getBpBsEstimations,
  saveBpBsEstimations,
  subscribeBpBsEstimations,
  type BpBsEstimationDocument,
} from "@/features/production-flow/data/bp-bs/bp-bs-estimation-firestore";
import {
  getBpMetricVisibility,
  saveBpMetricVisibility,
  subscribeBpMetricVisibility,
} from "@/features/production-flow/data/config/bp-metric-visibility-firestore";
import {
  buildBpMetricGroups,
  getAllBpMetricKeys,
  type BpMetricGroup,
} from "@/features/production-flow/ui/lib/bp-bs/bp-metric-filter";
import {
  getBpRekapBsByMonth,
  subscribeBpRekapBsByMonth,
  type BpRekapBsSavedDocument,
} from "@/features/production-flow/data/bp-bs/bp-rekap-bs-firestore";
import {
  getEepeManualMonthlyByMonth,
  subscribeEepeManualMonthlyByMonth,
  type EepeManualSavedDocument,
} from "@/features/production-flow/data/eepe/eepe-manual-monthly-firestore";
import {
  getEepeManualPershiftMonthlyByMonth,
  subscribeEepeManualPershiftMonthlyByMonth,
  type EepeManualPershiftSavedDocument,
} from "@/features/production-flow/data/eepe/eepe-manual-pershift-monthly-firestore";
import {
  getEepeManualPpicPershiftMonthlyByMonth,
  subscribeEepeManualPpicPershiftMonthlyByMonth,
  type EepeManualPpicPershiftSavedDocument,
} from "@/features/production-flow/data/eepe/eepe-manual-ppic-pershift-monthly-firestore";
import {
  getEepePerGramasiMonthlyByMonth,
  subscribeEepePerGramasiMonthlyByMonth,
  type EepePerGramasiSavedDocument,
} from "@/features/production-flow/data/eepe/eepe-per-gramasi-monthly-firestore";
import {
  subscribeOeeEntryByMonth,
  type OeeEntrySavedDocument,
} from "@/features/production-flow/data/oee/oee-entry-firestore";
import {
  getEepeManualEstimations,
  saveEepeManualEstimations,
  subscribeEepeManualEstimations,
  type EepeManualEstimationDocument,
} from "@/features/production-flow/data/eepe/eepe-manual-estimation-firestore";
import { sanitizeMonthKey } from "@/features/production-flow/data/shared/month-key-utils";
import { useMasterLines } from "@/features/production-flow/ui/hooks/use-master-lines";
import { type SanitizedSheetPreview } from "@/features/production-flow/model/xlsx-preview-sanitizer";
import { VirtualizedGrid } from "@/features/production-flow/ui/components/shared/virtualized-grid";
import {
  buildDateFormattedAoA,
  buildExportBaseFilename,
  buildSanitizedCsv,
  computeAutoFitColumnWidths,
  downloadTextFile,
  sanitizeFileName,
  sanitizeSheetNameForExcel,
  type CellValue,
  type Density,
  type HeaderMode,
  type PreviewTableModel,
} from "@/features/production-flow/ui/lib/shared/dashboard-utils";
import { buildLightweightSheetPreviewModel } from "@/features/production-flow/ui/lib/shared/lightweight-sheet-preview";
import {
  DATE_DISPLAY_MODE_OPTIONS,
  formatDateTimeIndonesia,
  type DateDisplayMode,
} from "@/features/production-flow/ui/lib/shared/date-display";
import {
  parsePercentValue,
  type BpBsThresholds,
  type BpDisplayMode,
  type BpSectionMode,
} from "@/features/production-flow/ui/lib/bp-bs/bp-bs-processing";
import {
  extractEepeManualEstimationsFromTable,
  getDefaultEepeManualLineTotals,
  getDefaultEepeManualMetricsByLine,
  getEepeManualReferenceMetricsByLine,
  getEepeManualEstimationMetricOrder,
  getEepeManualLineOrder,
  resolveEepeManualSchema,
  type EepeManualAutoAdjustConfig,
  type EepeManualEstimationNotice,
  type EepeManualAutoAdjustSourceMode,
  type EepeManualLineTotals,
  type EepeManualModeByLine,
  type EepeManualMetricsByLine,
  type EepeManualEstimationMode,
  type EepeManualProcessingDisplayMode,
  type EepeManualReferenceHeaderOptions,
  type EepeManualRasaMode,
  type EepeManualSnapEnabledByLine,
  type EepeManualTotalModeConfigByLine,
} from "@/features/production-flow/ui/lib/eepe/eepe-manual-bs-processing";
import {
  type BsColumnVisibility,
} from "@/features/production-flow/ui/lib/shared/monthly-cutoff";
import {
  buildBpProcessingDerivedResult,
  buildEepeProcessingDerivedResult,
} from "@/features/production-flow/ui/lib/bp-bs/bs-processing-derived";
import {
  EEPE_MANUAL_PER_GRAMASI_DATA_START_COL,
  buildEepeManualPerGramasiDerivedResult,
} from "@/features/production-flow/ui/lib/eepe/eepe-manual-per-gramasi-bs-processing";
import { pivotEepeManualPershiftDisplayAoa } from "@/features/production-flow/ui/lib/eepe/eepe-manual-pershift-bs-processing";
import {
  buildBsRejectComparison,
  filterBsRejectComparisonRows,
  type BsRejectComparisonRow,
  type BsRejectComparisonStatus,
} from "@/features/production-flow/ui/lib/bp-bs/bs-reject-comparison";

interface BsProcessingTabProps {
  projectId: string;
  reportMonthKey: string;
  monthOptions: string[];
}

type BsDataSource = "bp" | "eepe-manual" | "eepe-manual-pershift";

type BsRowTint =
  | "none"
  | "header-light"
  | "header-medium"
  | "total"
  | "subtotal";
type BsCellTint =
  | "none"
  | "period"
  | "ytd"
  | "grand"
  | "pct-bad"
  | "pct-equal"
  | "pct-good";
type BsEepeSubTab = "processing" | "estimation" | "reject-comparison";
type BsBpSubTab = "processing" | "settings";
type BsComparisonStatusFilter =
  | "all"
  | "gap"
  | "missing"
  | "duplicate-note"
  | "match";

type BsRowStyleKey = keyof BsProcessingTableRowStyleConfig;
type BsCellStyleKey = keyof BsProcessingTableCellStyleConfig;

function isEepeSource(source: BsDataSource): boolean {
  return source === "eepe-manual" || source === "eepe-manual-pershift";
}

function getBsSourceLabel(source: BsDataSource): string {
  switch (source) {
    case "bp":
      return "BP Rekap BS";
    case "eepe-manual-pershift":
      return "EEPE Manual Pershift";
    default:
      return "EEPE Manual";
  }
}

function getBsPanelTitle(source: BsDataSource): string {
  switch (source) {
    case "bp":
      return "Pengolahan BS - BP Rekap BS";
    case "eepe-manual-pershift":
      return "Pengolahan BS - EEPE Manual Pershift";
    default:
      return "Pengolahan BS - EEPE Manual";
  }
}

function getBsCopyScopeLabel(scope: BsCopyScope): string {
  switch (scope) {
    case "bp":
      return "BP Rekap BS";
    case "eepe-manual":
      return "EEPE Manual";
    case "eepe-manual-pershift":
      return "EEPE Manual Pershift";
    default:
      return "EEPE Manual Per Gramasi";
  }
}

interface BsMonthCopyDialogProps {
  projectId: string;
  sourceMonthKey: string;
  monthOptions: string[];
  scope: BsCopyScope;
  disabled?: boolean;
  updatedBy: {
    uid: string;
    fullName?: string;
  } | null;
}

function BsMonthCopyDialog({
  projectId,
  sourceMonthKey,
  monthOptions,
  scope,
  disabled = false,
  updatedBy,
}: BsMonthCopyDialogProps) {
  const [open, setOpen] = useState(false);
  const [copyMode, setCopyMode] = useState<"single" | "all">("single");
  const [targetMonthKey, setTargetMonthKey] = useState("");
  const [selectedDocumentIds, setSelectedDocumentIds] = useState<
    BsCopyDocumentId[]
  >([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const normalizedSourceMonthKey = sanitizeMonthKey(sourceMonthKey) ?? "";
  const availableMonthOptions = useMemo(
    () =>
      monthOptions.filter(
        (monthKey) => sanitizeMonthKey(monthKey) !== normalizedSourceMonthKey,
      ),
    [monthOptions, normalizedSourceMonthKey],
  );

  const scopeLabel = getBsCopyScopeLabel(scope);
  const documentOptions = BS_COPY_DOCUMENT_OPTIONS[scope];
  const allDocumentIds = useMemo(
    () => documentOptions.map((option) => option.id),
    [documentOptions],
  );
  const selectedDocumentIdSet = useMemo(
    () => new Set(selectedDocumentIds),
    [selectedDocumentIds],
  );
  const normalizedTargetMonthKey = sanitizeMonthKey(targetMonthKey) ?? "";
  const canSubmitSingle =
    Boolean(normalizedSourceMonthKey) &&
    Boolean(normalizedTargetMonthKey) &&
    normalizedTargetMonthKey !== normalizedSourceMonthKey;
  const canSubmitAll =
    Boolean(normalizedSourceMonthKey) && availableMonthOptions.length > 0;

  useEffect(() => {
    if (!open) {
      setCopyMode("single");
      setTargetMonthKey("");
      setSelectedDocumentIds(allDocumentIds);
      return;
    }

    setSelectedDocumentIds((current) =>
      current.length > 0 ? current : allDocumentIds,
    );
  }, [allDocumentIds, open]);

  const toggleDocumentSelection = (
    documentId: BsCopyDocumentId,
    checked: boolean,
  ) => {
    setSelectedDocumentIds((current) => {
      if (checked) {
        return current.includes(documentId) ? current : [...current, documentId];
      }

      return current.filter((currentDocumentId) => currentDocumentId !== documentId);
    });
  };

  const handleSelectAllDocuments = () => {
    setSelectedDocumentIds(allDocumentIds);
  };

  const handleClearDocuments = () => {
    setSelectedDocumentIds([]);
  };

  const hasSelectedDocuments = selectedDocumentIds.length > 0;

  const handleSubmit = async () => {
    if (!updatedBy?.uid) {
      toast.error("User belum tersedia untuk menyimpan riwayat copy");
      return;
    }

    const targetMonthKeys =
      copyMode === "all" ? availableMonthOptions : [normalizedTargetMonthKey];

    if (targetMonthKeys.length === 0 || (copyMode === "single" && !canSubmitSingle)) {
      toast.error("Pilih bulan tujuan yang valid");
      return;
    }

    if (!hasSelectedDocuments) {
      toast.error("Pilih minimal satu dokumen untuk disalin");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await copyBsMonthData({
        projectId,
        scope,
        sourceMonthKey: normalizedSourceMonthKey,
        targetMonthKeys,
        updatedBy,
        selectedDocumentIds,
      });

      if (result.copiedMonthKeys.length === 0) {
        toast.error("Tidak ada bulan tujuan yang disalin");
        return;
      }

      const monthSummary =
        result.copiedMonthKeys.length === 1
          ? result.copiedMonthKeys[0]
          : `${result.copiedMonthKeys.length} bulan`;

      toast.success(
        `${scopeLabel} berhasil disalin ke ${monthSummary} (${result.copiedDocumentCount} dokumen)`,
      );
      setOpen(false);
    } catch (error) {
      console.error(error);
      toast.error(
        error instanceof Error ? error.message : "Gagal menyalin data bulan BS",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-8 gap-1.5 text-xs"
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        <Copy className="h-3.5 w-3.5" />
        Salin
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-4 sm:max-w-lg sm:p-6">
          <DialogHeader>
            <DialogTitle>Salin {scopeLabel} ke bulan lain</DialogTitle>
            <DialogDescription>
              Data sumber dari bulan <strong>{normalizedSourceMonthKey || "-"}</strong> akan
              disalin tanpa mengubah perhitungan atau format tabel.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid gap-2">
              <Label htmlFor={`bs-copy-mode-${scope}`}>Mode salin</Label>
              <Select
                value={copyMode}
                onValueChange={(value) => setCopyMode(value as "single" | "all")}
              >
                <SelectTrigger id={`bs-copy-mode-${scope}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="single">Ke satu bulan</SelectItem>
                  <SelectItem value="all">Ke semua bulan lain</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {copyMode === "single" ? (
              <div className="grid gap-2">
                <Label htmlFor={`bs-copy-target-${scope}`}>Bulan tujuan</Label>
                <Input
                  id={`bs-copy-target-${scope}`}
                  placeholder="YYYY-MM"
                  value={targetMonthKey}
                  onChange={(event) => setTargetMonthKey(event.target.value)}
                />
                {availableMonthOptions.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {availableMonthOptions.slice(0, 12).map((monthKey) => (
                      <Button
                        key={monthKey}
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="h-7 text-[11px]"
                        onClick={() => setTargetMonthKey(monthKey)}
                      >
                        {monthKey}
                      </Button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Belum ada opsi bulan lain. Anda tetap bisa mengetik bulan baru.
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-lg border bg-muted/30 p-3 text-sm">
                <p className="font-medium">Target copy</p>
                <p className="mt-1 text-muted-foreground">
                  {availableMonthOptions.length > 0
                    ? `${availableMonthOptions.length} bulan lain akan ditimpa sesuai data sumber.`
                    : "Belum ada bulan lain untuk disalin."}
                </p>
              </div>
            )}

            <div className="rounded-lg border bg-muted/20 p-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-medium">Dokumen yang akan disalin</p>
                  <p className="text-xs text-muted-foreground">
                    Pilih bagian yang ingin disalin ke bulan tujuan.
                  </p>
                </div>
                <div className="flex gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-[11px]"
                    onClick={handleSelectAllDocuments}
                  >
                    Semua
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-[11px]"
                    onClick={handleClearDocuments}
                  >
                    Kosongkan
                  </Button>
                </div>
              </div>

              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {documentOptions.map((option) => {
                  const checkboxId = `bs-copy-document-${scope}-${option.id}`;

                  return (
                    <label
                      key={option.id}
                      htmlFor={checkboxId}
                      className="flex min-h-10 cursor-pointer items-start gap-2 rounded-md border bg-background/70 p-2 text-xs leading-snug transition-colors hover:bg-background"
                    >
                      <Checkbox
                        id={checkboxId}
                        checked={selectedDocumentIdSet.has(option.id)}
                        onCheckedChange={(checked) =>
                          toggleDocumentSelection(option.id, checked === true)
                        }
                        className="mt-0.5 shrink-0"
                      />
                      <span>{option.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button
              type="button"
              onClick={handleSubmit}
              disabled={
                isSubmitting ||
                !hasSelectedDocuments ||
                (copyMode === "single" ? !canSubmitSingle : !canSubmitAll)
              }
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Menyalin...
                </>
              ) : copyMode === "single" ? (
                "Konfirmasi Salin"
              ) : (
                "Konfirmasi Salin Semua"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

interface BsStyleItem<T extends string> {
  key: T;
  label: string;
}

const ROW_STYLE_ITEMS: BsStyleItem<BsRowStyleKey>[] = [
  { key: "headerLight", label: "Header Row 1-2" },
  { key: "headerMedium", label: "Header Row 3" },
  { key: "subtotal", label: "Subtotal" },
  { key: "total", label: "Grand Total" },
];

const CELL_STYLE_ITEMS: BsStyleItem<BsCellStyleKey>[] = [
  { key: "period", label: "Period (P1/P2/...)" },
  { key: "ytd", label: "YTD" },
  { key: "grand", label: "GRAND" },
  { key: "pctGood", label: "% < Estimasi" },
  { key: "pctEqual", label: "% == Estimasi" },
  { key: "pctBad", label: "% > Estimasi" },
];

const HEX6_REGEX = /^#[0-9a-fA-F]{6}$/;
const ESTIMASI_COMPARISON_EPSILON = 1e-9;
const DEFAULT_BS_COLUMN_VISIBILITY: BsColumnVisibility = {
  daily: true,
  period: true,
  ytd: true,
  grand: true,
};

function isPeriodLabel(label: string): boolean {
  return /^P\d+$/i.test(label.trim());
}

function formatEepeAutoAdjustSourceLabel(
  autoAdjust: EepeManualAutoAdjustConfig | undefined,
): string {
  if (!autoAdjust || autoAdjust.mode === "off") {
    return "Off";
  }

  if (autoAdjust.mode === "period") {
    return autoAdjust.periodKey?.trim() || "P";
  }

  if (autoAdjust.mode === "ytd") {
    return autoAdjust.ytdKey?.trim() || "YTD";
  }

  return "GRAND";
}

function getEepeNoticeTone(level: EepeManualEstimationNotice["level"]): string {
  switch (level) {
    case "critical":
      return "border-red-300 bg-red-50/80 text-red-900";
    case "warning":
      return "border-amber-300 bg-amber-50/80 text-amber-900";
    default:
      return "border-sky-300 bg-sky-50/80 text-sky-900";
  }
}

function getEepeNoticeLabel(
  level: EepeManualEstimationNotice["level"],
): string {
  switch (level) {
    case "critical":
      return "Critical";
    case "warning":
      return "Warning";
    default:
      return "Info";
  }
}

function buildBsTableConfigSignature(
  config:
    | BsBpTableConfig
    | BsEepeTableConfig
    | BsEepePerGramasiTableConfig,
): string {
  return JSON.stringify(config);
}

function sanitizeEepeAutoAdjustConfig(
  autoAdjust: EepeManualAutoAdjustConfig | undefined,
): EepeManualAutoAdjustConfig {
  if (!autoAdjust) {
    return { mode: "off" };
  }

  if (autoAdjust.mode === "period") {
    const periodKey = autoAdjust.periodKey?.trim();
    return periodKey ? { mode: "period", periodKey } : { mode: "off" };
  }

  if (autoAdjust.mode === "ytd") {
    const ytdKey = autoAdjust.ytdKey?.trim();
    return ytdKey ? { mode: "ytd", ytdKey } : { mode: "off" };
  }

  if (autoAdjust.mode === "grand") {
    return { mode: "grand" };
  }

  return { mode: "off" };
}

function normalizeColorInputToHex(input: string): string | null {
  const value = input.trim();
  if (!value) return null;

  if (/^#[0-9a-fA-F]{3}$/.test(value)) {
    const short = value.slice(1);
    return `#${short[0]}${short[0]}${short[1]}${short[1]}${short[2]}${short[2]}`.toUpperCase();
  }

  if (HEX6_REGEX.test(value)) {
    return value.toUpperCase();
  }

  const rgbMatch = value.match(
    /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i,
  );
  const commaMatch = value.match(/^(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})$/);
  const channels = rgbMatch ?? commaMatch;
  if (!channels) return null;

  const r = Number(channels[1]);
  const g = Number(channels[2]);
  const b = Number(channels[3]);
  if (
    ![r, g, b].every(
      (channel) => Number.isFinite(channel) && channel >= 0 && channel <= 255,
    )
  )
    return null;

  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`.toUpperCase();
}

function hexToExcelRgb(hex: string): string {
  return hex.replace("#", "").toUpperCase();
}

function hexToExcelArgb(hex: string): string {
  return `FF${hexToExcelRgb(hex)}`;
}

function downloadBlobFile(fileName: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function formatExportTimestamp(date: Date = new Date()): string {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");
  return `${year}${month}${day}-${hours}${minutes}${seconds}`;
}

function buildEepeExportFileName(slug: string): string {
  return sanitizeFileName(`${slug}-${formatExportTimestamp()}`);
}

function stripBsPercentMetricSuffix(metric: string): string {
  return metric.trim().endsWith("(%)") ? metric.slice(0, -4).trim() : metric.trim();
}

function isBsPercentMetric(metric: string): boolean {
  return metric.trim().endsWith("(%)");
}

function isPerGramasiTotalMetric(metric: string): boolean {
  const baseMetric = stripBsPercentMetricSuffix(metric).trim().toUpperCase();
  return baseMetric === "TOTAL BS" || baseMetric === "TOTAL BS (MANUAL)";
}

function reorderPerGramasiTotalRows(
  aoa: CellValue[][],
  placement: EepeManualTotalPlacement,
): CellValue[][] {
  if (aoa.length === 0) return [];

  const headerRows = aoa.slice(0, 6).map((row) => row.slice());
  const bodyRows = aoa.slice(6);
  if (bodyRows.length === 0) return headerRows;

  const reordered: CellValue[][] = [];
  let groupKey: string | null = null;
  let groupRows: CellValue[][] = [];

  const flushGroup = () => {
    if (groupRows.length === 0) return;

    const unitBuckets = new Map<string, { totals: CellValue[][]; regular: CellValue[][] }>();
    const unitOrder: string[] = [];

    groupRows.forEach((row) => {
      const unitLabel = String(row[4] ?? "").trim().toUpperCase() || "(EMPTY)";
      if (!unitBuckets.has(unitLabel)) {
        unitBuckets.set(unitLabel, { totals: [], regular: [] });
        unitOrder.push(unitLabel);
      }

      const bucket = unitBuckets.get(unitLabel);
      if (!bucket) return;

      if (isPerGramasiTotalMetric(String(row[3] ?? ""))) {
        bucket.totals.push(row);
      } else {
        bucket.regular.push(row);
      }
    });

    unitOrder.forEach((unitLabel) => {
      const bucket = unitBuckets.get(unitLabel);
      if (!bucket) return;
      reordered.push(
        ...(placement === "top"
          ? [...bucket.totals, ...bucket.regular]
          : [...bucket.regular, ...bucket.totals]),
      );
    });
  };

  bodyRows.forEach((row) => {
    const nextGroupKey = [row[0] ?? "", row[1] ?? "", row[2] ?? ""]
      .map((value) => String(value).trim().toUpperCase())
      .join("|");

    if (groupKey === null) {
      groupKey = nextGroupKey;
    }

    if (nextGroupKey !== groupKey) {
      flushGroup();
      groupRows = [];
      groupKey = nextGroupKey;
    }

    groupRows.push(row.slice());
  });

  flushGroup();
  return [...headerRows, ...reordered];
}

function insertBlankRowBetweenPerGramasiLines(aoa: CellValue[][]): CellValue[][] {
  if (aoa.length === 0) return [];

  const headerRows = aoa.slice(0, 6).map((row) => row.slice());
  const bodyRows = aoa.slice(6);
  if (bodyRows.length === 0) return headerRows;

  const columnCount = aoa.reduce((max, row) => Math.max(max, row.length), 0);
  const blankRow: CellValue[] = Array.from({ length: columnCount }, () => "");
  const output: CellValue[][] = [...headerRows];
  let previousLine: string | null = null;

  bodyRows.forEach((row, index) => {
    const currentLine = String(row[0] ?? "").trim().toUpperCase();
    if (index > 0 && previousLine !== null && currentLine !== previousLine) {
      output.push(blankRow.slice());
    }
    output.push(row.slice());
    previousLine = currentLine;
  });

  return output;
}

function parseNumericExcelExportCell(raw: CellValue): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw !== "string") return null;

  const trimmed = raw.trim();
  if (!trimmed || trimmed === "—") return null;

  const normalized = trimmed.endsWith("%")
    ? trimmed.slice(0, -1).trim()
    : trimmed;
  const parsed = Number(normalized.replaceAll(",", ""));
  return Number.isFinite(parsed) ? parsed : null;
}

function shouldBlankBpExportNumber(value: number): boolean {
  return Object.is(value, 0) || Object.is(value, -0);
}

function buildNumericBsExcelExportAoa(
  rawAoa: CellValue[][],
  dateDisplayMode: DateDisplayMode | null,
  unitCol: number,
  options: {
    blankZeroFn?: (v: number) => boolean;
    headerRowKeep?: number;
    leftColKeep?: number;
  } = {},
): CellValue[][] {
  const formattedAoa = dateDisplayMode ? buildDateFormattedAoA(rawAoa, dateDisplayMode) : rawAoa.map(r => r.slice());
  const { blankZeroFn = () => false, headerRowKeep = 0, leftColKeep = 0 } = options;

  return formattedAoa.map((row, r) =>
    row.map((cell, c) => {
      if (r <= headerRowKeep || c < leftColKeep) return cell;
      const unit = String(row[unitCol] ?? "").trim();
      const parsed = parseNumericExcelExportCell(cell);
      if (parsed === null) return cell;
      if (blankZeroFn(parsed)) return "";
      return unit === "%" ? parsed / 100 : parsed;
    }),
  );
}

function buildNumericBpExcelExportAoa(
  aoa: CellValue[][],
  dateDisplayMode: DateDisplayMode,
  metricHeaderRowIndex: number,
): CellValue[][] {
  return buildNumericBsExcelExportAoa(aoa, dateDisplayMode, 1, {
    blankZeroFn: shouldBlankBpExportNumber,
    headerRowKeep: metricHeaderRowIndex,
    leftColKeep: 4,
  });
}

interface StyledBsExcelExportOptions {
  unitCol?: number;
  freezeCols?: number;
  exportAoa: CellValue[][];
  activeTableStyle: BsProcessingTableStyleConfig;
  sheetName: string;
  baseFileName: string;
  headerRows: number;
  rowCount?: number;
  getRowTint: (rowIndex: number) => BsRowTint;
  getCellTint: (rowIndex: number, colIndex: number) => BsCellTint;
  getExtraFontColorArgb?: (rowIndex: number, colIndex: number) => string | null;
  dataStartCol?: number;
  fixedDataColumnWidth?: number;
  alignDataCells?: boolean;
  maxWidth?: number;
  skipBodyTintOnEmptyCells?: boolean;
}

type StyledBsWorkbookSheet = Omit<StyledBsExcelExportOptions, "baseFileName">;

function addStyledBsWorksheet(
  wb: Workbook,
  {
    unitCol,
    freezeCols = 0,
    exportAoa,
    activeTableStyle,
    sheetName,
    headerRows,
    getRowTint,
    getCellTint,
    getExtraFontColorArgb,
    dataStartCol,
    fixedDataColumnWidth,
    alignDataCells = false,
    maxWidth = 40,
    skipBodyTintOnEmptyCells = false,
  }: StyledBsWorkbookSheet,
): void {
  const rows = exportAoa.length;
  const cols = exportAoa[0]?.length ?? 0;
  const xSplit = freezeCols ?? 0;
  const topLeftCellAddress = XLSX.utils.encode_cell({ r: headerRows, c: xSplit });
  const ws = wb.addWorksheet(sanitizeSheetNameForExcel(sheetName), {
    views: [
      {
        state: "frozen",
        xSplit,
        ySplit: headerRows,
        topLeftCell: topLeftCellAddress,
        activeCell: topLeftCellAddress,
      },
    ],
  });

  const border: Partial<Borders> = {
    top: { style: "thin", color: { argb: "FFB0B0B0" } },
    bottom: { style: "thin", color: { argb: "FFB0B0B0" } },
    left: { style: "thin", color: { argb: "FFB0B0B0" } },
    right: { style: "thin", color: { argb: "FFB0B0B0" } },
  };
  const centerAlign: Partial<Alignment> = {
    horizontal: "center",
    vertical: "middle",
    wrapText: true,
  };
  const headerFont: Partial<Font> = { bold: true, size: 10 };
  const fillHeaderL: Fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: hexToExcelArgb(activeTableStyle.row.headerLight.bg) },
  };
  const fillHeaderM: Fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: hexToExcelArgb(activeTableStyle.row.headerMedium.bg) },
  };
  const fillSubtotal: Fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: hexToExcelArgb(activeTableStyle.row.subtotal.bg) },
  };
  const fillTotal: Fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: hexToExcelArgb(activeTableStyle.row.total.bg) },
  };
  const fillPeriod: Fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: hexToExcelArgb(activeTableStyle.cell.period.bg) },
  };
  const fillYtd: Fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: hexToExcelArgb(activeTableStyle.cell.ytd.bg) },
  };
  const fillGrand: Fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: hexToExcelArgb(activeTableStyle.cell.grand.bg) },
  };
  const fillPctBad: Fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: hexToExcelArgb(activeTableStyle.cell.pctBad.bg) },
  };
  const fillPctEqual: Fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: hexToExcelArgb(activeTableStyle.cell.pctEqual.bg) },
  };
  const fillPctGood: Fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: hexToExcelArgb(activeTableStyle.cell.pctGood.bg) },
  };
  const headerLightTextArgb = hexToExcelArgb(activeTableStyle.row.headerLight.text);
  const headerMediumTextArgb = hexToExcelArgb(activeTableStyle.row.headerMedium.text);
  const subtotalTextArgb = hexToExcelArgb(activeTableStyle.row.subtotal.text);
  const totalTextArgb = hexToExcelArgb(activeTableStyle.row.total.text);
  const periodTextArgb = hexToExcelArgb(activeTableStyle.cell.period.text);
  const ytdTextArgb = hexToExcelArgb(activeTableStyle.cell.ytd.text);
  const grandTextArgb = hexToExcelArgb(activeTableStyle.cell.grand.text);
  const pctGoodTextArgb = hexToExcelArgb(activeTableStyle.cell.pctGood.text);
  const pctEqualTextArgb = hexToExcelArgb(activeTableStyle.cell.pctEqual.text);
  const pctBadTextArgb = hexToExcelArgb(activeTableStyle.cell.pctBad.text);

  for (let r = 0; r < rows; r += 1) {
    const rowTint = getRowTint(r);

    for (let c = 0; c < cols; c += 1) {
      const cell = ws.getCell(r + 1, c + 1);
      const value = exportAoa[r]?.[c];
      const cellTint = getCellTint(r, c);
      const isDataCell = r >= headerRows && dataStartCol !== undefined && c >= dataStartCol;
      const isBlankBodyCell =
        skipBodyTintOnEmptyCells &&
        r >= headerRows &&
        (value === "" || value === null || value === undefined);

      cell.value =
        value === null || value === undefined ? null : (value as string | number | boolean | Date);
      cell.border = border;

      if (rowTint === "header-light") {
        cell.fill = fillHeaderL;
        cell.font = { ...headerFont, color: { argb: headerLightTextArgb } };
        cell.alignment = centerAlign;
      } else if (rowTint === "header-medium") {
        cell.fill = fillHeaderM;
        cell.font = { ...headerFont, color: { argb: headerMediumTextArgb } };
        cell.alignment = centerAlign;
      } else if (rowTint === "total" && !isBlankBodyCell) {
        cell.fill = fillTotal;
        cell.font = { bold: true, size: 10, color: { argb: totalTextArgb } };
      } else if (rowTint === "subtotal" && !isBlankBodyCell) {
        cell.fill = fillSubtotal;
        cell.font = { bold: true, size: 10, color: { argb: subtotalTextArgb } };
      }

      if (!isBlankBodyCell && cellTint === "period") {
        cell.fill = fillPeriod;
        cell.font = { ...(cell.font ?? {}), color: { argb: periodTextArgb } };
      } else if (!isBlankBodyCell && cellTint === "ytd") {
        cell.fill = fillYtd;
        cell.font = { ...(cell.font ?? {}), color: { argb: ytdTextArgb } };
      } else if (!isBlankBodyCell && cellTint === "grand") {
        cell.fill = fillGrand;
        cell.font = { ...(cell.font ?? {}), color: { argb: grandTextArgb } };
      } else if (!isBlankBodyCell && cellTint === "pct-bad") {
        cell.fill = fillPctBad;
        cell.font = { ...(cell.font ?? {}), color: { argb: pctBadTextArgb } };
      } else if (!isBlankBodyCell && cellTint === "pct-equal") {
        cell.fill = fillPctEqual;
        cell.font = { ...(cell.font ?? {}), color: { argb: pctEqualTextArgb } };
      } else if (!isBlankBodyCell && cellTint === "pct-good") {
        cell.fill = fillPctGood;
        cell.font = { ...(cell.font ?? {}), color: { argb: pctGoodTextArgb } };
      }

      const extraFontColorArgb = getExtraFontColorArgb?.(r, c) ?? null;
      if (extraFontColorArgb) {
        cell.font = { ...(cell.font ?? {}), color: { argb: extraFontColorArgb } };
      }

      if (alignDataCells && isDataCell) {
        cell.alignment = centerAlign;
      }

      if (unitCol !== undefined && r >= headerRows && (c === 0 || c === unitCol)) {
        cell.alignment = centerAlign;
      }

      if (unitCol !== undefined && r >= headerRows && c >= (dataStartCol ?? 0)) {
        const unit = String(exportAoa[r]?.[unitCol] ?? "").trim();
        if (unit === "%") {
          cell.numFmt = "[$-en-US]0.00%";
        } else if (typeof cell.value === "number") {
          cell.numFmt = "[$-en-US]#,##0.00";
        }
      }
    }
  }

  for (let c = 0; c < cols; c += 1) {
    if (
      fixedDataColumnWidth !== undefined &&
      dataStartCol !== undefined &&
      c >= dataStartCol
    ) {
      ws.getColumn(c + 1).width = fixedDataColumnWidth;
      continue;
    }

    let max = 8;
    for (let r = 0; r < rows; r += 1) {
      const len = String(exportAoa[r]?.[c] ?? "").length;
      if (len + 2 > max) max = len + 2;
    }
    ws.getColumn(c + 1).width = Math.min(max, maxWidth);
  }
}

async function exportStyledBsWorkbook(
  baseFileName: string,
  sheets: StyledBsWorkbookSheet[],
): Promise<void> {
  const ExcelJS = await import("exceljs");
  const wb = new ExcelJS.Workbook();

  sheets.forEach((sheet) => {
    addStyledBsWorksheet(wb, sheet);
  });

  const buffer = await wb.xlsx.writeBuffer();
  downloadBlobFile(
    `${baseFileName}.xlsx`,
    new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
}

function buildEmptyBsWorkbookSheet(
  sheetName: string,
  activeTableStyle: BsProcessingTableStyleConfig,
  message: string,
): StyledBsWorkbookSheet {
  return {
    exportAoa: [
      ["BULAN", sheetName],
      ["STATUS", message],
    ],
    activeTableStyle,
    sheetName,
    headerRows: 1,
    freezeCols: 0,
    getRowTint: (rowIndex) => (rowIndex === 0 ? "header-medium" : "none"),
    getCellTint: () => "none",
    maxWidth: 48,
  };
}

async function exportStyledBsExcel({
  baseFileName,
  ...sheet
}: StyledBsExcelExportOptions): Promise<void> {
  await exportStyledBsWorkbook(baseFileName, [sheet]);
}

function hexToRgba(hex: string, alpha: number): string {
  const normalized = normalizeColorInputToHex(hex);
  if (!normalized) return `rgba(239, 246, 255, ${alpha})`;
  const r = Number.parseInt(normalized.slice(1, 3), 16);
  const g = Number.parseInt(normalized.slice(3, 5), 16);
  const b = Number.parseInt(normalized.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function toColorInputHex(value: string, fallback: string): string {
  const normalized = normalizeColorInputToHex(value);
  if (normalized) return normalized;
  return normalizeColorInputToHex(fallback) ?? "#000000";
}

function cloneTableStyle(
  config: BsProcessingTableStyleConfig,
): BsProcessingTableStyleConfig {
  return {
    row: {
      headerLight: { ...config.row.headerLight },
      headerMedium: { ...config.row.headerMedium },
      subtotal: { ...config.row.subtotal },
      total: { ...config.row.total },
    },
    cell: {
      period: { ...config.cell.period },
      ytd: { ...config.cell.ytd },
      grand: { ...config.cell.grand },
      pctGood: { ...config.cell.pctGood },
      pctEqual: { ...config.cell.pctEqual },
      pctBad: { ...config.cell.pctBad },
    },
  };
}

function normalizeTableStyleDraft(
  draft: BsProcessingTableStyleConfig,
): BsProcessingTableStyleConfig | null {
  const next = cloneTableStyle(draft);

  for (const item of ROW_STYLE_ITEMS) {
    const bg = normalizeColorInputToHex(next.row[item.key].bg);
    const text = normalizeColorInputToHex(next.row[item.key].text);
    if (!bg || !text) return null;
    next.row[item.key] = { bg, text };
  }

  for (const item of CELL_STYLE_ITEMS) {
    const bg = normalizeColorInputToHex(next.cell[item.key].bg);
    const text = normalizeColorInputToHex(next.cell[item.key].text);
    if (!bg || !text) return null;
    next.cell[item.key] = { bg, text };
  }

  return next;
}

function normalizeHeaderCell(value: CellValue): string {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase();
}

function formatComparisonNumber(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "-";
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
}

function formatComparisonDate(dateKey: string): string {
  const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return dateKey;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function getEstimasiComparisonTint(
  actual: number | null,
  estimasi: number | null,
): BsCellTint {
  if (actual === null || estimasi === null) return "none";

  const delta = actual - estimasi;
  if (delta < -ESTIMASI_COMPARISON_EPSILON) return "pct-good";
  if (Math.abs(delta) <= ESTIMASI_COMPARISON_EPSILON) return "pct-equal";
  return "pct-bad";
}

function getComparisonStatusLabel(status: BsRejectComparisonStatus): string {
  switch (status) {
    case "match":
      return "Match";
    case "gap":
      return "Selisih";
    case "missing-oee":
      return "Missing OEE";
    case "missing-eepe":
      return "Missing EEPE";
    default:
      return status;
  }
}

function getComparisonStatusBadgeVariant(
  status: BsRejectComparisonStatus,
): "outline" | "secondary" | "destructive" {
  switch (status) {
    case "match":
      return "secondary";
    case "gap":
    case "missing-oee":
    case "missing-eepe":
      return "destructive";
    default:
      return "outline";
  }
}

function BsRejectComparisonVirtualTable({
  rows,
}: {
  rows: BsRejectComparisonRow[];
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 42,
    overscan: 8,
  });

  const virtualRows = rowVirtualizer.getVirtualItems();
  const totalHeight = rowVirtualizer.getTotalSize();
  const gridTemplateColumns =
    "minmax(92px,110px) minmax(72px,88px) minmax(92px,110px) minmax(100px,120px) minmax(88px,100px) minmax(88px,108px) minmax(220px,1fr)";

  if (rows.length === 0) {
    return (
      <div className="rounded-md border">
        <div className="px-4 py-8 text-center text-xs text-muted-foreground">
          Tidak ada data perbandingan untuk filter saat ini.
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-md border">
      <div className="overflow-x-auto">
        <div className="min-w-[860px]">
          <div
            className="grid border-b bg-muted/40 text-xs font-medium text-muted-foreground"
            style={{ gridTemplateColumns }}
          >
            <div className="px-3 py-2">Tanggal</div>
            <div className="px-3 py-2">Line</div>
            <div className="px-3 py-2 text-right">Reject OEE</div>
            <div className="px-3 py-2 text-right">TOTAL BS EEPE</div>
            <div className="px-3 py-2 text-right">Selisih</div>
            <div className="px-3 py-2">Status</div>
            <div className="px-3 py-2">Catatan</div>
          </div>

          <div ref={scrollRef} className="relative h-[420px] overflow-auto">
            <div style={{ height: totalHeight, position: "relative" }}>
              {virtualRows.map((virtualRow) => {
                const row = rows[virtualRow.index];
                if (!row) return null;

                const rowStyle: CSSProperties = {
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: "100%",
                  height: virtualRow.size,
                  transform: `translateY(${virtualRow.start}px)`,
                };

                return (
                  <div
                    key={`${row.dateKey}-${row.lineNumber}`}
                    className="grid border-b text-xs"
                    style={{ ...rowStyle, gridTemplateColumns }}
                  >
                    <div className="truncate px-3 py-2">
                      {formatComparisonDate(row.dateKey)}
                    </div>
                    <div className="truncate px-3 py-2">{row.lineLabel}</div>
                    <div className="px-3 py-2 text-right">
                      {formatComparisonNumber(row.oeeRejects)}
                    </div>
                    <div className="px-3 py-2 text-right">
                      {formatComparisonNumber(row.eepeTotalBs)}
                    </div>
                    <div className="px-3 py-2 text-right">
                      {row.gap === null ? "-" : formatComparisonNumber(row.gap)}
                    </div>
                    <div className="px-3 py-2">
                      <Badge
                        variant={getComparisonStatusBadgeVariant(row.status)}
                        className="text-[10px] sm:text-xs"
                      >
                        {getComparisonStatusLabel(row.status)}
                      </Badge>
                    </div>
                    <div className="px-3 py-2 text-muted-foreground">
                      {row.notes.length > 0 ? row.notes.join(", ") : "-"}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const BsProcessingGridPreview = memo(function BsProcessingGridPreview({
  preview,
  tableModel,
  bsStyleCssVars,
  density,
  jumpRowInput,
  jumpColInput,
  headerMode,
  dateDisplayMode,
  columnWidths,
  getRowClassName,
  getCellClassName,
  wrapCellContent = false,
  rowHeightMultiplier = 1,
}: {
  preview: SanitizedSheetPreview | null;
  tableModel: PreviewTableModel | null;
  bsStyleCssVars: CSSProperties;
  density: Density;
  jumpRowInput: string;
  jumpColInput: string;
  headerMode: HeaderMode;
  dateDisplayMode: DateDisplayMode;
  columnWidths: number[];
  getRowClassName: (rowIndex: number) => string;
  getCellClassName: (rowIndex: number, colIndex: number) => string;
  wrapCellContent?: boolean;
  rowHeightMultiplier?: number;
}) {
  if (!preview || !tableModel) {
    return (
      <div className="rounded-lg border border-dashed px-4 py-12 text-center text-sm text-muted-foreground">
        Tidak ada data yang bisa ditampilkan untuk filter saat ini.
      </div>
    );
  }

  return (
    <div style={bsStyleCssVars}>
      <VirtualizedGrid
        preview={preview}
        density={density}
        jumpRowInput={jumpRowInput}
        jumpColInput={jumpColInput}
        headerMode={headerMode}
        dateDisplayMode={dateDisplayMode}
        columnWidths={columnWidths}
        tableModel={tableModel}
        getRowClassName={getRowClassName}
        getCellClassName={getCellClassName}
        wrapCellContent={wrapCellContent}
        rowHeightMultiplier={rowHeightMultiplier}
      />
    </div>
  );
});

function findBpMetricHeaderRowIndex(aoa: CellValue[][]): number {
  const searchLimit = Math.min(aoa.length, 20);
  for (let i = 0; i < searchLimit; i += 1) {
    const row = aoa[i] ?? [];
    if (normalizeHeaderCell(row[0]) !== "LINE") continue;
    const itemHeader = normalizeHeaderCell(row[3]);
    if (
      itemHeader === "ITEM" ||
      itemHeader === "ITEM NO" ||
      itemHeader === "ITEM NAME"
    ) {
      return i;
    }
  }

  return 2;
}

function getBsDataRowTint(row: CellValue[]): BsRowTint {
  const lineLabel = String(row[0] ?? "").trim();
  const itemLabel = String(row[3] ?? "").trim();
  const isBlueTotalItem =
    itemLabel === "Total Pakai" ||
    itemLabel === "Total BS" ||
    itemLabel === "Total % BS (Overall)" ||
    itemLabel === "Persentase BS Total Allu" ||
    itemLabel === "Persentase BS Total Non-Allu";

  if (lineLabel === "TOTAL") return "total";
  if (isBlueTotalItem) return "subtotal";
  return "none";
}

function getBsCellTint(
  filteredAoa: CellValue[][],
  rowIndex: number,
  colIndex: number,
  _grandColIndex: number,
): BsCellTint {
  const row = filteredAoa[rowIndex];
  if (!row) return "none";
  if (colIndex < 5) return "none";

  if (rowIndex <= 2) {
    const headerVal = String(filteredAoa[0]?.[colIndex] ?? "").trim();
    if (isPeriodLabel(headerVal)) return "period";
    if (headerVal.startsWith("YTD")) return "ytd";
    if (headerVal === "GRAND") return "grand";
    return "none";
  }

  if (String(row[1] ?? "").trim() !== "%") return "none";

  const estimasiValue = parsePercentValue(row[4] ?? null);
  const actualPercent = parsePercentValue(row[colIndex] ?? null);
  return getEstimasiComparisonTint(actualPercent, estimasiValue);
}

function getBpCellTint(
  filteredAoa: CellValue[][],
  rowIndex: number,
  colIndex: number,
  grandColIndex: number,
  metricHeaderRowIndex: number,
): BsCellTint {
  const titleStartRowIndex = Math.max(2, metricHeaderRowIndex - 2);

  if (rowIndex <= metricHeaderRowIndex) {
    if (rowIndex >= titleStartRowIndex && rowIndex < metricHeaderRowIndex) {
      return "none";
    }

    const headerVal = String(filteredAoa[0]?.[colIndex] ?? "").trim();
    if (isPeriodLabel(headerVal)) return "period";
    if (headerVal.startsWith("YTD")) return "ytd";
    if (headerVal === "GRAND") return "grand";
    return "none";
  }

  return getBsCellTint(filteredAoa, rowIndex, colIndex, grandColIndex);
}

function getBsRowTintClass(tint: BsRowTint): string {
  switch (tint) {
    case "header-light":
      return "[background-color:var(--bs-row-header-light-bg)] [color:var(--bs-row-header-light-text)]";
    case "header-medium":
      return "[background-color:var(--bs-row-header-medium-bg)] [color:var(--bs-row-header-medium-text)] font-medium";
    case "total":
      return "[background-color:var(--bs-row-total-bg)] [color:var(--bs-row-total-text)] font-semibold";
    case "subtotal":
      return "[background-color:var(--bs-row-subtotal-bg)] [color:var(--bs-row-subtotal-text)] font-medium";
    default:
      return "";
  }
}

function getBsCellTintClass(tint: BsCellTint): string {
  switch (tint) {
    case "period":
      return "[background-color:var(--bs-cell-period-bg)] [color:var(--bs-cell-period-text)]";
    case "ytd":
      return "[background-color:var(--bs-cell-ytd-bg)] [color:var(--bs-cell-ytd-text)]";
    case "grand":
      return "[background-color:var(--bs-cell-grand-bg)] [color:var(--bs-cell-grand-text)]";
    case "pct-bad":
      return "[background-color:var(--bs-cell-pct-bad-bg)] [color:var(--bs-cell-pct-bad-text)]";
    case "pct-equal":
      return "[background-color:var(--bs-cell-pct-equal-bg)] [color:var(--bs-cell-pct-equal-text)]";
    case "pct-good":
      return "[background-color:var(--bs-cell-pct-good-bg)] [color:var(--bs-cell-pct-good-text)]";
    default:
      return "";
  }
}

function isEepePercentMetricLabel(metric: string): boolean {
  return metric.trim().endsWith("(%)");
}

function formatEepeLineTotalMetric(lineLabel: string): string {
  const normalized = lineLabel.trim().toUpperCase();
  if (normalized === "TOTAL") {
    return "BS ALL LINE (TOTAL)";
  }
  if (/^\d+$/.test(normalized)) {
    return `BS LINE ${normalized.padStart(2, "0")} (TOTAL)`;
  }
  return `BS LINE ${normalized} (TOTAL)`;
}

function isEepeTotalMetricLabel(metric: string): boolean {
  const normalized = metric.trim().toUpperCase();
  return (
    normalized === "BS ALL LINE (TOTAL)" ||
    /^BS LINE .+ \(TOTAL\)$/.test(normalized)
  );
}

function transformEepeAoaForDisplay(aoa: CellValue[][]): CellValue[][] {
  if (aoa.length === 0) return [];
  const schema = resolveEepeManualSchema(aoa);
  const hasUnitCol = schema.unitCol !== null;

  return aoa.map((row, rowIndex) => {
    const sourceRow = row.slice();
    const metricRaw = String(sourceRow[schema.metricCol] ?? "").trim();
    const existingUnit =
      schema.unitCol !== null
        ? String(sourceRow[schema.unitCol] ?? "")
            .trim()
            .toUpperCase()
        : "";
    const hasPercentSuffix = isEepePercentMetricLabel(metricRaw);
    const isPercent = hasPercentSuffix || existingUnit === "%";
    const metricBase = (
      hasPercentSuffix ? metricRaw.slice(0, -4) : metricRaw
    ).trim();

    const withUnit = hasUnitCol
      ? sourceRow.slice()
      : (() => {
          const next = sourceRow.slice();
          next.splice(schema.metricCol + 1, 0, "");
          return next;
        })();

    const unitCol = hasUnitCol
      ? (schema.unitCol as number)
      : schema.metricCol + 1;
    const metricCol = schema.metricCol;
    const lineLabel = String(withUnit[schema.lineCol] ?? "").trim();
    const rasaLabel =
      schema.rasaCol !== null
        ? String(withUnit[schema.rasaCol] ?? "")
            .trim()
            .toUpperCase()
        : "TOTAL";

    if (rowIndex < schema.headerRows) {
      if (rowIndex === 2) {
        withUnit[metricCol] =
          String(withUnit[metricCol] ?? "METRIC")
            .trim()
            .toUpperCase() || "METRIC";
        withUnit[unitCol] = "SATUAN";
      } else {
        withUnit[unitCol] = "";
      }
      return withUnit;
    }

    let metricLabel = metricBase.toUpperCase();
    if (rasaLabel === "TOTAL" && metricLabel === "TOTAL BS") {
      metricLabel = formatEepeLineTotalMetric(lineLabel);
    }

    withUnit[metricCol] = metricLabel;
    withUnit[unitCol] = isPercent ? "%" : "KG";

    return withUnit;
  });
}

function reorderEepeTotalRows(
  aoa: CellValue[][],
  placement: EepeManualTotalPlacement,
): CellValue[][] {
  if (aoa.length === 0 || placement === "bottom") {
    return aoa.map((row) => row.slice());
  }

  const schema = resolveEepeManualSchema(aoa);
  const headerRows = aoa.slice(0, schema.headerRows).map((row) => row.slice());

  const lineOrder: string[] = [];
  const groupMap = new Map<string, CellValue[][]>();

  for (let rowIndex = schema.headerRows; rowIndex < aoa.length; rowIndex += 1) {
    const row = (aoa[rowIndex] ?? []).slice();
    const lineLabel = String(row[schema.lineCol] ?? "")
      .trim()
      .toUpperCase();

    if (!groupMap.has(lineLabel)) {
      lineOrder.push(lineLabel);
      groupMap.set(lineLabel, []);
    }

    const group = groupMap.get(lineLabel);
    if (!group) continue;
    group.push(row);
  }

  const reordered: CellValue[][] = [...headerRows];
  lineOrder.forEach((lineLabel) => {
    const group = groupMap.get(lineLabel);
    if (!group) return;

    const unitOrder: string[] = [];
    const unitBuckets = new Map<
      string,
      { totals: CellValue[][]; regular: CellValue[][] }
    >();

    group.forEach((row) => {
      const metricLabel = String(row[schema.metricCol] ?? "")
        .trim()
        .toUpperCase();
      const rasaLabel =
        schema.rasaCol !== null
          ? String(row[schema.rasaCol] ?? "")
              .trim()
              .toUpperCase()
          : "TOTAL";
      const unitLabel =
        schema.unitCol !== null
          ? String(row[schema.unitCol] ?? "")
              .trim()
              .toUpperCase() || "(EMPTY)"
          : "(EMPTY)";

      if (!unitBuckets.has(unitLabel)) {
        unitOrder.push(unitLabel);
        unitBuckets.set(unitLabel, { totals: [], regular: [] });
      }

      const bucket = unitBuckets.get(unitLabel);
      if (!bucket) return;

      const isTotalRow =
        rasaLabel === "TOTAL" && isEepeTotalMetricLabel(metricLabel);
      if (isTotalRow) {
        bucket.totals.push(row);
      } else {
        bucket.regular.push(row);
      }
    });

    unitOrder.forEach((unitLabel) => {
      const bucket = unitBuckets.get(unitLabel);
      if (!bucket) return;

      const insertAt = bucket.regular.findIndex((row) => {
        const rasaLabel =
          schema.rasaCol !== null
            ? String(row[schema.rasaCol] ?? "")
                .trim()
                .toUpperCase()
            : "TOTAL";
        return rasaLabel === "TOTAL";
      });

      if (insertAt >= 0) {
        reordered.push(
          ...bucket.regular.slice(0, insertAt),
          ...bucket.totals,
          ...bucket.regular.slice(insertAt),
        );
      } else {
        reordered.push(...bucket.totals, ...bucket.regular);
      }
    });
  });

  return reordered;
}

function insertBlankRowBetweenEepeLines(aoa: CellValue[][]): CellValue[][] {
  if (aoa.length === 0) return [];

  const schema = resolveEepeManualSchema(aoa);
  const headerRows = aoa.slice(0, schema.headerRows).map((row) => row.slice());
  const dataRows = aoa.slice(schema.headerRows);
  if (dataRows.length === 0) return headerRows;

  const columnCount = aoa.reduce((max, row) => Math.max(max, row.length), 0);
  const blankRow: CellValue[] = Array.from({ length: columnCount }, () => "");
  const output: CellValue[][] = [...headerRows];

  let previousLine: string | null = null;
  dataRows.forEach((row, rowIndex) => {
    const currentLine = String(row[schema.lineCol] ?? "")
      .trim()
      .toUpperCase();
    if (rowIndex > 0 && previousLine !== null && currentLine !== previousLine) {
      output.push(blankRow.slice());
    }
    output.push(row.slice());
    previousLine = currentLine;
  });

  return output;
}

function insertEepeTitleRows(aoa: CellValue[][]): CellValue[][] {
  if (aoa.length === 0) return [];

  const schema = resolveEepeManualSchema(aoa);
  const columnCount = aoa.reduce((max, row) => Math.max(max, row.length), 0);
  const metricHeaderRowIndex = Math.max(0, schema.headerRows - 1);
  const title1: CellValue[] = Array.from({ length: columnCount }, () => "");
  const title2: CellValue[] = Array.from({ length: columnCount }, () => "");

  title1[schema.metricCol] = "UPA WAFER";
  title2[schema.metricCol] = "SITE: PANDAAN";

  const rows = aoa.map((row) => row.slice());
  return [
    ...rows.slice(0, metricHeaderRowIndex),
    title1,
    title2,
    ...rows.slice(metricHeaderRowIndex),
  ];
}

function insertBpTitleRows(aoa: CellValue[][]): CellValue[][] {
  if (aoa.length === 0) return [];

  const metricHeaderRowIndex = Math.max(0, findBpMetricHeaderRowIndex(aoa));
  const columnCount = aoa.reduce((max, row) => Math.max(max, row?.length ?? 0), 0);
  const title1: CellValue[] = Array.from({ length: columnCount }, () => "");
  const title2: CellValue[] = Array.from({ length: columnCount }, () => "");

  title1[3] = "UPA WAFER";
  title2[3] = "SITE: PANDAAN";

  const rows = aoa.map((row) => row.slice());
  return [
    ...rows.slice(0, metricHeaderRowIndex),
    title1,
    title2,
    ...rows.slice(metricHeaderRowIndex),
  ];
}

function insertBlankRowBetweenBpLines(aoa: CellValue[][]): CellValue[][] {
  if (aoa.length === 0) return [];

  const metricHeaderRowIndex = Math.max(0, findBpMetricHeaderRowIndex(aoa));
  const headerRows = metricHeaderRowIndex + 1;
  const header = aoa.slice(0, headerRows).map((row) => row.slice());
  const dataRows = aoa.slice(headerRows);
  if (dataRows.length === 0) return header;

  const columnCount = aoa.reduce((max, row) => Math.max(max, row.length), 0);
  const blankRow: CellValue[] = Array.from({ length: columnCount }, () => "");
  const output: CellValue[][] = [...header];

  let previousLine: string | null = null;
  dataRows.forEach((row, index) => {
    const currentRaw = String(row[0] ?? "")
      .trim()
      .toUpperCase();
    const currentLine = currentRaw || previousLine;

    if (
      index > 0 &&
      previousLine &&
      currentLine &&
      currentLine !== previousLine
    ) {
      output.push(blankRow.slice());
    }

    output.push(row.slice());
    if (currentRaw) {
      previousLine = currentRaw;
    }
  });

  return output;
}

export function BsProcessingTab({
  projectId,
  reportMonthKey,
  monthOptions,
}: BsProcessingTabProps) {
  const [bpData, setBpData] = useState<BpRekapBsSavedDocument | null>(null);
  const [bpSnapshotKey, setBpSnapshotKey] = useState("");
  const [eepeManualData, setEepeManualData] =
    useState<EepeManualSavedDocument | null>(null);
  const [eepeManualSnapshotKey, setEepeManualSnapshotKey] = useState("");
  const [eepeManualPershiftData, setEepeManualPershiftData] =
    useState<EepeManualPershiftSavedDocument | null>(null);
  const [eepeManualPershiftSnapshotKey, setEepeManualPershiftSnapshotKey] =
    useState("");
  const [eepeManualPpicData, setEepeManualPpicData] =
    useState<EepeManualPpicPershiftSavedDocument | null>(null);
  const [eepeManualPpicSnapshotKey, setEepeManualPpicSnapshotKey] = useState("");
  const [eepePerGramasiData, setEepePerGramasiData] =
    useState<EepePerGramasiSavedDocument | null>(null);
  const [eepePerGramasiSnapshotKey, setEepePerGramasiSnapshotKey] = useState("");
  const [oeeData, setOeeData] = useState<OeeEntrySavedDocument | null>(null);
  const [oeeSnapshotKey, setOeeSnapshotKey] = useState("");
  const [styleConfig, setStyleConfig] = useState<BsProcessingStyleConfig>(
    DEFAULT_BS_PROCESSING_STYLE_CONFIG,
  );
  const [styleSnapshotKey, setStyleSnapshotKey] = useState("");
  const { activeLineNumbers } = useMasterLines(projectId);

  const activeMonthSnapshotKey = reportMonthKey
    ? `${projectId}:${reportMonthKey}`
    : "";
  const activeStyleSnapshotKey = projectId;

  useEffect(() => {
    if (!reportMonthKey) return () => {};
    const snapshotKey = `${projectId}:${reportMonthKey}`;

    const unsub = subscribeBpRekapBsByMonth(
      projectId,
      reportMonthKey,
      (data) => {
        setBpData(data);
        setBpSnapshotKey(snapshotKey);
      },
      () => {
        setBpData(null);
        setBpSnapshotKey(snapshotKey);
      },
    );

    return unsub;
  }, [projectId, reportMonthKey]);

  useEffect(() => {
    if (!reportMonthKey) return () => {};
    const snapshotKey = `${projectId}:${reportMonthKey}`;

    const unsub = subscribeEepeManualPpicPershiftMonthlyByMonth(
      projectId,
      reportMonthKey,
      (data) => {
        setEepeManualPpicData(data);
        setEepeManualPpicSnapshotKey(snapshotKey);
      },
      () => {
        setEepeManualPpicData(null);
        setEepeManualPpicSnapshotKey(snapshotKey);
      },
    );

    return unsub;
  }, [projectId, reportMonthKey]);

  useEffect(() => {
    if (!reportMonthKey) return () => {};
    const snapshotKey = `${projectId}:${reportMonthKey}`;

    const unsub = subscribeEepePerGramasiMonthlyByMonth(
      projectId,
      reportMonthKey,
      (data) => {
        setEepePerGramasiData(data);
        setEepePerGramasiSnapshotKey(snapshotKey);
      },
      () => {
        setEepePerGramasiData(null);
        setEepePerGramasiSnapshotKey(snapshotKey);
      },
    );

    return unsub;
  }, [projectId, reportMonthKey]);

  useEffect(() => {
    if (!reportMonthKey) return () => {};
    const snapshotKey = `${projectId}:${reportMonthKey}`;

    const unsub = subscribeEepeManualPershiftMonthlyByMonth(
      projectId,
      reportMonthKey,
      (data) => {
        setEepeManualPershiftData(data);
        setEepeManualPershiftSnapshotKey(snapshotKey);
      },
      () => {
        setEepeManualPershiftData(null);
        setEepeManualPershiftSnapshotKey(snapshotKey);
      },
    );

    return unsub;
  }, [projectId, reportMonthKey]);

  useEffect(() => {
    const unsub = subscribeBsProcessingStyleConfig(projectId, (config) => {
      setStyleConfig(config);
      setStyleSnapshotKey(projectId);
    });
    return unsub;
  }, [projectId]);

  useEffect(() => {
    if (!reportMonthKey) return () => {};
    const snapshotKey = `${projectId}:${reportMonthKey}`;

    const unsub = subscribeEepeManualMonthlyByMonth(
      projectId,
      reportMonthKey,
      (data) => {
        setEepeManualData(data);
        setEepeManualSnapshotKey(snapshotKey);
      },
      () => {
        setEepeManualData(null);
        setEepeManualSnapshotKey(snapshotKey);
      },
    );

    return unsub;
  }, [projectId, reportMonthKey]);

  useEffect(() => {
    if (!reportMonthKey) return () => {};
    const snapshotKey = `${projectId}:${reportMonthKey}`;

    const unsub = subscribeOeeEntryByMonth(
      projectId,
      reportMonthKey,
      (monthlyData) => {
        setOeeData(monthlyData);
        setOeeSnapshotKey(snapshotKey);
      },
    );

    return unsub;
  }, [projectId, reportMonthKey]);

  const scopedBpData = bpSnapshotKey === activeMonthSnapshotKey ? bpData : null;
  const scopedEepeManualData =
    eepeManualSnapshotKey === activeMonthSnapshotKey ? eepeManualData : null;
  const scopedEepeManualPershiftData =
    eepeManualPershiftSnapshotKey === activeMonthSnapshotKey
      ? eepeManualPershiftData
      : null;
  const scopedEepeManualPpicData =
    eepeManualPpicSnapshotKey === activeMonthSnapshotKey
      ? eepeManualPpicData
      : null;
  const scopedEepePerGramasiData =
    eepePerGramasiSnapshotKey === activeMonthSnapshotKey
      ? eepePerGramasiData
      : null;
  const scopedOeeData =
    oeeSnapshotKey === activeMonthSnapshotKey ? oeeData : null;
  const scopedStyleConfig =
    styleSnapshotKey === activeStyleSnapshotKey
      ? styleConfig
      : DEFAULT_BS_PROCESSING_STYLE_CONFIG;

  const bpLoading =
    Boolean(activeMonthSnapshotKey) && bpSnapshotKey !== activeMonthSnapshotKey;
  const eepeManualLoading =
    Boolean(activeMonthSnapshotKey) &&
    eepeManualSnapshotKey !== activeMonthSnapshotKey;
  const eepeManualPershiftLoading =
    Boolean(activeMonthSnapshotKey) &&
    eepeManualPershiftSnapshotKey !== activeMonthSnapshotKey;
  const eepeManualPpicLoading =
    Boolean(activeMonthSnapshotKey) &&
    eepeManualPpicSnapshotKey !== activeMonthSnapshotKey;
  const eepePerGramasiLoading =
    Boolean(activeMonthSnapshotKey) &&
    eepePerGramasiSnapshotKey !== activeMonthSnapshotKey;
  const oeeLoading =
    Boolean(activeMonthSnapshotKey) &&
    oeeSnapshotKey !== activeMonthSnapshotKey;

  return (
    <div className="space-y-6">
      <BsProcessingPanel
        source="bp"
        data={scopedBpData}
        loading={bpLoading}
        projectId={projectId}
        reportMonthKey={reportMonthKey}
        monthOptions={monthOptions}
        styleConfig={scopedStyleConfig}
      />
      <BsProcessingPanel
        source="eepe-manual"
        data={scopedEepeManualData}
        loading={eepeManualLoading}
        projectId={projectId}
        reportMonthKey={reportMonthKey}
        monthOptions={monthOptions}
        styleConfig={scopedStyleConfig}
        oeeData={scopedOeeData}
        oeeLoading={oeeLoading}
        activeLineNumbers={activeLineNumbers}
      />
      <BsProcessingPanel
        source="eepe-manual-pershift"
        data={scopedEepeManualPershiftData}
        loading={eepeManualPershiftLoading}
        projectId={projectId}
        reportMonthKey={reportMonthKey}
        monthOptions={monthOptions}
        styleConfig={scopedStyleConfig}
      />
      <BsProcessingPerGramasiPanel
        manualData={scopedEepeManualPershiftData}
        ppicData={scopedEepeManualPpicData}
        gramasiData={scopedEepePerGramasiData}
        loading={
          eepeManualPershiftLoading || eepeManualPpicLoading || eepePerGramasiLoading
        }
        projectId={projectId}
        reportMonthKey={reportMonthKey}
        monthOptions={monthOptions}
        styleConfig={scopedStyleConfig}
      />
    </div>
  );
}

interface BsProcessingPerGramasiPanelProps {
  manualData: EepeManualPershiftSavedDocument | null;
  ppicData: EepeManualPpicPershiftSavedDocument | null;
  gramasiData: EepePerGramasiSavedDocument | null;
  loading: boolean;
  projectId: string;
  reportMonthKey: string;
  monthOptions: string[];
  styleConfig: BsProcessingStyleConfig;
}

function BsProcessingPerGramasiPanel({
  manualData,
  ppicData,
  gramasiData,
  loading,
  projectId,
  reportMonthKey,
  monthOptions,
  styleConfig,
}: BsProcessingPerGramasiPanelProps) {
  const activeTableStyle = styleConfig.eepeManual;
  const { user, userProfile } = useAuth();
  const [density, setDensity] = useState<Density>("compact");
  const [headerMode, setHeaderMode] = useState<HeaderMode>("excel");
  const [dateDisplayMode, setDateDisplayMode] =
    useState<DateDisplayMode>("full");
  const [jumpRowInput, setJumpRowInput] = useState("");
  const [jumpColInput, setJumpColInput] = useState("");
  const [columnWidths, setColumnWidths] = useState<number[]>([]);
  const [columnVisibility, setColumnVisibility] =
    useState<BsColumnVisibility>(DEFAULT_BS_COLUMN_VISIBILITY);
  const [cutoffDay, setCutoffDay] = useState<number | null>(null);
  const [hideEmptyRows, setHideEmptyRows] = useState(true);
  const [eepeDisplayMode, setEepeDisplayMode] =
    useState<EepeManualProcessingDisplayMode>("all");
  const [eepeRasaMode, setEepeRasaMode] =
    useState<EepeManualRasaMode>("detail");
  const [showEepeInputOutput, setShowEepeInputOutput] = useState(true);
  const [showEepeLineSeparator, setShowEepeLineSeparator] = useState(true);
  const [eepeTotalPlacement, setEepeTotalPlacement] =
    useState<EepeManualTotalPlacement>("bottom");
  const [coverageFilter, setCoverageFilter] =
    useState<PerGramasiCoverageFilter>("all");
  const [isAutoFitting, setIsAutoFitting] = useState(false);
  const [isExportingCsv, setIsExportingCsv] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [isExportingAllExcel, setIsExportingAllExcel] = useState(false);
  const tableConfigSkipSaveRef = useRef(false);
  const tableConfigLastAppliedSignatureRef = useRef<string | null>(null);
  const tableConfigLastSavedSignatureRef = useRef<string | null>(null);
  const tableConfigSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const [tableConfigSnapshotKey, setTableConfigSnapshotKey] = useState("");
  const preferredMonth = Number.parseInt(reportMonthKey.split("-")[1] ?? "", 10);
  const hasAnyData = Boolean(manualData || ppicData || gramasiData);
  const exportMonthKeys = useMemo(() => {
    const unique = new Set<string>();
    monthOptions.forEach((monthKey) => {
      const normalized = sanitizeMonthKey(monthKey);
      if (normalized) unique.add(normalized);
    });
    const activeMonth = sanitizeMonthKey(reportMonthKey);
    if (activeMonth) unique.add(activeMonth);
    return [...unique];
  }, [monthOptions, reportMonthKey]);

  const persistedTableConfig = useMemo<BsEepePerGramasiTableConfig>(
    () => ({
      density,
      headerMode,
      dateDisplayMode,
      hideEmptyRows,
      eepeDisplayMode,
      eepeRasaMode,
      showEepeInputOutput,
      showEepeLineSeparator,
      eepeTotalPlacement,
      cutoffDay,
      columnVisibility,
      coverageFilter,
    }),
    [
      columnVisibility,
      coverageFilter,
      cutoffDay,
      dateDisplayMode,
      density,
      eepeDisplayMode,
      eepeRasaMode,
      eepeTotalPlacement,
      headerMode,
      hideEmptyRows,
      showEepeInputOutput,
      showEepeLineSeparator,
    ],
  );

  useEffect(() => {
    if (!reportMonthKey) {
      setTableConfigSnapshotKey("");
      tableConfigLastAppliedSignatureRef.current = buildBsTableConfigSignature(
        DEFAULT_BS_EEPE_PER_GRAMASI_TABLE_CONFIG,
      );
      tableConfigLastSavedSignatureRef.current = null;
      return () => {};
    }

    const snapshotKey = `${projectId}:eepe-manual-per-gramasi:${reportMonthKey}`;
    const handleConfigDoc = (
      config: BsEepePerGramasiTableConfig,
      hasPendingWrites: boolean,
    ) => {
      const nextSignature = buildBsTableConfigSignature(config);
      if (tableConfigLastAppliedSignatureRef.current === nextSignature) {
        setTableConfigSnapshotKey(snapshotKey);
        if (!hasPendingWrites) {
          tableConfigLastSavedSignatureRef.current = nextSignature;
        }
        return;
      }

      tableConfigSkipSaveRef.current = true;
      tableConfigLastAppliedSignatureRef.current = nextSignature;
      if (!hasPendingWrites) {
        tableConfigLastSavedSignatureRef.current = nextSignature;
      }

      setDensity(config.density);
      setHeaderMode(config.headerMode);
      setDateDisplayMode(config.dateDisplayMode);
      setHideEmptyRows(config.hideEmptyRows);
      setEepeDisplayMode(config.eepeDisplayMode);
      setEepeRasaMode(config.eepeRasaMode);
      setShowEepeInputOutput(config.showEepeInputOutput);
      setShowEepeLineSeparator(config.showEepeLineSeparator);
      setEepeTotalPlacement(config.eepeTotalPlacement);
      setCutoffDay(config.cutoffDay);
      setColumnVisibility(config.columnVisibility);
      setCoverageFilter(config.coverageFilter);
      setTableConfigSnapshotKey(snapshotKey);
    };

    const unsub = subscribeBsEepePerGramasiTableConfig(
      projectId,
      reportMonthKey,
      (doc) => {
        handleConfigDoc(
          doc?.config ?? DEFAULT_BS_EEPE_PER_GRAMASI_TABLE_CONFIG,
          doc?.metadata.hasPendingWrites ?? false,
        );
      },
      () => {
        handleConfigDoc(DEFAULT_BS_EEPE_PER_GRAMASI_TABLE_CONFIG, false);
      },
    );

    return () => {
      unsub();
    };
  }, [projectId, reportMonthKey]);

  useEffect(() => {
    const activeSnapshotKey = reportMonthKey
      ? `${projectId}:eepe-manual-per-gramasi:${reportMonthKey}`
      : "";
    if (tableConfigSnapshotKey !== activeSnapshotKey) return;

    const nextSignature = buildBsTableConfigSignature(persistedTableConfig);

    if (tableConfigSkipSaveRef.current) {
      tableConfigSkipSaveRef.current = false;
      tableConfigLastAppliedSignatureRef.current = nextSignature;
      return;
    }

    if (!user || !reportMonthKey) {
      tableConfigLastAppliedSignatureRef.current = nextSignature;
      return;
    }

    if (tableConfigLastSavedSignatureRef.current === nextSignature) {
      tableConfigLastAppliedSignatureRef.current = nextSignature;
      return;
    }

    if (tableConfigSaveTimerRef.current) {
      clearTimeout(tableConfigSaveTimerRef.current);
    }

    tableConfigSaveTimerRef.current = setTimeout(() => {
      const updatedBy = {
        uid: user.uid,
        fullName:
          userProfile?.fullName ?? user.displayName ?? user.email ?? undefined,
      };

      void saveBsEepePerGramasiTableConfig(projectId, {
        monthKey: reportMonthKey,
        config: persistedTableConfig,
        updatedBy,
      }).then((result) => {
        if (result.error) {
          toast.error("Gagal menyimpan config table EEPE Manual Per Gramasi", {
            description: result.error,
          });
          return;
        }

        tableConfigLastSavedSignatureRef.current = nextSignature;
      });
    }, 600);

    tableConfigLastAppliedSignatureRef.current = nextSignature;

    return () => {
      if (tableConfigSaveTimerRef.current) {
        clearTimeout(tableConfigSaveTimerRef.current);
        tableConfigSaveTimerRef.current = null;
      }
    };
  }, [
    persistedTableConfig,
    projectId,
    reportMonthKey,
    tableConfigSnapshotKey,
    user,
    userProfile?.fullName,
  ]);

  const bsStyleCssVars = useMemo<CSSProperties>(
    () =>
      ({
        "--bs-row-header-light-bg": hexToRgba(
          activeTableStyle.row.headerLight.bg,
          1,
        ),
        "--bs-row-header-light-text": activeTableStyle.row.headerLight.text,
        "--bs-row-header-medium-bg": hexToRgba(
          activeTableStyle.row.headerMedium.bg,
          1,
        ),
        "--bs-row-header-medium-text": activeTableStyle.row.headerMedium.text,
        "--bs-row-subtotal-bg": hexToRgba(activeTableStyle.row.subtotal.bg, 1),
        "--bs-row-subtotal-text": activeTableStyle.row.subtotal.text,
        "--bs-row-total-bg": hexToRgba(activeTableStyle.row.total.bg, 1),
        "--bs-row-total-text": activeTableStyle.row.total.text,
        "--bs-cell-period-bg": hexToRgba(activeTableStyle.cell.period.bg, 1),
        "--bs-cell-period-text": activeTableStyle.cell.period.text,
        "--bs-cell-ytd-bg": hexToRgba(activeTableStyle.cell.ytd.bg, 1),
        "--bs-cell-ytd-text": activeTableStyle.cell.ytd.text,
        "--bs-cell-grand-bg": hexToRgba(activeTableStyle.cell.grand.bg, 1),
        "--bs-cell-grand-text": activeTableStyle.cell.grand.text,
        "--bs-cell-pct-good-bg": hexToRgba(activeTableStyle.cell.pctGood.bg, 1),
        "--bs-cell-pct-good-text": activeTableStyle.cell.pctGood.text,
        "--bs-cell-pct-equal-bg": hexToRgba(activeTableStyle.cell.pctEqual.bg, 1),
        "--bs-cell-pct-equal-text": activeTableStyle.cell.pctEqual.text,
        "--bs-cell-pct-bad-bg": hexToRgba(activeTableStyle.cell.pctBad.bg, 1),
        "--bs-cell-pct-bad-text": activeTableStyle.cell.pctBad.text,
      }) as CSSProperties,
    [activeTableStyle],
  );

  const derived = useMemo(
    () =>
      buildEepeManualPerGramasiDerivedResult({
        manualAoa: manualData?.aoa ?? [],
        ppicAoa: ppicData?.aoa ?? [],
        gramasiAoa: gramasiData?.aoa ?? [],
        cutoffDay,
        preferredMonth: Number.isFinite(preferredMonth) ? preferredMonth : undefined,
        columnVisibility,
        hideEmptyRows,
      }),
    [
      columnVisibility,
      cutoffDay,
      gramasiData?.aoa,
      hideEmptyRows,
      manualData?.aoa,
      ppicData?.aoa,
      preferredMonth,
    ],
  );

  const baseFilteredAoa = useMemo(() => {
    const headers = derived.filteredAoa.slice(0, 6);
    const body = derived.filteredAoa.slice(6).filter((row) => {
      const line = String(row[0] ?? "").trim().toUpperCase();
      const rasa = String(row[1] ?? "").trim().toUpperCase();
      const gramasi = String(row[2] ?? "").trim().toUpperCase();
      const rawMetric = String(row[3] ?? "").trim();
      const metric = stripBsPercentMetricSuffix(rawMetric).toUpperCase();
      const isPercentRow = isBsPercentMetric(rawMetric);

      if (eepeRasaMode === "total" && rasa !== "TOTAL") return false;
      if (!showEepeInputOutput && (metric === "INPUT" || metric === "OUTPUT")) {
        return false;
      }
      if (eepeDisplayMode === "values" && isPercentRow) return false;
      if (eepeDisplayMode === "percent" && !isPercentRow) return false;

      if (coverageFilter === "tandem") {
        const rowKey = [line, rasa, gramasi, metric].join("|");
        for (let colIndex = EEPE_MANUAL_PER_GRAMASI_DATA_START_COL; colIndex < row.length; colIndex += 1) {
          const primaryHeader = String(headers[0]?.[colIndex] ?? "").trim();
          const secondaryHeader = String(headers[2]?.[colIndex] ?? "").trim();
          const signature = secondaryHeader ? `${primaryHeader}|${secondaryHeader}` : `${primaryHeader}|TOTAL`;
          if (derived.tandemCellKeys.has(`${rowKey}::${signature}`)) return true;
        }
        return false;
      }

      return true;
    });

    const filtered = [...headers, ...body];
    const reordered = reorderPerGramasiTotalRows(filtered, eepeTotalPlacement);
    return showEepeLineSeparator
      ? insertBlankRowBetweenPerGramasiLines(reordered)
      : reordered;
  }, [
    coverageFilter,
    derived.filteredAoa,
    derived.tandemCellKeys,
    eepeDisplayMode,
    eepeRasaMode,
    eepeTotalPlacement,
    showEepeInputOutput,
    showEepeLineSeparator,
  ]);

  const filteredAoa = baseFilteredAoa;

  const activeColumnVisibilityCount = useMemo(
    () => Object.values(columnVisibility).filter(Boolean).length,
    [columnVisibility],
  );

  const hiddenRowCount = Math.max(0, derived.visibleAoa.length - baseFilteredAoa.length);
  const gridViewModel = useMemo(
    () =>
      buildLightweightSheetPreviewModel(
        filteredAoa,
        gramasiData?.metadata.sheetName || "EEPE_MANUAL_PER_GRAMASI_BS",
      ),
    [filteredAoa, gramasiData?.metadata.sheetName],
  );
  const preview = gridViewModel.preview;
  const tableModel = gridViewModel.tableModel;
  const displayHeaderRow = useMemo(() => filteredAoa[5] ?? [], [filteredAoa]);
  const displayColumnIndexByHeader = useMemo(() => {
    const next = new Map<string, number>();
    displayHeaderRow.forEach((cell, index) => {
      const header = String(cell ?? "").trim().toUpperCase();
      if (header) next.set(header, index);
    });
    return next;
  }, [displayHeaderRow]);
  const displayMetricCol = displayColumnIndexByHeader.get("METRIC") ?? 3;
  const displayDataStartCol = useMemo(() => {
    const row0 = filteredAoa[0] ?? [];
    const row2 = filteredAoa[2] ?? [];
    const row5 = filteredAoa[5] ?? [];
    return row5.findIndex((cell, index) => {
      if (index <= displayMetricCol) return false;
      if (String(cell ?? "").trim() !== "") return false;
      return String(row0[index] ?? "").trim() !== "" || String(row2[index] ?? "").trim() !== "";
    });
  }, [displayMetricCol, filteredAoa]);
  const defaultPerGramasiColumnWidths = useMemo(() => {
    const columnCount = preview?.visibleCols.length ?? filteredAoa[2]?.length ?? 0;
    if (columnCount === 0) return [] as number[];

    return Array.from({ length: columnCount }, (_, index) => {
      const header = String(displayHeaderRow[index] ?? "").trim().toUpperCase();
      switch (header) {
        case "LINE":
          return 88;
        case "RASA":
          return 96;
        case "GRAMASI":
          return 120;
        case "METRIC":
          return 220;
        case "SATUAN":
          return 84;
        default:
          return density === "compact" ? 128 : 160;
      }
    });
  }, [density, displayHeaderRow, filteredAoa, preview?.visibleCols.length]);

  const effectiveColumnWidths =
    columnWidths.length === defaultPerGramasiColumnWidths.length && columnWidths.length > 0
      ? columnWidths
      : defaultPerGramasiColumnWidths;

  const getRowClassName = useCallback(
    (rowIndex: number) => {
      if (rowIndex < 5) return getBsRowTintClass("header-light");
      if (rowIndex === 5) return getBsRowTintClass("header-medium");
      const row = baseFilteredAoa[rowIndex];
      if (row) {
        const lineLabel = String(row[0] ?? "").trim().toUpperCase();
        if (lineLabel === "TOTAL") return getBsRowTintClass("total");
        const rasa = String(row[1] ?? "").trim().toUpperCase();
        if (rasa === "TOTAL") return getBsRowTintClass("subtotal");
      }
      return "";
    },
    [baseFilteredAoa],
  );

  const getCellClassName = useCallback(
    (rowIndex: number, colIndex: number) => {
      if (displayDataStartCol < 0 || colIndex < displayDataStartCol) return "";
      const primaryHeader = String(filteredAoa[0]?.[colIndex] ?? "").trim();
      const secondaryHeader = String(filteredAoa[2]?.[colIndex] ?? "").trim();
      const signature = secondaryHeader ? `${primaryHeader}|${secondaryHeader}` : `${primaryHeader}|TOTAL`;
      if (rowIndex < 6) {
        if (isPeriodLabel(primaryHeader)) return getBsCellTintClass("period");
        if (primaryHeader.startsWith("YTD")) return getBsCellTintClass("ytd");
        if (primaryHeader === "GRAND") return getBsCellTintClass("grand");
        return "";
      }

      const row = filteredAoa[rowIndex] ?? [];
      const rowKey = [
        String(row[0] ?? "").trim().toUpperCase(),
        String(row[1] ?? "").trim().toUpperCase(),
        String(row[2] ?? "").trim().toUpperCase(),
        stripBsPercentMetricSuffix(String(row[displayMetricCol] ?? "")).toUpperCase(),
      ].join("|");

      if (derived.tandemCellKeys.has(`${rowKey}::${signature}`)) {
        return "text-blue-600 dark:text-blue-400 font-medium";
      }

      if (isPeriodLabel(primaryHeader)) return getBsCellTintClass("period");
      if (primaryHeader.startsWith("YTD")) return getBsCellTintClass("ytd");
      if (primaryHeader === "GRAND") return getBsCellTintClass("grand");
      return "";
    },
    [derived.tandemCellKeys, displayDataStartCol, displayMetricCol, filteredAoa],
  );

  async function handleAutoFit() {
    if (!preview || !tableModel) return;
    setIsAutoFitting(true);
    await new Promise((resolve) => setTimeout(resolve, 50));
    const widths = await computeAutoFitColumnWidths(
      preview,
      tableModel,
      density,
      () => {},
      headerMode,
      dateDisplayMode,
    );
    setColumnWidths(widths);
    setIsAutoFitting(false);
  }

  async function handleExportAllExcel() {
    if (exportMonthKeys.length === 0) {
      toast.error("Belum ada bulan untuk di-export");
      return;
    }

    setIsExportingAllExcel(true);
    await new Promise((resolve) => setTimeout(resolve, 50));

    try {
      const sheets: StyledBsWorkbookSheet[] = [];

      for (const monthKey of exportMonthKeys) {
        const [monthManualData, monthPpicData, monthGramasiData, tableConfigDoc] =
          await Promise.all([
            getEepeManualPershiftMonthlyByMonth(projectId, monthKey),
            getEepeManualPpicPershiftMonthlyByMonth(projectId, monthKey),
            getEepePerGramasiMonthlyByMonth(projectId, monthKey),
            getBsEepePerGramasiTableConfig(projectId, monthKey),
          ]);

        if (!monthManualData && !monthPpicData && !monthGramasiData) {
          sheets.push(
            buildEmptyBsWorkbookSheet(
              monthKey,
              activeTableStyle,
              "Data EEPE Manual Per Gramasi belum tersedia untuk bulan ini.",
            ),
          );
          continue;
        }

        const tableConfig =
          tableConfigDoc?.config ?? DEFAULT_BS_EEPE_PER_GRAMASI_TABLE_CONFIG;
        const monthPreferred = Number.parseInt(monthKey.split("-")[1] ?? "", 10);
        const derivedResult = buildEepeManualPerGramasiDerivedResult({
          manualAoa: monthManualData?.aoa ?? [],
          ppicAoa: monthPpicData?.aoa ?? [],
          gramasiAoa: monthGramasiData?.aoa ?? [],
          cutoffDay: tableConfig.cutoffDay,
          preferredMonth: Number.isFinite(monthPreferred) ? monthPreferred : undefined,
          columnVisibility: tableConfig.columnVisibility,
          hideEmptyRows: tableConfig.hideEmptyRows,
        });

        const headers = derivedResult.filteredAoa.slice(0, 6);
        const body = derivedResult.filteredAoa.slice(6).filter((row) => {
          const line = String(row[0] ?? "").trim().toUpperCase();
          const rasa = String(row[1] ?? "").trim().toUpperCase();
          const gramasi = String(row[2] ?? "").trim().toUpperCase();
          const rawMetric = String(row[3] ?? "").trim();
          const metric = stripBsPercentMetricSuffix(rawMetric).toUpperCase();
          const isPercentRow = isBsPercentMetric(rawMetric);

          if (tableConfig.eepeRasaMode === "total" && rasa !== "TOTAL") return false;
          if (
            !tableConfig.showEepeInputOutput &&
            (metric === "INPUT" || metric === "OUTPUT")
          ) {
            return false;
          }
          if (tableConfig.eepeDisplayMode === "values" && isPercentRow) return false;
          if (tableConfig.eepeDisplayMode === "percent" && !isPercentRow) return false;

          if (tableConfig.coverageFilter === "tandem") {
            const rowKey = [line, rasa, gramasi, metric].join("|");
            for (
              let colIndex = EEPE_MANUAL_PER_GRAMASI_DATA_START_COL;
              colIndex < row.length;
              colIndex += 1
            ) {
              const primaryHeader = String(headers[0]?.[colIndex] ?? "").trim();
              const secondaryHeader = String(headers[2]?.[colIndex] ?? "").trim();
              const signature = secondaryHeader
                ? `${primaryHeader}|${secondaryHeader}`
                : `${primaryHeader}|TOTAL`;
              if (derivedResult.tandemCellKeys.has(`${rowKey}::${signature}`)) {
                return true;
              }
            }
            return false;
          }

          return true;
        });

        const reordered = reorderPerGramasiTotalRows(
          [...headers, ...body],
          tableConfig.eepeTotalPlacement,
        );
        const monthFilteredAoa = tableConfig.showEepeLineSeparator
          ? insertBlankRowBetweenPerGramasiLines(reordered)
          : reordered;

        const displayHeaderRow = monthFilteredAoa[5] ?? [];
        const displayColumnIndexByHeader = new Map<string, number>();
        displayHeaderRow.forEach((cell, index) => {
          const header = String(cell ?? "").trim().toUpperCase();
          if (header) displayColumnIndexByHeader.set(header, index);
        });
        const monthDisplayMetricCol = displayColumnIndexByHeader.get("METRIC") ?? 3;
        const monthDisplayDataStartCol = (() => {
          const row0 = monthFilteredAoa[0] ?? [];
          const row2 = monthFilteredAoa[2] ?? [];
          const row5 = monthFilteredAoa[5] ?? [];
          return row5.findIndex((cell, index) => {
            if (index <= monthDisplayMetricCol) return false;
            if (String(cell ?? "").trim() !== "") return false;
            return (
              String(row0[index] ?? "").trim() !== "" ||
              String(row2[index] ?? "").trim() !== ""
            );
          });
        })();

        const exportAoa = buildNumericBsExcelExportAoa(
          monthFilteredAoa,
          tableConfig.dateDisplayMode,
          4,
          {
            headerRowKeep: 5,
            leftColKeep: monthDisplayDataStartCol >= 0 ? monthDisplayDataStartCol : 5,
          },
        );

        sheets.push({
          exportAoa,
          unitCol: 4,
          freezeCols: 5,
          activeTableStyle,
          sheetName: monthKey,
          headerRows: 6,
          dataStartCol:
            monthDisplayDataStartCol < 0 ? undefined : monthDisplayDataStartCol,
          fixedDataColumnWidth: 10,
          alignDataCells: true,
          maxWidth: 44,
          getRowTint: (rowIndex) => {
            if (rowIndex < 5) return "header-light";
            if (rowIndex === 5) return "header-medium";
            const row = monthFilteredAoa[rowIndex];
            if (row) {
              const lineLabel = String(row[0] ?? "").trim().toUpperCase();
              if (lineLabel === "TOTAL") return "total";
              const rasa = String(row[1] ?? "").trim().toUpperCase();
              if (rasa === "TOTAL") return "subtotal";
            }
            return "none";
          },
          getCellTint: (_rowIndex, colIndex) => {
            if (monthDisplayDataStartCol < 0 || colIndex < monthDisplayDataStartCol) {
              return "none";
            }
            const primaryHeader = String(monthFilteredAoa[0]?.[colIndex] ?? "").trim();
            if (isPeriodLabel(primaryHeader)) return "period";
            if (primaryHeader.startsWith("YTD")) return "ytd";
            if (primaryHeader === "GRAND") return "grand";
            return "none";
          },
          getExtraFontColorArgb: (rowIndex, colIndex) => {
            if (
              rowIndex < 6 ||
              monthDisplayDataStartCol < 0 ||
              colIndex < monthDisplayDataStartCol
            ) {
              return null;
            }

            const primaryHeader = String(monthFilteredAoa[0]?.[colIndex] ?? "").trim();
            const secondaryHeader = String(monthFilteredAoa[2]?.[colIndex] ?? "").trim();
            const signature = secondaryHeader
              ? `${primaryHeader}|${secondaryHeader}`
              : `${primaryHeader}|TOTAL`;
            const row = monthFilteredAoa[rowIndex] ?? [];
            const rowKey = [
              String(row[0] ?? "").trim().toUpperCase(),
              String(row[1] ?? "").trim().toUpperCase(),
              String(row[2] ?? "").trim().toUpperCase(),
              stripBsPercentMetricSuffix(
                String(row[monthDisplayMetricCol] ?? ""),
              ).toUpperCase(),
            ].join("|");

            return derivedResult.tandemCellKeys.has(`${rowKey}::${signature}`)
              ? "FF2563EB"
              : null;
          },
        });
      }

      await exportStyledBsWorkbook(
        buildEepeExportFileName("eepe-manual-per-gramasi-all-months"),
        sheets,
      );
      toast.success("Excel semua bulan berhasil di-export");
    } catch (error) {
      console.error(error);
      toast.error("Gagal export Excel semua bulan");
    } finally {
      setIsExportingAllExcel(false);
    }
  }

  async function handleExportCsv() {
    if (filteredAoa.length === 0) return;
    setIsExportingCsv(true);
    await new Promise((resolve) => setTimeout(resolve, 50));
    const csv = buildSanitizedCsv(filteredAoa, dateDisplayMode);
    const baseFileName = buildEepeExportFileName("eepe-manual-per-gramasi");
    downloadTextFile(
      `${baseFileName}.csv`,
      `\uFEFF${csv}`,
      "text/csv;charset=utf-8",
    );
    setIsExportingCsv(false);
    toast.success("CSV berhasil di-export");
  }

  async function handleExportExcel() {
    if (filteredAoa.length === 0) return;
    setIsExportingExcel(true);
    await new Promise((resolve) => setTimeout(resolve, 50));
    try {
  const unitCol = 4;
  const metricHeaderRowIndex = 5;
  const leftColKeep = displayDataStartCol ?? 5;
  const exportAoa = buildNumericBsExcelExportAoa(filteredAoa, dateDisplayMode, unitCol, {
    headerRowKeep: metricHeaderRowIndex,
    leftColKeep,
  });
  const baseFileName = buildEepeExportFileName("eepe-manual-per-gramasi");
  await exportStyledBsExcel({
    exportAoa,
    unitCol,
    freezeCols: 5,
        activeTableStyle,
        sheetName: "EEPE Manual Per Gramasi",
        baseFileName,
        headerRows: 6,
        dataStartCol: displayDataStartCol < 0 ? undefined : displayDataStartCol,
        fixedDataColumnWidth: 10,
        alignDataCells: true,
        maxWidth: 44,
        getRowTint: (rowIndex) => {
          if (rowIndex < 5) return "header-light";
          if (rowIndex === 5) return "header-medium";
          const row = baseFilteredAoa[rowIndex];
          if (row) {
            const lineLabel = String(row[0] ?? "").trim().toUpperCase();
            if (lineLabel === "TOTAL") return "total";
            const rasa = String(row[1] ?? "").trim().toUpperCase();
            if (rasa === "TOTAL") return "subtotal";
          }
          return "none";
        },
        getCellTint: (_rowIndex, colIndex) => {
          if (displayDataStartCol < 0 || colIndex < displayDataStartCol) return "none";
          const primaryHeader = String(filteredAoa[0]?.[colIndex] ?? "").trim();
          if (isPeriodLabel(primaryHeader)) return "period";
          if (primaryHeader.startsWith("YTD")) return "ytd";
          if (primaryHeader === "GRAND") return "grand";
          return "none";
        },
        getExtraFontColorArgb: (rowIndex, colIndex) => {
          if (rowIndex < 6 || displayDataStartCol < 0 || colIndex < displayDataStartCol) {
            return null;
          }

          const primaryHeader = String(filteredAoa[0]?.[colIndex] ?? "").trim();
          const secondaryHeader = String(filteredAoa[2]?.[colIndex] ?? "").trim();
          const signature = secondaryHeader ? `${primaryHeader}|${secondaryHeader}` : `${primaryHeader}|TOTAL`;
          const row = filteredAoa[rowIndex] ?? [];
          const rowKey = [
            String(row[0] ?? "").trim().toUpperCase(),
            String(row[1] ?? "").trim().toUpperCase(),
            String(row[2] ?? "").trim().toUpperCase(),
            stripBsPercentMetricSuffix(String(row[displayMetricCol] ?? "")).toUpperCase(),
          ].join("|");

          return derived.tandemCellKeys.has(`${rowKey}::${signature}`)
            ? "FF2563EB"
            : null;
        },
      });

      toast.success("Excel berhasil di-export");
    } finally {
      setIsExportingExcel(false);
    }
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16 sm:py-20">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              Memuat data EEPE Manual Per Gramasi...
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!hasAnyData) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16 sm:py-20">
          <div className="flex flex-col items-center gap-4 text-center">
            <Database className="h-12 w-12 text-muted-foreground/50" />
            <div className="space-y-1.5">
              <p className="text-base font-medium text-muted-foreground">
                Data EEPE Manual Per Gramasi belum tersedia
              </p>
              <p className="max-w-sm text-sm text-muted-foreground/70">
                Simpan data EEPE Manual Pershift sebagai backbone, siapkan PPIC
                sebagai acuan gramasi/tandem, lalu gunakan EEPE Per Gramasi untuk
                detail breakdown di tab Input - Preview.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  const sourceBadges = [
    {
      label: "Manual Pershift",
      ready: Boolean(manualData),
    },
    {
      label: "PPIC Pershift",
      ready: Boolean(ppicData),
    },
    {
      label: "Per Gramasi",
      ready: Boolean(gramasiData),
    },
  ];

  return (
    <Card>
      <CardHeader className="space-y-3 pb-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <CardTitle className="break-words text-sm leading-snug sm:text-base lg:text-lg">
              Pengolahan BS - EEPE Manual Per Gramasi
            </CardTitle>
            <CardDescription className="break-words text-[11px] leading-relaxed sm:text-xs">
              Backbone nilai BS diambil dari EEPE Manual Pershift. PPIC hanya dipakai
              sebagai acuan gramasi terdekat dan penanda tandem, lalu detail gramasi
              diambil dari Rekap Data EEPE Per Gramasi.
            </CardDescription>
          </div>

          <BsMonthCopyDialog
            projectId={projectId}
            sourceMonthKey={reportMonthKey}
            monthOptions={monthOptions}
            scope="eepe-manual-per-gramasi"
            disabled={!hasAnyData}
            updatedBy={
              user
                ? {
                    uid: user.uid,
                    fullName: userProfile?.fullName || user.displayName || undefined,
                  }
                : null
            }
          />
        </div>

        <div className="flex flex-wrap gap-1 sm:gap-1.5">
          <Badge variant="secondary" className="text-[10px] sm:text-xs">
            {reportMonthKey || "-"}
          </Badge>
          {sourceBadges.map((badge) => (
            <Badge
              key={badge.label}
              variant={badge.ready ? "secondary" : "outline"}
              className="text-[10px] sm:text-xs"
            >
              {badge.label}: {badge.ready ? "Siap" : "Kosong"}
            </Badge>
          ))}
          <Badge variant="outline" className="text-[10px] sm:text-xs">
            Project {projectId}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Card className="border bg-muted/20">
            <CardContent className="space-y-1 p-3">
              <p className="text-[11px] text-muted-foreground">Lengkap</p>
              <p className="text-lg font-semibold">{derived.summary.gramasiMatched}</p>
            </CardContent>
          </Card>
          <Card className="border bg-muted/20">
            <CardContent className="space-y-1 p-3">
              <p className="text-[11px] text-muted-foreground">PPIC Referenced</p>
              <p className="text-lg font-semibold">{derived.summary.ppicReferenced}</p>
            </CardContent>
          </Card>
          <Card className="border bg-muted/20">
            <CardContent className="space-y-1 p-3">
              <p className="text-[11px] text-muted-foreground">Shift Bertandem</p>
              <p className="text-lg font-semibold">{derived.summary.tandem}</p>
            </CardContent>
          </Card>
          <Card className="border bg-muted/20">
            <CardContent className="space-y-1 p-3">
              <p className="text-[11px] text-muted-foreground">Low Confidence</p>
              <p className="text-lg font-semibold">{derived.summary.lowConfidence}</p>
            </CardContent>
          </Card>
          <Card className="border bg-muted/20 sm:col-span-2 xl:col-span-4">
            <CardContent className="space-y-1 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-muted-foreground">Manual Keys / Hari Terlihat</p>
                <p className="text-sm font-semibold">
                  {derived.summary.manualKeys} keys · {derived.visibleCutoffDayCount} hari
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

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

                <div className="space-y-1">
                  <Label className="text-xs">Filter Konteks</Label>
                  <Select
                    value={coverageFilter}
                    onValueChange={(value) =>
                      setCoverageFilter(value as PerGramasiCoverageFilter)
                    }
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
                      ? `Menampilkan ${derived.visibleCutoffDayCount} kolom harian hingga tanggal ${cutoffDay}.`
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
            {isExportingCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            <span className="text-xs">Export CSV</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportAllExcel}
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
            onClick={handleExportExcel}
            disabled={isExportingExcel}
            className="h-8 gap-1.5 px-2 sm:px-3"
          >
            {isExportingExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span className="text-xs">Export Excel</span>
          </Button>
        </div>

        <BsProcessingGridPreview
          preview={preview}
          tableModel={tableModel}
          bsStyleCssVars={bsStyleCssVars}
          density={density}
          jumpRowInput={jumpRowInput}
          jumpColInput={jumpColInput}
          headerMode={headerMode}
          dateDisplayMode={dateDisplayMode}
          columnWidths={effectiveColumnWidths}
          getRowClassName={getRowClassName}
          getCellClassName={getCellClassName}
        />
      </CardContent>
    </Card>
  );
}

interface BsProcessingPanelProps {
  source: BsDataSource;
  data:
    | BpRekapBsSavedDocument
    | EepeManualSavedDocument
    | EepeManualPershiftSavedDocument
    | null;
  loading: boolean;
  projectId: string;
  reportMonthKey: string;
  monthOptions: string[];
  styleConfig: BsProcessingStyleConfig;
  oeeData?: OeeEntrySavedDocument | null;
  oeeLoading?: boolean;
  activeLineNumbers?: Set<number>;
}

function parseMetricInput(raw: string) {
  const normalized = raw.trim();
  if (!normalized) {
    return null;
  }

  const parsed = Number.parseFloat(normalized.replace(/,/g, "."));
  if (!Number.isFinite(parsed) || parsed < 0) {
    return null;
  }

  return parsed;
}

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

const EepeManualLineEstimationCard = memo(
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

function BpMetricSettingsPanel({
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

function BsProcessingPanel({
  source,
  data,
  loading,
  projectId,
  reportMonthKey,
  monthOptions,
  styleConfig,
  oeeData = null,
  oeeLoading = false,
  activeLineNumbers,
}: BsProcessingPanelProps) {
  const { user, userProfile } = useAuth();
  const [density, setDensity] = useState<Density>("compact");
  const [headerMode, setHeaderMode] = useState<HeaderMode>("excel");
  const [dateDisplayMode, setDateDisplayMode] =
    useState<DateDisplayMode>("full");
  const [jumpRowInput, setJumpRowInput] = useState("");
  const [jumpColInput, setJumpColInput] = useState("");
  const [columnWidths, setColumnWidths] = useState<number[]>([]);
  const [isAutoFitting, setIsAutoFitting] = useState(false);
  const [isExportingCsv, setIsExportingCsv] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [isExportingAllExcel, setIsExportingAllExcel] = useState(false);
  const [isExportingComparisonCsv, setIsExportingComparisonCsv] =
    useState(false);
  const [isExportingComparisonExcel, setIsExportingComparisonExcel] =
    useState(false);
  const [isStyleOpen, setIsStyleOpen] = useState(false);
  const [isSavingStyle, setIsSavingStyle] = useState(false);

  const [hideEmptyRows, setHideEmptyRows] = useState(false);
  const [showBpLineSeparator, setShowBpLineSeparator] = useState(true);
  const [showBpSummaryMetrics, setShowBpSummaryMetrics] = useState(true);
  const [bpDisplayMode, setBpDisplayMode] = useState<BpDisplayMode>("all");
  const [sectionModeLine, setSectionModeLine] = useState<BpSectionMode>("all");
  const [sectionModeTotal, setSectionModeTotal] =
    useState<BpSectionMode>("all");
  const [bpEstimationDoc, setBpEstimationDoc] =
    useState<BpBsEstimationDocument | null>(null);
  const [bpEstimationLoading, setBpEstimationLoading] = useState(false);
  const [bpAlluInput, setBpAlluInput] = useState("3.00");
  const [bpNonAlluInput, setBpNonAlluInput] = useState("0.50");
  const [isSavingBpEstimation, setIsSavingBpEstimation] = useState(false);
  const [eepeDisplayMode, setEepeDisplayMode] =
    useState<EepeManualProcessingDisplayMode>("all");
  const [eepeRasaMode, setEepeRasaMode] =
    useState<EepeManualRasaMode>("detail");
  const [showEepeInputOutput, setShowEepeInputOutput] = useState(true);
  const [showEepeLineSeparator, setShowEepeLineSeparator] = useState(true);
  const [eepeTotalPlacement, setEepeTotalPlacement] =
    useState<EepeManualTotalPlacement>(DEFAULT_BS_EEPE_TABLE_CONFIG.eepeTotalPlacement);
  const [lineEstimationModes, setLineEstimationModes] =
    useState<EepeManualModeByLine>({});
  const [eepeEstimationsDoc, setEepeEstimationsDoc] =
    useState<EepeManualEstimationDocument | null>(null);
  const [eepeEstimationsLoading, setEepeEstimationsLoading] = useState(false);
  const [lineEstimationInputs, setLineEstimationInputs] = useState<
    Record<string, string>
  >({});
  const [lineMetricEstimationInputs, setLineMetricEstimationInputs] = useState<
    Record<string, Record<string, string>>
  >({});
  const [lineAutoAdjustSourceModeInputs, setLineAutoAdjustSourceModeInputs] =
    useState<Record<string, EepeManualAutoAdjustSourceMode>>({});
  const [lineAutoAdjustPeriodKeyInputs, setLineAutoAdjustPeriodKeyInputs] =
    useState<Record<string, string>>({});
  const [lineAutoAdjustYtdKeyInputs, setLineAutoAdjustYtdKeyInputs] = useState<
    Record<string, string>
  >({});
  const [lineMaxThresholdInputs, setLineMaxThresholdInputs] = useState<
    Record<string, Record<string, string>>
  >({});
  const [lineFixedOverrideInputs, setLineFixedOverrideInputs] = useState<
    Record<string, Record<string, string>>
  >({});
  const [isSavingEstimations, setIsSavingEstimations] = useState(false);
  const [isLoadingEstimationsFromTable, setIsLoadingEstimationsFromTable] =
    useState(false);
  const [snapToStepByLine, setSnapToStepByLine] =
    useState<EepeManualSnapEnabledByLine>({});
  const [eepeSubTab, setEepeSubTab] = useState<BsEepeSubTab>("processing");
  const [bpSubTab, setBpSubTab] = useState<BsBpSubTab>("processing");
  const [bpDisabledMetrics, setBpDisabledMetrics] = useState<Set<string>>(new Set());
  const [bpMetricVisibilityLoading, setBpMetricVisibilityLoading] = useState(false);
  const [bpMetricVisibilitySaving, setBpMetricVisibilitySaving] = useState(false);
  const [comparisonStatusFilter, setComparisonStatusFilter] =
    useState<BsComparisonStatusFilter>("all");
  const [hideMatchedRows, setHideMatchedRows] = useState(false);
  const [hideZeroRows, setHideZeroRows] = useState(false);
  const [cutoffDay, setCutoffDay] = useState<number | null>(null);
  const [columnVisibility, setColumnVisibility] = useState<BsColumnVisibility>(
    DEFAULT_BS_COLUMN_VISIBILITY,
  );
  const tableConfigSkipSaveRef = useRef(false);
  const tableConfigLastAppliedSignatureRef = useRef<string | null>(null);
  const tableConfigLastSavedSignatureRef = useRef<string | null>(null);
  const tableConfigSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const [tableConfigSnapshotKey, setTableConfigSnapshotKey] = useState("");

  const persistedBpTableConfig = useMemo<BsBpTableConfig>(
    () => ({
      density,
      headerMode,
      dateDisplayMode,
      hideEmptyRows,
      showBpLineSeparator,
      showBpSummaryMetrics,
      bpDisplayMode,
      sectionModeLine,
      sectionModeTotal,
      cutoffDay,
      columnVisibility,
    }),
    [
      bpDisplayMode,
      columnVisibility,
      cutoffDay,
      dateDisplayMode,
      density,
      headerMode,
      hideEmptyRows,
      sectionModeLine,
      sectionModeTotal,
      showBpLineSeparator,
      showBpSummaryMetrics,
    ],
  );
  const persistedEepeTableConfig = useMemo<BsEepeTableConfig>(
    () => ({
      density,
      headerMode,
      dateDisplayMode,
      hideEmptyRows,
      eepeDisplayMode,
      eepeRasaMode,
      showEepeInputOutput,
      showEepeLineSeparator,
      eepeTotalPlacement,
      cutoffDay,
      columnVisibility,
      rejectComparison: {
        comparisonStatusFilter,
        hideMatchedRows,
        hideZeroRows,
      },
    }),
    [
      columnVisibility,
      comparisonStatusFilter,
      cutoffDay,
      dateDisplayMode,
      density,
      eepeDisplayMode,
      eepeRasaMode,
      eepeTotalPlacement,
      headerMode,
      hideEmptyRows,
      hideMatchedRows,
      hideZeroRows,
      showEepeInputOutput,
      showEepeLineSeparator,
    ],
  );

  const activeTableStyle =
    source === "bp" ? styleConfig.bp : styleConfig.eepeManual;
  const exportMonthKeys = useMemo(() => {
    const unique = new Set<string>();
    monthOptions.forEach((monthKey) => {
      const normalized = sanitizeMonthKey(monthKey);
      if (normalized) unique.add(normalized);
    });
    const activeMonth = sanitizeMonthKey(reportMonthKey);
    if (activeMonth) unique.add(activeMonth);
    return [...unique];
  }, [monthOptions, reportMonthKey]);
  const defaultTableStyle =
    source === "bp"
      ? DEFAULT_BS_PROCESSING_STYLE_CONFIG.bp
      : DEFAULT_BS_PROCESSING_STYLE_CONFIG.eepeManual;
  const [styleDraft, setStyleDraft] = useState<BsProcessingTableStyleConfig>(
    cloneTableStyle(activeTableStyle),
  );

  useEffect(() => {
    setStyleDraft(cloneTableStyle(activeTableStyle));
  }, [activeTableStyle]);

  useEffect(() => {
    if (!reportMonthKey) {
      setTableConfigSnapshotKey("");
      tableConfigLastAppliedSignatureRef.current = buildBsTableConfigSignature(
        source === "bp"
          ? DEFAULT_BS_BP_TABLE_CONFIG
          : DEFAULT_BS_EEPE_TABLE_CONFIG,
      );
      tableConfigLastSavedSignatureRef.current = null;
      return () => {};
    }

    const snapshotKey = `${projectId}:${source}:${reportMonthKey}`;
    const handleConfigDoc = (
      config: BsBpTableConfig | BsEepeTableConfig,
      hasPendingWrites: boolean,
    ) => {
      const nextSignature = buildBsTableConfigSignature(config);
      if (tableConfigLastAppliedSignatureRef.current === nextSignature) {
        setTableConfigSnapshotKey(snapshotKey);
        if (!hasPendingWrites) {
          tableConfigLastSavedSignatureRef.current = nextSignature;
        }
        return;
      }

      tableConfigSkipSaveRef.current = true;
      tableConfigLastAppliedSignatureRef.current = nextSignature;
      if (!hasPendingWrites) {
        tableConfigLastSavedSignatureRef.current = nextSignature;
      }

      setDensity(config.density);
      setHeaderMode(config.headerMode);
      setDateDisplayMode(config.dateDisplayMode);
      setHideEmptyRows(config.hideEmptyRows);
      setCutoffDay(config.cutoffDay);
      setColumnVisibility(config.columnVisibility);

      if (source === "bp") {
        const bpConfig = config as BsBpTableConfig;
        setShowBpLineSeparator(bpConfig.showBpLineSeparator);
        setShowBpSummaryMetrics(bpConfig.showBpSummaryMetrics);
        setBpDisplayMode(bpConfig.bpDisplayMode);
        setSectionModeLine(bpConfig.sectionModeLine);
        setSectionModeTotal(bpConfig.sectionModeTotal);
      } else {
        const eepeConfig = config as BsEepeTableConfig;
        setEepeDisplayMode(eepeConfig.eepeDisplayMode);
        setEepeRasaMode(eepeConfig.eepeRasaMode);
        setShowEepeInputOutput(eepeConfig.showEepeInputOutput);
        setShowEepeLineSeparator(eepeConfig.showEepeLineSeparator);
        setEepeTotalPlacement(eepeConfig.eepeTotalPlacement);
        setComparisonStatusFilter(
          eepeConfig.rejectComparison.comparisonStatusFilter,
        );
        setHideMatchedRows(eepeConfig.rejectComparison.hideMatchedRows);
        setHideZeroRows(eepeConfig.rejectComparison.hideZeroRows);
      }

      setTableConfigSnapshotKey(snapshotKey);
    };

    const unsub =
      source === "bp"
        ? subscribeBsBpTableConfig(
            projectId,
            reportMonthKey,
            (doc) => {
              handleConfigDoc(
                doc?.config ?? DEFAULT_BS_BP_TABLE_CONFIG,
                doc?.metadata.hasPendingWrites ?? false,
              );
            },
            () => {
              handleConfigDoc(DEFAULT_BS_BP_TABLE_CONFIG, false);
            },
          )
        : subscribeBsEepeTableConfig(
            projectId,
            reportMonthKey,
            source,
            (doc) => {
              handleConfigDoc(
                doc?.config ?? DEFAULT_BS_EEPE_TABLE_CONFIG,
                doc?.metadata.hasPendingWrites ?? false,
              );
            },
            () => {
              handleConfigDoc(DEFAULT_BS_EEPE_TABLE_CONFIG, false);
            },
          );

    return () => {
      unsub();
    };
  }, [projectId, reportMonthKey, source]);

  const bsStyleCssVars = useMemo<CSSProperties>(
    () =>
      ({
        "--bs-row-header-light-bg": hexToRgba(
          activeTableStyle.row.headerLight.bg,
          1,
        ),
        "--bs-row-header-light-text": activeTableStyle.row.headerLight.text,
        "--bs-row-header-medium-bg": hexToRgba(
          activeTableStyle.row.headerMedium.bg,
          1,
        ),
        "--bs-row-header-medium-text": activeTableStyle.row.headerMedium.text,
        "--bs-row-subtotal-bg": hexToRgba(activeTableStyle.row.subtotal.bg, 1),
        "--bs-row-subtotal-text": activeTableStyle.row.subtotal.text,
        "--bs-row-total-bg": hexToRgba(activeTableStyle.row.total.bg, 1),
        "--bs-row-total-text": activeTableStyle.row.total.text,
        "--bs-cell-period-bg": hexToRgba(activeTableStyle.cell.period.bg, 0.7),
        "--bs-cell-period-text": activeTableStyle.cell.period.text,
        "--bs-cell-ytd-bg": hexToRgba(activeTableStyle.cell.ytd.bg, 0.7),
        "--bs-cell-ytd-text": activeTableStyle.cell.ytd.text,
        "--bs-cell-grand-bg": hexToRgba(activeTableStyle.cell.grand.bg, 0.7),
        "--bs-cell-grand-text": activeTableStyle.cell.grand.text,
        "--bs-cell-pct-good-bg": hexToRgba(
          activeTableStyle.cell.pctGood.bg,
          0.7,
        ),
        "--bs-cell-pct-good-text": activeTableStyle.cell.pctGood.text,
        "--bs-cell-pct-equal-bg": hexToRgba(
          activeTableStyle.cell.pctEqual.bg,
          0.7,
        ),
        "--bs-cell-pct-equal-text": activeTableStyle.cell.pctEqual.text,
        "--bs-cell-pct-bad-bg": hexToRgba(activeTableStyle.cell.pctBad.bg, 0.7),
        "--bs-cell-pct-bad-text": activeTableStyle.cell.pctBad.text,
      }) as CSSProperties,
    [activeTableStyle],
  );

  useEffect(() => {
    const activeSnapshotKey = reportMonthKey
      ? `${projectId}:${source}:${reportMonthKey}`
      : "";
    if (tableConfigSnapshotKey !== activeSnapshotKey) return;

    const nextConfig =
      source === "bp" ? persistedBpTableConfig : persistedEepeTableConfig;
    const nextSignature = buildBsTableConfigSignature(nextConfig);

    if (tableConfigSkipSaveRef.current) {
      tableConfigSkipSaveRef.current = false;
      tableConfigLastAppliedSignatureRef.current = nextSignature;
      return;
    }

    if (!user || !reportMonthKey) {
      tableConfigLastAppliedSignatureRef.current = nextSignature;
      return;
    }

    if (tableConfigLastSavedSignatureRef.current === nextSignature) {
      tableConfigLastAppliedSignatureRef.current = nextSignature;
      return;
    }

    if (tableConfigSaveTimerRef.current) {
      clearTimeout(tableConfigSaveTimerRef.current);
    }

    tableConfigSaveTimerRef.current = setTimeout(() => {
      const updatedBy = {
        uid: user.uid,
        fullName:
          userProfile?.fullName ?? user.displayName ?? user.email ?? undefined,
      };
      const request =
        source === "bp"
          ? saveBsBpTableConfig(projectId, {
              monthKey: reportMonthKey,
              config: persistedBpTableConfig,
              updatedBy,
            })
          : saveBsEepeTableConfig(projectId, {
              sourceKey: source,
              monthKey: reportMonthKey,
              config: persistedEepeTableConfig,
              updatedBy,
            });

      void request.then((result) => {
        if (result.error) {
          toast.error(
            source === "bp"
              ? "Gagal menyimpan config table BP Rekap BS"
              : `Gagal menyimpan config table ${getBsSourceLabel(source)}`,
            { description: result.error },
          );
          return;
        }

        tableConfigLastSavedSignatureRef.current = nextSignature;
      });
    }, 600);

    tableConfigLastAppliedSignatureRef.current = nextSignature;

    return () => {
      if (tableConfigSaveTimerRef.current) {
        clearTimeout(tableConfigSaveTimerRef.current);
        tableConfigSaveTimerRef.current = null;
      }
    };
  }, [
    persistedBpTableConfig,
    persistedEepeTableConfig,
    projectId,
    reportMonthKey,
    source,
    tableConfigSnapshotKey,
    user,
    userProfile?.fullName,
  ]);

  const manualLineOrder = useMemo(() => getEepeManualLineOrder(), []);
  const manualMetricOrder = useMemo(
    () => getEepeManualEstimationMetricOrder(),
    [],
  );
  const defaultLineTotals = useMemo(() => getDefaultEepeManualLineTotals(), []);
  const defaultMetricsByLine = useMemo(
    () => getDefaultEepeManualMetricsByLine(),
    [],
  );
  const defaultModeByLine = useMemo<EepeManualModeByLine>(
    () =>
      Object.fromEntries(
        [...manualLineOrder, "TOTAL"].map((lineLabel) => [lineLabel, "total"]),
      ),
    [manualLineOrder],
  );
  const manualMonthKey =
    source === "eepe-manual" ? (data?.metadata.monthKey ?? null) : null;
  const isEepePanel = isEepeSource(source);
  const supportsEepeEstimasi = source === "eepe-manual";
  const supportsEepeRejectComparison = source === "eepe-manual";

  useEffect(() => {
    if (!supportsEepeEstimasi || !manualMonthKey) {
      setEepeEstimationsDoc(null);
      setEepeEstimationsLoading(false);
      return;
    }

    setEepeEstimationsLoading(true);
    const unsub = subscribeEepeManualEstimations(
      projectId,
      manualMonthKey,
      (doc) => {
        setEepeEstimationsDoc(doc);
        setEepeEstimationsLoading(false);
      },
      () => {
        setEepeEstimationsDoc(null);
        setEepeEstimationsLoading(false);
      },
    );

    return unsub;
  }, [manualMonthKey, projectId, supportsEepeEstimasi]);

  const effectiveLineTotals = useMemo<EepeManualLineTotals>(() => {
    const merged: EepeManualLineTotals = { ...defaultLineTotals };
    if (eepeEstimationsDoc?.totalsByLine) {
      Object.entries(eepeEstimationsDoc.totalsByLine).forEach(
        ([line, value]) => {
          if (typeof value === "number" && Number.isFinite(value)) {
            merged[line] = value;
          }
        },
      );
    }
    return merged;
  }, [defaultLineTotals, eepeEstimationsDoc]);

  const effectiveMetricsByLine = useMemo<EepeManualMetricsByLine>(() => {
    const merged: EepeManualMetricsByLine = {};
    if (eepeEstimationsDoc?.metricsByLine) {
      Object.entries(eepeEstimationsDoc.metricsByLine).forEach(
        ([line, metrics]) => {
          merged[line] = { ...(metrics ?? {}) };
        },
      );
    }
    return merged;
  }, [eepeEstimationsDoc]);

  const effectiveTotalModeConfigByLine =
    useMemo<EepeManualTotalModeConfigByLine>(() => {
      const merged: EepeManualTotalModeConfigByLine = {};
      manualLineOrder.forEach((lineLabel) => {
        const savedConfig =
          eepeEstimationsDoc?.totalModeConfigByLine?.[lineLabel];
        merged[lineLabel] = {
          autoAdjust: sanitizeEepeAutoAdjustConfig(savedConfig?.autoAdjust),
          maxByMetric: { ...(savedConfig?.maxByMetric ?? {}) },
          fixedByMetric: { ...(savedConfig?.fixedByMetric ?? {}) },
        };
      });
      return merged;
    }, [eepeEstimationsDoc?.totalModeConfigByLine, manualLineOrder]);

  useEffect(() => {
    if (!supportsEepeEstimasi) return;

    const fallbackMode = eepeEstimationsDoc?.mode ?? "total";
    const nextModes: EepeManualModeByLine = { ...defaultModeByLine };

    manualLineOrder.forEach((lineLabel) => {
      nextModes[lineLabel] =
        eepeEstimationsDoc?.modeByLine?.[lineLabel] ?? fallbackMode;
    });

    nextModes.TOTAL = eepeEstimationsDoc?.modeByLine?.TOTAL ?? "total";

    setLineEstimationModes(nextModes);
  }, [
    defaultModeByLine,
    eepeEstimationsDoc?.mode,
    eepeEstimationsDoc?.modeByLine,
    manualLineOrder,
      supportsEepeEstimasi,
  ]);

  useEffect(() => {
    if (!supportsEepeEstimasi) {
      return;
    }

    const nextInputs: Record<string, string> = {};
    manualLineOrder.forEach((lineLabel) => {
      const value = effectiveLineTotals[lineLabel];
      nextInputs[lineLabel] =
        typeof value === "number" && Number.isFinite(value)
          ? value.toFixed(2)
          : "";
    });
    const totalValue = effectiveLineTotals.TOTAL;
    nextInputs.TOTAL =
      typeof totalValue === "number" && Number.isFinite(totalValue)
        ? totalValue.toFixed(2)
        : "";
    setLineEstimationInputs(nextInputs);
  }, [effectiveLineTotals, manualLineOrder, supportsEepeEstimasi]);

  useEffect(() => {
    if (!supportsEepeEstimasi) {
      return;
    }

    const nextMetricInputs: Record<string, Record<string, string>> = {};
    manualLineOrder.forEach((lineLabel) => {
      const row: Record<string, string> = {};
      manualMetricOrder.forEach((metric) => {
        const value = effectiveMetricsByLine[lineLabel]?.[metric];
        row[metric] =
          typeof value === "number" && Number.isFinite(value)
            ? value.toFixed(2)
            : "";
      });
      nextMetricInputs[lineLabel] = row;
    });

    const totalRow: Record<string, string> = {};
    manualMetricOrder.forEach((metric) => {
      const value = effectiveMetricsByLine.TOTAL?.[metric];
      totalRow[metric] =
        typeof value === "number" && Number.isFinite(value)
          ? value.toFixed(2)
          : "";
    });
    nextMetricInputs.TOTAL = totalRow;

    setLineMetricEstimationInputs(nextMetricInputs);
  }, [
    effectiveMetricsByLine,
    manualLineOrder,
    manualMetricOrder,
    supportsEepeEstimasi,
  ]);

  useEffect(() => {
    if (!supportsEepeEstimasi) {
      return;
    }

    const nextAutoAdjustModes: Record<string, EepeManualAutoAdjustSourceMode> =
      {};
    const nextAutoAdjustPeriodKeys: Record<string, string> = {};
    const nextAutoAdjustYtdKeys: Record<string, string> = {};
    const nextMaxThresholdInputs: Record<string, Record<string, string>> = {};
    const nextFixedOverrideInputs: Record<string, Record<string, string>> = {};

    manualLineOrder.forEach((lineLabel) => {
      const config = effectiveTotalModeConfigByLine[lineLabel];
      nextAutoAdjustModes[lineLabel] = config?.autoAdjust?.mode ?? "off";
      nextAutoAdjustPeriodKeys[lineLabel] = config?.autoAdjust?.periodKey ?? "";
      nextAutoAdjustYtdKeys[lineLabel] = config?.autoAdjust?.ytdKey ?? "";

      const maxRow: Record<string, string> = {};
      const fixedRow: Record<string, string> = {};
      manualMetricOrder.forEach((metric) => {
        const value = config?.maxByMetric?.[metric];
        maxRow[metric] =
          typeof value === "number" && Number.isFinite(value)
            ? value.toFixed(2)
            : "";

        const fixedValue = config?.fixedByMetric?.[metric];
        fixedRow[metric] =
          typeof fixedValue === "number" && Number.isFinite(fixedValue)
            ? fixedValue.toFixed(2)
            : "";
      });
      nextMaxThresholdInputs[lineLabel] = maxRow;
      nextFixedOverrideInputs[lineLabel] = fixedRow;
    });

    setLineAutoAdjustSourceModeInputs(nextAutoAdjustModes);
    setLineAutoAdjustPeriodKeyInputs(nextAutoAdjustPeriodKeys);
    setLineAutoAdjustYtdKeyInputs(nextAutoAdjustYtdKeys);
    setLineMaxThresholdInputs(nextMaxThresholdInputs);
    setLineFixedOverrideInputs(nextFixedOverrideInputs);
  }, [
    effectiveTotalModeConfigByLine,
    manualLineOrder,
    manualMetricOrder,
    supportsEepeEstimasi,
  ]);

  const bpMonthKey = source === "bp" ? (data?.metadata.monthKey ?? null) : null;

  useEffect(() => {
    if (source !== "bp" || !bpMonthKey) {
      setBpEstimationDoc(null);
      setBpEstimationLoading(false);
      return;
    }

    setBpEstimationLoading(true);
    const unsub = subscribeBpBsEstimations(
      projectId,
      bpMonthKey,
      (doc) => {
        setBpEstimationDoc(doc);
        setBpEstimationLoading(false);
      },
      () => {
        setBpEstimationDoc(null);
        setBpEstimationLoading(false);
      },
    );

    return unsub;
  }, [bpMonthKey, projectId, source]);

  // Subscribe to BP metric visibility settings (per monthKey)
  useEffect(() => {
    if (source !== "bp" || !bpMonthKey) {
      setBpDisabledMetrics(new Set());
      return;
    }
    setBpMetricVisibilityLoading(true);
    const unsub = subscribeBpMetricVisibility(projectId, bpMonthKey, (doc) => {
      setBpDisabledMetrics(new Set(doc?.disabledMetrics ?? []));
      setBpMetricVisibilityLoading(false);
    });
    return unsub;
  }, [bpMonthKey, projectId, source]);

  const effectiveBpThresholds = useMemo<BpBsThresholds>(
    () => ({
      allu:
        typeof bpEstimationDoc?.alluThresholdPct === "number" &&
        Number.isFinite(bpEstimationDoc.alluThresholdPct)
          ? bpEstimationDoc.alluThresholdPct
          : 3,
      nonAllu:
        typeof bpEstimationDoc?.nonAlluThresholdPct === "number" &&
        Number.isFinite(bpEstimationDoc.nonAlluThresholdPct)
          ? bpEstimationDoc.nonAlluThresholdPct
          : 0.5,
    }),
    [bpEstimationDoc?.alluThresholdPct, bpEstimationDoc?.nonAlluThresholdPct],
  );

  useEffect(() => {
    if (source !== "bp") return;
    setBpAlluInput(effectiveBpThresholds.allu.toFixed(2));
    setBpNonAlluInput(effectiveBpThresholds.nonAllu.toFixed(2));
  }, [effectiveBpThresholds.allu, effectiveBpThresholds.nonAllu, source]);

  const sourceAoa = useMemo<CellValue[][]>(() => {
    if (!data?.aoa) return [];
    return data.aoa as CellValue[][];
  }, [data]);

  const preferredMonth = useMemo(() => {
    const monthKey = data?.metadata.monthKey ?? "";
    const match = monthKey.match(/^\d{4}-(\d{2})$/);
    if (!match) return undefined;
    const parsed = Number(match[1]);
    return Number.isFinite(parsed) ? parsed : undefined;
  }, [data?.metadata.monthKey]);

  const comparisonResult = useMemo(() => {
    if (!supportsEepeRejectComparison || eepeSubTab !== "reject-comparison") {
      return null;
    }
    if (!data?.aoa || !oeeData?.aoa) return null;
    return buildBsRejectComparison({
      oeeAoa: oeeData.aoa as CellValue[][],
      eepeAoa: data.aoa as CellValue[][],
      activeLineNumbers,
    });
  }, [
    activeLineNumbers,
    data?.aoa,
    eepeSubTab,
    oeeData?.aoa,
    supportsEepeRejectComparison,
  ]);

  const comparisonRows = useMemo<BsRejectComparisonRow[]>(
    () => comparisonResult?.rows ?? [],
    [comparisonResult?.rows],
  );

  const filteredComparisonRows = useMemo(
    () =>
      filterBsRejectComparisonRows(comparisonRows, {
        status: comparisonStatusFilter,
        hideMatched: hideMatchedRows,
        hideZero: hideZeroRows,
      }),
    [comparisonRows, comparisonStatusFilter, hideMatchedRows, hideZeroRows],
  );

  const isComparisonLoading = supportsEepeRejectComparison ? loading || oeeLoading : false;

  const comparisonExportAoa = useMemo<CellValue[][]>(() => {
    const header: CellValue[] = [
      "Tanggal",
      "Line",
      "Reject OEE",
      "TOTAL BS EEPE",
      "Selisih",
      "Status",
      "Catatan",
      "Jumlah Row OEE",
      "Jumlah Row EEPE",
    ];

    if (filteredComparisonRows.length === 0) {
      return [header];
    }

    const rows = filteredComparisonRows.map<CellValue[]>((row) => [
      row.dateKey,
      row.lineLabel,
      row.oeeRejects,
      row.eepeTotalBs,
      row.gap,
      getComparisonStatusLabel(row.status),
      row.notes.length > 0 ? row.notes.join("; ") : "",
      row.oeeRowCount,
      row.eepeRowCount,
    ]);

    return [header, ...rows];
  }, [filteredComparisonRows]);

  useEffect(() => {
    if (!isEepePanel) {
      setEepeSubTab("processing");
    }
  }, [isEepePanel]);

  const previewBpThresholds = useMemo<BpBsThresholds>(() => {
    const parseWithFallback = (raw: string, fallback: number) => {
      const normalized = raw.trim();
      if (!normalized) return fallback;
      const parsed = Number.parseFloat(normalized.replace(/,/g, "."));
      if (!Number.isFinite(parsed) || parsed < 0) return fallback;
      return parsed;
    };

    return {
      allu: parseWithFallback(bpAlluInput, effectiveBpThresholds.allu),
      nonAllu: parseWithFallback(bpNonAlluInput, effectiveBpThresholds.nonAllu),
    };
  }, [
    bpAlluInput,
    bpNonAlluInput,
    effectiveBpThresholds.allu,
    effectiveBpThresholds.nonAllu,
  ]);

  const previewLineTotals = useMemo<EepeManualLineTotals>(() => {
    const nextTotals: EepeManualLineTotals = { ...effectiveLineTotals };
    if (!supportsEepeEstimasi) return nextTotals;

    manualLineOrder.forEach((lineLabel) => {
      const fallback =
        nextTotals[lineLabel] ?? defaultLineTotals[lineLabel] ?? 0;
      nextTotals[lineLabel] = parseLineTotalInput(
        lineEstimationInputs[lineLabel] ?? "",
        fallback,
      );
    });

    if ((lineEstimationModes.TOTAL ?? "total") === "per-metric") {
      const totalMetricsRow = lineMetricEstimationInputs.TOTAL ?? {};
      nextTotals.TOTAL = Number(
        manualMetricOrder
          .reduce((sum, metric) => {
            const parsedValue = parseMetricInput(totalMetricsRow[metric] ?? "");
            return parsedValue === null ? sum : sum + parsedValue;
          }, 0)
          .toFixed(2),
      );
    } else {
      const totalFallback =
        typeof nextTotals.TOTAL === "number" && Number.isFinite(nextTotals.TOTAL)
          ? nextTotals.TOTAL
          : 0;
      nextTotals.TOTAL = parseLineTotalInput(
        lineEstimationInputs.TOTAL ?? "",
        totalFallback,
      );
    }

    return nextTotals;
  }, [
    defaultLineTotals,
    effectiveLineTotals,
    lineEstimationModes,
    lineEstimationInputs,
    lineMetricEstimationInputs,
    manualLineOrder,
    manualMetricOrder,
    supportsEepeEstimasi,
  ]);

  const previewMetricsByLine = useMemo<EepeManualMetricsByLine>(() => {
    if (!supportsEepeEstimasi) return {};

    const next: EepeManualMetricsByLine = {};
    manualLineOrder.forEach((lineLabel) => {
      const row = lineMetricEstimationInputs[lineLabel] ?? {};
      const parsed: Record<string, number> = {};
      manualMetricOrder.forEach((metric) => {
        const parsedValue = parseMetricInput(row[metric] ?? "");
        if (parsedValue !== null) {
          parsed[metric] = parsedValue;
        }
      });
      next[lineLabel] = parsed;
    });

    const totalMode = lineEstimationModes.TOTAL ?? "total";
    const totalRow = lineMetricEstimationInputs.TOTAL ?? {};
    const totalParsed: Record<string, number> = {};
    manualMetricOrder.forEach((metric) => {
      const parsedValue = parseMetricInput(totalRow[metric] ?? "");
      if (parsedValue !== null) {
        totalParsed[metric] = parsedValue;
      }
    });

    if (totalMode === "per-metric") {
      next.TOTAL = totalParsed;
    }

    return next;
  }, [
    lineEstimationModes,
    lineMetricEstimationInputs,
    manualLineOrder,
    manualMetricOrder,
    supportsEepeEstimasi,
  ]);

  const previewTotalModeConfigByLine =
    useMemo<EepeManualTotalModeConfigByLine>(() => {
      if (!supportsEepeEstimasi) return {};

      const next: EepeManualTotalModeConfigByLine = {};
      manualLineOrder.forEach((lineLabel) => {
        const maxByMetric: Record<string, number> = {};
        const fixedByMetric: Record<string, number> = {};
        const maxRow = lineMaxThresholdInputs[lineLabel] ?? {};
        const fixedRow = lineFixedOverrideInputs[lineLabel] ?? {};

        manualMetricOrder.forEach((metric) => {
          const parsedValue = parseMetricInput(maxRow[metric] ?? "");
          if (parsedValue !== null && parsedValue >= 0) {
            maxByMetric[metric] = parsedValue;
          }

          const fixedValue = parseMetricInput(fixedRow[metric] ?? "");
          if (fixedValue !== null && fixedValue >= 0) {
            fixedByMetric[metric] = fixedValue;
          }
        });

        next[lineLabel] = {
          autoAdjust: sanitizeEepeAutoAdjustConfig({
            mode: lineAutoAdjustSourceModeInputs[lineLabel] ?? "off",
            periodKey: lineAutoAdjustPeriodKeyInputs[lineLabel],
            ytdKey: lineAutoAdjustYtdKeyInputs[lineLabel],
          }),
          maxByMetric,
          fixedByMetric,
        };
      });

      return next;
    }, [
      lineAutoAdjustPeriodKeyInputs,
      lineAutoAdjustSourceModeInputs,
      lineAutoAdjustYtdKeyInputs,
      lineFixedOverrideInputs,
      lineMaxThresholdInputs,
      manualLineOrder,
      manualMetricOrder,
      supportsEepeEstimasi,
    ]);

  const bpDerived = useMemo(
    () =>
      source === "bp"
        ? buildBpProcessingDerivedResult({
            sourceAoa,
            cutoffDay,
            preferredMonth,
            previewBpThresholds,
            columnVisibility,
            hideEmptyRows,
            bpDisplayMode,
            sectionModeLine,
            sectionModeTotal,
            showBpSummaryMetrics,
            showBpLineSeparator,
            filterBpTitleRows: insertBpTitleRows,
            insertBlankRowBetweenBpLines,
            disabledMetrics: bpDisabledMetrics.size > 0 ? bpDisabledMetrics : undefined,
          })
        : null,
    [
      bpDisabledMetrics,
      bpDisplayMode,
      columnVisibility,
      cutoffDay,
      hideEmptyRows,
      preferredMonth,
      previewBpThresholds,
      sectionModeLine,
      sectionModeTotal,
      showBpLineSeparator,
      showBpSummaryMetrics,
      source,
      sourceAoa,
    ],
  );

  // Debounced estimation inputs — prevents eepeDerived from recalculating on every keystroke.
  // The live inputs are still used for UI display; only the derived computation is delayed.
  const [debouncedPreviewLineTotals, setDebouncedPreviewLineTotals] =
    useState<EepeManualLineTotals>(previewLineTotals);
  const [debouncedPreviewMetricsByLine, setDebouncedPreviewMetricsByLine] =
    useState<EepeManualMetricsByLine>(previewMetricsByLine);
  const [
    debouncedPreviewTotalModeConfigByLine,
    setDebouncedPreviewTotalModeConfigByLine,
  ] = useState<EepeManualTotalModeConfigByLine>(previewTotalModeConfigByLine);
  const [debouncedLineEstimationModes, setDebouncedLineEstimationModes] =
    useState<EepeManualModeByLine>(lineEstimationModes);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedPreviewLineTotals(previewLineTotals);
    }, 300);
    return () => clearTimeout(timer);
  }, [previewLineTotals]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedPreviewMetricsByLine(previewMetricsByLine);
    }, 300);
    return () => clearTimeout(timer);
  }, [previewMetricsByLine]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedPreviewTotalModeConfigByLine(previewTotalModeConfigByLine);
    }, 300);
    return () => clearTimeout(timer);
  }, [previewTotalModeConfigByLine]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedLineEstimationModes(lineEstimationModes);
    }, 300);
    return () => clearTimeout(timer);
  }, [lineEstimationModes]);

  const eepeDerived = useMemo(
    () =>
      isEepePanel
        ? buildEepeProcessingDerivedResult({
            sourceAoa,
            cutoffDay,
            preferredMonth,
            previewLineTotals: debouncedPreviewLineTotals,
            lineEstimationModes: debouncedLineEstimationModes,
            previewMetricsByLine: debouncedPreviewMetricsByLine,
            previewTotalModeConfigByLine: debouncedPreviewTotalModeConfigByLine,
            snapEnabledByLine: snapToStepByLine,
            columnVisibility,
            hideEmptyRows,
            eepeDisplayMode,
            eepeRasaMode,
            showEepeInputOutput,
            eepeTotalPlacement,
            showEepeLineSeparator,
            includeEstimasi: supportsEepeEstimasi,
            transformEepeAoaForDisplay,
            reorderEepeTotalRows,
            insertBlankRowBetweenEepeLines,
            insertEepeTitleRows,
          })
        : null,
    [
      columnVisibility,
      cutoffDay,
      debouncedLineEstimationModes,
      debouncedPreviewLineTotals,
      debouncedPreviewMetricsByLine,
      debouncedPreviewTotalModeConfigByLine,
      snapToStepByLine,
      eepeDisplayMode,
      eepeRasaMode,
      eepeTotalPlacement,
      hideEmptyRows,
      preferredMonth,
      showEepeInputOutput,
      showEepeLineSeparator,
      isEepePanel,
      sourceAoa,
      supportsEepeEstimasi,
    ],
  );
  const selectedReferenceMetricsByLine = useMemo(() => {
    if (!supportsEepeEstimasi || eepeSubTab !== "estimation") return {};

    const cache = new Map<
      string,
      Record<string, Partial<Record<string, number>>>
    >();
    const byLine: Record<string, Partial<Record<string, number>>> = {};

    manualLineOrder.forEach((lineLabel) => {
      const autoAdjust = previewTotalModeConfigByLine[lineLabel]?.autoAdjust;
      const cacheKey = `${autoAdjust?.mode ?? "off"}|${autoAdjust?.periodKey ?? ""}|${autoAdjust?.ytdKey ?? ""}`;

      if (!cache.has(cacheKey)) {
        cache.set(
          cacheKey,
          getEepeManualReferenceMetricsByLine(
            eepeDerived?.aoaWithTotalGroup ?? [],
            autoAdjust,
          ),
        );
      }

      byLine[lineLabel] = cache.get(cacheKey)?.[lineLabel] ?? {};
    });

    return byLine;
  }, [
    eepeDerived?.aoaWithTotalGroup,
    eepeSubTab,
    manualLineOrder,
    previewTotalModeConfigByLine,
    supportsEepeEstimasi,
  ]);
  const aoaWithAggregates = useMemo(
    () => bpDerived?.aoaWithAggregates ?? [],
    [bpDerived],
  );

  // Extract grouped metric list from BP aggregated data (for Settings tab)
  const bpMetricGroups = useMemo<BpMetricGroup[]>(() => {
    if (source !== "bp" || aoaWithAggregates.length === 0) return [];
    return buildBpMetricGroups(aoaWithAggregates, 3);
  }, [source, aoaWithAggregates]);

  const bpAllMetricKeys = useMemo(
    () => getAllBpMetricKeys(bpMetricGroups),
    [bpMetricGroups],
  );
  const aoaWithEepeEstimasi = useMemo(
    () => eepeDerived?.aoaWithEstimasi ?? [],
    [eepeDerived],
  );

  // Extract the actual distributed TOTAL BS% per line from the estimasi column
  // in the processed AoA. This is used to show accuracy feedback next to the
  // target input — how close the algorithm got to the user's target.
  const distributedEstimationTotalsByLine = useMemo<
    Record<string, number | null>
  >(() => {
    if (aoaWithEepeEstimasi.length === 0) return {};
    const extracted =
      extractEepeManualEstimationsFromTable(aoaWithEepeEstimasi);
    const result: Record<string, number | null> = {};
    Object.entries(extracted.totalsByLine).forEach(([lineLabel, value]) => {
      if (lineLabel === "TOTAL") return;
      result[lineLabel] =
        typeof value === "number" && Number.isFinite(value) ? value : null;
    });
    return result;
  }, [aoaWithEepeEstimasi]);

  const missingBaselineLines = eepeDerived?.missingBaselineLines ?? [];
  const estimationWarningsByLine: Record<string, EepeManualEstimationNotice[]> =
    eepeDerived?.warningsByLine ?? {};
  const referenceHeaderOptions: EepeManualReferenceHeaderOptions =
    eepeDerived?.referenceHeaderOptions ?? { periodKeys: [], ytdKeys: [] };

  // Stable per-field setters for estimation card — prevents memoized cards from
  // re-rendering due to inline arrow functions in the render loop.
  const handleLineEstimationTotalChange = useCallback(
    (lineLabel: string, value: string) => {
      setLineEstimationInputs((prev) => ({ ...prev, [lineLabel]: value }));
    },
    [],
  );
  const handleAutoAdjustSourceModeChange = useCallback(
    (
      lineLabel: string,
      nextMode: EepeManualAutoAdjustSourceMode,
      firstPeriodKey: string,
      firstYtdKey: string,
    ) => {
      setLineAutoAdjustSourceModeInputs((prev) => ({
        ...prev,
        [lineLabel]: nextMode,
      }));
      if (nextMode === "period") {
        setLineAutoAdjustPeriodKeyInputs((prev) => ({
          ...prev,
          [lineLabel]: prev[lineLabel] || firstPeriodKey,
        }));
      }
      if (nextMode === "ytd") {
        setLineAutoAdjustYtdKeyInputs((prev) => ({
          ...prev,
          [lineLabel]: prev[lineLabel] || firstYtdKey,
        }));
      }
    },
    [],
  );
  const handleAutoAdjustPeriodKeyChange = useCallback(
    (lineLabel: string, value: string) => {
      setLineAutoAdjustPeriodKeyInputs((prev) => ({
        ...prev,
        [lineLabel]: value,
      }));
    },
    [],
  );
  const handleAutoAdjustYtdKeyChange = useCallback(
    (lineLabel: string, value: string) => {
      setLineAutoAdjustYtdKeyInputs((prev) => ({
        ...prev,
        [lineLabel]: value,
      }));
    },
    [],
  );
  const handleFixedOverrideChange = useCallback(
    (lineLabel: string, metric: string, value: string) => {
      setLineFixedOverrideInputs((prev) => ({
        ...prev,
        [lineLabel]: { ...(prev[lineLabel] ?? {}), [metric]: value },
      }));
    },
    [],
  );
  const handleMaxThresholdChange = useCallback(
    (lineLabel: string, metric: string, value: string) => {
      setLineMaxThresholdInputs((prev) => ({
        ...prev,
        [lineLabel]: { ...(prev[lineLabel] ?? {}), [metric]: value },
      }));
    },
    [],
  );
  const handleMetricEstimationChange = useCallback(
    (lineLabel: string, metric: string, value: string) => {
      setLineMetricEstimationInputs((prev) => ({
        ...prev,
        [lineLabel]: { ...(prev[lineLabel] ?? {}), [metric]: value },
      }));
    },
    [],
  );

  const activeColumnVisibilityCount = useMemo(
    () => Object.values(columnVisibility).filter(Boolean).length,
    [columnVisibility],
  );
  const handleColumnVisibilityChange = useCallback(
    (key: keyof BsColumnVisibility, checked: boolean) => {
      setColumnVisibility((prev) => {
        if (!checked && prev[key] && activeColumnVisibilityCount <= 1) {
          return prev;
        }
        return { ...prev, [key]: checked };
      });
    },
    [activeColumnVisibilityCount],
  );
  const lineModeSummary = useMemo(() => {
    const totalCount = manualLineOrder.filter(
      (lineLabel) => (lineEstimationModes[lineLabel] ?? "total") === "total",
    ).length;
    const perMetricCount = manualLineOrder.length - totalCount;
    return { totalCount, perMetricCount };
  }, [lineEstimationModes, manualLineOrder]);
  const filteredAoa = useMemo(() => {
    if (source === "bp") {
      return bpDerived?.filteredAoa ?? [];
    }

    const nextAoa = eepeDerived?.filteredAoa ?? [];
    const pershiftPivotSourceAoa = eepeDerived?.aoaWithTotalGroup ?? nextAoa;
    return source === "eepe-manual-pershift"
      ? pivotEepeManualPershiftDisplayAoa(pershiftPivotSourceAoa)
      : nextAoa;
  }, [
    bpDerived?.filteredAoa,
    eepeDerived?.aoaWithTotalGroup,
    eepeDerived?.filteredAoa,
    source,
  ]);

  const hiddenRowCount = Math.max(
    0,
    (source === "bp" ? aoaWithAggregates.length : aoaWithEepeEstimasi.length) -
      filteredAoa.length,
  );
  const visibleCutoffDayCount =
    source === "bp"
      ? (bpDerived?.visibleCutoffDayCount ?? 0)
      : (eepeDerived?.visibleCutoffDayCount ?? 0);

  const defaultSheetName =
    source === "bp"
      ? "BP_BS"
      : source === "eepe-manual-pershift"
        ? "EEPE_MANUAL_PERSHIFT_MONTHLY"
        : "EEPE_MANUAL_MONTHLY";

  const gridViewModel = useMemo(
    () =>
      buildLightweightSheetPreviewModel(
        filteredAoa,
        data?.metadata.sheetName || defaultSheetName,
      ),
    [data?.metadata.sheetName, defaultSheetName, filteredAoa],
  );
  const preview = gridViewModel.preview;
  const tableModel = gridViewModel.tableModel;

  useEffect(() => {
    setColumnWidths([]);
    setJumpRowInput("");
    setJumpColInput("");
  }, [columnVisibility, cutoffDay, hideEmptyRows, source]);

  const eepeSchema = useMemo(
    () => resolveEepeManualSchema(filteredAoa),
    [filteredAoa],
  );
  const bpMetricHeaderRowIndex = useMemo(
    () => findBpMetricHeaderRowIndex(filteredAoa),
    [filteredAoa],
  );
  const bpHeaderRows = Math.max(3, bpMetricHeaderRowIndex + 1);
  const rowTintClassByIndex = useMemo(
    () =>
      filteredAoa.map((row, rowIndex) => {
        if (source === "bp") {
          if (rowIndex < bpMetricHeaderRowIndex)
            return getBsRowTintClass("header-light");
          if (rowIndex === bpMetricHeaderRowIndex)
            return getBsRowTintClass("header-medium");
          return getBsRowTintClass(getBsDataRowTint(row ?? []));
        }

        const headerLastRowIndex = eepeSchema.headerRows - 1;
        if (rowIndex < headerLastRowIndex)
          return getBsRowTintClass("header-light");
        if (rowIndex === headerLastRowIndex)
          return getBsRowTintClass("header-medium");

        if (eepeSchema.rasaCol !== null) {
          const lineLabel = String(row?.[eepeSchema.lineCol] ?? "")
            .trim()
            .toUpperCase();
          if (lineLabel === "TOTAL") return getBsRowTintClass("total");
          const rasa = String(row?.[eepeSchema.rasaCol] ?? "")
            .trim()
            .toUpperCase();
          if (rasa === "TOTAL") return getBsRowTintClass("subtotal");
        }

        return "";
      }),
    [
      bpMetricHeaderRowIndex,
      eepeSchema.headerRows,
      eepeSchema.lineCol,
      eepeSchema.rasaCol,
      filteredAoa,
      source,
    ],
  );

  const getRowClassName = useCallback(
    (rowIndex: number) => rowTintClassByIndex[rowIndex] ?? "",
    [rowTintClassByIndex],
  );

  const grandColIndex = useMemo(
    () =>
      (filteredAoa[0] ?? []).findIndex(
        (value) => String(value ?? "").trim() === "GRAND",
      ),
    [filteredAoa],
  );
  const eepeHeaderTintByColIndex = useMemo(() => {
    if (!isEepePanel) return new Map<number, string>();

    const metricHeaderRowIndex = Math.max(0, eepeSchema.headerRows - 1);
    const headerRow = filteredAoa[metricHeaderRowIndex] ?? [];
    const tintByCol = new Map<number, string>();

    for (let colIndex = eepeSchema.dataStartCol; colIndex < headerRow.length; colIndex += 1) {
      const headerVal = String(headerRow[colIndex] ?? "").trim();
      if (isPeriodLabel(headerVal)) {
        tintByCol.set(colIndex, getBsCellTintClass("period"));
      } else if (headerVal.startsWith("YTD")) {
        tintByCol.set(colIndex, getBsCellTintClass("ytd"));
      } else if (headerVal === "GRAND") {
        tintByCol.set(colIndex, getBsCellTintClass("grand"));
      }
    }

    return tintByCol;
  }, [eepeSchema.dataStartCol, eepeSchema.headerRows, filteredAoa, isEepePanel]);
  const eepeEstimasiComparisonRows = useMemo(() => {
    if (
      !supportsEepeEstimasi ||
      eepeSchema.rasaCol === null ||
      eepeSchema.estimasiCol === null
    ) {
      return new Map<number, number | null>();
    }

    const comparisonRows = new Map<number, number | null>();
    const rasaCol = eepeSchema.rasaCol;
    const estimasiCol = eepeSchema.estimasiCol;
    filteredAoa.forEach((row, rowIndex) => {
      const rasa = String(row?.[rasaCol] ?? "").trim().toUpperCase();
      const unit =
        eepeSchema.unitCol !== null
          ? String(row?.[eepeSchema.unitCol] ?? "").trim().toUpperCase()
          : "";
      if (rasa === "TOTAL" && unit === "%") {
        comparisonRows.set(
          rowIndex,
          parsePercentValue(row?.[estimasiCol] ?? null),
        );
      }
    });

    return comparisonRows;
  }, [
    eepeSchema.estimasiCol,
    eepeSchema.rasaCol,
    eepeSchema.unitCol,
    filteredAoa,
    supportsEepeEstimasi,
  ]);

  const getCellClassName = useCallback(
    (rowIndex: number, colIndex: number) => {
      if (source === "bp") {
        return getBsCellTintClass(
          getBpCellTint(
            filteredAoa,
            rowIndex,
            colIndex,
            grandColIndex,
            bpMetricHeaderRowIndex,
          ),
        );
      }

      if (colIndex < eepeSchema.dataStartCol) return "";
      if (rowIndex < eepeSchema.headerRows) {
        const metricHeaderRowIndex = Math.max(0, eepeSchema.headerRows - 1);
        if (rowIndex < metricHeaderRowIndex) return "";
        return eepeHeaderTintByColIndex.get(colIndex) ?? "";
      }

      const estimasi = eepeEstimasiComparisonRows.get(rowIndex);
      if (estimasi !== undefined) {
        const actual = parsePercentValue(filteredAoa[rowIndex]?.[colIndex] ?? null);
        const tint = getEstimasiComparisonTint(actual, estimasi);
        if (tint !== "none") {
          return getBsCellTintClass(tint);
        }
      }

      return "";
    },
    [
      bpMetricHeaderRowIndex,
      eepeSchema.dataStartCol,
      eepeSchema.headerRows,
      eepeEstimasiComparisonRows,
      eepeHeaderTintByColIndex,
      filteredAoa,
      grandColIndex,
      source,
    ],
  );

  function parseLineTotalInput(raw: string, fallback: number) {
    const normalized = raw.trim();
    if (!normalized) {
      return fallback;
    }

    const parsed = Number.parseFloat(normalized.replace(/,/g, "."));
    if (!Number.isFinite(parsed) || parsed < 0) {
      return fallback;
    }

    return parsed;
  }

  function parseBpThresholdInput(raw: string, fallback: number) {
    const normalized = raw.trim();
    if (!normalized) {
      return fallback;
    }

    const parsed = Number.parseFloat(normalized.replace(/,/g, "."));
    if (!Number.isFinite(parsed) || parsed < 0) {
      return fallback;
    }

    return parsed;
  }

  const handleLineEstimationModeChange = useCallback(
    (lineLabel: string, nextMode: EepeManualEstimationMode) => {
      const currentMode = lineEstimationModes[lineLabel] ?? "total";
      if (currentMode === nextMode) {
        return;
      }

      if (
        supportsEepeEstimasi &&
        currentMode === "total" &&
        nextMode === "per-metric"
      ) {
        const extracted =
          extractEepeManualEstimationsFromTable(aoaWithEepeEstimasi);
        const extractedMetrics = extracted.metricsByLine[lineLabel] ?? {};
        const extractedTotal = extracted.totalsByLine[lineLabel];

        if (
          typeof extractedTotal === "number" &&
          Number.isFinite(extractedTotal)
        ) {
          setLineEstimationInputs((prev) => ({
            ...prev,
            [lineLabel]: extractedTotal.toFixed(2),
          }));
        }

        if (Object.keys(extractedMetrics).length > 0) {
          setLineMetricEstimationInputs((prev) => {
            const nextRow = { ...(prev[lineLabel] ?? {}) };
            Object.entries(extractedMetrics).forEach(([metric, value]) => {
              if (typeof value === "number" && Number.isFinite(value)) {
                nextRow[metric] = value.toFixed(2);
              }
            });

            return {
              ...prev,
              [lineLabel]: nextRow,
            };
          });
        }
      }

      setLineEstimationModes((prev) => ({
        ...prev,
        [lineLabel]: nextMode,
      }));
    },
    [aoaWithEepeEstimasi, lineEstimationModes, supportsEepeEstimasi],
  );

  async function handleSaveBpEstimations() {
    if (source !== "bp" || !bpMonthKey || !user) {
      return;
    }

    const payload: BpBsThresholds = {
      allu: parseBpThresholdInput(bpAlluInput, effectiveBpThresholds.allu),
      nonAllu: parseBpThresholdInput(
        bpNonAlluInput,
        effectiveBpThresholds.nonAllu,
      ),
    };

    setIsSavingBpEstimation(true);
    const { error } = await saveBpBsEstimations(projectId, {
      monthKey: bpMonthKey,
      alluThresholdPct: payload.allu,
      nonAlluThresholdPct: payload.nonAllu,
      updatedBy: {
        uid: user.uid,
        fullName: userProfile?.fullName ?? undefined,
      },
    });
    setIsSavingBpEstimation(false);

    if (error) {
      toast.error("Gagal menyimpan estimasi BP", { description: error });
      return;
    }

    toast.success("Estimasi BP berhasil disimpan");
  }

  function handleResetBpEstimations() {
    setBpAlluInput("3.00");
    setBpNonAlluInput("0.50");
  }

  const handleSaveEstimations = useCallback(async () => {
    if (!supportsEepeEstimasi || !manualMonthKey || !user) {
      return;
    }

    const nextTotals: EepeManualLineTotals = { ...previewLineTotals };
    const nextMetrics: Record<string, Record<string, number>> = {};
    const nextTotalModeConfigByLine: EepeManualTotalModeConfigByLine = {};

    manualLineOrder.forEach((lineLabel) => {
      const sanitizedAutoAdjust = sanitizeEepeAutoAdjustConfig(
        previewTotalModeConfigByLine[lineLabel]?.autoAdjust,
      );

      nextTotalModeConfigByLine[lineLabel] = {
        autoAdjust: sanitizedAutoAdjust,
        maxByMetric: {
          ...(previewTotalModeConfigByLine[lineLabel]?.maxByMetric ?? {}),
        },
        fixedByMetric: {
          ...(previewTotalModeConfigByLine[lineLabel]?.fixedByMetric ?? {}),
        },
      };

      if ((lineEstimationModes[lineLabel] ?? "total") !== "per-metric") {
        return;
      }

      const row = previewMetricsByLine[lineLabel] ?? {};
      const cleanRow: Record<string, number> = {};
      Object.entries(row).forEach(([metric, value]) => {
        if (typeof value === "number" && Number.isFinite(value)) {
          cleanRow[metric] = value;
        }
      });
      nextMetrics[lineLabel] = cleanRow;
    });

    if ((lineEstimationModes.TOTAL ?? "total") === "per-metric") {
      const totalRow = previewMetricsByLine.TOTAL ?? {};
      const cleanTotalRow: Record<string, number> = {};
      Object.entries(totalRow).forEach(([metric, value]) => {
        if (typeof value === "number" && Number.isFinite(value)) {
          cleanTotalRow[metric] = value;
        }
      });

      if (Object.keys(cleanTotalRow).length > 0) {
        nextMetrics.TOTAL = cleanTotalRow;
      }
    }

    const allModes = manualLineOrder.map(
      (lineLabel) => lineEstimationModes[lineLabel] ?? "total",
    );
    const legacyMode: EepeManualEstimationMode = allModes.every(
      (mode) => mode === "per-metric",
    )
      ? "per-metric"
      : "total";

    const modeByLine: EepeManualModeByLine = { ...defaultModeByLine };
    manualLineOrder.forEach((lineLabel) => {
      modeByLine[lineLabel] = lineEstimationModes[lineLabel] ?? "total";
    });
    modeByLine.TOTAL = lineEstimationModes.TOTAL ?? "total";

    setIsSavingEstimations(true);
    const { error } = await saveEepeManualEstimations(projectId, {
      monthKey: manualMonthKey,
      mode: legacyMode,
      modeByLine,
      totalsByLine: nextTotals,
      metricsByLine: nextMetrics,
      totalModeConfigByLine: nextTotalModeConfigByLine,
      updatedBy: {
        uid: user.uid,
        fullName: userProfile?.fullName ?? undefined,
      },
    });
    setIsSavingEstimations(false);

    if (error) {
      toast.error("Gagal menyimpan estimasi EEPE Manual", {
        description: error,
      });
      return;
    }

    toast.success("Estimasi EEPE Manual berhasil disimpan");
  }, [
    defaultModeByLine,
    lineEstimationModes,
    manualLineOrder,
    manualMonthKey,
    previewLineTotals,
    previewMetricsByLine,
    previewTotalModeConfigByLine,
    projectId,
    supportsEepeEstimasi,
    user,
    userProfile?.fullName,
  ]);

  const handleResetEstimationsToDefault = useCallback(() => {
    const nextInputs: Record<string, string> = {};
    const nextMetricInputs: Record<string, Record<string, string>> = {};
    const nextAutoAdjustModes: Record<string, EepeManualAutoAdjustSourceMode> =
      {};
    const nextAutoAdjustPeriodKeys: Record<string, string> = {};
    const nextAutoAdjustYtdKeys: Record<string, string> = {};
    const nextMaxThresholdInputs: Record<string, Record<string, string>> = {};
    const nextFixedOverrideInputs: Record<string, Record<string, string>> = {};
    manualLineOrder.forEach((lineLabel) => {
      nextAutoAdjustModes[lineLabel] = "off";
      nextAutoAdjustPeriodKeys[lineLabel] = "";
      nextAutoAdjustYtdKeys[lineLabel] = "";
      const maxRow: Record<string, string> = {};
      const fixedRow: Record<string, string> = {};
      manualMetricOrder.forEach((metric) => {
        maxRow[metric] = "";
        fixedRow[metric] = "";
      });
      nextMaxThresholdInputs[lineLabel] = maxRow;
      nextFixedOverrideInputs[lineLabel] = fixedRow;

      if ((lineEstimationModes[lineLabel] ?? "total") === "per-metric") {
        const row: Record<string, string> = {};
        manualMetricOrder.forEach((metric) => {
          const value = defaultMetricsByLine[lineLabel]?.[metric];
          row[metric] =
            typeof value === "number" && Number.isFinite(value)
              ? value.toFixed(2)
              : "";
        });
        nextMetricInputs[lineLabel] = row;
        return;
      }

      const value = defaultLineTotals[lineLabel];
      nextInputs[lineLabel] =
        typeof value === "number" && Number.isFinite(value)
          ? value.toFixed(2)
          : "";
    });
    if ((lineEstimationModes.TOTAL ?? "total") === "per-metric") {
      const totalRow: Record<string, string> = {};
      manualMetricOrder.forEach((metric) => {
        totalRow[metric] = "";
      });
      nextMetricInputs.TOTAL = totalRow;
    }
    nextInputs.TOTAL = "";
    setLineEstimationInputs(nextInputs);
    setLineMetricEstimationInputs((prev) => ({ ...prev, ...nextMetricInputs }));
    setLineAutoAdjustSourceModeInputs(nextAutoAdjustModes);
    setLineAutoAdjustPeriodKeyInputs(nextAutoAdjustPeriodKeys);
    setLineAutoAdjustYtdKeyInputs(nextAutoAdjustYtdKeys);
    setLineMaxThresholdInputs(nextMaxThresholdInputs);
    setLineFixedOverrideInputs(nextFixedOverrideInputs);
  }, [
    defaultLineTotals,
    defaultMetricsByLine,
    lineEstimationModes,
    manualLineOrder,
    manualMetricOrder,
  ]);

  const handleLoadEstimationsFromTable = useCallback(async () => {
    if (!supportsEepeEstimasi) return;

    setIsLoadingEstimationsFromTable(true);
    await new Promise((resolve) => setTimeout(resolve, 0));

    const extracted =
      extractEepeManualEstimationsFromTable(aoaWithEepeEstimasi);
    const loadedLineCount = new Set([
      ...Object.keys(extracted.metricsByLine),
      ...Object.keys(extracted.totalsByLine).filter(
        (lineLabel) => lineLabel !== "TOTAL",
      ),
    ]).size;

    if (loadedLineCount === 0) {
      setIsLoadingEstimationsFromTable(false);
      toast.error("Tidak ada estimasi yang bisa di-load dari tabel", {
        description:
          "Pastikan kolom Estimasi sudah terisi pada tabel Pengolahan BS.",
      });
      return;
    }

    // Load total estimations from AoA (visible column values)
    setLineEstimationInputs((prev) => {
      const next = { ...prev };
      Object.entries(extracted.totalsByLine).forEach(([lineLabel, value]) => {
        if (typeof value === "number" && Number.isFinite(value)) {
          next[lineLabel] = value.toFixed(2);
        }
      });
      return next;
    });

    // Load per-metric estimations from AoA for lines in per-metric mode
    setLineMetricEstimationInputs((prev) => {
      const next = { ...prev };
      Object.entries(extracted.metricsByLine).forEach(
        ([lineLabel, metrics]) => {
          // Use functional updater form to safely access current lineEstimationModes
          // without needing it in the outer closure (avoids stale closure issue)
          if (
            (lineEstimationModes[lineLabel] ?? "total") !== "per-metric"
          ) {
            return;
          }

          const currentRow = { ...(next[lineLabel] ?? {}) };
          Object.entries(metrics).forEach(([metric, value]) => {
            if (typeof value === "number" && Number.isFinite(value)) {
              currentRow[metric] = value.toFixed(2);
            }
          });
          next[lineLabel] = currentRow;
        },
      );
      return next;
    });

    // Restore config settings (autoAdjust, maxThreshold, fixedOverride) from
    // the saved Firestore document if available. These settings are not stored
    // in the AoA, so we read them back from eepeEstimationsDoc.
    if (eepeEstimationsDoc !== null) {
      const savedConfig = eepeEstimationsDoc.totalModeConfigByLine ?? {};

      setLineAutoAdjustSourceModeInputs((prev) => {
        const next = { ...prev };
        Object.entries(savedConfig).forEach(([lineLabel, config]) => {
          const mode = config.autoAdjust?.mode ?? "off";
          next[lineLabel] = mode;
        });
        return next;
      });

      setLineAutoAdjustPeriodKeyInputs((prev) => {
        const next = { ...prev };
        Object.entries(savedConfig).forEach(([lineLabel, config]) => {
          next[lineLabel] = config.autoAdjust?.periodKey ?? "";
        });
        return next;
      });

      setLineAutoAdjustYtdKeyInputs((prev) => {
        const next = { ...prev };
        Object.entries(savedConfig).forEach(([lineLabel, config]) => {
          next[lineLabel] = config.autoAdjust?.ytdKey ?? "";
        });
        return next;
      });

      setLineMaxThresholdInputs((prev) => {
        const next = { ...prev };
        Object.entries(savedConfig).forEach(([lineLabel, config]) => {
          const caps = config.maxByMetric ?? {};
          const currentRow = { ...(next[lineLabel] ?? {}) };
          Object.entries(caps).forEach(([metric, value]) => {
            if (typeof value === "number" && Number.isFinite(value)) {
              currentRow[metric] = value.toFixed(2);
            }
          });
          next[lineLabel] = currentRow;
        });
        return next;
      });

      setLineFixedOverrideInputs((prev) => {
        const next = { ...prev };
        Object.entries(savedConfig).forEach(([lineLabel, config]) => {
          const fixed = config.fixedByMetric ?? {};
          const currentRow = { ...(next[lineLabel] ?? {}) };
          Object.entries(fixed).forEach(([metric, value]) => {
            if (typeof value === "number" && Number.isFinite(value)) {
              currentRow[metric] = value.toFixed(2);
            }
          });
          next[lineLabel] = currentRow;
        });
        return next;
      });
    }

    setIsLoadingEstimationsFromTable(false);
    toast.success("Estimasi dari tabel berhasil di-load", {
      description:
        "Nilai diambil dari kolom Estimasi yang sedang tampil dan diterapkan sesuai mode tiap line.",
    });
  }, [
    aoaWithEepeEstimasi,
    eepeEstimationsDoc,
    lineEstimationModes,
    supportsEepeEstimasi,
  ]);

  async function handleAutoFit() {
    if (!preview || !tableModel) return;
    setIsAutoFitting(true);
    await new Promise((resolve) => setTimeout(resolve, 50));
    const widths = await computeAutoFitColumnWidths(
      preview,
      tableModel,
      density,
      () => {},
      headerMode,
      dateDisplayMode,
    );
    setColumnWidths(widths);
    setIsAutoFitting(false);
  }

  function updateRowStyleDraft(
    key: BsRowStyleKey,
    field: "bg" | "text",
    value: string,
  ) {
    setStyleDraft((prev) => ({
      ...prev,
      row: {
        ...prev.row,
        [key]: {
          ...prev.row[key],
          [field]: value,
        },
      },
    }));
  }

  function updateCellStyleDraft(
    key: BsCellStyleKey,
    field: "bg" | "text",
    value: string,
  ) {
    setStyleDraft((prev) => ({
      ...prev,
      cell: {
        ...prev.cell,
        [key]: {
          ...prev.cell[key],
          [field]: value,
        },
      },
    }));
  }

  function handleResetStyleDraft() {
    setStyleDraft(cloneTableStyle(defaultTableStyle));
  }

  async function handleSaveStyle() {
    const normalized = normalizeTableStyleDraft(styleDraft);
    if (!normalized) {
      toast.error(
        "Format warna tidak valid. Gunakan HEX (#RRGGBB) atau RGB (rgb(r,g,b)).",
      );
      return;
    }

    const nextConfig: BsProcessingStyleConfig =
      source === "bp"
        ? {
            ...styleConfig,
            bp: normalized,
          }
        : {
            ...styleConfig,
            eepeManual: normalized,
          };

    setIsSavingStyle(true);
    const { error } = await saveBsProcessingStyleConfig(projectId, nextConfig);
    setIsSavingStyle(false);
    if (error) {
      toast.error(error);
      return;
    }

    toast.success(
      `Style ${getBsSourceLabel(source)} berhasil disimpan.`,
    );
    setIsStyleOpen(false);
  }

  async function handleExportAllExcel() {
    if (exportMonthKeys.length === 0) {
      toast.error("Belum ada bulan untuk di-export");
      return;
    }

    setIsExportingAllExcel(true);
    await new Promise((resolve) => setTimeout(resolve, 50));

    try {
      const sheets: StyledBsWorkbookSheet[] = [];

      for (const monthKey of exportMonthKeys) {
        const preferredMonthForExport = Number.parseInt(
          monthKey.split("-")[1] ?? "",
          10,
        );

        if (source === "bp") {
          const [monthData, tableConfigDoc, estimationDoc, metricVisibilityDoc] =
            await Promise.all([
              getBpRekapBsByMonth(projectId, monthKey),
              getBsBpTableConfig(projectId, monthKey),
              getBpBsEstimations(projectId, monthKey),
              getBpMetricVisibility(projectId, monthKey),
            ]);

          if (!monthData) {
            sheets.push(
              buildEmptyBsWorkbookSheet(
                monthKey,
                activeTableStyle,
                "Data BP Rekap BS belum tersedia untuk bulan ini.",
              ),
            );
            continue;
          }

          const tableConfig = tableConfigDoc?.config ?? DEFAULT_BS_BP_TABLE_CONFIG;
          const derived = buildBpProcessingDerivedResult({
            sourceAoa: monthData.aoa,
            cutoffDay: tableConfig.cutoffDay,
            preferredMonth: Number.isFinite(preferredMonthForExport)
              ? preferredMonthForExport
              : undefined,
            previewBpThresholds: {
              allu: estimationDoc?.alluThresholdPct ?? 3,
              nonAllu: estimationDoc?.nonAlluThresholdPct ?? 0.5,
            },
            columnVisibility: tableConfig.columnVisibility,
            hideEmptyRows: tableConfig.hideEmptyRows,
            bpDisplayMode: tableConfig.bpDisplayMode,
            sectionModeLine: tableConfig.sectionModeLine,
            sectionModeTotal: tableConfig.sectionModeTotal,
            showBpSummaryMetrics: tableConfig.showBpSummaryMetrics,
            showBpLineSeparator: tableConfig.showBpLineSeparator,
            filterBpTitleRows: insertBpTitleRows,
            insertBlankRowBetweenBpLines,
            disabledMetrics:
              metricVisibilityDoc && metricVisibilityDoc.disabledMetrics.length > 0
                ? new Set(metricVisibilityDoc.disabledMetrics)
                : undefined,
          });

          const monthFilteredAoa = derived.filteredAoa;
          const monthBpMetricHeaderRowIndex = findBpMetricHeaderRowIndex(monthFilteredAoa);
          const monthBpHeaderRows = Math.max(3, monthBpMetricHeaderRowIndex + 1);
          const monthGrandColIndex = (monthFilteredAoa[0] ?? []).findIndex(
            (value) => String(value ?? "").trim() === "GRAND",
          );
          const exportAoa = buildNumericBpExcelExportAoa(
            monthFilteredAoa,
            tableConfig.dateDisplayMode,
            monthBpMetricHeaderRowIndex,
          );

          sheets.push({
            exportAoa,
            unitCol: 1,
            freezeCols: Math.min(5, Math.max((exportAoa[0]?.length ?? 0) - 1, 0)),
            activeTableStyle,
            sheetName: monthKey,
            headerRows: monthBpHeaderRows,
            dataStartCol: 4,
            fixedDataColumnWidth: 10,
            skipBodyTintOnEmptyCells: true,
            getRowTint: (rowIndex) =>
              rowIndex < monthBpMetricHeaderRowIndex
                ? "header-light"
                : rowIndex === monthBpMetricHeaderRowIndex
                  ? "header-medium"
                  : getBsDataRowTint(monthFilteredAoa[rowIndex] ?? []),
            getCellTint: (rowIndex, colIndex) =>
              getBpCellTint(
                monthFilteredAoa,
                rowIndex,
                colIndex,
                monthGrandColIndex,
                monthBpMetricHeaderRowIndex,
              ),
          });

          continue;
        }

        const [monthData, tableConfigDoc, estimationDoc] = await Promise.all([
          source === "eepe-manual"
            ? getEepeManualMonthlyByMonth(projectId, monthKey)
            : getEepeManualPershiftMonthlyByMonth(projectId, monthKey),
          getBsEepeTableConfig(projectId, monthKey, source),
          source === "eepe-manual"
            ? getEepeManualEstimations(projectId, monthKey)
            : Promise.resolve(null),
        ]);

        if (!monthData) {
          sheets.push(
            buildEmptyBsWorkbookSheet(
              monthKey,
              activeTableStyle,
              `Data ${getBsSourceLabel(source)} belum tersedia untuk bulan ini.`,
            ),
          );
          continue;
        }

        const tableConfig = tableConfigDoc?.config ?? DEFAULT_BS_EEPE_TABLE_CONFIG;
        const fallbackMode = estimationDoc?.mode ?? "total";
        const lineModes: EepeManualModeByLine = { ...defaultModeByLine };
        manualLineOrder.forEach((lineLabel) => {
          lineModes[lineLabel] = estimationDoc?.modeByLine?.[lineLabel] ?? fallbackMode;
        });
        lineModes.TOTAL = estimationDoc?.modeByLine?.TOTAL ?? "total";

        const lineTotals: EepeManualLineTotals = { ...defaultLineTotals };
        if (estimationDoc?.totalsByLine) {
          Object.entries(estimationDoc.totalsByLine).forEach(([line, value]) => {
            if (typeof value === "number" && Number.isFinite(value)) {
              lineTotals[line] = value;
            }
          });
        }

        const metricsByLine: EepeManualMetricsByLine = {};
        if (estimationDoc?.metricsByLine) {
          Object.entries(estimationDoc.metricsByLine).forEach(([line, metrics]) => {
            metricsByLine[line] = { ...(metrics ?? {}) };
          });
        }

        const totalModeConfigByLine: EepeManualTotalModeConfigByLine = {};
        manualLineOrder.forEach((lineLabel) => {
          const savedConfig = estimationDoc?.totalModeConfigByLine?.[lineLabel];
          totalModeConfigByLine[lineLabel] = {
            autoAdjust: sanitizeEepeAutoAdjustConfig(savedConfig?.autoAdjust),
            maxByMetric: { ...(savedConfig?.maxByMetric ?? {}) },
            fixedByMetric: { ...(savedConfig?.fixedByMetric ?? {}) },
          };
        });

        const derived = buildEepeProcessingDerivedResult({
          sourceAoa: monthData.aoa,
          cutoffDay: tableConfig.cutoffDay,
          preferredMonth: Number.isFinite(preferredMonthForExport)
            ? preferredMonthForExport
            : undefined,
          previewLineTotals: lineTotals,
          lineEstimationModes: lineModes,
          previewMetricsByLine: metricsByLine,
          previewTotalModeConfigByLine: totalModeConfigByLine,
          snapEnabledByLine: {},
          columnVisibility: tableConfig.columnVisibility,
          hideEmptyRows: tableConfig.hideEmptyRows,
          eepeDisplayMode: tableConfig.eepeDisplayMode,
          eepeRasaMode: tableConfig.eepeRasaMode,
          showEepeInputOutput: tableConfig.showEepeInputOutput,
          eepeTotalPlacement: tableConfig.eepeTotalPlacement,
          showEepeLineSeparator: tableConfig.showEepeLineSeparator,
          includeEstimasi: source === "eepe-manual",
          transformEepeAoaForDisplay,
          reorderEepeTotalRows,
          insertBlankRowBetweenEepeLines,
          insertEepeTitleRows,
        });

        const nextAoa = derived.filteredAoa ?? [];
        const pershiftPivotSourceAoa = derived.aoaWithTotalGroup ?? nextAoa;
        const monthFilteredAoa =
          source === "eepe-manual-pershift"
            ? pivotEepeManualPershiftDisplayAoa(pershiftPivotSourceAoa)
            : nextAoa;
        const monthEepeSchema = resolveEepeManualSchema(monthFilteredAoa);
        const unitCol = monthEepeSchema.unitCol ?? 1;
        const metricHeaderRowIndex = monthEepeSchema.headerRows - 1;
        const exportAoa = buildNumericBsExcelExportAoa(
          monthFilteredAoa,
          tableConfig.dateDisplayMode,
          unitCol,
          {
            headerRowKeep: metricHeaderRowIndex,
            leftColKeep: monthEepeSchema.dataStartCol,
          },
        );

        sheets.push({
          exportAoa,
          unitCol,
          freezeCols: 5,
          activeTableStyle,
          sheetName: monthKey,
          headerRows: monthEepeSchema.headerRows,
          dataStartCol: monthEepeSchema.dataStartCol,
          fixedDataColumnWidth: 10,
          alignDataCells: true,
          getRowTint: (rowIndex) => {
            if (rowIndex < monthEepeSchema.headerRows - 1) return "header-light";
            if (rowIndex === monthEepeSchema.headerRows - 1) return "header-medium";
            if (monthEepeSchema.rasaCol !== null) {
              const lineLabel = String(
                monthFilteredAoa[rowIndex]?.[monthEepeSchema.lineCol] ?? "",
              )
                .trim()
                .toUpperCase();
              if (lineLabel === "TOTAL") return "total";
              const rasaLabel = String(
                monthFilteredAoa[rowIndex]?.[monthEepeSchema.rasaCol] ?? "",
              )
                .trim()
                .toUpperCase();
              if (rasaLabel === "TOTAL") return "subtotal";
            }
            return "none";
          },
          getCellTint: (rowIndex, colIndex) => {
            if (colIndex < monthEepeSchema.dataStartCol) return "none";

            if (rowIndex < monthEepeSchema.headerRows) {
              if (rowIndex < metricHeaderRowIndex) return "none";
              const headerVal = String(
                monthFilteredAoa[metricHeaderRowIndex]?.[colIndex] ?? "",
              ).trim();
              if (isPeriodLabel(headerVal)) return "period";
              if (headerVal.startsWith("YTD")) return "ytd";
              if (headerVal === "GRAND") return "grand";
              return "none";
            }

            if (
              source !== "eepe-manual" ||
              monthEepeSchema.rasaCol === null ||
              monthEepeSchema.estimasiCol === null
            ) {
              return "none";
            }

            const rasa = String(
              monthFilteredAoa[rowIndex]?.[monthEepeSchema.rasaCol] ?? "",
            )
              .trim()
              .toUpperCase();
            const unit =
              monthEepeSchema.unitCol !== null
                ? String(monthFilteredAoa[rowIndex]?.[monthEepeSchema.unitCol] ?? "")
                    .trim()
                    .toUpperCase()
                : "";
            if (rasa !== "TOTAL" || unit !== "%") return "none";

            const estimasi = parsePercentValue(
              monthFilteredAoa[rowIndex]?.[monthEepeSchema.estimasiCol] ?? null,
            );
            const actual = parsePercentValue(monthFilteredAoa[rowIndex]?.[colIndex] ?? null);
            return getEstimasiComparisonTint(actual, estimasi);
          },
        });
      }

      await exportStyledBsWorkbook(
        buildEepeExportFileName(
          source === "bp"
            ? "bs-bp-all-months"
            : source === "eepe-manual-pershift"
              ? "eepe-manual-pershift-all-months"
              : "eepe-manual-all-months",
        ),
        sheets,
      );
      toast.success("Excel semua bulan berhasil di-export");
    } catch (error) {
      console.error(error);
      toast.error("Gagal export Excel semua bulan");
    } finally {
      setIsExportingAllExcel(false);
    }
  }

  async function handleExportCsv() {
    if (!data || filteredAoa.length === 0) return;
    setIsExportingCsv(true);
    await new Promise((resolve) => setTimeout(resolve, 50));
    const csv = buildSanitizedCsv(filteredAoa, dateDisplayMode);
    const baseFileName = buildEepeExportFileName(
      source === "bp"
        ? "bs-bp"
        : source === "eepe-manual-pershift"
          ? "eepe-manual-pershift"
          : "eepe-manual",
    );
    downloadTextFile(
      `${baseFileName}.csv`,
      `\uFEFF${csv}`,
      "text/csv;charset=utf-8",
    );
    setIsExportingCsv(false);
    toast.success("CSV berhasil di-export");
  }

  async function handleExportExcel() {
    if (!data || filteredAoa.length === 0) return;
    setIsExportingExcel(true);
    await new Promise((resolve) => setTimeout(resolve, 50));

    if (source === "bp") {
      try {
        const ExcelJS = await import("exceljs");
        const exportAoa = buildNumericBpExcelExportAoa(
          filteredAoa,
          dateDisplayMode,
          bpMetricHeaderRowIndex,
        );
        const wb = new ExcelJS.Workbook();
        const rows = exportAoa.length;
        const cols = exportAoa[0]?.length ?? 0;
        const freezeColCount = Math.min(5, Math.max(cols - 1, 0));
        const topLeftCellAddress = XLSX.utils.encode_cell({
          r: Math.max(0, bpHeaderRows),
          c: Math.max(0, freezeColCount),
        });
        const ws = wb.addWorksheet(
          sanitizeSheetNameForExcel(`${data.metadata.sheetName || defaultSheetName}_Olah`),
          {
            views: [
              {
                state: "frozen",
                xSplit: freezeColCount,
                ySplit: bpHeaderRows,
                topLeftCell: topLeftCellAddress,
                activeCell: topLeftCellAddress,
              },
            ],
          },
        );

        const border: Partial<Borders> = {
          top: { style: "thin", color: { argb: "FFB0B0B0" } },
          bottom: { style: "thin", color: { argb: "FFB0B0B0" } },
          left: { style: "thin", color: { argb: "FFB0B0B0" } },
          right: { style: "thin", color: { argb: "FFB0B0B0" } },
        };
        const centerAlign: Partial<Alignment> = {
          horizontal: "center",
          vertical: "middle",
          wrapText: true,
        };
        const headerFont: Partial<Font> = { bold: true, size: 10 };
        const fillHeaderL: Fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: hexToExcelArgb(activeTableStyle.row.headerLight.bg) },
        };
        const fillHeaderM: Fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: hexToExcelArgb(activeTableStyle.row.headerMedium.bg) },
        };
        const fillSubtotal: Fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: hexToExcelArgb(activeTableStyle.row.subtotal.bg) },
        };
        const fillTotal: Fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: hexToExcelArgb(activeTableStyle.row.total.bg) },
        };
        const fillPeriod: Fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: hexToExcelArgb(activeTableStyle.cell.period.bg) },
        };
        const fillYtd: Fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: hexToExcelArgb(activeTableStyle.cell.ytd.bg) },
        };
        const fillGrand: Fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: hexToExcelArgb(activeTableStyle.cell.grand.bg) },
        };
        const fillPctBad: Fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: hexToExcelArgb(activeTableStyle.cell.pctBad.bg) },
        };
        const fillPctEqual: Fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: hexToExcelArgb(activeTableStyle.cell.pctEqual.bg) },
        };
        const fillPctGood: Fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: hexToExcelArgb(activeTableStyle.cell.pctGood.bg) },
        };
        const headerLightTextArgb = hexToExcelArgb(activeTableStyle.row.headerLight.text);
        const headerMediumTextArgb = hexToExcelArgb(activeTableStyle.row.headerMedium.text);
        const subtotalTextArgb = hexToExcelArgb(activeTableStyle.row.subtotal.text);
        const totalTextArgb = hexToExcelArgb(activeTableStyle.row.total.text);
        const periodTextArgb = hexToExcelArgb(activeTableStyle.cell.period.text);
        const ytdTextArgb = hexToExcelArgb(activeTableStyle.cell.ytd.text);
        const grandTextArgb = hexToExcelArgb(activeTableStyle.cell.grand.text);
        const pctGoodTextArgb = hexToExcelArgb(activeTableStyle.cell.pctGood.text);
        const pctEqualTextArgb = hexToExcelArgb(activeTableStyle.cell.pctEqual.text);
        const pctBadTextArgb = hexToExcelArgb(activeTableStyle.cell.pctBad.text);

        for (let r = 0; r < rows; r += 1) {
          const rowTint =
            r < bpMetricHeaderRowIndex
              ? "header-light"
              : r === bpMetricHeaderRowIndex
                ? "header-medium"
                : getBsDataRowTint(filteredAoa[r] ?? []);

          for (let c = 0; c < cols; c += 1) {
            const cell = ws.getCell(r + 1, c + 1);
            const value = exportAoa[r]?.[c];
            const isBodyCell = r > bpMetricHeaderRowIndex && c >= 4;
            const isBlankBodyCell = isBodyCell && (value === "" || value === null || value === undefined);

            cell.value =
              value === null || value === undefined ? null : (value as string | number | boolean | Date);
            cell.border = border;

            if (rowTint === "header-light") {
              cell.fill = fillHeaderL;
              cell.font = { ...headerFont, color: { argb: headerLightTextArgb } };
              cell.alignment = centerAlign;
            } else if (rowTint === "header-medium") {
              cell.fill = fillHeaderM;
              cell.font = { ...headerFont, color: { argb: headerMediumTextArgb } };
              cell.alignment = centerAlign;
            } else if (rowTint === "total" && !isBlankBodyCell) {
              cell.fill = fillTotal;
              cell.font = { bold: true, size: 10, color: { argb: totalTextArgb } };
            } else if (rowTint === "subtotal" && !isBlankBodyCell) {
              cell.fill = fillSubtotal;
              cell.font = { bold: true, size: 10, color: { argb: subtotalTextArgb } };
            }

            const cellTint = getBpCellTint(
              filteredAoa,
              r,
              c,
              grandColIndex,
              bpMetricHeaderRowIndex,
            );

            if (!isBlankBodyCell && cellTint === "period") {
              cell.fill = fillPeriod;
              cell.font = { ...(cell.font ?? {}), color: { argb: periodTextArgb } };
            } else if (!isBlankBodyCell && cellTint === "ytd") {
              cell.fill = fillYtd;
              cell.font = { ...(cell.font ?? {}), color: { argb: ytdTextArgb } };
            } else if (!isBlankBodyCell && cellTint === "grand") {
              cell.fill = fillGrand;
              cell.font = { ...(cell.font ?? {}), color: { argb: grandTextArgb } };
            } else if (!isBlankBodyCell && cellTint === "pct-bad") {
              cell.fill = fillPctBad;
              cell.font = { ...(cell.font ?? {}), color: { argb: pctBadTextArgb } };
            } else if (!isBlankBodyCell && cellTint === "pct-equal") {
              cell.fill = fillPctEqual;
              cell.font = { ...(cell.font ?? {}), color: { argb: pctEqualTextArgb } };
            } else if (!isBlankBodyCell && cellTint === "pct-good") {
              cell.fill = fillPctGood;
              cell.font = { ...(cell.font ?? {}), color: { argb: pctGoodTextArgb } };
            }

            if (r < bpHeaderRows) {
              cell.alignment = centerAlign;
            }

            if (r > bpMetricHeaderRowIndex && (c === 0 || c === 1 || c === 4 || c >= 5)) {
              cell.alignment = centerAlign;
            }

            // Numeric formatting for data cells — US format with thousands
            // separator and 2 decimal places. Unit is at col index 1.
            if (r > bpMetricHeaderRowIndex && c >= 4) {
              const unit = String(exportAoa[r]?.[1] ?? "").trim();
              if (unit === "%") {
                cell.numFmt = "0.00%";
              } else if (typeof cell.value === "number") {
                cell.numFmt = "#,##0.00";
              }
            }

          }
        }

        for (let c = 0; c < cols; c += 1) {
          if (c >= 5) {
            ws.getColumn(c + 1).width = 10;
            continue;
          }

          let max = 8;
          for (let r = 0; r < rows; r += 1) {
            const len = String(exportAoa[r]?.[c] ?? "").length;
            if (len + 2 > max) max = len + 2;
          }
          ws.getColumn(c + 1).width = Math.min(max, 40);
        }

      const baseFileName = buildEepeExportFileName("bs-bp");
        const buffer = await wb.xlsx.writeBuffer();
        downloadBlobFile(
          `${baseFileName}.xlsx`,
          new Blob([buffer], {
            type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          }),
        );
        toast.success("Excel berhasil di-export");
      } finally {
        setIsExportingExcel(false);
      }

      return;
    }

    try {
  const unitCol = eepeSchema.unitCol!;
  const metricHeaderRowIndex = eepeSchema.headerRows - 1;
  const leftColKeep = eepeSchema.dataStartCol;
  const exportAoa = buildNumericBsExcelExportAoa(filteredAoa, dateDisplayMode, unitCol, {
    headerRowKeep: metricHeaderRowIndex,
    leftColKeep,
  });
  const sheetLabel = data.metadata.sheetName || defaultSheetName;
  const baseFileName = buildEepeExportFileName(
    source === "eepe-manual-pershift" ? "eepe-manual-pershift" : "eepe-manual",
  );

  await exportStyledBsExcel({
    exportAoa,
    unitCol,
    freezeCols: 5,
        activeTableStyle,
        sheetName: `${sheetLabel}_Olah`,
        baseFileName,
        headerRows: eepeSchema.headerRows,
        dataStartCol: eepeSchema.dataStartCol,
        fixedDataColumnWidth: 10,
        alignDataCells: true,
        getRowTint: (rowIndex) => {
          if (rowIndex < eepeSchema.headerRows - 1) return "header-light";
          if (rowIndex === eepeSchema.headerRows - 1) return "header-medium";
          if (eepeSchema.rasaCol !== null) {
            const lineLabel = String(filteredAoa[rowIndex]?.[eepeSchema.lineCol] ?? "")
              .trim()
              .toUpperCase();
            if (lineLabel === "TOTAL") return "total";
            const rasaLabel = String(filteredAoa[rowIndex]?.[eepeSchema.rasaCol] ?? "")
              .trim()
              .toUpperCase();
            if (rasaLabel === "TOTAL") return "subtotal";
          }
          return "none";
        },
        getCellTint: (rowIndex, colIndex) => {
          if (colIndex < eepeSchema.dataStartCol) return "none";

          if (rowIndex < eepeSchema.headerRows) {
            const metricHeaderRowIndex = Math.max(0, eepeSchema.headerRows - 1);
            if (rowIndex < metricHeaderRowIndex) return "none";
            const headerVal = String(filteredAoa[metricHeaderRowIndex]?.[colIndex] ?? "").trim();
            if (isPeriodLabel(headerVal)) return "period";
            if (headerVal.startsWith("YTD")) return "ytd";
            if (headerVal === "GRAND") return "grand";
            return "none";
          }

          if (eepeSchema.rasaCol === null || eepeSchema.estimasiCol === null) {
            return "none";
          }

          const rasa = String(filteredAoa[rowIndex]?.[eepeSchema.rasaCol] ?? "")
            .trim()
            .toUpperCase();
          const unit =
            eepeSchema.unitCol !== null
              ? String(filteredAoa[rowIndex]?.[eepeSchema.unitCol] ?? "")
                  .trim()
                  .toUpperCase()
              : "";
          if (rasa !== "TOTAL" || unit !== "%") return "none";

          const estimasi = parsePercentValue(filteredAoa[rowIndex]?.[eepeSchema.estimasiCol] ?? null);
          const actual = parsePercentValue(filteredAoa[rowIndex]?.[colIndex] ?? null);
          return getEstimasiComparisonTint(actual, estimasi);
        },
      });

      toast.success("Excel berhasil di-export");
    } finally {
      setIsExportingExcel(false);
    }
  }

  async function handleExportComparisonCsv() {
    if (
      !supportsEepeRejectComparison ||
      !data ||
      filteredComparisonRows.length === 0
    )
      return;
    setIsExportingComparisonCsv(true);
    await new Promise((resolve) => setTimeout(resolve, 50));

    const csv = buildSanitizedCsv(comparisonExportAoa, dateDisplayMode);
    const baseFileName = buildExportBaseFilename(
      data.metadata.fileName,
      "Banding Reject OEE vs EEPE",
    );
    downloadTextFile(
      `${baseFileName}.csv`,
      `\uFEFF${csv}`,
      "text/csv;charset=utf-8",
    );

    setIsExportingComparisonCsv(false);
    toast.success("CSV Banding Reject berhasil di-export");
  }

  async function handleExportComparisonExcel() {
    if (
      !supportsEepeRejectComparison ||
      !data ||
      filteredComparisonRows.length === 0
    )
      return;
    setIsExportingComparisonExcel(true);
    await new Promise((resolve) => setTimeout(resolve, 50));

    const wb = XLSX.utils.book_new();
    const exportAoa = buildDateFormattedAoA(
      comparisonExportAoa,
      dateDisplayMode,
    );
    const ws = XLSX.utils.aoa_to_sheet(exportAoa);
    ws["!freeze"] = { xSplit: 0, ySplit: 1 };

    const rows = exportAoa.length;
    const cols = exportAoa[0]?.length ?? 0;
    const colInfos: XLSX.ColInfo[] = [];
    for (let c = 0; c < cols; c += 1) {
      let max = 10;
      for (let r = 0; r < rows; r += 1) {
        const len = String(exportAoa[r]?.[c] ?? "").length;
        if (len + 2 > max) max = len + 2;
      }
      colInfos.push({ wch: Math.min(max, 44) });
    }
    ws["!cols"] = colInfos;

    XLSX.utils.book_append_sheet(
      wb,
      ws,
      sanitizeSheetNameForExcel("Banding Reject"),
    );
    const baseFileName = buildExportBaseFilename(
      data.metadata.fileName,
      "Banding Reject OEE vs EEPE",
    );
    XLSX.writeFile(wb, `${baseFileName}.xlsx`);

    setIsExportingComparisonExcel(false);
    toast.success("Excel Banding Reject berhasil di-export");
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16 sm:py-20">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              Memuat data {getBsSourceLabel(source)}...
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!data) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16 sm:py-20">
          <div className="flex flex-col items-center gap-4 text-center">
            <Database className="h-12 w-12 text-muted-foreground/50" />
            <div className="space-y-1.5">
              <p className="text-base font-medium text-muted-foreground">
                {source === "bp"
                  ? "Data BP Rekap BS belum tersedia"
                  : `Data ${getBsSourceLabel(source)} belum tersedia`}
              </p>
              <p className="max-w-sm text-sm text-muted-foreground/70">
                {source === "bp"
                  ? "Simpan data BP Rekap BS di tab Input -> Preview terlebih dahulu."
                  : `Simpan data ${getBsSourceLabel(source)} di tab Input -> Preview terlebih dahulu.`}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  const savedAtLabel = data.savedAt
    ? formatDateTimeIndonesia(data.savedAt)
    : "-";
  const savedByLabel = data.savedBy?.fullName ?? data.savedBy?.uid ?? "-";
  const densityLabel = density === "compact" ? "Compact" : "Comfortable";
  const headerLabel = headerMode === "excel" ? "Excel" : "Sequential";
  const dateDisplayLabel =
    DATE_DISPLAY_MODE_OPTIONS.find((option) => option.value === dateDisplayMode)
      ?.label ?? "Tanggal";
  const displayModeLabel =
    source === "bp"
      ? bpDisplayMode === "all"
        ? "Nilai + Persentase"
        : bpDisplayMode === "values"
          ? "Nilai saja"
          : "Persentase saja"
      : eepeDisplayMode === "all"
        ? "Nilai + Persentase"
        : eepeDisplayMode === "values"
          ? "Nilai saja"
          : "Persentase saja";
  const cutoffSummaryLabel = cutoffDay ? `Cutoff ${cutoffDay}` : "Cutoff Semua";
  const extraConfigLabel =
    source === "bp"
      ? sectionModeTotal === "all"
        ? "Section Semua"
        : sectionModeTotal === "total"
          ? "Section Total"
          : "Section Gramasi"
      : eepeTotalPlacement === "top"
        ? "Total di Atas"
        : "Total di Bawah";
  const configSummaryItems = [
    densityLabel,
    headerLabel,
    dateDisplayLabel,
    displayModeLabel,
    cutoffSummaryLabel,
    extraConfigLabel,
  ];

  return (
    <Card>
      <CardHeader className="space-y-3 pb-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <CardTitle className="break-words text-sm leading-snug sm:text-base lg:text-lg">
              {getBsPanelTitle(source)}
            </CardTitle>
            <CardDescription className="break-words text-[11px] leading-relaxed sm:text-xs">
              {data.metadata.fileName ? (
                <>{data.metadata.fileName} &mdash; </>
              ) : null}
              Disimpan {savedAtLabel} oleh {savedByLabel}
            </CardDescription>
          </div>

          <BsMonthCopyDialog
            projectId={projectId}
            sourceMonthKey={reportMonthKey}
            monthOptions={monthOptions}
            scope={source}
            updatedBy={
              user
                ? {
                    uid: user.uid,
                    fullName: userProfile?.fullName || user.displayName || undefined,
                  }
                : null
            }
          />
        </div>

        <div className="flex flex-wrap gap-1 sm:gap-1.5">
          {data.metadata.monthKey ? (
            <Badge variant="secondary" className="text-[10px] sm:text-xs">
              {data.metadata.monthKey}
            </Badge>
          ) : null}
          {supportsEepeEstimasi ? (
            <Badge variant="secondary" className="text-[10px] sm:text-xs">
              Mode Line: {lineModeSummary.totalCount} total ·{" "}
              {lineModeSummary.perMetricCount} per-metric
            </Badge>
          ) : null}
          {source === "bp" ? (
            <Badge variant="secondary" className="text-[10px] sm:text-xs">
              Estimasi Allu {previewBpThresholds.allu.toFixed(2)}% · Non-Allu{" "}
              {previewBpThresholds.nonAllu.toFixed(2)}%
            </Badge>
          ) : null}
          <Badge variant="secondary" className="text-[10px] sm:text-xs">
            {data.metadata.weekMode === "auto" ? "Auto" : "Custom"}
          </Badge>
          <Badge variant="outline" className="text-[10px] sm:text-xs">
            {data.metadata.rowCount}&times;{data.metadata.colCount}
          </Badge>
          {cutoffDay ? (
            <Badge variant="outline" className="text-[10px] sm:text-xs">
              Cutoff s/d {cutoffDay}
            </Badge>
          ) : null}
          {data.metadata.sheetName ? (
            <Badge
              variant="outline"
              className="max-w-[12rem] truncate text-[10px] sm:max-w-none sm:text-xs"
            >
              {data.metadata.sheetName}
            </Badge>
          ) : null}
          {supportsEepeEstimasi && missingBaselineLines.length > 0 ? (
            <Badge variant="destructive" className="text-[10px] sm:text-xs">
              Baseline kosong: {missingBaselineLines.join(", ")}
            </Badge>
          ) : null}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* BP Rekap BS sub-tabs */}
        {source === "bp" ? (
          <Tabs
            value={bpSubTab}
            onValueChange={(value) => setBpSubTab(value as BsBpSubTab)}
          >
            <TabsList className="grid h-auto w-full grid-cols-2 gap-1 bg-muted/50 p-1">
              <TabsTrigger value="processing" className="text-xs">
                <span className="sm:hidden">Pengolahan</span>
                <span className="hidden sm:inline">Pengolahan BS</span>
              </TabsTrigger>
              <TabsTrigger value="settings" className="text-xs">
                <span className="sm:hidden">Settings</span>
                <span className="hidden sm:inline">Settings Metric</span>
              </TabsTrigger>
            </TabsList>
          </Tabs>
        ) : null}

        {/* EEPE sub-tabs */}
        {isEepePanel ? (
          <Tabs
            value={eepeSubTab}
            onValueChange={(value) => setEepeSubTab(value as BsEepeSubTab)}
          >
            <TabsList
              className={`grid h-auto w-full gap-1 bg-muted/50 p-1 ${supportsEepeEstimasi ? "grid-cols-3" : "grid-cols-1"}`}
            >
              <TabsTrigger value="processing" className="text-xs">
                <span className="sm:hidden">Pengolahan</span>
                <span className="hidden sm:inline">Pengolahan BS</span>
              </TabsTrigger>
              {supportsEepeEstimasi ? (
                <TabsTrigger value="estimation" className="text-xs">
                  Estimasi
                </TabsTrigger>
              ) : null}
              {supportsEepeRejectComparison ? (
                <TabsTrigger value="reject-comparison" className="text-xs">
                  Banding Reject
                </TabsTrigger>
              ) : null}
            </TabsList>
          </Tabs>
        ) : null}

        {/* BP Settings Metric tab — shown above everything else when active */}
        {source === "bp" && bpSubTab === "settings" ? (
          <BpMetricSettingsPanel
            groups={bpMetricGroups}
            allMetricKeys={bpAllMetricKeys}
            disabledMetrics={bpDisabledMetrics}
            loading={bpMetricVisibilityLoading}
            saving={bpMetricVisibilitySaving}
            onToggleMetric={(metricKey: string) => {
              setBpDisabledMetrics((prev) => {
                const next = new Set(prev);
                if (next.has(metricKey)) next.delete(metricKey);
                else next.add(metricKey);
                return next;
              });
            }}
            onToggleGroup={(group: BpMetricGroup, checked: boolean) => {
              setBpDisabledMetrics((prev) => {
                const next = new Set(prev);
                const keys = group.metrics.map((m) => m.metricKey);
                if (checked) {
                  keys.forEach((k) => next.delete(k));
                } else {
                  keys.forEach((k) => next.add(k));
                }
                return next;
              });
            }}
            onSelectAll={() => setBpDisabledMetrics(new Set())}
            onDeselectAll={() => setBpDisabledMetrics(new Set(bpAllMetricKeys))}
            onSave={async () => {
              if (!user || !bpMonthKey) return;
              setBpMetricVisibilitySaving(true);
              const { error } = await saveBpMetricVisibility(
                projectId,
                bpMonthKey,
                [...bpDisabledMetrics],
                { uid: user.uid, fullName: userProfile?.fullName ?? undefined },
              );
              setBpMetricVisibilitySaving(false);
              if (error) {
                toast.error("Gagal menyimpan pengaturan metric", { description: error });
              } else {
                toast.success("Pengaturan metric berhasil disimpan");
              }
            }}
          />
        ) : null}

        {(source === "bp" ? bpSubTab === "processing" : eepeSubTab === "processing") ? (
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
                  !user ||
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
        ) : null}

        {supportsEepeEstimasi && eepeSubTab === "estimation" ? (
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
                  onClick={handleSaveEstimations}
                  disabled={
                    !manualMonthKey ||
                    !user ||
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
          ) : null}

        {supportsEepeRejectComparison && eepeSubTab === "reject-comparison" ? (
          <div className="space-y-4 rounded-lg border p-3">
            <div className="space-y-1">
              <p className="text-sm font-medium">
                Banding Reject OEE vs TOTAL BS EEPE
              </p>
              <p className="text-xs text-muted-foreground">
                Perbandingan dilakukan per hari dan per line. OEE Reject
                diakumulasi dari level shift.
              </p>
            </div>

            {isComparisonLoading ? (
              <div className="flex items-center gap-2 rounded-md border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Memuat data OEE Entry untuk perbandingan...
              </div>
            ) : null}

            {comparisonResult ? (
              <>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                  <div className="rounded-md border p-2">
                    <p className="text-[11px] text-muted-foreground">
                      Overlap Hari
                    </p>
                    <p className="text-sm font-semibold">
                      {comparisonResult.summary.overlapDateCount}
                    </p>
                  </div>
                  <div className="rounded-md border p-2">
                    <p className="text-[11px] text-muted-foreground">Match</p>
                    <p className="text-sm font-semibold">
                      {comparisonResult.summary.matchCount}
                    </p>
                  </div>
                  <div className="rounded-md border p-2">
                    <p className="text-[11px] text-muted-foreground">Selisih</p>
                    <p className="text-sm font-semibold text-destructive">
                      {comparisonResult.summary.gapCount}
                    </p>
                  </div>
                  <div className="rounded-md border p-2">
                    <p className="text-[11px] text-muted-foreground">
                      Missing OEE
                    </p>
                    <p className="text-sm font-semibold text-destructive">
                      {comparisonResult.summary.missingOeeCount}
                    </p>
                  </div>
                  <div className="rounded-md border p-2">
                    <p className="text-[11px] text-muted-foreground">
                      Missing EEPE
                    </p>
                    <p className="text-sm font-semibold text-destructive">
                      {comparisonResult.summary.missingEepeCount}
                    </p>
                  </div>
                  <div className="rounded-md border p-2">
                    <p className="text-[11px] text-muted-foreground">
                      Duplikat
                    </p>
                    <p className="text-sm font-semibold">
                      {comparisonResult.summary.duplicateCount}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="space-y-1">
                    <Label className="text-xs">Status</Label>
                    <Select
                      value={comparisonStatusFilter}
                      onValueChange={(value) =>
                        setComparisonStatusFilter(
                          value as BsComparisonStatusFilter,
                        )
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Semua</SelectItem>
                        <SelectItem value="gap">Selisih saja</SelectItem>
                        <SelectItem value="missing">Missing saja</SelectItem>
                        <SelectItem value="duplicate-note">
                          Ada catatan duplikat
                        </SelectItem>
                        <SelectItem value="match">Match saja</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex items-center gap-2 self-end pb-1">
                    <Switch
                      id={`hide-matched-comparison-${source}`}
                      checked={hideMatchedRows}
                      onCheckedChange={setHideMatchedRows}
                    />
                    <Label
                      htmlFor={`hide-matched-comparison-${source}`}
                      className="cursor-pointer text-xs leading-tight"
                    >
                      Sembunyikan match
                    </Label>
                  </div>

                  <div className="flex items-center gap-2 self-end pb-1">
                    <Switch
                      id={`hide-zero-comparison-${source}`}
                      checked={hideZeroRows}
                      onCheckedChange={setHideZeroRows}
                    />
                    <Label
                      htmlFor={`hide-zero-comparison-${source}`}
                      className="cursor-pointer text-xs leading-tight"
                    >
                      Sembunyikan nol-nol
                    </Label>
                  </div>

                  <div className="flex items-end">
                    <Badge variant="outline" className="text-[10px] sm:text-xs">
                      Ditampilkan: {filteredComparisonRows.length} /{" "}
                      {comparisonRows.length}
                    </Badge>
                  </div>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleExportComparisonCsv}
                    disabled={
                      isComparisonLoading ||
                      filteredComparisonRows.length === 0 ||
                      isExportingComparisonCsv
                    }
                    className="h-8 w-full justify-center gap-1.5 sm:w-auto"
                  >
                    {isExportingComparisonCsv ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                    )}
                    <span className="text-xs">Export CSV</span>
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleExportComparisonExcel}
                    disabled={
                      isComparisonLoading ||
                      filteredComparisonRows.length === 0 ||
                      isExportingComparisonExcel
                    }
                    className="h-8 w-full justify-center gap-1.5 sm:w-auto"
                  >
                    {isExportingComparisonExcel ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                    )}
                    <span className="text-xs">Export Excel</span>
                  </Button>
                </div>

                <BsRejectComparisonVirtualTable rows={filteredComparisonRows} />
              </>
            ) : (
              <div className="rounded-md border border-dashed px-4 py-8 text-center text-xs text-muted-foreground">
                Data OEE Entry atau EEPE Manual belum lengkap untuk
                dibandingkan.
              </div>
            )}
          </div>
        ) : null}

        {(source === "bp" ? bpSubTab === "processing" : eepeSubTab === "processing") ? (
          <div className="flex flex-wrap gap-1.5 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleAutoFit}
              disabled={isAutoFitting}
              className="h-8 gap-1.5 px-2 sm:px-3"
            >
              {isAutoFitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : null}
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

            <Popover open={isStyleOpen} onOpenChange={setIsStyleOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 px-2 sm:px-3"
                >
                  <Palette className="h-3.5 w-3.5" />
                  <span className="hidden text-xs sm:inline">Style</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent
                align="start"
                className="w-[min(96vw,760px)] max-h-[82vh] space-y-3 overflow-y-auto p-3"
              >
                <div className="space-y-1">
                  <p className="text-sm font-semibold">
                    Style {getBsSourceLabel(source)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Gunakan HEX (#RRGGBB) atau RGB (rgb(r,g,b)).
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold tracking-wide text-muted-foreground">
                    Header & Total
                  </p>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {ROW_STYLE_ITEMS.map((item) => (
                      <div
                        key={`row-style-${item.key}`}
                        className="space-y-2 rounded-md border p-2.5"
                      >
                        <p className="text-xs font-medium">{item.label}</p>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-muted-foreground">
                            Background
                          </Label>
                          <div className="flex items-center gap-2">
                            <Input
                              type="color"
                              value={toColorInputHex(
                                styleDraft.row[item.key].bg,
                                activeTableStyle.row[item.key].bg,
                              )}
                              onChange={(event) =>
                                updateRowStyleDraft(
                                  item.key,
                                  "bg",
                                  event.target.value,
                                )
                              }
                              className="h-8 w-10 shrink-0 p-1"
                            />
                            <Input
                              value={styleDraft.row[item.key].bg}
                              onChange={(event) =>
                                updateRowStyleDraft(
                                  item.key,
                                  "bg",
                                  event.target.value,
                                )
                              }
                              placeholder={defaultTableStyle.row[item.key].bg}
                              className="h-8 text-xs"
                            />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-muted-foreground">
                            Font
                          </Label>
                          <div className="flex items-center gap-2">
                            <Input
                              type="color"
                              value={toColorInputHex(
                                styleDraft.row[item.key].text,
                                activeTableStyle.row[item.key].text,
                              )}
                              onChange={(event) =>
                                updateRowStyleDraft(
                                  item.key,
                                  "text",
                                  event.target.value,
                                )
                              }
                              className="h-8 w-10 shrink-0 p-1"
                            />
                            <Input
                              value={styleDraft.row[item.key].text}
                              onChange={(event) =>
                                updateRowStyleDraft(
                                  item.key,
                                  "text",
                                  event.target.value,
                                )
                              }
                              placeholder={defaultTableStyle.row[item.key].text}
                              className="h-8 text-xs"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold tracking-wide text-muted-foreground">
                    Period, YTD, GRAND, Persentase
                  </p>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {CELL_STYLE_ITEMS.map((item) => (
                      <div
                        key={`cell-style-${item.key}`}
                        className="space-y-2 rounded-md border p-2.5"
                      >
                        <p className="text-xs font-medium">{item.label}</p>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-muted-foreground">
                            Background
                          </Label>
                          <div className="flex items-center gap-2">
                            <Input
                              type="color"
                              value={toColorInputHex(
                                styleDraft.cell[item.key].bg,
                                activeTableStyle.cell[item.key].bg,
                              )}
                              onChange={(event) =>
                                updateCellStyleDraft(
                                  item.key,
                                  "bg",
                                  event.target.value,
                                )
                              }
                              className="h-8 w-10 shrink-0 p-1"
                            />
                            <Input
                              value={styleDraft.cell[item.key].bg}
                              onChange={(event) =>
                                updateCellStyleDraft(
                                  item.key,
                                  "bg",
                                  event.target.value,
                                )
                              }
                              placeholder={defaultTableStyle.cell[item.key].bg}
                              className="h-8 text-xs"
                            />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-muted-foreground">
                            Font
                          </Label>
                          <div className="flex items-center gap-2">
                            <Input
                              type="color"
                              value={toColorInputHex(
                                styleDraft.cell[item.key].text,
                                activeTableStyle.cell[item.key].text,
                              )}
                              onChange={(event) =>
                                updateCellStyleDraft(
                                  item.key,
                                  "text",
                                  event.target.value,
                                )
                              }
                              className="h-8 w-10 shrink-0 p-1"
                            />
                            <Input
                              value={styleDraft.cell[item.key].text}
                              onChange={(event) =>
                                updateCellStyleDraft(
                                  item.key,
                                  "text",
                                  event.target.value,
                                )
                              }
                              placeholder={
                                defaultTableStyle.cell[item.key].text
                              }
                              className="h-8 text-xs"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleResetStyleDraft}
                    className="h-8 text-xs"
                  >
                    Default
                  </Button>
                  <Button
                    size="sm"
                    onClick={handleSaveStyle}
                    disabled={isSavingStyle}
                    className="h-8 text-xs"
                  >
                    {isSavingStyle ? (
                      <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                    ) : null}
                    Simpan
                  </Button>
                </div>
              </PopoverContent>
            </Popover>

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
              <span className="hidden text-xs sm:inline">Export</span>{" "}
              <span className="text-xs">CSV</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportAllExcel}
              disabled={isExportingAllExcel}
              className="h-8 gap-1.5 px-2 sm:px-3"
            >
              {isExportingAllExcel ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-3.5 w-3.5" />
              )}
              <span className="hidden text-xs sm:inline">Download</span>{" "}
              <span className="text-xs">All</span>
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
              <span className="hidden text-xs sm:inline">Export</span>{" "}
              <span className="text-xs">Excel</span>
            </Button>
          </div>
        ) : null}

        {(source === "bp" ? bpSubTab === "processing" : eepeSubTab === "processing") ? (
          <BsProcessingGridPreview
            preview={preview}
            tableModel={tableModel}
            bsStyleCssVars={bsStyleCssVars}
            density={density}
            jumpRowInput={jumpRowInput}
            jumpColInput={jumpColInput}
            headerMode={headerMode}
            dateDisplayMode={dateDisplayMode}
            columnWidths={columnWidths}
            getRowClassName={getRowClassName}
            getCellClassName={getCellClassName}
          />
        ) : null}

      </CardContent>
    </Card>
  );
}
