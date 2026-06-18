import type { CellValue } from "@/features/production-flow/ui/lib/shared/dashboard-utils";

export type EepeManualProcessingDisplayMode = "all" | "values" | "percent";
export type EepeManualRasaMode = "detail" | "total";
export type EepeManualEstimationMode = "total" | "per-metric";
export type EepeManualModeByLine = Record<string, EepeManualEstimationMode>;
export type EepeManualAutoAdjustSourceMode = "off" | "period" | "ytd" | "grand";

export interface EepeManualAutoAdjustConfig {
  mode: EepeManualAutoAdjustSourceMode;
  periodKey?: string;
  ytdKey?: string;
}

export interface EepeManualReferenceHeaderOptions {
  periodKeys: string[];
  ytdKeys: string[];
}

export type EepeManualEstimationNoticeLevel = "info" | "warning" | "critical";

export interface EepeManualEstimationNotice {
  level: EepeManualEstimationNoticeLevel;
  message: string;
}

interface EepeManualSchema {
  lineCol: number;
  rasaCol: number | null;
  shiftCol: number | null;
  metricCol: number;
  unitCol: number | null;
  estimasiCol: number | null;
  dataStartCol: number;
  headerRows: number;
}

interface EepeManualBaselineLine {
  total: number;
  metricProfile: Record<string, number>;
}

export type EepeManualLineTotals = Record<string, number>;
export type EepeManualMetricsByLine = Record<
  string,
  Partial<Record<string, number>>
>;
export type EepeManualSnapEnabledByLine = Record<string, boolean>;
export interface EepeManualTotalModeLineConfig {
  autoAdjust?: EepeManualAutoAdjustConfig;
  maxByMetric?: Partial<Record<string, number>>;
  fixedByMetric?: Partial<Record<string, number>>;
}

export type EepeManualTotalModeConfigByLine = Record<
  string,
  EepeManualTotalModeLineConfig
>;

export interface EepeManualEstimationsFromTable {
  modeByLine: EepeManualModeByLine;
  totalsByLine: EepeManualLineTotals;
  metricsByLine: EepeManualMetricsByLine;
}

const HEADER_ROWS = 3;
const PERCENT_METRIC_ORDER = [
  "BS Adonan",
  "BS Cream",
  "Co Product 1",
  "BS Oven Basah",
  "Co Product Book",
  "Co Product Cutting",
  "Co Product Baik Cutting",
  "BS Bubuk",
  "Co Product Baik Packing",
  "BS Lantai",
  "BS Uji Bocor",
  "BS Overweight",
  "BS Proses",
  "TOTAL BS",
];

const VALUE_METRIC_ORDER = [...PERCENT_METRIC_ORDER, "INPUT", "OUTPUT"];
const BS_METRICS = new Set(PERCENT_METRIC_ORDER);
const BS_METRICS_UPPER = new Set(PERCENT_METRIC_ORDER.map((m) => m.toUpperCase()));
const METRIC_UPPER_TO_TITLE = new Map(
  PERCENT_METRIC_ORDER.map((m) => [m.toUpperCase(), m]),
);
const VALUE_METRIC_SET = new Set(VALUE_METRIC_ORDER);
const PERCENT_COMPONENT_METRICS = PERCENT_METRIC_ORDER.filter(
  (metric) => metric !== "TOTAL BS",
);
const ESTIMASI_SNAP_STEP_INT = 5;
const ESTIMASI_BALANCING_ORDER = [
  "BS Proses",
  "BS Overweight",
  "BS Oven Basah",
  "Co Product Cutting",
  "Co Product Baik Cutting",
  "Co Product Baik Packing",
  "Co Product Book",
  "BS Lantai",
  "Co Product 1",
  "BS Bubuk",
  "BS Cream",
  "BS Adonan",
  "BS Uji Bocor",
] as const;

const EEPE_MANUAL_BASELINE_BY_LINE: Record<string, EepeManualBaselineLine> = {
  "09": {
    total: 15,
    metricProfile: {
      "BS Adonan": 0.25,
      "BS Cream": 0.25,
      "Co Product 1": 1,
      "BS Oven Basah": 2,
      "Co Product Book": 2,
      "Co Product Cutting": 2.3,
      "Co Product Baik Cutting": 3.9,
      "BS Bubuk": 1,
      "Co Product Baik Packing": 2.5,
      "BS Lantai": 1.4,
      "BS Uji Bocor": 0.1,
      "BS Overweight": 2.3,
      "BS Proses": 1,
      "TOTAL BS": 15,
    },
  },
  "18": {
    total: 21,
    metricProfile: {
      "BS Adonan": 0.2,
      "BS Cream": 0.35,
      "Co Product 1": 1.4,
      "BS Oven Basah": 3.2,
      "Co Product Book": 2.5,
      "Co Product Cutting": 3.5,
      "Co Product Baik Cutting": 2.5,
      "BS Bubuk": 0.75,
      "Co Product Baik Packing": 2,
      "BS Lantai": 1.5,
      "BS Uji Bocor": 0.1,
      "BS Overweight": 2,
      "BS Proses": 1,
      "TOTAL BS": 21,
    },
  },
  "19": {
    total: 15,
    metricProfile: {
      "BS Adonan": 0.2,
      "BS Cream": 0.2,
      "Co Product 1": 0.75,
      "BS Oven Basah": 1.4,
      "Co Product Book": 1,
      "Co Product Cutting": 1.4,
      "Co Product Baik Cutting": 1,
      "BS Bubuk": 0.3,
      "Co Product Baik Packing": 0.75,
      "BS Lantai": 0.5,
      "BS Uji Bocor": 0.1,
      "BS Overweight": 0.59,
      "BS Proses": 0.82,
      "TOTAL BS": 15,
    },
  },
  "20": {
    total: 12.01,
    metricProfile: {
      "BS Adonan": 0.2,
      "BS Cream": 0.2,
      "Co Product 1": 1,
      "BS Oven Basah": 3.6,
      "Co Product Book": 1.5,
      "Co Product Cutting": 2.7,
      "Co Product Baik Cutting": 1.2,
      "BS Bubuk": 0.5,
      "Co Product Baik Packing": 1,
      "BS Lantai": 0.7,
      "BS Uji Bocor": 0.1,
      "BS Overweight": 1.3,
      "BS Proses": 1,
      "TOTAL BS": 12.01,
    },
  },
  "21": {
    total: 14,
    metricProfile: {
      "BS Adonan": 0.2,
      "BS Cream": 0.2,
      "Co Product 1": 1.3,
      "BS Oven Basah": 3,
      "Co Product Book": 1.5,
      "Co Product Cutting": 2.4,
      "Co Product Baik Cutting": 1.5,
      "BS Bubuk": 0.5,
      "Co Product Baik Packing": 1,
      "BS Lantai": 0.5,
      "BS Uji Bocor": 0.1,
      "BS Overweight": 0.8,
      "BS Proses": 1,
      "TOTAL BS": 14,
    },
  },
  "22": {
    total: 15.3,
    metricProfile: {
      "BS Adonan": 0.2,
      "BS Cream": 0.2,
      "Co Product 1": 0.8,
      "BS Oven Basah": 2.9,
      "Co Product Book": 1.5,
      "Co Product Cutting": 2.5,
      "Co Product Baik Cutting": 1.55,
      "BS Bubuk": 0.5,
      "Co Product Baik Packing": 1,
      "BS Lantai": 0.75,
      "BS Uji Bocor": 0.1,
      "BS Overweight": 1,
      "BS Proses": 1,
      "TOTAL BS": 15.3,
    },
  },
  "23": {
    total: 12.7,
    metricProfile: {
      "BS Adonan": 0.2,
      "BS Cream": 0.2,
      "Co Product 1": 1,
      "BS Oven Basah": 2.7,
      "Co Product Book": 1.63,
      "Co Product Cutting": 2.3,
      "Co Product Baik Cutting": 1.63,
      "BS Bubuk": 0.75,
      "Co Product Baik Packing": 1.24,
      "BS Lantai": 0.75,
      "BS Uji Bocor": 0.1,
      "BS Overweight": 1.5,
      "BS Proses": 1,
      "TOTAL BS": 12.7,
    },
  },
  "24": {
    total: 11.2,
    metricProfile: {
      "BS Adonan": 0.2,
      "BS Cream": 0.2,
      "Co Product 1": 1,
      "BS Oven Basah": 2.7,
      "Co Product Book": 1.5,
      "Co Product Cutting": 2.3,
      "Co Product Baik Cutting": 1.5,
      "BS Bubuk": 0.75,
      "Co Product Baik Packing": 1.24,
      "BS Lantai": 0.75,
      "BS Uji Bocor": 0.1,
      "BS Overweight": 1.5,
      "BS Proses": 1,
      "TOTAL BS": 11.2,
    },
  },
};

const EEPE_MANUAL_LINE_ORDER = Object.keys(EEPE_MANUAL_BASELINE_BY_LINE);

