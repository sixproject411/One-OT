"use client";

import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Database, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/firebase/auth-context";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DEFAULT_BS_EEPE_PER_GRAMASI_TABLE_CONFIG, getBsEepePerGramasiTableConfig, saveBsEepePerGramasiTableConfig, subscribeBsEepePerGramasiTableConfig, type BsEepePerGramasiTableConfig, type PerGramasiCoverageFilter } from "@/features/production-flow/data/config/bs-eepe-per-gramasi-table-config-firestore";
import type { BsProcessingStyleConfig, EepeManualTotalPlacement } from "@/features/production-flow/data/config/bs-processing-style-firestore";
import type { EepePerGramasiSavedDocument } from "@/features/production-flow/data/eepe/eepe-per-gramasi-monthly-firestore";
import { getEepePerGramasiMonthlyByMonth } from "@/features/production-flow/data/eepe/eepe-per-gramasi-monthly-firestore";
import { getEepeManualPershiftMonthlyByMonth, type EepeManualPershiftSavedDocument } from "@/features/production-flow/data/eepe/eepe-manual-pershift-monthly-firestore";
import { getEepeManualPpicPershiftMonthlyByMonth, type EepeManualPpicPershiftSavedDocument } from "@/features/production-flow/data/eepe/eepe-manual-ppic-pershift-monthly-firestore";
import { sanitizeMonthKey } from "@/features/production-flow/data/shared/month-key-utils";
import { EEPE_MANUAL_PER_GRAMASI_DATA_START_COL, buildEepeManualPerGramasiDerivedResult } from "@/features/production-flow/ui/lib/eepe/eepe-manual-per-gramasi-bs-processing";
import type { EepeManualProcessingDisplayMode, EepeManualRasaMode } from "@/features/production-flow/ui/lib/eepe/eepe-manual-bs-processing";
import type { BsColumnVisibility } from "@/features/production-flow/ui/lib/shared/monthly-cutoff";
import { buildLightweightSheetPreviewModel } from "@/features/production-flow/ui/lib/shared/lightweight-sheet-preview";
import type { DateDisplayMode } from "@/features/production-flow/ui/lib/shared/date-display";
import { buildSanitizedCsv, computeAutoFitColumnWidths, downloadTextFile, type Density, type HeaderMode } from "@/features/production-flow/ui/lib/shared/dashboard-utils";
import { BsMonthCopyDialog } from "./bs-month-copy-dialog";
import { BsProcessingPerGramasiConfig, BsProcessingPerGramasiToolbar } from "./bs-processing-per-gramasi-controls";
import { BsProcessingGridPreview } from "./bs-processing-grid-preview";
import { buildEepeExportFileName, buildEmptyBsWorkbookSheet, buildNumericBsExcelExportAoa, exportStyledBsExcel, exportStyledBsWorkbook, type StyledBsWorkbookSheet } from "./bs-processing-excel-export";
import { getBsCellTintClass, getBsRowTintClass, insertBlankRowBetweenPerGramasiLines, reorderPerGramasiTotalRows } from "./bs-processing-aoa-transforms";
import { buildBsTableConfigSignature, isBsPercentMetric, isPeriodLabel, stripBsPercentMetricSuffix } from "./bs-processing-utils";
import { hexToRgba } from "./bs-processing-color-utils";
import { DEFAULT_BS_COLUMN_VISIBILITY } from "./bs-processing-types";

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

export function BsProcessingPerGramasiPanel({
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

        <BsProcessingPerGramasiConfig
          density={density}
          setDensity={setDensity}
          headerMode={headerMode}
          setHeaderMode={setHeaderMode}
          dateDisplayMode={dateDisplayMode}
          setDateDisplayMode={setDateDisplayMode}
          jumpRowInput={jumpRowInput}
          setJumpRowInput={setJumpRowInput}
          jumpColInput={jumpColInput}
          setJumpColInput={setJumpColInput}
          eepeDisplayMode={eepeDisplayMode}
          setEepeDisplayMode={setEepeDisplayMode}
          eepeRasaMode={eepeRasaMode}
          setEepeRasaMode={setEepeRasaMode}
          eepeTotalPlacement={eepeTotalPlacement}
          setEepeTotalPlacement={setEepeTotalPlacement}
          coverageFilter={coverageFilter}
          setCoverageFilter={setCoverageFilter}
          cutoffDay={cutoffDay}
          setCutoffDay={setCutoffDay}
          visibleCutoffDayCount={derived.visibleCutoffDayCount}
          columnVisibility={columnVisibility}
          setColumnVisibility={setColumnVisibility}
          activeColumnVisibilityCount={activeColumnVisibilityCount}
          showEepeInputOutput={showEepeInputOutput}
          setShowEepeInputOutput={setShowEepeInputOutput}
          showEepeLineSeparator={showEepeLineSeparator}
          setShowEepeLineSeparator={setShowEepeLineSeparator}
          hideEmptyRows={hideEmptyRows}
          setHideEmptyRows={setHideEmptyRows}
          hiddenRowCount={hiddenRowCount}
        />
        <BsProcessingPerGramasiToolbar
          isAutoFitting={isAutoFitting}
          isExportingCsv={isExportingCsv}
          isExportingAllExcel={isExportingAllExcel}
          isExportingExcel={isExportingExcel}
          onAutoFit={handleAutoFit}
          onResetWidths={() => setColumnWidths([])}
          onExportCsv={handleExportCsv}
          onExportAllExcel={handleExportAllExcel}
          onExportExcel={handleExportExcel}
        />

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
