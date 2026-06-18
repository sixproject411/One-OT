"use client";

import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Alignment, Borders, Fill, Font } from "exceljs";
import * as XLSX from "xlsx-js-style";
import { Database, FileSpreadsheet, Loader2, Palette } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/firebase/auth-context";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DEFAULT_BS_BP_TABLE_CONFIG, getBsBpTableConfig, saveBsBpTableConfig, subscribeBsBpTableConfig, type BsBpTableConfig } from "@/features/production-flow/data/config/bs-bp-table-config-firestore";
import { DEFAULT_BS_EEPE_TABLE_CONFIG, getBsEepeTableConfig, saveBsEepeTableConfig, subscribeBsEepeTableConfig, type BsEepeTableConfig } from "@/features/production-flow/data/config/bs-eepe-table-config-firestore";
import { DEFAULT_BS_PROCESSING_STYLE_CONFIG, saveBsProcessingStyleConfig, type BsProcessingStyleConfig, type BsProcessingTableStyleConfig, type EepeManualTotalPlacement } from "@/features/production-flow/data/config/bs-processing-style-firestore";
import { getBpBsEstimations, saveBpBsEstimations, subscribeBpBsEstimations, type BpBsEstimationDocument } from "@/features/production-flow/data/bp-bs/bp-bs-estimation-firestore";
import { getBpMetricVisibility, saveBpMetricVisibility, subscribeBpMetricVisibility } from "@/features/production-flow/data/config/bp-metric-visibility-firestore";
import { buildBpMetricGroups, getAllBpMetricKeys, type BpMetricGroup } from "@/features/production-flow/ui/lib/bp-bs/bp-metric-filter";
import { getBpRekapBsByMonth, type BpRekapBsSavedDocument } from "@/features/production-flow/data/bp-bs/bp-rekap-bs-firestore";
import { getEepeManualMonthlyByMonth, type EepeManualSavedDocument } from "@/features/production-flow/data/eepe/eepe-manual-monthly-firestore";
import { getEepeManualPershiftMonthlyByMonth, type EepeManualPershiftSavedDocument } from "@/features/production-flow/data/eepe/eepe-manual-pershift-monthly-firestore";
import type { OeeEntrySavedDocument } from "@/features/production-flow/data/oee/oee-entry-firestore";
import { getEepeManualEstimations, saveEepeManualEstimations, subscribeEepeManualEstimations, type EepeManualEstimationDocument } from "@/features/production-flow/data/eepe/eepe-manual-estimation-firestore";
import { sanitizeMonthKey } from "@/features/production-flow/data/shared/month-key-utils";
import { buildDateFormattedAoA, buildExportBaseFilename, buildSanitizedCsv, computeAutoFitColumnWidths, downloadTextFile, sanitizeSheetNameForExcel, type CellValue, type Density, type HeaderMode } from "@/features/production-flow/ui/lib/shared/dashboard-utils";
import { buildLightweightSheetPreviewModel } from "@/features/production-flow/ui/lib/shared/lightweight-sheet-preview";
import { DATE_DISPLAY_MODE_OPTIONS, formatDateTimeIndonesia, type DateDisplayMode } from "@/features/production-flow/ui/lib/shared/date-display";
import { parsePercentValue, type BpBsThresholds, type BpDisplayMode, type BpSectionMode } from "@/features/production-flow/ui/lib/bp-bs/bp-bs-processing";
import { extractEepeManualEstimationsFromTable, getDefaultEepeManualLineTotals, getDefaultEepeManualMetricsByLine, getEepeManualReferenceMetricsByLine, getEepeManualEstimationMetricOrder, getEepeManualLineOrder, resolveEepeManualSchema, type EepeManualEstimationNotice, type EepeManualAutoAdjustSourceMode, type EepeManualLineTotals, type EepeManualModeByLine, type EepeManualMetricsByLine, type EepeManualEstimationMode, type EepeManualProcessingDisplayMode, type EepeManualReferenceHeaderOptions, type EepeManualRasaMode, type EepeManualSnapEnabledByLine, type EepeManualTotalModeConfigByLine } from "@/features/production-flow/ui/lib/eepe/eepe-manual-bs-processing";
import type { BsColumnVisibility } from "@/features/production-flow/ui/lib/shared/monthly-cutoff";
import { buildBpProcessingDerivedResult, buildEepeProcessingDerivedResult } from "@/features/production-flow/ui/lib/bp-bs/bs-processing-derived";
import { pivotEepeManualPershiftDisplayAoa } from "@/features/production-flow/ui/lib/eepe/eepe-manual-pershift-bs-processing";
import { buildBsRejectComparison, filterBsRejectComparisonRows, type BsRejectComparisonRow } from "@/features/production-flow/ui/lib/bp-bs/bs-reject-comparison";
import { BsMonthCopyDialog } from "./bs-month-copy-dialog";
import { BsProcessingGridPreview } from "./bs-processing-grid-preview";
import { BsRejectComparisonVirtualTable } from "./bs-reject-comparison-table";
import { BpMetricSettingsPanel, EepeManualLineEstimationCard } from "./bs-processing-estimation-card";
import { buildEepeExportFileName, buildEmptyBsWorkbookSheet, buildNumericBpExcelExportAoa, buildNumericBsExcelExportAoa, downloadBlobFile, exportStyledBsExcel, exportStyledBsWorkbook, type StyledBsWorkbookSheet } from "./bs-processing-excel-export";
import { findBpMetricHeaderRowIndex, getBpCellTint, getBsCellTintClass, getBsDataRowTint, getBsRowTintClass, insertBlankRowBetweenBpLines, insertBlankRowBetweenEepeLines, insertBpTitleRows, insertEepeTitleRows, reorderEepeTotalRows, transformEepeAoaForDisplay } from "./bs-processing-aoa-transforms";
import { buildBsTableConfigSignature, getBsPanelTitle, getBsSourceLabel, getComparisonStatusLabel, getEstimasiComparisonTint, isEepeSource, isPeriodLabel, parseMetricInput, sanitizeEepeAutoAdjustConfig } from "./bs-processing-utils";
import { cloneTableStyle, hexToExcelArgb, hexToRgba, normalizeTableStyleDraft, toColorInputHex } from "./bs-processing-color-utils";
import { CELL_STYLE_ITEMS, DEFAULT_BS_COLUMN_VISIBILITY, ROW_STYLE_ITEMS, type BsCellStyleKey, type BsDataSource, type BsEepeSubTab, type BsBpSubTab, type BsComparisonStatusFilter, type BsRowStyleKey } from "./bs-processing-types";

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

export function BsProcessingPanel({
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