export function parseNumericValue(raw: CellValue): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : null;
  }

  if (typeof raw !== "string") {
    return null;
  }

  const compact = raw.trim().replace(/\s+/g, "");
  if (!compact) return null;

  const hasDot = compact.includes(".");
  const hasComma = compact.includes(",");

  let normalized = compact;
  if (hasDot && hasComma) {
    normalized = compact.replace(/\./g, "").replace(/,/g, ".");
  } else if (hasComma && !hasDot) {
    normalized = compact.replace(/,/g, ".");
  } else {
    normalized = compact.replace(/,/g, "");
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseEstimasiPercentValue(raw: CellValue): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : null;
  }

  if (typeof raw !== "string") {
    return null;
  }

  const normalized = raw.replace(/%/g, "").trim();
  if (!normalized) return null;
  return parseNumericValue(normalized);
}

function formatCalculatedPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "";
  return `${value}%`;
}

function calculatePercent(
  numerator: number | null,
  denominator: number | null,
): number | null {
  if (numerator === null || denominator === null) return null;
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator)) return null;
  if (Math.abs(denominator) < 1e-9) return null;
  return (numerator / denominator) * 100;
}

function normalizeText(value: CellValue): string {
  return String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, " ");
}

function isPercentMetric(metricLabel: string) {
  return metricLabel.trim().endsWith("(%)");
}

function findEepeHeaderRowIndex(aoa: CellValue[][]): number {
  const searchLimit = Math.min(aoa.length, 24);
  for (let i = 0; i < searchLimit; i += 1) {
    const row = aoa[i] ?? [];
    if (normalizeText(row[0]) !== "LINE") continue;
    const hasRasa = normalizeText(row[1]) === "RASA";
    const hasShift = normalizeText(row[hasRasa ? 2 : 1]) === "SHIFT";
    const metricCol = hasRasa ? (hasShift ? 3 : 2) : 1;
    if (normalizeText(row[metricCol]) === "METRIC") {
      return i;
    }
  }

  return 2;
}

export function resolveEepeManualSchema(aoa: CellValue[][]): EepeManualSchema {
  const headerRowIndex = findEepeHeaderRowIndex(aoa);
  const header = aoa[headerRowIndex] ?? [];
  const lineCol = 0;
  const hasRasa = normalizeText(header[1]) === "RASA";
  const rasaCol = hasRasa ? 1 : null;
  const shiftColCandidate = hasRasa ? 2 : 1;
  const hasShift = normalizeText(header[shiftColCandidate]) === "SHIFT";
  const shiftCol = hasShift ? shiftColCandidate : null;
  const metricCol = hasRasa ? (hasShift ? 3 : 2) : 1;
  const unitColCandidate = metricCol + 1;
  const hasUnit =
    normalizeText(header[unitColCandidate]) === "SATUAN" ||
    normalizeText(header[unitColCandidate]) === "UNIT";
  const unitCol = hasUnit ? unitColCandidate : null;
  const estimasiColCandidate = metricCol + (hasUnit ? 2 : 1);
  const hasEstimasi =
    normalizeText(header[estimasiColCandidate]) === "ESTIMASI";
  const estimasiCol = hasEstimasi ? estimasiColCandidate : null;
  const dataStartCol = (estimasiCol ?? unitCol ?? metricCol) + 1;

  return {
    lineCol,
    rasaCol,
    shiftCol,
    metricCol,
    unitCol,
    estimasiCol,
    dataStartCol,
    headerRows: headerRowIndex + 1,
  };
}

function buildLineRasaShiftKey(row: CellValue[], schema: EepeManualSchema) {
  const line = String(row[schema.lineCol] ?? "").trim();
  const rasa =
    schema.rasaCol === null
      ? "TOTAL"
      : String(row[schema.rasaCol] ?? "").trim() || "TOTAL";
  const shift =
    schema.shiftCol === null
      ? "TOTAL"
      : String(row[schema.shiftCol] ?? "").trim() || "TOTAL";
  return `${line}|${rasa.toUpperCase()}|${shift.toUpperCase()}`;
}

function isNumericLine(lineLabel: string) {
  return /^\d+$/.test(lineLabel);
}

export function injectEepeManualPercentRows(aoa: CellValue[][]): CellValue[][] {
  if (aoa.length <= HEADER_ROWS) {
    return aoa.map((row) => row.slice());
  }

  const schema = resolveEepeManualSchema(aoa);
  const nextAoa: CellValue[][] = aoa
    .slice(0, schema.headerRows)
    .map((row) => row.slice());
  const inputRowByLineRasa = new Map<string, CellValue[]>();

  for (let rowIndex = schema.headerRows; rowIndex < aoa.length; rowIndex += 1) {
    const row = aoa[rowIndex] ?? [];
    const metric = String(row[schema.metricCol] ?? "").trim();
    if (metric === "INPUT") {
      inputRowByLineRasa.set(buildLineRasaShiftKey(row, schema), row);
    }
  }

  const flushGroup = (groupRows: CellValue[][]) => {
    if (groupRows.length === 0) {
      return;
    }

    const metricRowMap = new Map<string, CellValue[]>();
    const fallbackRows: CellValue[][] = [];

    groupRows.forEach((groupRow) => {
      const metric = String(groupRow[schema.metricCol] ?? "").trim();
      if (!metric || isPercentMetric(metric)) {
        return;
      }

      if (VALUE_METRIC_SET.has(metric) && !metricRowMap.has(metric)) {
        metricRowMap.set(metric, groupRow);
      } else {
        fallbackRows.push(groupRow);
      }
    });

    VALUE_METRIC_ORDER.forEach((metric) => {
      const row = metricRowMap.get(metric);
      if (row) {
        nextAoa.push(row.slice());
      }
    });

    fallbackRows.forEach((row) => {
      nextAoa.push(row.slice());
    });

    const firstRow = groupRows[0];
    const inputRow = inputRowByLineRasa.get(
      buildLineRasaShiftKey(firstRow, schema),
    );

    PERCENT_METRIC_ORDER.forEach((metric) => {
      const sourceRow = metricRowMap.get(metric);
      if (!sourceRow || !BS_METRICS.has(metric)) {
        return;
      }

      const rowLength = Math.max(sourceRow.length, inputRow?.length ?? 0);
      const percentRow = Array.from<CellValue>({ length: rowLength }).fill("");
      percentRow[schema.lineCol] = sourceRow[schema.lineCol] ?? "";
      if (schema.rasaCol !== null) {
        percentRow[schema.rasaCol] = sourceRow[schema.rasaCol] ?? "";
      }
      percentRow[schema.metricCol] = `${metric.toUpperCase()} (%)`;

      for (
        let colIndex = schema.dataStartCol;
        colIndex < rowLength;
        colIndex += 1
      ) {
        const numerator = parseNumericValue(sourceRow[colIndex] ?? null);
        const denominator = parseNumericValue(inputRow?.[colIndex] ?? null);
        percentRow[colIndex] = formatCalculatedPercent(
          calculatePercent(numerator, denominator),
        );
      }

      nextAoa.push(percentRow);
    });
  };

  let currentGroupKey: string | null = null;
  let currentGroupRows: CellValue[][] = [];

  for (let rowIndex = schema.headerRows; rowIndex < aoa.length; rowIndex += 1) {
    const row = aoa[rowIndex] ?? [];
    const groupKey = buildLineRasaShiftKey(row, schema);

    if (currentGroupKey === null) {
      currentGroupKey = groupKey;
    }

    if (groupKey !== currentGroupKey) {
      flushGroup(currentGroupRows);
      currentGroupRows = [];
      currentGroupKey = groupKey;
    }

    currentGroupRows.push(row);
  }

  flushGroup(currentGroupRows);

  return nextAoa;
}

