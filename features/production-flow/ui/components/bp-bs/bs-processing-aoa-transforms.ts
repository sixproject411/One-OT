import type { EepeManualTotalPlacement } from "@/features/production-flow/data/config/bs-processing-style-firestore";
import type { CellValue } from "@/features/production-flow/ui/lib/shared/dashboard-utils";
import { parsePercentValue } from "@/features/production-flow/ui/lib/bp-bs/bp-bs-processing";
import { resolveEepeManualSchema } from "@/features/production-flow/ui/lib/eepe/eepe-manual-bs-processing";
import type { BsCellTint, BsRowTint } from "./bs-processing-types";
import { getEstimasiComparisonTint, isPerGramasiTotalMetric, isPeriodLabel, normalizeHeaderCell } from "./bs-processing-utils";

export function reorderPerGramasiTotalRows(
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

export function insertBlankRowBetweenPerGramasiLines(aoa: CellValue[][]): CellValue[][] {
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

export function findBpMetricHeaderRowIndex(aoa: CellValue[][]): number {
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

export function getBsDataRowTint(row: CellValue[]): BsRowTint {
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

export function getBsCellTint(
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

export function getBpCellTint(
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

export function getBsRowTintClass(tint: BsRowTint): string {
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

export function getBsCellTintClass(tint: BsCellTint): string {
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

export function isEepePercentMetricLabel(metric: string): boolean {
  return metric.trim().endsWith("(%)");
}

export function formatEepeLineTotalMetric(lineLabel: string): string {
  const normalized = lineLabel.trim().toUpperCase();
  if (normalized === "TOTAL") {
    return "BS ALL LINE (TOTAL)";
  }
  if (/^\d+$/.test(normalized)) {
    return `BS LINE ${normalized.padStart(2, "0")} (TOTAL)`;
  }
  return `BS LINE ${normalized} (TOTAL)`;
}

export function isEepeTotalMetricLabel(metric: string): boolean {
  const normalized = metric.trim().toUpperCase();
  return (
    normalized === "BS ALL LINE (TOTAL)" ||
    /^BS LINE .+ \(TOTAL\)$/.test(normalized)
  );
}

export function transformEepeAoaForDisplay(aoa: CellValue[][]): CellValue[][] {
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

export function reorderEepeTotalRows(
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

export function insertBlankRowBetweenEepeLines(aoa: CellValue[][]): CellValue[][] {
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

export function insertEepeTitleRows(aoa: CellValue[][]): CellValue[][] {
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

export function insertBpTitleRows(aoa: CellValue[][]): CellValue[][] {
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

export function insertBlankRowBetweenBpLines(aoa: CellValue[][]): CellValue[][] {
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
