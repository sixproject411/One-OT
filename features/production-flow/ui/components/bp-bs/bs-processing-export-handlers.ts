import { useState } from "react";
import type { Alignment, Borders, Fill, Font } from "exceljs";
import * as XLSX from "xlsx-js-style";
import { toast } from "sonner";
import { DEFAULT_BS_BP_TABLE_CONFIG, getBsBpTableConfig } from "@/features/production-flow/data/config/bs-bp-table-config-firestore";
import { DEFAULT_BS_EEPE_TABLE_CONFIG, getBsEepeTableConfig } from "@/features/production-flow/data/config/bs-eepe-table-config-firestore";
import type { BsProcessingTableStyleConfig } from "@/features/production-flow/data/config/bs-processing-style-firestore";
import { getBpBsEstimations } from "@/features/production-flow/data/bp-bs/bp-bs-estimation-firestore";
import { getBpMetricVisibility } from "@/features/production-flow/data/config/bp-metric-visibility-firestore";
import { getBpRekapBsByMonth } from "@/features/production-flow/data/bp-bs/bp-rekap-bs-firestore";
import { getEepeManualMonthlyByMonth } from "@/features/production-flow/data/eepe/eepe-manual-monthly-firestore";
import { getEepeManualPershiftMonthlyByMonth } from "@/features/production-flow/data/eepe/eepe-manual-pershift-monthly-firestore";
import { getEepeManualEstimations } from "@/features/production-flow/data/eepe/eepe-manual-estimation-firestore";
import { buildDateFormattedAoA, buildExportBaseFilename, buildSanitizedCsv, downloadTextFile, sanitizeSheetNameForExcel, type CellValue } from "@/features/production-flow/ui/lib/shared/dashboard-utils";
import type { DateDisplayMode } from "@/features/production-flow/ui/lib/shared/date-display";
import { parsePercentValue } from "@/features/production-flow/ui/lib/bp-bs/bp-bs-processing";
import { buildEepeProcessingDerivedResult, buildBpProcessingDerivedResult } from "@/features/production-flow/ui/lib/bp-bs/bs-processing-derived";
import { getEepeManualLineOrder, resolveEepeManualSchema, type EepeManualLineTotals, type EepeManualMetricsByLine, type EepeManualModeByLine, type EepeManualTotalModeConfigByLine } from "@/features/production-flow/ui/lib/eepe/eepe-manual-bs-processing";
import { pivotEepeManualPershiftDisplayAoa } from "@/features/production-flow/ui/lib/eepe/eepe-manual-pershift-bs-processing";
import { buildEepeExportFileName, buildEmptyBsWorkbookSheet, buildNumericBpExcelExportAoa, buildNumericBsExcelExportAoa, downloadBlobFile, exportStyledBsExcel, exportStyledBsWorkbook, type StyledBsWorkbookSheet } from "./bs-processing-excel-export";
import { findBpMetricHeaderRowIndex, getBpCellTint, getBsDataRowTint, insertBlankRowBetweenBpLines, insertBlankRowBetweenEepeLines, insertBpTitleRows, insertEepeTitleRows, reorderEepeTotalRows, transformEepeAoaForDisplay } from "./bs-processing-aoa-transforms";
import { getBsSourceLabel, getEstimasiComparisonTint, isPeriodLabel, sanitizeEepeAutoAdjustConfig } from "./bs-processing-utils";
import { hexToExcelArgb } from "./bs-processing-color-utils";
import type { BsDataSource } from "./bs-processing-types";

interface UseBsProcessingExportHandlersParams {
  source: BsDataSource;
  data: { metadata: { sheetName?: string; fileName: string }; aoa: CellValue[][] } | null;
  projectId: string;
  exportMonthKeys: string[];
  activeTableStyle: BsProcessingTableStyleConfig;
  defaultModeByLine: EepeManualModeByLine;
  defaultLineTotals: EepeManualLineTotals;
  filteredAoa: CellValue[][];
  dateDisplayMode: DateDisplayMode;
  bpMetricHeaderRowIndex: number;
  bpHeaderRows: number;
  defaultSheetName: string;
  grandColIndex: number;
  eepeSchema: { unitCol: number | null; headerRows: number; dataStartCol: number; rasaCol: number | null; lineCol: number; estimasiCol: number | null };
  comparisonExportAoa: CellValue[][];
  filteredComparisonRows: unknown[];
  supportsEepeRejectComparison: boolean;
}

export function useBsProcessingExportHandlers({
  source,
  data,
  projectId,
  exportMonthKeys,
  activeTableStyle,
  defaultModeByLine,
  defaultLineTotals,
  filteredAoa,
  dateDisplayMode,
  bpMetricHeaderRowIndex,
  bpHeaderRows,
  defaultSheetName,
  grandColIndex,
  eepeSchema,
  comparisonExportAoa,
  filteredComparisonRows,
  supportsEepeRejectComparison,
}: UseBsProcessingExportHandlersParams) {
  const [isExportingCsv, setIsExportingCsv] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [isExportingAllExcel, setIsExportingAllExcel] = useState(false);
  const [isExportingComparisonCsv, setIsExportingComparisonCsv] = useState(false);
  const [isExportingComparisonExcel, setIsExportingComparisonExcel] = useState(false);
  const manualLineOrder = getEepeManualLineOrder();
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

  return {
    handleExportAllExcel,
    handleExportCsv,
    handleExportExcel,
    handleExportComparisonCsv,
    handleExportComparisonExcel,
    isExportingCsv,
    isExportingExcel,
    isExportingAllExcel,
    isExportingComparisonCsv,
    isExportingComparisonExcel,
  };
}