// Injects RASA="TOTAL" rows by summing numeric values across all non-TOTAL rasa
// values per (LINE, SHIFT, METRIC). Skips injection when RASA="TOTAL" rows
// already exist (e.g. EEPE Manual source already has them from the uploaded Excel).
export function injectEepeManualRasaTotalRows(
  aoa: CellValue[][],
): CellValue[][] {
  if (aoa.length <= HEADER_ROWS) {
    return aoa.map((row) => row.slice());
  }

  const schema = resolveEepeManualSchema(aoa);
  if (schema.rasaCol === null) {
    return aoa.map((row) => row.slice());
  }

  // Check whether RASA="TOTAL" rows already exist – if so, skip injection to
  // avoid duplicates (EEPE Manual source data already contains them).
  const hasExistingRasaTotal = aoa
    .slice(schema.headerRows)
    .some(
      (row) =>
        String(row[schema.rasaCol!] ?? "").trim().toUpperCase() === "TOTAL",
    );
  if (hasExistingRasaTotal) {
    return aoa.map((row) => row.slice());
  }

  // Aggregate: key = "LINE|SHIFT|METRIC_UPPER", value = numeric array indexed by col.
  // We use uppercase metric keys so source data casing doesn't matter.
  const totals = new Map<string, number[]>();
  const rowMeta = new Map<
    string,
    { line: string; shift: string; metricUpper: string; unit: string }
  >();
  // Track the order lines appear in the source AoA for correct interleaving.
  const lineOrder: string[] = [];
  const linesSeen = new Set<string>();
  let maxCols = 0;

  for (let ri = schema.headerRows; ri < aoa.length; ri += 1) {
    const row = aoa[ri] ?? [];
    const line = String(row[schema.lineCol] ?? "").trim().toUpperCase();
    const rasa = String(row[schema.rasaCol] ?? "").trim().toUpperCase();
    const shift =
      schema.shiftCol === null
        ? "TOTAL"
        : String(row[schema.shiftCol] ?? "").trim().toUpperCase() || "TOTAL";
    const metricRaw = String(row[schema.metricCol] ?? "").trim();
    const metricUpper = metricRaw.toUpperCase();
    const unit =
      schema.unitCol === null
        ? ""
        : String(row[schema.unitCol] ?? "").trim();

    if (!line || !metricRaw || isPercentMetric(metricRaw) || rasa === "TOTAL") {
      continue;
    }

    if (!linesSeen.has(line)) {
      lineOrder.push(line);
      linesSeen.add(line);
    }

    const key = [line, shift, metricUpper].join("|");
    if (!totals.has(key)) {
      totals.set(key, []);
      rowMeta.set(key, { line, shift, metricUpper, unit });
    }

    const acc = totals.get(key)!;
    maxCols = Math.max(maxCols, row.length);
    for (let ci = schema.dataStartCol; ci < row.length; ci += 1) {
      const parsed = parseNumericValue(row[ci]);
      if (parsed !== null) {
        acc[ci] = (acc[ci] ?? 0) + parsed;
      }
    }
  }

  if (totals.size === 0) {
    return aoa.map((row) => row.slice());
  }

  // Compute INPUT totals per (LINE, SHIFT) for percent denominator.
  const inputTotalsByLineShift = new Map<string, number[]>();
  totals.forEach((acc, key) => {
    const meta = rowMeta.get(key)!;
    if (meta.metricUpper === "INPUT") {
      const lsKey = [meta.line, meta.shift].join("|");
      inputTotalsByLineShift.set(lsKey, acc);
    }
  });

  // Helper: build the RASA='TOTAL' value + percent rows for a (LINE, SHIFT) pair.
  function buildRasaTotalRowsForLineShift(
    line: string,
    shift: string,
  ): CellValue[][] {
    const lsKey = [line, shift].join("|");
    const inputTotals = inputTotalsByLineShift.get(lsKey) ?? [];
    const rowLen = Math.max(maxCols, schema.dataStartCol + 1);
    const result: CellValue[][] = [];

    // Collect which uppercase metric keys are covered by VALUE_METRIC_ORDER so
    // we can emit fallback metrics afterward.
    const coveredUpper = new Set(VALUE_METRIC_ORDER.map((m) => m.toUpperCase()));

    // 1. Emit VALUE rows in canonical order (uppercase label).
    VALUE_METRIC_ORDER.forEach((metric) => {
      const key = [line, shift, metric.toUpperCase()].join("|");
      const acc = totals.get(key);
      if (!acc) return;

      const meta = rowMeta.get(key)!;
      const newRow = Array.from<CellValue>({ length: rowLen }).fill("");
      newRow[schema.lineCol] = line;
      newRow[schema.rasaCol!] = "TOTAL";
      if (schema.shiftCol !== null) newRow[schema.shiftCol] = shift;
      newRow[schema.metricCol] = metric.toUpperCase();
      if (schema.unitCol !== null) newRow[schema.unitCol] = meta.unit || "KG";

      for (let ci = schema.dataStartCol; ci < rowLen; ci += 1) {
        const v = acc[ci];
        newRow[ci] = typeof v === "number" && Number.isFinite(v) ? v : "";
      }

      result.push(newRow);
    });

    // 2. Emit fallback VALUE rows for metrics not in VALUE_METRIC_ORDER.
    rowMeta.forEach((meta, key) => {
      if (
        meta.line !== line ||
        meta.shift !== shift ||
        coveredUpper.has(meta.metricUpper)
      )
        return;
      const acc = totals.get(key)!;
      const newRow = Array.from<CellValue>({ length: rowLen }).fill("");
      newRow[schema.lineCol] = line;
      newRow[schema.rasaCol!] = "TOTAL";
      if (schema.shiftCol !== null) newRow[schema.shiftCol] = shift;
      newRow[schema.metricCol] = meta.metricUpper;
      if (schema.unitCol !== null) newRow[schema.unitCol] = meta.unit || "KG";

      for (let ci = schema.dataStartCol; ci < rowLen; ci += 1) {
        const v = acc[ci];
        newRow[ci] = typeof v === "number" && Number.isFinite(v) ? v : "";
      }

      result.push(newRow);
    });

    // 3. Emit PERCENT rows in canonical order (uppercase label).
    PERCENT_METRIC_ORDER.forEach((metric) => {
      const key = [line, shift, metric.toUpperCase()].join("|");
      const acc = totals.get(key);
      if (!acc) return;

      const newRow = Array.from<CellValue>({ length: rowLen }).fill("");
      newRow[schema.lineCol] = line;
      newRow[schema.rasaCol!] = "TOTAL";
      if (schema.shiftCol !== null) newRow[schema.shiftCol] = shift;
      newRow[schema.metricCol] = `${metric.toUpperCase()} (%)`;
      if (schema.unitCol !== null) newRow[schema.unitCol] = "%";

      for (let ci = schema.dataStartCol; ci < rowLen; ci += 1) {
        const numerator = acc[ci] ?? null;
        const denominator = inputTotals[ci] ?? null;
        newRow[ci] = formatCalculatedPercent(
          calculatePercent(
            typeof numerator === "number" ? numerator : null,
            typeof denominator === "number" ? denominator : null,
          ),
        );
      }

      result.push(newRow);
    });

    return result;
  }

  // Build output: for each LINE group, append source rows first, then
  // RASA='TOTAL' rows for each SHIFT in that line – so totals sit directly
  // below the per-rasa rows of the same LINE.
  const out: CellValue[][] = aoa.slice(0, schema.headerRows).map((r) => r.slice());

  // Group source body rows by LINE, preserving original order within each group.
  const lineGroups = new Map<string, CellValue[][]>();
  for (const line of lineOrder) lineGroups.set(line, []);
  const otherRows: CellValue[][] = []; // rows with no line (blank separators, etc.)

  for (let ri = schema.headerRows; ri < aoa.length; ri += 1) {
    const row = aoa[ri] ?? [];
    const line = String(row[schema.lineCol] ?? "").trim().toUpperCase();
    if (lineGroups.has(line)) {
      lineGroups.get(line)!.push(row.slice());
    } else {
      otherRows.push(row.slice());
    }
  }

  // Collect unique (LINE, SHIFT) pairs per line to know which shifts to emit.
  const shiftsByLine = new Map<string, string[]>();
  const shiftSeenByLine = new Map<string, Set<string>>();
  rowMeta.forEach((meta) => {
    if (!shiftsByLine.has(meta.line)) {
      shiftsByLine.set(meta.line, []);
      shiftSeenByLine.set(meta.line, new Set());
    }
    const seen = shiftSeenByLine.get(meta.line)!;
    if (!seen.has(meta.shift)) {
      seen.add(meta.shift);
      shiftsByLine.get(meta.line)!.push(meta.shift);
    }
  });

  for (const line of lineOrder) {
    const group = lineGroups.get(line) ?? [];
    out.push(...group);

    const shifts = shiftsByLine.get(line) ?? [];
    for (const shift of shifts) {
      out.push(...buildRasaTotalRowsForLineShift(line, shift));
    }
  }

  // Append any rows that didn't belong to a known line (shouldn't happen normally).
  out.push(...otherRows);

  return out;
}

