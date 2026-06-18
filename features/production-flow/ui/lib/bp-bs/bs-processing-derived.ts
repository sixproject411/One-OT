import {
  filterBpRows,
  injectBpAggregateRows,
  injectBpEstimasiColumn,
  normalizeBpPercentRows,
  type BpBsThresholds,
  type BpDisplayMode,
  type BpSectionMode,
} from "@/features/production-flow/ui/lib/bp-bs/bp-bs-processing";
import { filterBpRowsByMetricVisibility } from "@/features/production-flow/ui/lib/bp-bs/bp-metric-filter";
import type { CellValue } from "@/features/production-flow/ui/lib/shared/dashboard-utils";
import {
  filterEepeManualRows,
  getEepeManualReferenceHeaderOptions,
  injectEepeManualAllLinesTotalRows,
  injectEepeManualEstimasiColumn,
  injectEepeManualPercentRows,
  injectEepeManualRasaTotalRows,
  resolveEepeManualSchema,
  type EepeManualMetricsByLine,
  type EepeManualModeByLine,
  type EepeManualProcessingDisplayMode,
  type EepeManualRasaMode,
  type EepeManualReferenceHeaderOptions,
  type EepeManualSnapEnabledByLine,
  type EepeManualTotalModeConfigByLine,
  type EepeManualLineTotals,
} from "@/features/production-flow/ui/lib/eepe/eepe-manual-bs-processing";
import {
  applyBsColumnVisibility,
  applyMonthlyCutoffToAoa,
  type BsColumnVisibility,
} from "@/features/production-flow/ui/lib/shared/monthly-cutoff";

interface VisibleDayCountParams {
  aoa: CellValue[][];
  dataStartCol: number;
}

export interface BpProcessingDerivedResult {
  cutoffSourceAoa: CellValue[][];
  aoaWithEstimasi: CellValue[][];
  aoaWithAggregates: CellValue[][];
  visibleAoa: CellValue[][];
  filteredAoa: CellValue[][];
  visibleCutoffDayCount: number;
}

export interface EepeProcessingDerivedResult {
  cutoffSourceAoa: CellValue[][];
  aoaWithPercent: CellValue[][];
  aoaWithTotalGroup: CellValue[][];
  aoaWithEstimasi: CellValue[][];
  visibleAoa: CellValue[][];
  filteredAoa: CellValue[][];
  referenceHeaderOptions: EepeManualReferenceHeaderOptions;
  missingBaselineLines: string[];
  warningsByLine: Record<
    string,
    ReturnType<typeof injectEepeManualEstimasiColumn>["warningsByLine"][string]
  >;
  visibleCutoffDayCount: number;
}

function countVisibleCutoffDays({ aoa, dataStartCol }: VisibleDayCountParams): number {
  if (aoa.length === 0) return 0;
  const headerRow = aoa[0] ?? [];
  let count = 0;

  for (let colIndex = dataStartCol; colIndex < headerRow.length; colIndex += 1) {
    const value = headerRow[colIndex];
    if (
      value instanceof Date ||
      /^\d{1,2}(?:[\/-]\d{1,2})?/.test(String(value ?? "").trim())
    ) {
      count += 1;
    }
  }

  return count;
}

export function buildBpProcessingDerivedResult({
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
  filterBpTitleRows,
  insertBlankRowBetweenBpLines,
  disabledMetrics,
}: {
  sourceAoa: CellValue[][];
  cutoffDay: number | null;
  preferredMonth?: number;
  previewBpThresholds: BpBsThresholds;
  columnVisibility: BsColumnVisibility;
  hideEmptyRows: boolean;
  bpDisplayMode: BpDisplayMode;
  sectionModeLine: BpSectionMode;
  sectionModeTotal: BpSectionMode;
  showBpSummaryMetrics: boolean;
  showBpLineSeparator: boolean;
  filterBpTitleRows: (aoa: CellValue[][]) => CellValue[][];
  insertBlankRowBetweenBpLines: (aoa: CellValue[][]) => CellValue[][];
  /** Optional set of metric keys (lowercase) to hide from display and export. */
  disabledMetrics?: Set<string>;
}): BpProcessingDerivedResult {
  const cutoffSourceAoa =
    sourceAoa.length === 0
      ? []
      : normalizeBpPercentRows(
          applyMonthlyCutoffToAoa(sourceAoa, {
            cutoffDay,
            headerRowCount: 3,
            dataStartCol: 4,
            percentUnitCol: 1,
            percentAggregateMode: "average",
            preferredMonth,
          }),
        );

  const aoaWithEstimasi = injectBpEstimasiColumn(
    cutoffSourceAoa,
    previewBpThresholds,
  );
  const aoaWithAggregates = injectBpAggregateRows(
    aoaWithEstimasi,
    previewBpThresholds,
  );
  const visibleAoa = applyBsColumnVisibility(aoaWithAggregates, {
    headerRowCount: 3,
    dataStartCol: 5,
    visibility: columnVisibility,
    preferredMonth,
  });
  const filtered = filterBpRows(
    visibleAoa,
    3,
    5,
    hideEmptyRows,
    bpDisplayMode,
    sectionModeLine,
    sectionModeTotal,
    showBpSummaryMetrics,
  );
  // Apply metric visibility filter (pure display — does not affect calculations)
  const filteredByMetrics =
    disabledMetrics && disabledMetrics.size > 0
      ? filterBpRowsByMetricVisibility(filtered, 3, disabledMetrics)
      : filtered;
  const withTitles = filterBpTitleRows(filteredByMetrics);
  const filteredAoa = showBpLineSeparator
    ? insertBlankRowBetweenBpLines(withTitles)
    : withTitles;

  return {
    cutoffSourceAoa,
    aoaWithEstimasi,
    aoaWithAggregates,
    visibleAoa,
    filteredAoa,
    visibleCutoffDayCount: countVisibleCutoffDays({
      aoa: cutoffSourceAoa,
      dataStartCol: 4,
    }),
  };
}

