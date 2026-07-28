import type { CellValue } from "@/features/production-flow/ui/lib/shared/dashboard-utils";

type CutoffColumnType = "daily" | "period" | "ytd" | "grand";
type PercentAggregateMode = "average" | "sum";

export interface BsColumnVisibility {
  daily: boolean;
  period: boolean;
  ytd: boolean;
  grand: boolean;
}

interface MonthlyCutoffColumnDescriptor {
  sourceColIndex: number;
  type: CutoffColumnType;
  include: boolean;
  recalcDailyColIndexes: number[];
}

interface ApplyMonthlyCutoffOptions {
  cutoffDay?: number | null;
  headerRowCount: number;
  dataStartCol: number;
  percentUnitCol?: number | null;
  percentAggregateMode?: PercentAggregateMode;
  preferredMonth?: number;
}

function isPeriodLabel(label: string): boolean {
  return /^P\d+$/i.test(label.trim());
}

function getPeriodNumber(
  aoa: CellValue[][],
  columnIndex: number,
  headerRowCount: number,
): number | null {
  for (let rowIndex = 0; rowIndex < Math.min(headerRowCount, aoa.length); rowIndex += 1) {
    const match = String(aoa[rowIndex]?.[columnIndex] ?? "").trim().match(/^P(\d+)$/i);
    if (match) return Number(match[1]);
  }
  return null;
}

function classifyBsColumnType(
  aoa: CellValue[][],
  columnIndex: number,
  headerRowCount: number,
  preferredMonth?: number,
): CutoffColumnType | null {
  for (
    let rowIndex = 0;
    rowIndex < Math.min(headerRowCount, aoa.length);
    rowIndex += 1
  ) {
    const label = String(aoa[rowIndex]?.[columnIndex] ?? "").trim();
    if (!label) continue;

    if (label === "GRAND") return "grand";
    if (label.startsWith("YTD")) return "ytd";
    if (isPeriodLabel(label)) return "period";
    if (
      parseDayFromHeaderCell(
        aoa[rowIndex]?.[columnIndex] ?? "",
        preferredMonth,
      ) !== null
    ) {
      return "daily";
    }
  }

  return null;
}

function toFiniteNumber(value: CellValue): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed || trimmed === "-") {
    return null;
  }

  const normalized = trimmed
    .replaceAll("%", "")
    .replace(/\s+/g, "")
    .replace(/\.(?=\d{3}(?:\D|$))/g, "")
    .replace(",", ".");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatPercentValue(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  const normalized = Number.isInteger(rounded)
    ? String(rounded)
    : String(rounded);
  return `${normalized}%`;
}

function isValidDay(day: number): boolean {
  return Number.isFinite(day) && day >= 1 && day <= 31;
}

function isValidMonth(month: number): boolean {
  return Number.isFinite(month) && month >= 1 && month <= 12;
}

function resolveMonthDayPair(
  first: number,
  second: number,
  preferredMonth?: number,
): { month: number; day: number } | null {
  if (!isValidDay(first) || !isValidDay(second)) return null;

  if (preferredMonth) {
    if (second === preferredMonth) {
      return { month: second, day: first };
    }

    if (first === preferredMonth) {
      return { month: first, day: second };
    }
  }

  if (isValidMonth(second) && !isValidMonth(first)) {
    return { month: second, day: first };
  }

  if (isValidMonth(first) && !isValidMonth(second)) {
    return { month: first, day: second };
  }

  if (isValidMonth(second)) {
    return { month: second, day: first };
  }

  if (isValidMonth(first)) {
    return { month: first, day: second };
  }

  return null;
}

function parseDatePartsFromText(
  text: string,
  preferredMonth?: number,
): { month: number; day: number } | null {
  const isoMatch = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (!isValidMonth(month) || !isValidDay(day)) return null;
    return preferredMonth && month !== preferredMonth ? null : { month, day };
  }

  const slashMatch = text.match(/^(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{2,4}))?$/);
  if (!slashMatch) return null;

  const first = Number(slashMatch[1]);
  const second = Number(slashMatch[2]);
  const resolved = resolveMonthDayPair(first, second, preferredMonth);
  if (!resolved) return null;
  return preferredMonth && resolved.month !== preferredMonth ? null : resolved;
}

function parseDayFromHeaderCell(
  value: CellValue,
  preferredMonth?: number,
): number | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    if (preferredMonth && value.getMonth() + 1 !== preferredMonth) return null;
    return value.getDate();
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    const excelEpoch = new Date(Date.UTC(1899, 11, 30));
    const maybeDate = new Date(
      excelEpoch.getTime() + Math.round(value) * 24 * 60 * 60 * 1000,
    );
    if (!Number.isNaN(maybeDate.getTime())) {
      if (preferredMonth && maybeDate.getUTCMonth() + 1 !== preferredMonth)
        return null;
      return maybeDate.getUTCDate();
    }
  }

  const text = String(value ?? "").trim();
  if (!text) return null;

  const parts = parseDatePartsFromText(text, preferredMonth);
  if (parts) {
    return parts.day;
  }

  const dayOnly = text.match(/^\d{1,2}$/);
  if (!dayOnly) return null;
  const day = Number(dayOnly[0]);
  return isValidDay(day) ? day : null;
}