export function injectEepeManualAllLinesTotalRows(
  aoa: CellValue[][],
): CellValue[][] {
  if (aoa.length <= HEADER_ROWS) {
    return aoa.map((row) => row.slice());
  }

  const schema = resolveEepeManualSchema(aoa);
  if (schema.rasaCol === null) {
    return aoa.map((row) => row.slice());
  }

  const out = aoa.map((row) => row.slice());
  const metricTotals = new Map<string, Map<string, number[]>>();
  let maxCols = 0;

  for (let rowIndex = schema.headerRows; rowIndex < aoa.length; rowIndex += 1) {
    const row = aoa[rowIndex] ?? [];
    const lineLabel = String(row[schema.lineCol] ?? "")
      .trim()
      .toUpperCase();
    const rasa = String(row[schema.rasaCol] ?? "")
      .trim()
      .toUpperCase();
    const shift =
      schema.shiftCol === null
        ? "TOTAL"
        : String(row[schema.shiftCol] ?? "")
            .trim()
            .toUpperCase() || "TOTAL";
    const metric = String(row[schema.metricCol] ?? "").trim();
    const metricUpper = metric.toUpperCase();

    if (
      !isNumericLine(lineLabel) ||
      rasa !== "TOTAL" ||
      !metricUpper ||
      isPercentMetric(metric)
    ) {
      continue;
    }

    if (!metricTotals.has(shift)) {
      metricTotals.set(shift, new Map<string, number[]>());
    }

    const totalsByMetric = metricTotals.get(shift);
    if (!totalsByMetric) continue;
    if (!totalsByMetric.has(metricUpper)) {
      totalsByMetric.set(metricUpper, []);
    }

    const totals = totalsByMetric.get(metricUpper);
    if (!totals) continue;

    maxCols = Math.max(maxCols, row.length);
    for (
      let colIndex = schema.dataStartCol;
      colIndex < row.length;
      colIndex += 1
    ) {
      const parsed = parseNumericValue(row[colIndex]);
      if (parsed === null) continue;
      totals[colIndex] = (totals[colIndex] ?? 0) + parsed;
    }
  }

  if (metricTotals.size === 0) {
    return out;
  }

  Array.from(metricTotals.entries()).forEach(([shift, totalsByMetric]) => {
    const inputTotals = totalsByMetric.get("INPUT") ?? [];

    VALUE_METRIC_ORDER.forEach((metric) => {
      const metricUpper = metric.toUpperCase();
      const totals = totalsByMetric.get(metricUpper);
      if (!totals) return;

      const rowLength = Math.max(maxCols, schema.dataStartCol + 1);
      const row = Array.from<CellValue>({ length: rowLength }).fill("");
      row[schema.lineCol] = "TOTAL";
      row[schema.rasaCol!] = "TOTAL";
      if (schema.shiftCol !== null) {
        row[schema.shiftCol] = shift;
      }
      row[schema.metricCol] = metricUpper;

      for (
        let colIndex = schema.dataStartCol;
        colIndex < rowLength;
        colIndex += 1
      ) {
        const value = totals[colIndex];
        row[colIndex] =
          typeof value === "number" && Number.isFinite(value) ? value : "";
      }

      out.push(row);
    });

    PERCENT_METRIC_ORDER.forEach((metric) => {
      const numeratorTotals = totalsByMetric.get(metric.toUpperCase());
      if (!numeratorTotals) return;

      const rowLength = Math.max(maxCols, schema.dataStartCol + 1);
      const row = Array.from<CellValue>({ length: rowLength }).fill("");
      row[schema.lineCol] = "TOTAL";
      row[schema.rasaCol!] = "TOTAL";
      if (schema.shiftCol !== null) {
        row[schema.shiftCol] = shift;
      }
      row[schema.metricCol] = `${metric.toUpperCase()} (%)`;

      for (
        let colIndex = schema.dataStartCol;
        colIndex < rowLength;
        colIndex += 1
      ) {
        const numerator =
          typeof numeratorTotals[colIndex] === "number"
            ? numeratorTotals[colIndex]
            : null;
        const denominator =
          typeof inputTotals[colIndex] === "number"
            ? inputTotals[colIndex]
            : null;
        row[colIndex] = formatCalculatedPercent(
          calculatePercent(numerator, denominator),
        );
      }

      out.push(row);
    });
  });

  return out;
}

function roundTo2(value: number) {
  return Math.round(value * 100) / 100;
}

function toPercentInt(value: number) {
  return Math.round(value * 100);
}

function fromPercentInt(value: number) {
  return value / 100;
}

function snapToStepInt(value: number, step: number) {
  return Math.round(value / step) * step;
}

export function applySnapLogic(value: number, enabled: boolean): number {
  if (!enabled || !Number.isFinite(value)) {
    return value;
  }

  const valueInt = toPercentInt(value);
  const snappedInt = snapToStepInt(valueInt, ESTIMASI_SNAP_STEP_INT);
  return fromPercentInt(snappedInt);
}

function buildSnappedBalancedComponentEstimates(
  targetTotal: number,
  rawByMetric: Partial<Record<string, number>>,
  capsByMetric: Partial<Record<string, number>> = {},
  snapEnabled = true,
): Partial<Record<string, number>> {
  if (!Number.isFinite(targetTotal) || targetTotal < 0) {
    return {};
  }

  const targetInt = toPercentInt(targetTotal);
  const snappedByMetric = new Map<string, number>();
  // Convert caps to integer space for consistent comparison
  const capsIntByMetric = new Map<string, number>();
  PERCENT_COMPONENT_METRICS.forEach((metric) => {
    const cap = capsByMetric[metric];
    if (typeof cap === "number" && Number.isFinite(cap) && cap >= 0) {
      capsIntByMetric.set(metric, toPercentInt(cap));
    }
  });

  PERCENT_COMPONENT_METRICS.forEach((metric) => {
    const raw = rawByMetric[metric];
    if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 0) {
      return;
    }

    const rawInt = toPercentInt(raw);
    const snapStep =
      snapEnabled && rawInt > 0 && rawInt < ESTIMASI_SNAP_STEP_INT
        ? 1
        : ESTIMASI_SNAP_STEP_INT;
    const snappedInt = snapEnabled ? snapToStepInt(rawInt, snapStep) : rawInt;
    const capInt = capsIntByMetric.get(metric) ?? Number.POSITIVE_INFINITY;
    snappedByMetric.set(metric, Math.max(0, Math.min(snappedInt, capInt)));
  });

  if (snappedByMetric.size === 0) {
    return {};
  }

  const orderedBalancingMetrics = [
    ...ESTIMASI_BALANCING_ORDER.filter((metric) => snappedByMetric.has(metric)),
    ...Array.from(snappedByMetric.keys()).filter(
      (metric) =>
        !ESTIMASI_BALANCING_ORDER.includes(
          metric as (typeof ESTIMASI_BALANCING_ORDER)[number],
        ),
    ),
  ];

  let sumInt = Array.from(snappedByMetric.values()).reduce(
    (sum, value) => sum + value,
    0,
  );
  let deltaInt = targetInt - sumInt;

  if (deltaInt !== 0) {
    for (const metric of orderedBalancingMetrics) {
      const current = snappedByMetric.get(metric);
      if (current === undefined) continue;

      const capInt = capsIntByMetric.get(metric) ?? Number.POSITIVE_INFINITY;
      const next = current + deltaInt;
      // Only apply delta if result stays >= 0 and within cap (Issue 1 fix)
      if (next >= 0 && next <= capInt) {
        snappedByMetric.set(metric, next);
        deltaInt = 0;
        break;
      }

      if (next < 0) {
        snappedByMetric.set(metric, 0);
        deltaInt = next;
      }
      // If next > capInt: skip this metric, try the next one
    }
  }

  sumInt = Array.from(snappedByMetric.values()).reduce(
    (sum, value) => sum + value,
    0,
  );
  if (sumInt !== targetInt) {
    // Fallback: apply remaining delta to the first metric that can absorb it
    // respecting cap (may still leave a tiny residual, which is acceptable)
    for (const fallbackMetric of orderedBalancingMetrics) {
      const current = snappedByMetric.get(fallbackMetric) ?? 0;
      const capInt = capsIntByMetric.get(fallbackMetric) ?? Number.POSITIVE_INFINITY;
      const adjusted = current + (targetInt - sumInt);
      if (adjusted >= 0 && adjusted <= capInt) {
        snappedByMetric.set(fallbackMetric, adjusted);
        break;
      }
    }
  }

  const out: Partial<Record<string, number>> = {};
  snappedByMetric.forEach((valueInt, metric) => {
    out[metric] = roundTo2(fromPercentInt(valueInt));
  });

  return out;
}

function forceComponentEstimatesToTarget(
  estimates: Partial<Record<string, number>>,
  targetTotal: number,
  balanceOrder: string[],
): Partial<Record<string, number>> {
  if (!Number.isFinite(targetTotal) || targetTotal < 0) {
    return estimates;
  }

  const estimateInts = new Map<string, number>();
  PERCENT_COMPONENT_METRICS.forEach((metric) => {
    const value = estimates[metric];
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
      estimateInts.set(metric, toPercentInt(value));
    }
  });

  if (estimateInts.size === 0) {
    return estimates;
  }

  const orderedMetrics = [
    ...balanceOrder.filter((metric) => estimateInts.has(metric)),
    ...PERCENT_COMPONENT_METRICS.filter(
      (metric) => estimateInts.has(metric) && !balanceOrder.includes(metric),
    ),
  ];

  const targetInt = toPercentInt(targetTotal);
  let sumInt = Array.from(estimateInts.values()).reduce((sum, value) => sum + value, 0);
  let deltaInt = targetInt - sumInt;

  if (deltaInt > 0) {
    const receiver = orderedMetrics[0];
    if (receiver) {
      estimateInts.set(receiver, (estimateInts.get(receiver) ?? 0) + deltaInt);
    }
  } else if (deltaInt < 0) {
    let remainingDecrease = Math.abs(deltaInt);
    for (const metric of orderedMetrics) {
      const current = estimateInts.get(metric) ?? 0;
      const applied = Math.min(current, remainingDecrease);
      if (applied <= 0) continue;
      estimateInts.set(metric, current - applied);
      remainingDecrease -= applied;
      if (remainingDecrease === 0) break;
    }
  }

  sumInt = Array.from(estimateInts.values()).reduce((sum, value) => sum + value, 0);
  deltaInt = targetInt - sumInt;
  if (deltaInt !== 0) {
    const receiver = orderedMetrics[0];
    if (receiver) {
      estimateInts.set(receiver, Math.max(0, (estimateInts.get(receiver) ?? 0) + deltaInt));
    }
  }

  const balanced: Partial<Record<string, number>> = { ...estimates };
  estimateInts.forEach((valueInt, metric) => {
    balanced[metric] = roundTo2(fromPercentInt(valueInt));
  });
  return balanced;
}