export function buildEepeProcessingDerivedResult({
  sourceAoa,
  cutoffDay,
  preferredMonth,
  previewLineTotals,
  lineEstimationModes,
  previewMetricsByLine,
  previewTotalModeConfigByLine,
  snapEnabledByLine,
  columnVisibility,
  hideEmptyRows,
  eepeDisplayMode,
  eepeRasaMode,
  showEepeInputOutput,
  eepeTotalPlacement,
  showEepeLineSeparator,
  includeEstimasi,
  transformEepeAoaForDisplay,
  reorderEepeTotalRows,
  insertBlankRowBetweenEepeLines,
  insertEepeTitleRows,
}: {
  sourceAoa: CellValue[][];
  cutoffDay: number | null;
  preferredMonth?: number;
  previewLineTotals: EepeManualLineTotals;
  lineEstimationModes: EepeManualModeByLine;
  previewMetricsByLine: EepeManualMetricsByLine;
  previewTotalModeConfigByLine: EepeManualTotalModeConfigByLine;
  snapEnabledByLine: EepeManualSnapEnabledByLine;
  columnVisibility: BsColumnVisibility;
  hideEmptyRows: boolean;
  eepeDisplayMode: EepeManualProcessingDisplayMode;
  eepeRasaMode: EepeManualRasaMode;
  showEepeInputOutput: boolean;
  eepeTotalPlacement: "top" | "bottom";
  showEepeLineSeparator: boolean;
  includeEstimasi: boolean;
  transformEepeAoaForDisplay: (aoa: CellValue[][]) => CellValue[][];
  reorderEepeTotalRows: (
    aoa: CellValue[][],
    placement: "top" | "bottom",
  ) => CellValue[][];
  insertBlankRowBetweenEepeLines: (aoa: CellValue[][]) => CellValue[][];
  insertEepeTitleRows: (aoa: CellValue[][]) => CellValue[][];
}): EepeProcessingDerivedResult {
  const cutoffSourceAoa =
    sourceAoa.length === 0
      ? []
      : (() => {
          const sourceSchema = resolveEepeManualSchema(sourceAoa);
          return applyMonthlyCutoffToAoa(sourceAoa, {
            cutoffDay,
            headerRowCount: sourceSchema.headerRows,
            dataStartCol: sourceSchema.dataStartCol,
            percentUnitCol: sourceSchema.unitCol,
            percentAggregateMode: "average",
            preferredMonth,
          });
        })();

  const aoaWithPercent = injectEepeManualPercentRows(cutoffSourceAoa);
  const aoaWithRasaTotal = injectEepeManualRasaTotalRows(aoaWithPercent);
  const aoaWithTotalGroup = injectEepeManualAllLinesTotalRows(aoaWithRasaTotal);
  const estimasiResult = includeEstimasi
    ? injectEepeManualEstimasiColumn(
        aoaWithTotalGroup,
        previewLineTotals,
        lineEstimationModes,
        previewMetricsByLine,
        previewTotalModeConfigByLine,
        snapEnabledByLine,
      )
    : { aoa: aoaWithTotalGroup, missingBaselineLines: [], warningsByLine: {} };
  const aoaWithEstimasi = estimasiResult.aoa;
  const visibleSchema = resolveEepeManualSchema(aoaWithEstimasi);
  const visibleAoa = applyBsColumnVisibility(aoaWithEstimasi, {
    headerRowCount: visibleSchema.headerRows,
    dataStartCol: visibleSchema.dataStartCol,
    visibility: columnVisibility,
    preferredMonth,
  });
  const displayed = transformEepeAoaForDisplay(
    filterEepeManualRows(
      visibleAoa,
      hideEmptyRows,
      eepeDisplayMode,
      eepeRasaMode,
      showEepeInputOutput,
    ),
  );
  const reordered = reorderEepeTotalRows(displayed, eepeTotalPlacement);
  const separated = showEepeLineSeparator
    ? insertBlankRowBetweenEepeLines(reordered)
    : reordered;
  const filteredAoa = insertEepeTitleRows(separated);
  const cutoffSchema = resolveEepeManualSchema(cutoffSourceAoa);

  return {
    cutoffSourceAoa,
    aoaWithPercent,
    aoaWithTotalGroup,
    aoaWithEstimasi,
    visibleAoa,
    filteredAoa,
    referenceHeaderOptions: getEepeManualReferenceHeaderOptions(
      aoaWithTotalGroup,
    ),
    missingBaselineLines: estimasiResult.missingBaselineLines,
    warningsByLine: estimasiResult.warningsByLine,
    visibleCutoffDayCount: countVisibleCutoffDays({
      aoa: cutoffSourceAoa,
      dataStartCol: cutoffSchema.dataStartCol,
    }),
  };
}
