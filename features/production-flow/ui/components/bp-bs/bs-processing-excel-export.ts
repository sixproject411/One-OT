import type { Alignment, Borders, Fill, Font, Workbook } from "exceljs";
import * as XLSX from "xlsx-js-style";
import type { BsProcessingTableStyleConfig } from "@/features/production-flow/data/config/bs-processing-style-firestore";
import type { CellValue } from "@/features/production-flow/ui/lib/shared/dashboard-utils";
import { buildDateFormattedAoA, sanitizeFileName, sanitizeSheetNameForExcel } from "@/features/production-flow/ui/lib/shared/dashboard-utils";
import type { DateDisplayMode } from "@/features/production-flow/ui/lib/shared/date-display";
import type { BsCellTint, BsRowTint } from "./bs-processing-types";
import { hexToExcelArgb } from "./bs-processing-color-utils";

export function downloadBlobFile(fileName: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function formatExportTimestamp(date: Date = new Date()): string {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");
  return `${year}${month}${day}-${hours}${minutes}${seconds}`;
}

export function buildEepeExportFileName(slug: string): string {
  return sanitizeFileName(`${slug}-${formatExportTimestamp()}`);
}

export function parseNumericExcelExportCell(raw: CellValue): number | null {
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

export function shouldBlankBpExportNumber(value: number): boolean {
  return Object.is(value, 0) || Object.is(value, -0);
}

export function buildNumericBsExcelExportAoa(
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

export function buildNumericBpExcelExportAoa(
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

export interface StyledBsExcelExportOptions {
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

export type StyledBsWorkbookSheet = Omit<StyledBsExcelExportOptions, "baseFileName">;

export function addStyledBsWorksheet(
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

export async function exportStyledBsWorkbook(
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

export function buildEmptyBsWorkbookSheet(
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

export async function exportStyledBsExcel({
  baseFileName,
  ...sheet
}: StyledBsExcelExportOptions): Promise<void> {
  await exportStyledBsWorkbook(baseFileName, [sheet]);
}