function formatEstimation(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "";
  }
  return `${value}%`;
}

function getMetricShare(lineLabel: string, metric: string): number | null {
  const baseline = EEPE_MANUAL_BASELINE_BY_LINE[lineLabel];
  if (!baseline) return null;
  if (metric === "TOTAL BS") return 1;

  const numerator = baseline.metricProfile[metric];
  if (
    typeof numerator !== "number" ||
    !Number.isFinite(numerator) ||
    numerator <= 0
  ) {
    return null;
  }

  const denominator = PERCENT_COMPONENT_METRICS.reduce((sum, name) => {
    const value = baseline.metricProfile[name];
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0)
      return sum;
    return sum + value;
  }, 0);

  if (denominator <= 0) return null;
  return numerator / denominator;
}

export function getDefaultEepeManualLineTotals(): EepeManualLineTotals {
  const totals: EepeManualLineTotals = {};
  EEPE_MANUAL_LINE_ORDER.forEach((lineLabel) => {
    const baseline = EEPE_MANUAL_BASELINE_BY_LINE[lineLabel];
    if (baseline) {
      totals[lineLabel] = baseline.total;
    }
  });
  return totals;
}

export function getEepeManualLineOrder() {
  return [...EEPE_MANUAL_LINE_ORDER].sort((a, b) => {
    const na = Number(a);
    const nb = Number(b);
    if (Number.isFinite(na) && Number.isFinite(nb)) {
      return na - nb;
    }
    return a.localeCompare(b, undefined, { numeric: true });
  });
}

export function getEepeManualEstimationMetricOrder() {
  return [...PERCENT_COMPONENT_METRICS];
}

export function getDefaultEepeManualMetricsByLine(): EepeManualMetricsByLine {
  const metricsByLine: EepeManualMetricsByLine = {};
  EEPE_MANUAL_LINE_ORDER.forEach((lineLabel) => {
    const baseline = EEPE_MANUAL_BASELINE_BY_LINE[lineLabel];
    if (!baseline) return;
    metricsByLine[lineLabel] = {};
    PERCENT_COMPONENT_METRICS.forEach((metric) => {
      const value = baseline.metricProfile[metric];
      if (typeof value === "number" && Number.isFinite(value)) {
        metricsByLine[lineLabel][metric] = value;
      }
    });
  });
  return metricsByLine;
}

function getMetricPriorityOrder(metrics: string[]) {
  return [
    ...ESTIMASI_BALANCING_ORDER.filter((metric) => metrics.includes(metric)),
    ...metrics.filter(
      (metric) =>
        !ESTIMASI_BALANCING_ORDER.includes(
          metric as (typeof ESTIMASI_BALANCING_ORDER)[number],
        ),
    ),
  ];
}

function isPeriodLabel(label: string): boolean {
  return /^P\d+$/i.test(label.trim());
}

function resolveAutoAdjustSourceLabel(
  autoAdjust: EepeManualAutoAdjustConfig | undefined,
): string | null {
  if (!autoAdjust || autoAdjust.mode === "off") {
    return null;
  }

  if (autoAdjust.mode === "period") {
    return autoAdjust.periodKey?.trim() || null;
  }

  if (autoAdjust.mode === "ytd") {
    return autoAdjust.ytdKey?.trim() || null;
  }

  return "GRAND";
}

function getEepeManualAggregateHeaderRow(
  aoa: CellValue[][],
  schema: EepeManualSchema,
): CellValue[] {
  let bestRow: CellValue[] = aoa[0] ?? [];
  let bestScore = -1;

  for (let rowIndex = 0; rowIndex < schema.headerRows; rowIndex += 1) {
    const row = aoa[rowIndex] ?? [];
    let score = 0;

    for (
      let colIndex = schema.dataStartCol;
      colIndex < row.length;
      colIndex += 1
    ) {
      const label = String(row[colIndex] ?? "").trim();
      if (!label) continue;
      if (
        label === "GRAND" ||
        label.toUpperCase().startsWith("YTD") ||
        isPeriodLabel(label)
      ) {
        score += 1;
      }
    }

    if (score > bestScore) {
      bestRow = row;
      bestScore = score;
    }
  }

  return bestRow;
}

function buildMetricsByLineForHeader(
  aoa: CellValue[][],
  headerLabel: string,
): Record<string, Partial<Record<string, number>>> {
  if (aoa.length === 0) return {};

  const schema = resolveEepeManualSchema(aoa);
  const headerRow = getEepeManualAggregateHeaderRow(aoa, schema);
  const targetColIndex = headerRow.findIndex(
    (value, index) =>
      index >= schema.dataStartCol &&
      String(value ?? "").trim() === headerLabel.trim(),
  );
  if (targetColIndex < 0) return {};

  const metricsByLine: Record<string, Partial<Record<string, number>>> = {};

  for (let rowIndex = schema.headerRows; rowIndex < aoa.length; rowIndex += 1) {
    const row = aoa[rowIndex] ?? [];
    const lineLabel = String(row[schema.lineCol] ?? "")
      .trim()
      .padStart(2, "0");
    const metric = String(row[schema.metricCol] ?? "").trim();
    const baseMetric = metric.endsWith(" (%)")
      ? metric.slice(0, -4).trim()
      : metric;
    const isPercentRow = metric.endsWith(" (%)");
    const rasa =
      schema.rasaCol === null
        ? "TOTAL"
        : String(row[schema.rasaCol] ?? "")
            .trim()
            .toUpperCase() || "TOTAL";

    if (!isPercentRow || rasa !== "TOTAL" || !BS_METRICS_UPPER.has(baseMetric.toUpperCase())) {
      continue;
    }

    const parsed = parseEstimasiPercentValue(row[targetColIndex]);
    if (parsed === null || !Number.isFinite(parsed) || parsed < 0) {
      continue;
    }

    if (!metricsByLine[lineLabel]) {
      metricsByLine[lineLabel] = {};
    }
    metricsByLine[lineLabel][baseMetric] = parsed;
  }

  return metricsByLine;
}

function buildGrandMetricsByLine(
  aoa: CellValue[][],
): Record<string, Partial<Record<string, number>>> {
  return buildMetricsByLineForHeader(aoa, "GRAND");
}

export function getEepeManualGrandMetricsByLine(
  aoa: CellValue[][],
): Record<string, Partial<Record<string, number>>> {
  return buildGrandMetricsByLine(aoa);
}

export function getEepeManualReferenceHeaderOptions(
  aoa: CellValue[][],
): EepeManualReferenceHeaderOptions {
  if (aoa.length === 0) {
    return { periodKeys: [], ytdKeys: [] };
  }

  const schema = resolveEepeManualSchema(aoa);
  const headerRow = getEepeManualAggregateHeaderRow(aoa, schema);
  const periodKeys: string[] = [];
  const ytdKeys: string[] = [];

  headerRow.forEach((value, index) => {
    if (index < schema.dataStartCol) return;
    const label = String(value ?? "").trim();
    if (!label) return;

    if (isPeriodLabel(label)) {
      periodKeys.push(label);
      return;
    }

    if (label.toUpperCase().startsWith("YTD")) {
      ytdKeys.push(label);
    }
  });

  return { periodKeys, ytdKeys };
}

export function getEepeManualReferenceMetricsByLine(
  aoa: CellValue[][],
  autoAdjust: EepeManualAutoAdjustConfig | undefined,
): Record<string, Partial<Record<string, number>>> {
  const sourceLabel = resolveAutoAdjustSourceLabel(autoAdjust);
  if (!sourceLabel) {
    return {};
  }

  return buildMetricsByLineForHeader(aoa, sourceLabel);
}

export function extractEepeManualEstimationsFromTable(
  aoa: CellValue[][],
): EepeManualEstimationsFromTable {
  if (aoa.length === 0) {
    return { modeByLine: {}, totalsByLine: {}, metricsByLine: {} };
  }

  const schema = resolveEepeManualSchema(aoa);
  if (schema.estimasiCol === null) {
    return { modeByLine: {}, totalsByLine: {}, metricsByLine: {} };
  }

  const modeByLine: EepeManualModeByLine = {};
  const totalsByLine: EepeManualLineTotals = {};
  const metricsByLine: EepeManualMetricsByLine = {};

  for (let rowIndex = schema.headerRows; rowIndex < aoa.length; rowIndex += 1) {
    const row = aoa[rowIndex] ?? [];
    const lineLabel = String(row[schema.lineCol] ?? "")
      .trim()
      .padStart(2, "0");
    const metric = String(row[schema.metricCol] ?? "").trim();
    const baseMetric = metric.endsWith(" (%)")
      ? metric.slice(0, -4).trim()
      : metric;
    const isPercentRow = metric.endsWith(" (%)");
    const rasa =
      schema.rasaCol === null
        ? "TOTAL"
        : String(row[schema.rasaCol] ?? "")
            .trim()
            .toUpperCase() || "TOTAL";

    if (!isPercentRow || rasa !== "TOTAL" || !BS_METRICS_UPPER.has(baseMetric.toUpperCase())) {
      continue;
    }

    const parsedEstimasi = parseEstimasiPercentValue(row[schema.estimasiCol]);
    if (parsedEstimasi === null || !Number.isFinite(parsedEstimasi)) {
      continue;
    }

    if (lineLabel.toUpperCase() === "TOTAL") {
      if (baseMetric === "TOTAL BS") {
        totalsByLine.TOTAL = roundTo2(parsedEstimasi);
        continue;
      }

      if (!metricsByLine.TOTAL) {
        metricsByLine.TOTAL = {};
      }
      metricsByLine.TOTAL[baseMetric] = roundTo2(parsedEstimasi);
      modeByLine.TOTAL = "per-metric";
      continue;
    }

    modeByLine[lineLabel] = "per-metric";
    if (!metricsByLine[lineLabel]) {
      metricsByLine[lineLabel] = {};
    }

    if (baseMetric === "TOTAL BS") {
      totalsByLine[lineLabel] = roundTo2(parsedEstimasi);
      continue;
    }

    metricsByLine[lineLabel][baseMetric] = roundTo2(parsedEstimasi);
  }

  return {
    modeByLine,
    totalsByLine,
    metricsByLine,
  };
}