function buildMonthlyCutoffDescriptors(
  headerRow: CellValue[],
  dataStartCol: number,
  cutoffDay?: number | null,
  preferredMonth?: number,
): MonthlyCutoffColumnDescriptor[] {
  const hasCutoff =
    typeof cutoffDay === "number" && cutoffDay >= 1 && cutoffDay <= 31;
  const descriptors: MonthlyCutoffColumnDescriptor[] = [];
  const currentPeriodDailyCols: number[] = [];
  const includedDailyCols: number[] = [];

  for (
    let sourceColIndex = dataStartCol;
    sourceColIndex < headerRow.length;
    sourceColIndex += 1
  ) {
    const label = String(headerRow[sourceColIndex] ?? "").trim();

    if (label === "GRAND") {
      descriptors.push({
        sourceColIndex,
        type: "grand",
        include: !hasCutoff || includedDailyCols.length > 0,
        recalcDailyColIndexes: [...includedDailyCols],
      });
      continue;
    }

    if (label.startsWith("YTD")) {
      const lastDescriptor = descriptors[descriptors.length - 1];
      descriptors.push({
        sourceColIndex,
        type: "ytd",
        include:
          !hasCutoff ||
          (lastDescriptor?.type === "period" ? lastDescriptor.include : false),
        recalcDailyColIndexes: [...includedDailyCols],
      });
      currentPeriodDailyCols.length = 0;
      continue;
    }

    if (isPeriodLabel(label)) {
      const includedInCurrentPeriod = currentPeriodDailyCols.filter(
        (colIndex) => {
          const descriptor = descriptors.find(
            (candidate) => candidate.sourceColIndex === colIndex,
          );
          return descriptor?.include ?? false;
        },
      );

      descriptors.push({
        sourceColIndex,
        type: "period",
        include: !hasCutoff || includedInCurrentPeriod.length > 0,
        recalcDailyColIndexes: hasCutoff
          ? includedInCurrentPeriod
          : [...currentPeriodDailyCols],
      });
      continue;
    }

    const day = parseDayFromHeaderCell(
      headerRow[sourceColIndex],
      preferredMonth,
    );
    const include = !hasCutoff || (day !== null && day <= cutoffDay);
    descriptors.push({
      sourceColIndex,
      type: "daily",
      include,
      recalcDailyColIndexes: [],
    });
    currentPeriodDailyCols.push(sourceColIndex);
    if (include) {
      includedDailyCols.push(sourceColIndex);
    }
  }

  return descriptors;
}

function recalculateAggregateValue(
  row: CellValue[],
  dailyColIndexes: number[],
  isPercentRow: boolean,
  percentAggregateMode: PercentAggregateMode,
): CellValue {
  const values = dailyColIndexes
    .map((colIndex) => toFiniteNumber(row[colIndex] ?? null))
    .filter((value): value is number => value !== null);

  if (values.length === 0) {
    return "";
  }

  if (!isPercentRow) {
    return values.reduce((sum, value) => sum + value, 0);
  }

  if (percentAggregateMode === "sum") {
    return formatPercentValue(values.reduce((sum, value) => sum + value, 0));
  }

  return formatPercentValue(
    values.reduce((sum, value) => sum + value, 0) / values.length,
  );
}

export function applyMonthlyCutoffToAoa(
  aoa: CellValue[][],
  options: ApplyMonthlyCutoffOptions,
): CellValue[][] {
  if (aoa.length === 0) return [];

  const descriptors = buildMonthlyCutoffDescriptors(
    aoa[0] ?? [],
    options.dataStartCol,
    options.cutoffDay,
    options.preferredMonth,
  );

  if (
    !descriptors.some(
      (descriptor) => descriptor.type === "daily" && descriptor.include,
    )
  ) {
    return aoa
      .slice(0, options.headerRowCount)
      .map((row) => row.slice(0, options.dataStartCol));
  }

  return aoa.map((row, rowIndex) => {
    const base = row.slice(0, options.dataStartCol);
    const isPercentRow =
      rowIndex >= options.headerRowCount &&
      options.percentUnitCol !== null &&
      options.percentUnitCol !== undefined &&
      String(row[options.percentUnitCol] ?? "").trim() === "%";

    descriptors.forEach((descriptor) => {
      if (!descriptor.include) {
        return;
      }

      if (rowIndex < options.headerRowCount || descriptor.type === "daily") {
        base.push(row[descriptor.sourceColIndex] ?? "");
        return;
      }

      base.push(
        recalculateAggregateValue(
          row,
          descriptor.recalcDailyColIndexes,
          isPercentRow,
          options.percentAggregateMode ?? "average",
        ),
      );
    });

    return base;
  });
}

export function applyBsColumnVisibility(
  aoa: CellValue[][],
  options: {
    headerRowCount: number;
    dataStartCol: number;
    visibility: BsColumnVisibility;
    preferredMonth?: number;
    selectedPeriods?: number[];
  },
): CellValue[][] {
  if (aoa.length === 0) return [];

  const keepColIndexes = new Set<number>();
  for (let colIndex = 0; colIndex < options.dataStartCol; colIndex += 1) {
    keepColIndexes.add(colIndex);
  }

  const headerWidth = Math.max(...aoa.map((row) => row.length), 0);
  for (
    let colIndex = options.dataStartCol;
    colIndex < headerWidth;
    colIndex += 1
  ) {
    const columnType = classifyBsColumnType(
      aoa,
      colIndex,
      options.headerRowCount,
      options.preferredMonth,
    );

    if (columnType === null) {
      keepColIndexes.add(colIndex);
      continue;
    }

    const periodOnly = options.visibility.period && !options.visibility.daily && !options.visibility.ytd && !options.visibility.grand;
    if (
      options.visibility[columnType] &&
      (columnType !== "period" || !periodOnly || !options.selectedPeriods?.length || options.selectedPeriods.includes(getPeriodNumber(aoa, colIndex, options.headerRowCount) ?? -1))
    ) {
      keepColIndexes.add(colIndex);
    }
  }

  return aoa.map((row) =>
    row.filter((_, colIndex) => keepColIndexes.has(colIndex)),
  );
}