function redistributeToAvailableCapacity(
  allocations: Partial<Record<string, number>>,
  amount: number,
  metrics: string[],
  caps: Partial<Record<string, number>>,
  weights: Partial<Record<string, number>>,
): number {
  let remaining = amount;
  if (remaining <= 0) return 0;

  for (
    let guard = 0;
    guard < metrics.length * 4 && remaining > 1e-9;
    guard += 1
  ) {
    const eligible = metrics.filter((metric) => {
      const cap = caps[metric] ?? Number.POSITIVE_INFINITY;
      const current = allocations[metric] ?? 0;
      return current + 1e-9 < cap;
    });

    if (eligible.length === 0) {
      break;
    }

    const totalWeight = eligible.reduce(
      (sum, metric) => sum + Math.max(weights[metric] ?? 0, 0),
      0,
    );

    let distributedThisPass = 0;
    eligible.forEach((metric, index) => {
      const cap = caps[metric] ?? Number.POSITIVE_INFINITY;
      const current = allocations[metric] ?? 0;
      const room = Math.max(0, cap - current);
      if (room <= 0) return;

      const ratio =
        totalWeight > 0
          ? Math.max(weights[metric] ?? 0, 0) / totalWeight
          : 1 / eligible.length;
      const desired =
        index === eligible.length - 1 ? remaining : remaining * ratio;
      const applied = Math.min(room, desired);
      if (applied <= 0) return;

      allocations[metric] = current + applied;
      distributedThisPass += applied;
    });

    if (distributedThisPass <= 1e-9) {
      break;
    }

    remaining -= distributedThisPass;
  }

  return Math.max(0, remaining);
}

function applySoftOverflow(
  allocations: Partial<Record<string, number>>,
  amount: number,
  priorityOrder: string[],
) {
  if (amount <= 0) return;

  const targetMetric = priorityOrder[0];
  if (!targetMetric) return;
  allocations[targetMetric] = (allocations[targetMetric] ?? 0) + amount;
}

function transferBudgetToMetric(
  allocations: Partial<Record<string, number>>,
  receiver: string,
  amount: number,
  donors: string[],
  donorFloorByMetric: Partial<Record<string, number>>,
  capsByMetric: Partial<Record<string, number>> = {},
) {
  let remaining = amount;
  if (remaining <= 0) return 0;

  // Issue 3 fix: limit transfer by receiver's remaining cap room so we never
  // push the receiver above its max threshold.
  const receiverCap = capsByMetric[receiver] ?? Number.POSITIVE_INFINITY;

  donors.forEach((metric) => {
    if (metric === receiver || remaining <= 1e-9) return;

    // Recalculate receiver room each iteration since it grows as we transfer
    const receiverCurrent = allocations[receiver] ?? 0;
    const receiverRoom = Math.max(0, receiverCap - receiverCurrent);
    if (receiverRoom <= 1e-9) return;

    const current = allocations[metric] ?? 0;
    const donorFloor = Math.max(0, donorFloorByMetric[metric] ?? 0);
    const available = Math.max(0, current - donorFloor);
    if (available <= 0) return;

    const applied = Math.min(available, remaining, receiverRoom);
    allocations[metric] = current - applied;
    allocations[receiver] = receiverCurrent + applied;
    remaining -= applied;
  });

  return Math.max(0, remaining);
}

function buildTotalModeLineEstimates(
  lineLabel: string,
  targetTotal: number,
  referenceMetrics: Partial<Record<string, number>>,
  referenceSourceLabel: string | null,
  totalModeConfig: EepeManualTotalModeLineConfig,
) {
  const baseline = EEPE_MANUAL_BASELINE_BY_LINE[lineLabel];
  if (!baseline) {
    return {
      estimates: {} as Partial<Record<string, number>>,
      warnings: [] as EepeManualEstimationNotice[],
    };
  }

  const baselineRawByMetric: Partial<Record<string, number>> = {};
  const capsByMetric: Partial<Record<string, number>> = {};
  const metrics = [...PERCENT_COMPONENT_METRICS];
  const priorityOrder = getMetricPriorityOrder(metrics);
  const warnings: EepeManualEstimationNotice[] = [];
  const fixedByMetric: Partial<Record<string, number>> = {};
  const unlockedMetrics: string[] = [];
  let fixedTotal = 0;

  metrics.forEach((metric) => {
    const rawFixed = totalModeConfig.fixedByMetric?.[metric];
    if (
      typeof rawFixed === "number" &&
      Number.isFinite(rawFixed) &&
      rawFixed >= 0
    ) {
      fixedByMetric[metric] = rawFixed;
      fixedTotal += rawFixed;
    } else {
      unlockedMetrics.push(metric);
    }

    const metricShare = getMetricShare(lineLabel, metric) ?? 0;
    baselineRawByMetric[metric] = targetTotal * metricShare;

    const rawCap = totalModeConfig.maxByMetric?.[metric];
    if (typeof rawCap === "number" && Number.isFinite(rawCap) && rawCap >= 0) {
      capsByMetric[metric] = rawCap;
    }
  });

  const unlockedPriorityOrder = priorityOrder.filter((metric) =>
    unlockedMetrics.includes(metric),
  );

  if (fixedTotal > targetTotal + 1e-9) {
    const scaleRatio = targetTotal > 0 ? targetTotal / fixedTotal : 0;
    Object.keys(fixedByMetric).forEach((metric) => {
      const value = fixedByMetric[metric];
      if (typeof value === "number" && Number.isFinite(value)) {
        fixedByMetric[metric] = value * scaleRatio;
      }
    });
    fixedTotal = Object.values(fixedByMetric).reduce<number>(
      (sum, value) => sum + (typeof value === "number" && Number.isFinite(value) ? value : 0),
      0,
    );
    warnings.push({
      level: "warning",
      message: `Total override melebihi target ${targetTotal.toFixed(2)}%; override di-scale otomatis agar total estimasi tetap sesuai target.`,
    });
  } else if (fixedTotal > 0) {
    warnings.push({
      level: "info",
      message: `Override aktif ${fixedTotal.toFixed(2)}%; sisa budget untuk metric lain ${Math.max(0, targetTotal - fixedTotal).toFixed(2)}%.`,
    });
  }

  metrics.forEach((metric) => {
    const fixedValue = fixedByMetric[metric];
    const cap = capsByMetric[metric];
    const referenceValue = referenceMetrics[metric];

    if (
      typeof fixedValue === "number" &&
      typeof cap === "number" &&
      Number.isFinite(cap) &&
      fixedValue > cap + 1e-9
    ) {
      warnings.push({
        level: "critical",
        message: `${metric} override ${fixedValue.toFixed(2)}% melebihi max ${cap.toFixed(2)}%; override diprioritaskan.`,
      });
    }

    if (
      typeof fixedValue === "number" &&
      referenceSourceLabel &&
      typeof referenceValue === "number" &&
      Number.isFinite(referenceValue) &&
      fixedValue + 1e-9 < referenceValue
    ) {
      warnings.push({
        level: "warning",
        message: `${metric} override ${fixedValue.toFixed(2)}% berada di bawah ${referenceSourceLabel} ${referenceValue.toFixed(2)}%; override diprioritaskan.`,
      });
    }
  });

  const remainingTarget = Math.max(0, targetTotal - fixedTotal);
  const unlockedBaselineTotal = unlockedMetrics.reduce(
    (sum, metric) => sum + (baselineRawByMetric[metric] ?? 0),
    0,
  );

  const allocations: Partial<Record<string, number>> = {};
  unlockedMetrics.forEach((metric) => {
    const baselineValue = baselineRawByMetric[metric] ?? 0;
    allocations[metric] =
      unlockedBaselineTotal > 0
        ? (baselineValue / unlockedBaselineTotal) * remainingTarget
        : 0;
  });

  let cappedExcess = 0;
  unlockedMetrics.forEach((metric) => {
    const cap = capsByMetric[metric] ?? Number.POSITIVE_INFINITY;
    const current = allocations[metric] ?? 0;
    if (current <= cap) return;
    cappedExcess += current - cap;
    allocations[metric] = cap;
  });

  if (cappedExcess > 1e-9) {
    const remaining = redistributeToAvailableCapacity(
      allocations,
      cappedExcess,
      unlockedMetrics,
      capsByMetric,
      Object.fromEntries(
        unlockedMetrics.map((metric) => [metric, allocations[metric] ?? 0]),
      ),
    );

    if (remaining > 1e-9) {
      applySoftOverflow(allocations, remaining, unlockedPriorityOrder);
      warnings.push({
        level: "critical",
        message:
          "Target total melebihi kapasitas threshold; sebagian estimasi melewati max metric.",
      });
    }
  }

  if (referenceSourceLabel) {
    const shortages = unlockedMetrics
      .map((metric) => {
        const referenceValue = referenceMetrics[metric];
        const current = allocations[metric] ?? 0;
        return {
          metric,
          referenceValue,
          shortage:
            typeof referenceValue === "number" &&
            Number.isFinite(referenceValue)
              ? Math.max(0, referenceValue - current)
              : 0,
        };
      })
      .filter((item) => item.shortage > 1e-9)
      .sort((a, b) => b.shortage - a.shortage);

    shortages.forEach(({ metric, referenceValue, shortage }) => {
      const cap = capsByMetric[metric] ?? Number.POSITIVE_INFINITY;
      const current = allocations[metric] ?? 0;
      const capRoom = Math.max(0, cap - current);
      const desiredIncrease = Math.min(shortage, capRoom);
      if (desiredIncrease <= 1e-9) {
        if (
          typeof referenceValue === "number" &&
          Number.isFinite(referenceValue) &&
          referenceValue > cap + 1e-9
        ) {
          warnings.push({
            level: "warning",
            message: `${metric} ${referenceSourceLabel} ${referenceValue.toFixed(2)}% melebihi max ${cap.toFixed(2)}%.`,
          });
        }
        return;
      }

      const primaryDonorFloor: Partial<Record<string, number>> = {};
      unlockedMetrics.forEach((donorMetric) => {
        const baselineValue =
          unlockedBaselineTotal > 0
            ? ((baselineRawByMetric[donorMetric] ?? 0) /
                unlockedBaselineTotal) *
              remainingTarget
            : 0;
        const donorReference = referenceMetrics[donorMetric];
        // Issue 2 fix: use the HIGHER of baseline and reference as the donor floor.
        // This prevents a donor metric from being drained below its own reference value
        // while trying to satisfy another metric's shortage.
        primaryDonorFloor[donorMetric] =
          typeof donorReference === "number" && Number.isFinite(donorReference)
            ? Math.max(baselineValue, donorReference)
            : baselineValue;
      });

      const donorOrder = unlockedPriorityOrder.filter(
        (candidate) => candidate !== metric,
      );
      let remaining = transferBudgetToMetric(
        allocations,
        metric,
        desiredIncrease,
        donorOrder,
        primaryDonorFloor,
        capsByMetric,
      );

      if (remaining > 1e-9) {
        const softFloor: Partial<Record<string, number>> = {};
        unlockedMetrics.forEach((donorMetric) => {
          softFloor[donorMetric] = 0;
        });
        remaining = transferBudgetToMetric(
          allocations,
          metric,
          remaining,
          donorOrder,
          softFloor,
          capsByMetric,
        );
      }

      if (
        remaining > 1e-9 &&
        typeof referenceValue === "number" &&
        Number.isFinite(referenceValue)
      ) {
        warnings.push({
          level: "warning",
          message: `${metric} masih ${remaining.toFixed(2)}% di bawah ${referenceSourceLabel} ${referenceValue.toFixed(2)}%; distribusi mengikuti data historis.`,
        });
      }
    });
  }

  const snappedUnlocked =
    unlockedMetrics.length > 0
      ? buildSnappedBalancedComponentEstimates(
          remainingTarget,
          allocations,
          capsByMetric,
          true,
        )
      : {};
  const snapped: Partial<Record<string, number>> = { ...snappedUnlocked };
  Object.entries(fixedByMetric).forEach(([metric, value]) => {
    if (typeof value === "number" && Number.isFinite(value)) {
      snapped[metric] = roundTo2(value);
    }
  });

  const finalBalanceOrder = [
    ...unlockedPriorityOrder,
    ...priorityOrder.filter((metric) => !unlockedPriorityOrder.includes(metric)),
  ];
  const balanced = forceComponentEstimatesToTarget(
    snapped,
    targetTotal,
    finalBalanceOrder,
  );

  const finalTotal = metrics.reduce(
    (sum, metric) => sum + (balanced[metric] ?? 0),
    0,
  );

  if (remainingTarget > 1e-9 && unlockedMetrics.length === 0) {
    warnings.push({
      level: "critical",
      message: `Semua metric di-override; sisa target ${remainingTarget.toFixed(2)}% tidak bisa didistribusikan.`,
    });
  }

  metrics.forEach((metric) => {
    const cap = capsByMetric[metric];
    const value = balanced[metric];
    if (
      typeof cap === "number" &&
      Number.isFinite(cap) &&
      typeof value === "number" &&
      Number.isFinite(value) &&
      value > cap + 0.005
    ) {
      warnings.push({
        level: "critical",
        message: `${metric} estimasi ${value.toFixed(2)}% melewati max ${cap.toFixed(2)}%.`,
      });
    }
  });

  return {
    estimates:
      Object.keys(balanced).length > 0
        ? {
            ...balanced,
            "TOTAL BS": roundTo2(finalTotal),
          }
        : ({} as Partial<Record<string, number>>),
    warnings,
  };
}

export function injectEepeManualEstimasiColumn(
  aoa: CellValue[][],
  totalsByLine: EepeManualLineTotals,
  modeByLine: EepeManualModeByLine,
  metricsByLine: EepeManualMetricsByLine,
  totalModeConfigByLine: EepeManualTotalModeConfigByLine = {},
  snapEnabledByLine: EepeManualSnapEnabledByLine = {},
): {
  aoa: CellValue[][];
  missingBaselineLines: string[];
  warningsByLine: Record<string, EepeManualEstimationNotice[]>;
} {
  if (aoa.length === 0) {
    return { aoa: [], missingBaselineLines: [], warningsByLine: {} };
  }

  const schema = resolveEepeManualSchema(aoa);
  const insertCol = schema.metricCol + 1;
  const sourceDataStart = schema.dataStartCol;
  const missingBaseline = new Set<string>();
  const warningsByLine: Record<string, EepeManualEstimationNotice[]> = {};
  const referenceMetricsCache = new Map<
    string,
    Record<string, Partial<Record<string, number>>>
  >();

  const grandColIndex = (aoa[0] ?? []).findIndex(
    (value) => String(value ?? "").trim() === "GRAND",
  );
  const inputGrandByLine = new Map<string, number>();

  for (let rowIndex = schema.headerRows; rowIndex < aoa.length; rowIndex += 1) {
    const row = aoa[rowIndex] ?? [];
    const lineLabel = String(row[schema.lineCol] ?? "").trim();
    const rasa =
      schema.rasaCol === null
        ? "TOTAL"
        : String(row[schema.rasaCol] ?? "")
            .trim()
            .toUpperCase() || "TOTAL";
    const metric = String(row[schema.metricCol] ?? "").trim();
    if (
      !isNumericLine(lineLabel) ||
      rasa !== "TOTAL" ||
      metric !== "INPUT" ||
      grandColIndex < 0
    ) {
      continue;
    }

    const inputGrand = parseNumericValue(row[grandColIndex]);
    if (inputGrand !== null && Number.isFinite(inputGrand) && inputGrand > 0) {
      inputGrandByLine.set(lineLabel, inputGrand);
    }
  }

  const getLineTotalTarget = (lineLabel: string) => {
    const fallbackTotal = EEPE_MANUAL_BASELINE_BY_LINE[lineLabel]?.total;
    return totalsByLine[lineLabel] ?? fallbackTotal ?? null;
  };

  const lineEstimatesByMetric = new Map<
    string,
    Partial<Record<string, number>>
  >();

  const buildPerMetricEstimates = (
    lineMetrics: Partial<Record<string, number>>,
    snapEnabled: boolean,
  ): Partial<Record<string, number>> => {
    const rawByMetric: Partial<Record<string, number>> = {};
    let totalFromMetrics = 0;

    PERCENT_COMPONENT_METRICS.forEach((metric) => {
      const value = lineMetrics[metric];
      if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
        return;
      }

      rawByMetric[metric] = value;
      totalFromMetrics += value;
    });

    if (totalFromMetrics <= 0) {
      return {};
    }

    const snapped = buildSnappedBalancedComponentEstimates(
      totalFromMetrics,
      rawByMetric,
      {},
      snapEnabled,
    );

    return {
      ...snapped,
      "TOTAL BS": roundTo2(totalFromMetrics),
    };
  };

  const getLineEstimates = (
    lineLabel: string,
  ): Partial<Record<string, number>> => {
    const cached = lineEstimatesByMetric.get(lineLabel);
    if (cached) {
      return cached;
    }

    const lineMode = modeByLine[lineLabel] ?? "total";

    if (lineMode === "per-metric") {
      const result = buildPerMetricEstimates(
        metricsByLine[lineLabel] ?? {},
        snapEnabledByLine[lineLabel] ?? false,
      );
      if (Object.keys(result).length === 0) {
        lineEstimatesByMetric.set(lineLabel, {});
        return {};
      }

      lineEstimatesByMetric.set(lineLabel, result);
      return result;
    }

    if (!EEPE_MANUAL_BASELINE_BY_LINE[lineLabel]) {
      lineEstimatesByMetric.set(lineLabel, {});
      return {};
    }

    const targetTotal = getLineTotalTarget(lineLabel);
    if (
      targetTotal === null ||
      !Number.isFinite(targetTotal) ||
      targetTotal < 0
    ) {
      lineEstimatesByMetric.set(lineLabel, {});
      return {};
    }

    const totalModeConfig = totalModeConfigByLine[lineLabel] ?? {};
    const autoAdjust = totalModeConfig.autoAdjust;
    const referenceSourceLabel = resolveAutoAdjustSourceLabel(autoAdjust);
    const cacheKey = `${autoAdjust?.mode ?? "off"}|${autoAdjust?.periodKey ?? ""}|${autoAdjust?.ytdKey ?? ""}`;
    if (!referenceMetricsCache.has(cacheKey)) {
      referenceMetricsCache.set(
        cacheKey,
        getEepeManualReferenceMetricsByLine(aoa, autoAdjust),
      );
    }
    const referenceMetricsByLine = referenceMetricsCache.get(cacheKey) ?? {};
    const lineReferenceMetrics = referenceMetricsByLine[lineLabel] ?? {};
    const { estimates, warnings } = buildTotalModeLineEstimates(
      lineLabel,
      targetTotal,
      lineReferenceMetrics,
      referenceSourceLabel,
      totalModeConfig,
    );

    if (
      referenceSourceLabel &&
      Object.keys(lineReferenceMetrics).length === 0
    ) {
      warnings.push({
        level: "info",
        message: `Acuan ${referenceSourceLabel} tidak ditemukan untuk line ini; distribusi memakai baseline historis.`,
      });
    }

    if (warnings.length > 0) {
      warningsByLine[lineLabel] = warnings;
    }

    lineEstimatesByMetric.set(lineLabel, estimates);
    return estimates;
  };

  const getLineMetricEstimate = (
    lineLabel: string,
    metricName: string,
  ): number | null => {
    const lineEstimates = getLineEstimates(lineLabel);
    const value = lineEstimates[metricName];
    if (typeof value !== "number" || !Number.isFinite(value)) {
      return null;
    }
    return roundTo2(value);
  };

  const totalLineTarget =
    typeof totalsByLine.TOTAL === "number" &&
    Number.isFinite(totalsByLine.TOTAL)
      ? totalsByLine.TOTAL
      : null;

  const totalRawByMetric = new Map<string, number>();
  let totalWeight = 0;

  if (totalLineTarget !== null) {
    PERCENT_METRIC_ORDER.forEach((metricName) => {
      let weighted = 0;
      let weight = 0;

      inputGrandByLine.forEach((inputGrand, lineLabel) => {
        const lineEstimate = getLineMetricEstimate(lineLabel, metricName);
        if (lineEstimate === null) {
          return;
        }

        weighted += lineEstimate * inputGrand;
        weight += inputGrand;
      });

      if (weight > 0) {
        totalRawByMetric.set(metricName, weighted / weight);
      }

      totalWeight = weight;
    });
  }

  const totalLineEstimatesByMetric: Partial<Record<string, number>> = {};

  if ((modeByLine.TOTAL ?? "total") === "per-metric") {
    Object.assign(
      totalLineEstimatesByMetric,
      buildPerMetricEstimates(
        metricsByLine.TOTAL ?? {},
        snapEnabledByLine.TOTAL ?? false,
      ),
    );
  }

  if (
    Object.keys(totalLineEstimatesByMetric).length === 0 &&
    totalLineTarget !== null &&
    totalWeight > 0
  ) {
    const rawByMetric: Partial<Record<string, number>> = {};
    PERCENT_COMPONENT_METRICS.forEach((metricName) => {
      const raw = totalRawByMetric.get(metricName);
      if (raw === undefined || !Number.isFinite(raw) || raw < 0) {
        return;
      }
      rawByMetric[metricName] = raw;
    });

    const snapped = buildSnappedBalancedComponentEstimates(
      totalLineTarget,
      rawByMetric,
      {},
      true,
    );
    const hasAnyComponent = Object.keys(snapped).length > 0;
    if (hasAnyComponent) {
      Object.assign(totalLineEstimatesByMetric, snapped);
      totalLineEstimatesByMetric["TOTAL BS"] = roundTo2(totalLineTarget);
    }
  }

  const totalLineMetricEstimate = (metricName: string): number | null => {
    const value = totalLineEstimatesByMetric[metricName];
    if (typeof value !== "number" || !Number.isFinite(value)) {
      return null;
    }
    return roundTo2(value);
  };

  const out = aoa.map((sourceRow, rowIndex) => {
    const row = sourceRow.slice();
    row.splice(insertCol, 0, "");

    if (rowIndex === 2) {
      row[insertCol] = "Estimasi";
      return row;
    }

    if (rowIndex < schema.headerRows) {
      return row;
    }

    const lineLabel = String(sourceRow[schema.lineCol] ?? "")
      .trim()
      .padStart(2, "0");
    const rasa =
      schema.rasaCol === null
        ? "TOTAL"
        : String(sourceRow[schema.rasaCol] ?? "")
            .trim()
            .toUpperCase() || "TOTAL";
    const metric = String(sourceRow[schema.metricCol] ?? "").trim();
    const baseMetric = metric.endsWith(" (%)")
      ? metric.slice(0, -4).trim()
      : metric;
    const isPercentRow = metric.endsWith(" (%)");
    // Normalise to title case so lookups into estimates maps (keyed by PERCENT_METRIC_ORDER) succeed
    // even when baseMetric comes in as uppercase (e.g. "BS ADONAN" vs "BS Adonan")
    const titleMetric =
      METRIC_UPPER_TO_TITLE.get(baseMetric.toUpperCase()) ?? baseMetric;

    if (!isPercentRow || rasa !== "TOTAL" || !BS_METRICS_UPPER.has(baseMetric.toUpperCase())) {
      return row;
    }

    if (lineLabel.toUpperCase() === "TOTAL") {
      row[insertCol] = formatEstimation(totalLineMetricEstimate(titleMetric));
      return row;
    }

    const lineMode = modeByLine[lineLabel] ?? "total";

    if (lineMode === "per-metric") {
      row[insertCol] = formatEstimation(
        getLineMetricEstimate(lineLabel, titleMetric),
      );
      return row;
    }

    const estimated = getLineMetricEstimate(lineLabel, titleMetric);
    if (estimated === null) {
      if (!EEPE_MANUAL_BASELINE_BY_LINE[lineLabel]) {
        missingBaseline.add(lineLabel);
      }
      row[insertCol] = "";
      return row;
    }

    row[insertCol] = formatEstimation(estimated);

    for (
      let colIndex = sourceDataStart;
      colIndex < sourceRow.length;
      colIndex += 1
    ) {
      const sourceValue = sourceRow[colIndex];
      if (
        sourceValue === null ||
        sourceValue === undefined ||
        sourceValue === ""
      ) {
        row[colIndex + 1] = "";
      }
    }

    return row;
  });

  return {
    aoa: out,
    missingBaselineLines: Array.from(missingBaseline).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true }),
    ),
    warningsByLine,
  };
}

export function filterEepeManualRows(
  aoa: CellValue[][],
  hideEmpty: boolean,
  displayMode: EepeManualProcessingDisplayMode,
  rasaMode: EepeManualRasaMode,
  showInputOutput = true,
): CellValue[][] {
  const schema = resolveEepeManualSchema(aoa);

  return aoa.filter((row, rowIndex) => {
    if (rowIndex < schema.headerRows) return true;
    if (!row) return false;

    const metric = String(row[schema.metricCol] ?? "").trim();
    const isPercentRow = isPercentMetric(metric);
    const metricBase = metric.endsWith(" (%)")
      ? metric.slice(0, -4).trim().toUpperCase()
      : metric.toUpperCase();

    if (!showInputOutput && (metricBase === "INPUT" || metricBase === "OUTPUT"))
      return false;

    if (displayMode === "values" && isPercentRow) return false;
    if (displayMode === "percent" && !isPercentRow) return false;

    if (rasaMode === "total" && schema.rasaCol !== null) {
      const rasa = String(row[schema.rasaCol] ?? "")
        .trim()
        .toUpperCase();
      if (rasa !== "TOTAL") return false;
    }

    if (hideEmpty) {
      for (let col = schema.dataStartCol; col < row.length; col += 1) {
        const value = row[col];
        if (
          value !== null &&
          value !== undefined &&
          value !== "" &&
          value !== 0
        )
          return true;
      }
      return false;
    }

    return true;
  });
}
