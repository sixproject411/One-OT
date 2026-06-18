import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react"; import { toast } from "sonner"; import { useAuth } from "@/lib/firebase/auth-context";
import { DEFAULT_BS_BP_TABLE_CONFIG, saveBsBpTableConfig, subscribeBsBpTableConfig, type BsBpTableConfig } from "@/features/production-flow/data/config/bs-bp-table-config-firestore"; import { DEFAULT_BS_EEPE_TABLE_CONFIG, saveBsEepeTableConfig, subscribeBsEepeTableConfig, type BsEepeTableConfig } from "@/features/production-flow/data/config/bs-eepe-table-config-firestore"; import { DEFAULT_BS_PROCESSING_STYLE_CONFIG, saveBsProcessingStyleConfig, type BsProcessingStyleConfig, type BsProcessingTableStyleConfig, type EepeManualTotalPlacement } from "@/features/production-flow/data/config/bs-processing-style-firestore";
import { saveBpBsEstimations, subscribeBpBsEstimations, type BpBsEstimationDocument } from "@/features/production-flow/data/bp-bs/bp-bs-estimation-firestore"; import { subscribeBpMetricVisibility } from "@/features/production-flow/data/config/bp-metric-visibility-firestore"; import { buildBpMetricGroups, getAllBpMetricKeys, type BpMetricGroup } from "@/features/production-flow/ui/lib/bp-bs/bp-metric-filter";
import type { BpRekapBsSavedDocument } from "@/features/production-flow/data/bp-bs/bp-rekap-bs-firestore"; import type { EepeManualSavedDocument } from "@/features/production-flow/data/eepe/eepe-manual-monthly-firestore"; import type { EepeManualPershiftSavedDocument } from "@/features/production-flow/data/eepe/eepe-manual-pershift-monthly-firestore";
import type { OeeEntrySavedDocument } from "@/features/production-flow/data/oee/oee-entry-firestore"; import { saveEepeManualEstimations, subscribeEepeManualEstimations, type EepeManualEstimationDocument } from "@/features/production-flow/data/eepe/eepe-manual-estimation-firestore"; import type { EstimasiBsSavedDocument } from "@/features/production-flow/data/estimasi-bs/estimasi-bs-firestore"; import { sanitizeMonthKey } from "@/features/production-flow/data/shared/month-key-utils";
import { computeAutoFitColumnWidths, type CellValue, type Density, type HeaderMode } from "@/features/production-flow/ui/lib/shared/dashboard-utils"; import { buildLightweightSheetPreviewModel } from "@/features/production-flow/ui/lib/shared/lightweight-sheet-preview"; import type { DateDisplayMode } from "@/features/production-flow/ui/lib/shared/date-display";
import { aggregateEstimasiBsTotalsByLine, aggregateEstimasiBsWeightedPndTotal } from "@/features/production-flow/model/presets/estimasi-bs-preset"; import { parsePercentValue, type BpBsThresholds, type BpDisplayMode, type BpSectionMode } from "@/features/production-flow/ui/lib/bp-bs/bp-bs-processing"; import { extractEepeManualEstimationsFromTable, getDefaultEepeManualLineTotals, getDefaultEepeManualMetricsByLine, getEepeManualReferenceMetricsByLine, getEepeManualEstimationMetricOrder, getEepeManualLineOrder, resolveEepeManualSchema, type EepeManualEstimationNotice, type EepeManualAutoAdjustSourceMode, type EepeManualLineTotals, type EepeManualModeByLine, type EepeManualMetricsByLine, type EepeManualEstimationMode, type EepeManualProcessingDisplayMode, type EepeManualReferenceHeaderOptions, type EepeManualRasaMode, type EepeManualSnapEnabledByLine, type EepeManualTotalModeConfigByLine } from "@/features/production-flow/ui/lib/eepe/eepe-manual-bs-processing"; import type { BsColumnVisibility } from "@/features/production-flow/ui/lib/shared/monthly-cutoff";
import { buildBpProcessingDerivedResult, buildEepeProcessingDerivedResult } from "@/features/production-flow/ui/lib/bp-bs/bs-processing-derived"; import { pivotEepeManualPershiftDisplayAoa } from "@/features/production-flow/ui/lib/eepe/eepe-manual-pershift-bs-processing"; import { buildBsRejectComparison, filterBsRejectComparisonRows, type BsRejectComparisonRow } from "@/features/production-flow/ui/lib/bp-bs/bs-reject-comparison";
import { useBsProcessingExportHandlers } from "./bs-processing-export-handlers"; import { findBpMetricHeaderRowIndex, getBpCellTint, getBsCellTintClass, getBsDataRowTint, getBsRowTintClass, insertBlankRowBetweenBpLines, insertBlankRowBetweenEepeLines, insertBpTitleRows, insertEepeTitleRows, reorderEepeTotalRows, transformEepeAoaForDisplay } from "./bs-processing-aoa-transforms"; import { buildBsTableConfigSignature, getBsSourceLabel, getComparisonStatusLabel, getEstimasiComparisonTint, isEepeSource, isPeriodLabel, parseMetricInput, sanitizeEepeAutoAdjustConfig } from "./bs-processing-utils";
import { cloneTableStyle, hexToRgba, normalizeTableStyleDraft } from "./bs-processing-color-utils"; import { DEFAULT_BS_COLUMN_VISIBILITY, type BsCellStyleKey, type BsDataSource, type BsEepeSubTab, type BsBpSubTab, type BsComparisonStatusFilter, type BsRowStyleKey } from "./bs-processing-types"; interface UseBsProcessingPanelModelParams {
source: BsDataSource; data: BpRekapBsSavedDocument | EepeManualSavedDocument | EepeManualPershiftSavedDocument | null; loading: boolean;
projectId: string; reportMonthKey: string; monthOptions: string[];
styleConfig: BsProcessingStyleConfig; oeeData?: OeeEntrySavedDocument | null; oeeLoading?: boolean;
activeLineNumbers?: Set<number>; estimasiBsData?: EstimasiBsSavedDocument | null; estimasiBsLoading?: boolean; } export function useBsProcessingPanelModel({
source, data, loading,
projectId, reportMonthKey, monthOptions,
styleConfig, oeeData = null, oeeLoading = false,
activeLineNumbers, estimasiBsData = null, estimasiBsLoading = false, }: UseBsProcessingPanelModelParams) { const { user, userProfile } = useAuth();
const [density, setDensity] = useState<Density>("compact"); const [headerMode, setHeaderMode] = useState<HeaderMode>("excel"); const [dateDisplayMode, setDateDisplayMode] =
useState<DateDisplayMode>("full"); const [jumpRowInput, setJumpRowInput] = useState(""); const [jumpColInput, setJumpColInput] = useState("");
const [columnWidths, setColumnWidths] = useState<number[]>([]); const [isAutoFitting, setIsAutoFitting] = useState(false);
const [isStyleOpen, setIsStyleOpen] = useState(false); const [isSavingStyle, setIsSavingStyle] = useState(false); const [hideEmptyRows, setHideEmptyRows] = useState(false);
const [showBpLineSeparator, setShowBpLineSeparator] = useState(true); const [showBpSummaryMetrics, setShowBpSummaryMetrics] = useState(true); const [bpDisplayMode, setBpDisplayMode] = useState<BpDisplayMode>("all");
const [sectionModeLine, setSectionModeLine] = useState<BpSectionMode>("all"); const [sectionModeTotal, setSectionModeTotal] = useState<BpSectionMode>("all");
const [bpEstimationDoc, setBpEstimationDoc] = useState<BpBsEstimationDocument | null>(null); const [bpEstimationLoading, setBpEstimationLoading] = useState(false);
const [bpAlluInput, setBpAlluInput] = useState("3.00"); const [bpNonAlluInput, setBpNonAlluInput] = useState("0.50"); const [isSavingBpEstimation, setIsSavingBpEstimation] = useState(false);
const [eepeDisplayMode, setEepeDisplayMode] = useState<EepeManualProcessingDisplayMode>("all"); const [eepeRasaMode, setEepeRasaMode] =
useState<EepeManualRasaMode>("detail"); const [showEepeInputOutput, setShowEepeInputOutput] = useState(true); const [showEepeLineSeparator, setShowEepeLineSeparator] = useState(true);
const [eepeTotalPlacement, setEepeTotalPlacement] = useState<EepeManualTotalPlacement>(DEFAULT_BS_EEPE_TABLE_CONFIG.eepeTotalPlacement); const [lineEstimationModes, setLineEstimationModes] =
useState<EepeManualModeByLine>({}); const [eepeEstimationsDoc, setEepeEstimationsDoc] = useState<EepeManualEstimationDocument | null>(null);
const [eepeEstimationsLoading, setEepeEstimationsLoading] = useState(false); const [lineEstimationInputs, setLineEstimationInputs] = useState< Record<string, string>
>({}); const [lineMetricEstimationInputs, setLineMetricEstimationInputs] = useState< Record<string, Record<string, string>>
>({}); const [lineAutoAdjustSourceModeInputs, setLineAutoAdjustSourceModeInputs] = useState<Record<string, EepeManualAutoAdjustSourceMode>>({});
const [lineAutoAdjustPeriodKeyInputs, setLineAutoAdjustPeriodKeyInputs] = useState<Record<string, string>>({}); const [lineAutoAdjustYtdKeyInputs, setLineAutoAdjustYtdKeyInputs] = useState<
Record<string, string> >({}); const [lineMaxThresholdInputs, setLineMaxThresholdInputs] = useState<
Record<string, Record<string, string>> >({}); const [lineFixedOverrideInputs, setLineFixedOverrideInputs] = useState<
Record<string, Record<string, string>> >({}); const [isSavingEstimations, setIsSavingEstimations] = useState(false);
const [isLoadingEstimationsFromTable, setIsLoadingEstimationsFromTable] = useState(false); const [isImportingEstimasiBs, setIsImportingEstimasiBs] = useState(false); const [snapToStepByLine, setSnapToStepByLine] =
useState<EepeManualSnapEnabledByLine>({}); const [eepeSubTab, setEepeSubTab] = useState<BsEepeSubTab>("processing"); const [bpSubTab, setBpSubTab] = useState<BsBpSubTab>("processing");
const [bpDisabledMetrics, setBpDisabledMetrics] = useState<Set<string>>(new Set()); const [bpMetricVisibilityLoading, setBpMetricVisibilityLoading] = useState(false); const [bpMetricVisibilitySaving, setBpMetricVisibilitySaving] = useState(false);
const [comparisonStatusFilter, setComparisonStatusFilter] = useState<BsComparisonStatusFilter>("all"); const [hideMatchedRows, setHideMatchedRows] = useState(false);
const [hideZeroRows, setHideZeroRows] = useState(false); const [cutoffDay, setCutoffDay] = useState<number | null>(null); const [columnVisibility, setColumnVisibility] = useState<BsColumnVisibility>(
DEFAULT_BS_COLUMN_VISIBILITY, ); const tableConfigSkipSaveRef = useRef(false);
const tableConfigLastAppliedSignatureRef = useRef<string | null>(null); const tableConfigLastSavedSignatureRef = useRef<string | null>(null); const tableConfigSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
null, ); const [tableConfigSnapshotKey, setTableConfigSnapshotKey] = useState("");
const persistedBpTableConfig = useMemo<BsBpTableConfig>( () => ({ density,
headerMode, dateDisplayMode, hideEmptyRows,
showBpLineSeparator, showBpSummaryMetrics, bpDisplayMode,
sectionModeLine, sectionModeTotal, cutoffDay,
columnVisibility, }), [
bpDisplayMode, columnVisibility, cutoffDay,
dateDisplayMode, density, headerMode,
hideEmptyRows, sectionModeLine, sectionModeTotal,
showBpLineSeparator, showBpSummaryMetrics, ],
); const persistedEepeTableConfig = useMemo<BsEepeTableConfig>( () => ({
density, headerMode, dateDisplayMode,
hideEmptyRows, eepeDisplayMode, eepeRasaMode,
showEepeInputOutput, showEepeLineSeparator, eepeTotalPlacement,
cutoffDay, columnVisibility, rejectComparison: {
comparisonStatusFilter, hideMatchedRows, hideZeroRows,
}, }), [
columnVisibility, comparisonStatusFilter, cutoffDay,
dateDisplayMode, density, eepeDisplayMode,
eepeRasaMode, eepeTotalPlacement, headerMode,
hideEmptyRows, hideMatchedRows, hideZeroRows,
showEepeInputOutput, showEepeLineSeparator, ],
); const activeTableStyle = source === "bp" ? styleConfig.bp : styleConfig.eepeManual;
const exportMonthKeys = useMemo(() => { const unique = new Set<string>(); monthOptions.forEach((monthKey) => {
const normalized = sanitizeMonthKey(monthKey); if (normalized) unique.add(normalized); });
const activeMonth = sanitizeMonthKey(reportMonthKey); if (activeMonth) unique.add(activeMonth); return [...unique];
}, [monthOptions, reportMonthKey]); const defaultTableStyle = source === "bp"
? DEFAULT_BS_PROCESSING_STYLE_CONFIG.bp : DEFAULT_BS_PROCESSING_STYLE_CONFIG.eepeManual; const [styleDraft, setStyleDraft] = useState<BsProcessingTableStyleConfig>(
cloneTableStyle(activeTableStyle), ); useEffect(() => {
setStyleDraft(cloneTableStyle(activeTableStyle)); }, [activeTableStyle]); useEffect(() => {
if (!reportMonthKey) { setTableConfigSnapshotKey(""); tableConfigLastAppliedSignatureRef.current = buildBsTableConfigSignature(
source === "bp" ? DEFAULT_BS_BP_TABLE_CONFIG : DEFAULT_BS_EEPE_TABLE_CONFIG,
); tableConfigLastSavedSignatureRef.current = null; return () => {};
} const snapshotKey = `${projectId}:${source}:${reportMonthKey}`; const handleConfigDoc = (
config: BsBpTableConfig | BsEepeTableConfig, hasPendingWrites: boolean, ) => {
const nextSignature = buildBsTableConfigSignature(config); if (tableConfigLastAppliedSignatureRef.current === nextSignature) { setTableConfigSnapshotKey(snapshotKey);
if (!hasPendingWrites) { tableConfigLastSavedSignatureRef.current = nextSignature; }
return; } tableConfigSkipSaveRef.current = true;
tableConfigLastAppliedSignatureRef.current = nextSignature; if (!hasPendingWrites) { tableConfigLastSavedSignatureRef.current = nextSignature;
} setDensity(config.density); setHeaderMode(config.headerMode);
setDateDisplayMode(config.dateDisplayMode); setHideEmptyRows(config.hideEmptyRows); setCutoffDay(config.cutoffDay);
setColumnVisibility(config.columnVisibility); if (source === "bp") { const bpConfig = config as BsBpTableConfig;
setShowBpLineSeparator(bpConfig.showBpLineSeparator); setShowBpSummaryMetrics(bpConfig.showBpSummaryMetrics); setBpDisplayMode(bpConfig.bpDisplayMode);
setSectionModeLine(bpConfig.sectionModeLine); setSectionModeTotal(bpConfig.sectionModeTotal); } else {
const eepeConfig = config as BsEepeTableConfig; setEepeDisplayMode(eepeConfig.eepeDisplayMode); setEepeRasaMode(eepeConfig.eepeRasaMode);
setShowEepeInputOutput(eepeConfig.showEepeInputOutput); setShowEepeLineSeparator(eepeConfig.showEepeLineSeparator); setEepeTotalPlacement(eepeConfig.eepeTotalPlacement);
setComparisonStatusFilter( eepeConfig.rejectComparison.comparisonStatusFilter, );
setHideMatchedRows(eepeConfig.rejectComparison.hideMatchedRows); setHideZeroRows(eepeConfig.rejectComparison.hideZeroRows); }
setTableConfigSnapshotKey(snapshotKey); }; const unsub =
source === "bp" ? subscribeBsBpTableConfig( projectId,
reportMonthKey, (doc) => { handleConfigDoc(
doc?.config ?? DEFAULT_BS_BP_TABLE_CONFIG, doc?.metadata.hasPendingWrites ?? false, );
}, () => { handleConfigDoc(DEFAULT_BS_BP_TABLE_CONFIG, false);
}, ) : subscribeBsEepeTableConfig(
projectId, reportMonthKey, source,
(doc) => { handleConfigDoc( doc?.config ?? DEFAULT_BS_EEPE_TABLE_CONFIG,
doc?.metadata.hasPendingWrites ?? false, ); },
() => { handleConfigDoc(DEFAULT_BS_EEPE_TABLE_CONFIG, false); },
); return () => { unsub();
}; }, [projectId, reportMonthKey, source]); const bsStyleCssVars = useMemo<CSSProperties>(
() => ({ "--bs-row-header-light-bg": hexToRgba(
activeTableStyle.row.headerLight.bg, 1, ),
"--bs-row-header-light-text": activeTableStyle.row.headerLight.text, "--bs-row-header-medium-bg": hexToRgba( activeTableStyle.row.headerMedium.bg,
1, ), "--bs-row-header-medium-text": activeTableStyle.row.headerMedium.text,
"--bs-row-subtotal-bg": hexToRgba(activeTableStyle.row.subtotal.bg, 1), "--bs-row-subtotal-text": activeTableStyle.row.subtotal.text, "--bs-row-total-bg": hexToRgba(activeTableStyle.row.total.bg, 1),
"--bs-row-total-text": activeTableStyle.row.total.text, "--bs-cell-period-bg": hexToRgba(activeTableStyle.cell.period.bg, 0.7), "--bs-cell-period-text": activeTableStyle.cell.period.text,
"--bs-cell-ytd-bg": hexToRgba(activeTableStyle.cell.ytd.bg, 0.7), "--bs-cell-ytd-text": activeTableStyle.cell.ytd.text, "--bs-cell-grand-bg": hexToRgba(activeTableStyle.cell.grand.bg, 0.7),
"--bs-cell-grand-text": activeTableStyle.cell.grand.text, "--bs-cell-pct-good-bg": hexToRgba( activeTableStyle.cell.pctGood.bg,
0.7, ), "--bs-cell-pct-good-text": activeTableStyle.cell.pctGood.text,
"--bs-cell-pct-equal-bg": hexToRgba( activeTableStyle.cell.pctEqual.bg, 0.7,
), "--bs-cell-pct-equal-text": activeTableStyle.cell.pctEqual.text, "--bs-cell-pct-bad-bg": hexToRgba(activeTableStyle.cell.pctBad.bg, 0.7),
"--bs-cell-pct-bad-text": activeTableStyle.cell.pctBad.text, }) as CSSProperties, [activeTableStyle],
); useEffect(() => { const activeSnapshotKey = reportMonthKey
? `${projectId}:${source}:${reportMonthKey}` : ""; if (tableConfigSnapshotKey !== activeSnapshotKey) return;
const nextConfig = source === "bp" ? persistedBpTableConfig : persistedEepeTableConfig; const nextSignature = buildBsTableConfigSignature(nextConfig);
if (tableConfigSkipSaveRef.current) { tableConfigSkipSaveRef.current = false; tableConfigLastAppliedSignatureRef.current = nextSignature;
return; } if (!user || !reportMonthKey) {
tableConfigLastAppliedSignatureRef.current = nextSignature; return; }
if (tableConfigLastSavedSignatureRef.current === nextSignature) { tableConfigLastAppliedSignatureRef.current = nextSignature; return;
} if (tableConfigSaveTimerRef.current) { clearTimeout(tableConfigSaveTimerRef.current);
} tableConfigSaveTimerRef.current = setTimeout(() => { const updatedBy = {
uid: user.uid, fullName: userProfile?.fullName ?? user.displayName ?? user.email ?? undefined,
}; const request = source === "bp"
? saveBsBpTableConfig(projectId, { monthKey: reportMonthKey, config: persistedBpTableConfig,
updatedBy, }) : saveBsEepeTableConfig(projectId, {
sourceKey: source, monthKey: reportMonthKey, config: persistedEepeTableConfig,
updatedBy, }); void request.then((result) => {
if (result.error) { toast.error( source === "bp"
? "Gagal menyimpan config table BP Rekap BS" : `Gagal menyimpan config table ${getBsSourceLabel(source)}`, { description: result.error },
); return; }
tableConfigLastSavedSignatureRef.current = nextSignature; }); }, 600);
tableConfigLastAppliedSignatureRef.current = nextSignature; return () => { if (tableConfigSaveTimerRef.current) {
clearTimeout(tableConfigSaveTimerRef.current); tableConfigSaveTimerRef.current = null; }
}; }, [ persistedBpTableConfig,
persistedEepeTableConfig, projectId, reportMonthKey,
source, tableConfigSnapshotKey, user,
userProfile?.fullName, ]); const manualLineOrder = useMemo(() => getEepeManualLineOrder(), []);
const manualMetricOrder = useMemo( () => getEepeManualEstimationMetricOrder(), [],
); const defaultLineTotals = useMemo(() => getDefaultEepeManualLineTotals(), []); const defaultMetricsByLine = useMemo(
() => getDefaultEepeManualMetricsByLine(), [], );
const defaultModeByLine = useMemo<EepeManualModeByLine>( () => Object.fromEntries(
[...manualLineOrder, "TOTAL"].map((lineLabel) => [lineLabel, "total"]), ), [manualLineOrder],
); const manualMonthKey = source === "eepe-manual" ? (data?.metadata.monthKey ?? null) : null;
const isEepePanel = isEepeSource(source); const supportsEepeEstimasi = source === "eepe-manual"; const supportsEepeRejectComparison = source === "eepe-manual";
useEffect(() => { if (!supportsEepeEstimasi || !manualMonthKey) { setEepeEstimationsDoc(null);
setEepeEstimationsLoading(false); return; }
setEepeEstimationsLoading(true); const unsub = subscribeEepeManualEstimations( projectId,
manualMonthKey, (doc) => { setEepeEstimationsDoc(doc);
setEepeEstimationsLoading(false); }, () => {
setEepeEstimationsDoc(null); setEepeEstimationsLoading(false); },
); return unsub; }, [manualMonthKey, projectId, supportsEepeEstimasi]);
const effectiveLineTotals = useMemo<EepeManualLineTotals>(() => { const merged: EepeManualLineTotals = { ...defaultLineTotals }; if (eepeEstimationsDoc?.totalsByLine) {
Object.entries(eepeEstimationsDoc.totalsByLine).forEach( ([line, value]) => { if (typeof value === "number" && Number.isFinite(value)) {
merged[line] = value; } },
); } return merged;
}, [defaultLineTotals, eepeEstimationsDoc]); const effectiveMetricsByLine = useMemo<EepeManualMetricsByLine>(() => { const merged: EepeManualMetricsByLine = {};
if (eepeEstimationsDoc?.metricsByLine) { Object.entries(eepeEstimationsDoc.metricsByLine).forEach( ([line, metrics]) => {
merged[line] = { ...(metrics ?? {}) }; }, );
} return merged; }, [eepeEstimationsDoc]);
const effectiveTotalModeConfigByLine = useMemo<EepeManualTotalModeConfigByLine>(() => { const merged: EepeManualTotalModeConfigByLine = {};
manualLineOrder.forEach((lineLabel) => { const savedConfig = eepeEstimationsDoc?.totalModeConfigByLine?.[lineLabel];
merged[lineLabel] = { autoAdjust: sanitizeEepeAutoAdjustConfig(savedConfig?.autoAdjust), maxByMetric: { ...(savedConfig?.maxByMetric ?? {}) },
fixedByMetric: { ...(savedConfig?.fixedByMetric ?? {}) }, }; });
return merged; }, [eepeEstimationsDoc?.totalModeConfigByLine, manualLineOrder]); useEffect(() => {
if (!supportsEepeEstimasi) return; const fallbackMode = eepeEstimationsDoc?.mode ?? "total"; const nextModes: EepeManualModeByLine = { ...defaultModeByLine };
manualLineOrder.forEach((lineLabel) => { nextModes[lineLabel] = eepeEstimationsDoc?.modeByLine?.[lineLabel] ?? fallbackMode;
}); nextModes.TOTAL = eepeEstimationsDoc?.modeByLine?.TOTAL ?? "total"; setLineEstimationModes(nextModes);
}, [ defaultModeByLine, eepeEstimationsDoc?.mode,
eepeEstimationsDoc?.modeByLine, manualLineOrder, supportsEepeEstimasi,
]); useEffect(() => { if (!supportsEepeEstimasi) {
return; } const nextInputs: Record<string, string> = {};
manualLineOrder.forEach((lineLabel) => { const value = effectiveLineTotals[lineLabel]; nextInputs[lineLabel] =
typeof value === "number" && Number.isFinite(value) ? value.toFixed(2) : "";
}); const totalValue = effectiveLineTotals.TOTAL; nextInputs.TOTAL =
typeof totalValue === "number" && Number.isFinite(totalValue) ? totalValue.toFixed(2) : "";
setLineEstimationInputs(nextInputs); }, [effectiveLineTotals, manualLineOrder, supportsEepeEstimasi]); useEffect(() => {
if (!supportsEepeEstimasi) { return; }
const nextMetricInputs: Record<string, Record<string, string>> = {}; manualLineOrder.forEach((lineLabel) => { const row: Record<string, string> = {};
manualMetricOrder.forEach((metric) => { const value = effectiveMetricsByLine[lineLabel]?.[metric]; row[metric] =
typeof value === "number" && Number.isFinite(value) ? value.toFixed(2) : "";
}); nextMetricInputs[lineLabel] = row; });
const totalRow: Record<string, string> = {}; manualMetricOrder.forEach((metric) => { const value = effectiveMetricsByLine.TOTAL?.[metric];
totalRow[metric] = typeof value === "number" && Number.isFinite(value) ? value.toFixed(2)
: ""; }); nextMetricInputs.TOTAL = totalRow;
setLineMetricEstimationInputs(nextMetricInputs); }, [ effectiveMetricsByLine,
manualLineOrder, manualMetricOrder, supportsEepeEstimasi,
]); useEffect(() => { if (!supportsEepeEstimasi) {
return; } const nextAutoAdjustModes: Record<string, EepeManualAutoAdjustSourceMode> =
{}; const nextAutoAdjustPeriodKeys: Record<string, string> = {}; const nextAutoAdjustYtdKeys: Record<string, string> = {};
const nextMaxThresholdInputs: Record<string, Record<string, string>> = {}; const nextFixedOverrideInputs: Record<string, Record<string, string>> = {}; manualLineOrder.forEach((lineLabel) => {
const config = effectiveTotalModeConfigByLine[lineLabel]; nextAutoAdjustModes[lineLabel] = config?.autoAdjust?.mode ?? "off"; nextAutoAdjustPeriodKeys[lineLabel] = config?.autoAdjust?.periodKey ?? "";
nextAutoAdjustYtdKeys[lineLabel] = config?.autoAdjust?.ytdKey ?? ""; const maxRow: Record<string, string> = {}; const fixedRow: Record<string, string> = {};
manualMetricOrder.forEach((metric) => { const value = config?.maxByMetric?.[metric]; maxRow[metric] =
typeof value === "number" && Number.isFinite(value) ? value.toFixed(2) : "";
const fixedValue = config?.fixedByMetric?.[metric]; fixedRow[metric] = typeof fixedValue === "number" && Number.isFinite(fixedValue)
? fixedValue.toFixed(2) : ""; });
nextMaxThresholdInputs[lineLabel] = maxRow; nextFixedOverrideInputs[lineLabel] = fixedRow; });
setLineAutoAdjustSourceModeInputs(nextAutoAdjustModes); setLineAutoAdjustPeriodKeyInputs(nextAutoAdjustPeriodKeys); setLineAutoAdjustYtdKeyInputs(nextAutoAdjustYtdKeys);
setLineMaxThresholdInputs(nextMaxThresholdInputs); setLineFixedOverrideInputs(nextFixedOverrideInputs); }, [
effectiveTotalModeConfigByLine, manualLineOrder, manualMetricOrder,
supportsEepeEstimasi, ]); const bpMonthKey = source === "bp" ? (data?.metadata.monthKey ?? null) : null;
useEffect(() => { if (source !== "bp" || !bpMonthKey) { setBpEstimationDoc(null);
setBpEstimationLoading(false); return; }
setBpEstimationLoading(true); const unsub = subscribeBpBsEstimations( projectId,
bpMonthKey, (doc) => { setBpEstimationDoc(doc);
setBpEstimationLoading(false); }, () => {
setBpEstimationDoc(null); setBpEstimationLoading(false); },
); return unsub; }, [bpMonthKey, projectId, source]);
useEffect(() => { if (source !== "bp" || !bpMonthKey) { setBpDisabledMetrics(new Set());
return; } setBpMetricVisibilityLoading(true);
const unsub = subscribeBpMetricVisibility(projectId, bpMonthKey, (doc) => { setBpDisabledMetrics(new Set(doc?.disabledMetrics ?? [])); setBpMetricVisibilityLoading(false);
}); return unsub; }, [bpMonthKey, projectId, source]);
const effectiveBpThresholds = useMemo<BpBsThresholds>( () => ({ allu:
typeof bpEstimationDoc?.alluThresholdPct === "number" && Number.isFinite(bpEstimationDoc.alluThresholdPct) ? bpEstimationDoc.alluThresholdPct
: 3, nonAllu: typeof bpEstimationDoc?.nonAlluThresholdPct === "number" &&
Number.isFinite(bpEstimationDoc.nonAlluThresholdPct) ? bpEstimationDoc.nonAlluThresholdPct : 0.5,
}), [bpEstimationDoc?.alluThresholdPct, bpEstimationDoc?.nonAlluThresholdPct], );
useEffect(() => { if (source !== "bp") return; setBpAlluInput(effectiveBpThresholds.allu.toFixed(2));
setBpNonAlluInput(effectiveBpThresholds.nonAllu.toFixed(2)); }, [effectiveBpThresholds.allu, effectiveBpThresholds.nonAllu, source]); const sourceAoa = useMemo<CellValue[][]>(() => {
if (!data?.aoa) return []; return data.aoa as CellValue[][]; }, [data]);
const preferredMonth = useMemo(() => { const monthKey = data?.metadata.monthKey ?? ""; const match = monthKey.match(/^\d{4}-(\d{2})$/);
if (!match) return undefined; const parsed = Number(match[1]); return Number.isFinite(parsed) ? parsed : undefined;
}, [data?.metadata.monthKey]); const comparisonResult = useMemo(() => { if (!supportsEepeRejectComparison || eepeSubTab !== "reject-comparison") {
return null; } if (!data?.aoa || !oeeData?.aoa) return null;
return buildBsRejectComparison({ oeeAoa: oeeData.aoa as CellValue[][], eepeAoa: data.aoa as CellValue[][],
activeLineNumbers, }); }, [
activeLineNumbers, data?.aoa, eepeSubTab,
oeeData?.aoa, supportsEepeRejectComparison, ]);
const comparisonRows = useMemo<BsRejectComparisonRow[]>( () => comparisonResult?.rows ?? [], [comparisonResult?.rows],
); const filteredComparisonRows = useMemo( () =>
filterBsRejectComparisonRows(comparisonRows, { status: comparisonStatusFilter, hideMatched: hideMatchedRows,
hideZero: hideZeroRows, }), [comparisonRows, comparisonStatusFilter, hideMatchedRows, hideZeroRows],
); const isComparisonLoading = supportsEepeRejectComparison ? loading || oeeLoading : false; const comparisonExportAoa = useMemo<CellValue[][]>(() => {
const header: CellValue[] = [ "Tanggal", "Line",
"Reject OEE", "TOTAL BS EEPE", "Selisih",
"Status", "Catatan", "Jumlah Row OEE",
"Jumlah Row EEPE", ]; if (filteredComparisonRows.length === 0) {
return [header]; } const rows = filteredComparisonRows.map<CellValue[]>((row) => [
row.dateKey, row.lineLabel, row.oeeRejects,
row.eepeTotalBs, row.gap, getComparisonStatusLabel(row.status),
row.notes.length > 0 ? row.notes.join("; ") : "", row.oeeRowCount, row.eepeRowCount,
]); return [header, ...rows]; }, [filteredComparisonRows]);
useEffect(() => { if (!isEepePanel) { setEepeSubTab("processing");
} }, [isEepePanel]); const previewBpThresholds = useMemo<BpBsThresholds>(() => {
const parseWithFallback = (raw: string, fallback: number) => { const normalized = raw.trim(); if (!normalized) return fallback;
const parsed = Number.parseFloat(normalized.replace(/,/g, ".")); if (!Number.isFinite(parsed) || parsed < 0) return fallback; return parsed;
}; return { allu: parseWithFallback(bpAlluInput, effectiveBpThresholds.allu),
nonAllu: parseWithFallback(bpNonAlluInput, effectiveBpThresholds.nonAllu), }; }, [
bpAlluInput, bpNonAlluInput, effectiveBpThresholds.allu,
effectiveBpThresholds.nonAllu, ]); const previewLineTotals = useMemo<EepeManualLineTotals>(() => {
const nextTotals: EepeManualLineTotals = { ...effectiveLineTotals }; if (!supportsEepeEstimasi) return nextTotals; manualLineOrder.forEach((lineLabel) => {
const fallback = nextTotals[lineLabel] ?? defaultLineTotals[lineLabel] ?? 0; nextTotals[lineLabel] = parseLineTotalInput(
lineEstimationInputs[lineLabel] ?? "", fallback, );
}); if ((lineEstimationModes.TOTAL ?? "total") === "per-metric") { const totalMetricsRow = lineMetricEstimationInputs.TOTAL ?? {};
nextTotals.TOTAL = Number( manualMetricOrder .reduce((sum, metric) => {
const parsedValue = parseMetricInput(totalMetricsRow[metric] ?? ""); return parsedValue === null ? sum : sum + parsedValue; }, 0)
.toFixed(2), ); } else {
const totalFallback = typeof nextTotals.TOTAL === "number" && Number.isFinite(nextTotals.TOTAL) ? nextTotals.TOTAL
: 0; nextTotals.TOTAL = parseLineTotalInput( lineEstimationInputs.TOTAL ?? "",
totalFallback, ); }
return nextTotals; }, [ defaultLineTotals,
effectiveLineTotals, lineEstimationModes, lineEstimationInputs,
lineMetricEstimationInputs, manualLineOrder, manualMetricOrder,
supportsEepeEstimasi, ]); const previewMetricsByLine = useMemo<EepeManualMetricsByLine>(() => {
if (!supportsEepeEstimasi) return {}; const next: EepeManualMetricsByLine = {}; manualLineOrder.forEach((lineLabel) => {
const row = lineMetricEstimationInputs[lineLabel] ?? {}; const parsed: Record<string, number> = {}; manualMetricOrder.forEach((metric) => {
const parsedValue = parseMetricInput(row[metric] ?? ""); if (parsedValue !== null) { parsed[metric] = parsedValue;
} }); next[lineLabel] = parsed;
}); const totalMode = lineEstimationModes.TOTAL ?? "total"; const totalRow = lineMetricEstimationInputs.TOTAL ?? {};
const totalParsed: Record<string, number> = {}; manualMetricOrder.forEach((metric) => { const parsedValue = parseMetricInput(totalRow[metric] ?? "");
if (parsedValue !== null) { totalParsed[metric] = parsedValue; }
}); if (totalMode === "per-metric") { next.TOTAL = totalParsed;
} return next; }, [
lineEstimationModes, lineMetricEstimationInputs, manualLineOrder,
manualMetricOrder, supportsEepeEstimasi, ]);
const previewTotalModeConfigByLine = useMemo<EepeManualTotalModeConfigByLine>(() => { if (!supportsEepeEstimasi) return {};
const next: EepeManualTotalModeConfigByLine = {}; manualLineOrder.forEach((lineLabel) => { const maxByMetric: Record<string, number> = {};
const fixedByMetric: Record<string, number> = {}; const maxRow = lineMaxThresholdInputs[lineLabel] ?? {}; const fixedRow = lineFixedOverrideInputs[lineLabel] ?? {};
manualMetricOrder.forEach((metric) => { const parsedValue = parseMetricInput(maxRow[metric] ?? ""); if (parsedValue !== null && parsedValue >= 0) {
maxByMetric[metric] = parsedValue; } const fixedValue = parseMetricInput(fixedRow[metric] ?? "");
if (fixedValue !== null && fixedValue >= 0) { fixedByMetric[metric] = fixedValue; }
}); next[lineLabel] = { autoAdjust: sanitizeEepeAutoAdjustConfig({
mode: lineAutoAdjustSourceModeInputs[lineLabel] ?? "off", periodKey: lineAutoAdjustPeriodKeyInputs[lineLabel], ytdKey: lineAutoAdjustYtdKeyInputs[lineLabel],
}), maxByMetric, fixedByMetric,
}; }); return next;
}, [ lineAutoAdjustPeriodKeyInputs, lineAutoAdjustSourceModeInputs,
lineAutoAdjustYtdKeyInputs, lineFixedOverrideInputs, lineMaxThresholdInputs,
manualLineOrder, manualMetricOrder, supportsEepeEstimasi,
]); const bpDerived = useMemo( () =>
source === "bp" ? buildBpProcessingDerivedResult({ sourceAoa,
cutoffDay, preferredMonth, previewBpThresholds,
columnVisibility, hideEmptyRows, bpDisplayMode,
sectionModeLine, sectionModeTotal, showBpSummaryMetrics,
showBpLineSeparator, filterBpTitleRows: insertBpTitleRows, insertBlankRowBetweenBpLines,
disabledMetrics: bpDisabledMetrics.size > 0 ? bpDisabledMetrics : undefined, }) : null,
[ bpDisabledMetrics, bpDisplayMode,
columnVisibility, cutoffDay, hideEmptyRows,
preferredMonth, previewBpThresholds, sectionModeLine,
sectionModeTotal, showBpLineSeparator, showBpSummaryMetrics,
source, sourceAoa, ],
); const [debouncedPreviewLineTotals, setDebouncedPreviewLineTotals] = useState<EepeManualLineTotals>(previewLineTotals);
const [debouncedPreviewMetricsByLine, setDebouncedPreviewMetricsByLine] = useState<EepeManualMetricsByLine>(previewMetricsByLine); const [
debouncedPreviewTotalModeConfigByLine, setDebouncedPreviewTotalModeConfigByLine, ] = useState<EepeManualTotalModeConfigByLine>(previewTotalModeConfigByLine);
const [debouncedLineEstimationModes, setDebouncedLineEstimationModes] = useState<EepeManualModeByLine>(lineEstimationModes); useEffect(() => {
const timer = setTimeout(() => { setDebouncedPreviewLineTotals(previewLineTotals); }, 300);
return () => clearTimeout(timer); }, [previewLineTotals]); useEffect(() => {
const timer = setTimeout(() => { setDebouncedPreviewMetricsByLine(previewMetricsByLine); }, 300);
return () => clearTimeout(timer); }, [previewMetricsByLine]); useEffect(() => {
const timer = setTimeout(() => { setDebouncedPreviewTotalModeConfigByLine(previewTotalModeConfigByLine); }, 300);
return () => clearTimeout(timer); }, [previewTotalModeConfigByLine]); useEffect(() => {
const timer = setTimeout(() => { setDebouncedLineEstimationModes(lineEstimationModes); }, 300);
return () => clearTimeout(timer); }, [lineEstimationModes]); const eepeDerived = useMemo(
() => isEepePanel ? buildEepeProcessingDerivedResult({
sourceAoa, cutoffDay, preferredMonth,
previewLineTotals: debouncedPreviewLineTotals, lineEstimationModes: debouncedLineEstimationModes, previewMetricsByLine: debouncedPreviewMetricsByLine,
previewTotalModeConfigByLine: debouncedPreviewTotalModeConfigByLine, snapEnabledByLine: snapToStepByLine, columnVisibility,
hideEmptyRows, eepeDisplayMode, eepeRasaMode,
showEepeInputOutput, eepeTotalPlacement, showEepeLineSeparator,
includeEstimasi: supportsEepeEstimasi, transformEepeAoaForDisplay, reorderEepeTotalRows,
insertBlankRowBetweenEepeLines, insertEepeTitleRows, })
: null, [ columnVisibility,
cutoffDay, debouncedLineEstimationModes, debouncedPreviewLineTotals,
debouncedPreviewMetricsByLine, debouncedPreviewTotalModeConfigByLine, snapToStepByLine,
eepeDisplayMode, eepeRasaMode, eepeTotalPlacement,
hideEmptyRows, preferredMonth, showEepeInputOutput,
showEepeLineSeparator, isEepePanel, sourceAoa,
supportsEepeEstimasi, ], );
const selectedReferenceMetricsByLine = useMemo(() => { if (!supportsEepeEstimasi || eepeSubTab !== "estimation") return {}; const cache = new Map<
string, Record<string, Partial<Record<string, number>>> >();
const byLine: Record<string, Partial<Record<string, number>>> = {}; manualLineOrder.forEach((lineLabel) => { const autoAdjust = previewTotalModeConfigByLine[lineLabel]?.autoAdjust;
const cacheKey = `${autoAdjust?.mode ?? "off"}|${autoAdjust?.periodKey ?? ""}|${autoAdjust?.ytdKey ?? ""}`; if (!cache.has(cacheKey)) { cache.set(
cacheKey, getEepeManualReferenceMetricsByLine( eepeDerived?.aoaWithTotalGroup ?? [],
autoAdjust, ), );
} byLine[lineLabel] = cache.get(cacheKey)?.[lineLabel] ?? {}; });
return byLine; }, [ eepeDerived?.aoaWithTotalGroup,
eepeSubTab, manualLineOrder, previewTotalModeConfigByLine,
supportsEepeEstimasi, ]); const aoaWithAggregates = useMemo(
() => bpDerived?.aoaWithAggregates ?? [], [bpDerived], );
const bpMetricGroups = useMemo<BpMetricGroup[]>(() => { if (source !== "bp" || aoaWithAggregates.length === 0) return []; return buildBpMetricGroups(aoaWithAggregates, 3);
}, [source, aoaWithAggregates]); const bpAllMetricKeys = useMemo( () => getAllBpMetricKeys(bpMetricGroups),
[bpMetricGroups], ); const aoaWithEepeEstimasi = useMemo(
() => eepeDerived?.aoaWithEstimasi ?? [], [eepeDerived], );
const distributedEstimationTotalsByLine = useMemo< Record<string, number | null> >(() => {
if (aoaWithEepeEstimasi.length === 0) return {}; const extracted = extractEepeManualEstimationsFromTable(aoaWithEepeEstimasi);
const result: Record<string, number | null> = {}; Object.entries(extracted.totalsByLine).forEach(([lineLabel, value]) => { if (lineLabel === "TOTAL") return;
result[lineLabel] = typeof value === "number" && Number.isFinite(value) ? value : null; });
return result; }, [aoaWithEepeEstimasi]); const missingBaselineLines = eepeDerived?.missingBaselineLines ?? [];
const estimationWarningsByLine: Record<string, EepeManualEstimationNotice[]> = eepeDerived?.warningsByLine ?? {}; const referenceHeaderOptions: EepeManualReferenceHeaderOptions =
eepeDerived?.referenceHeaderOptions ?? { periodKeys: [], ytdKeys: [] }; const handleLineEstimationTotalChange = useCallback( (lineLabel: string, value: string) => {
setLineEstimationInputs((prev) => ({ ...prev, [lineLabel]: value })); }, [],
); const handleAutoAdjustSourceModeChange = useCallback( (
lineLabel: string, nextMode: EepeManualAutoAdjustSourceMode, firstPeriodKey: string,
firstYtdKey: string, ) => { setLineAutoAdjustSourceModeInputs((prev) => ({
...prev, [lineLabel]: nextMode, }));
if (nextMode === "period") { setLineAutoAdjustPeriodKeyInputs((prev) => ({ ...prev,
[lineLabel]: prev[lineLabel] || firstPeriodKey, })); }
if (nextMode === "ytd") { setLineAutoAdjustYtdKeyInputs((prev) => ({ ...prev,
[lineLabel]: prev[lineLabel] || firstYtdKey, })); }
}, [], );
const handleAutoAdjustPeriodKeyChange = useCallback( (lineLabel: string, value: string) => { setLineAutoAdjustPeriodKeyInputs((prev) => ({
...prev, [lineLabel]: value, }));
}, [], );
const handleAutoAdjustYtdKeyChange = useCallback( (lineLabel: string, value: string) => { setLineAutoAdjustYtdKeyInputs((prev) => ({
...prev, [lineLabel]: value, }));
}, [], );
const handleFixedOverrideChange = useCallback( (lineLabel: string, metric: string, value: string) => { setLineFixedOverrideInputs((prev) => ({
...prev, [lineLabel]: { ...(prev[lineLabel] ?? {}), [metric]: value }, }));
}, [], );
const handleMaxThresholdChange = useCallback( (lineLabel: string, metric: string, value: string) => { setLineMaxThresholdInputs((prev) => ({
...prev, [lineLabel]: { ...(prev[lineLabel] ?? {}), [metric]: value }, }));
}, [], );
const handleMetricEstimationChange = useCallback( (lineLabel: string, metric: string, value: string) => { setLineMetricEstimationInputs((prev) => ({
...prev, [lineLabel]: { ...(prev[lineLabel] ?? {}), [metric]: value }, }));
}, [], );
const activeColumnVisibilityCount = useMemo( () => Object.values(columnVisibility).filter(Boolean).length, [columnVisibility],
); const handleColumnVisibilityChange = useCallback( (key: keyof BsColumnVisibility, checked: boolean) => {
setColumnVisibility((prev) => { if (!checked && prev[key] && activeColumnVisibilityCount <= 1) { return prev;
} return { ...prev, [key]: checked }; });
}, [activeColumnVisibilityCount], );
const lineModeSummary = useMemo(() => { const totalCount = manualLineOrder.filter( (lineLabel) => (lineEstimationModes[lineLabel] ?? "total") === "total",
).length; const perMetricCount = manualLineOrder.length - totalCount; return { totalCount, perMetricCount };
}, [lineEstimationModes, manualLineOrder]); const filteredAoa = useMemo(() => { if (source === "bp") {
return bpDerived?.filteredAoa ?? []; } const nextAoa = eepeDerived?.filteredAoa ?? [];
const pershiftPivotSourceAoa = eepeDerived?.aoaWithTotalGroup ?? nextAoa; return source === "eepe-manual-pershift" ? pivotEepeManualPershiftDisplayAoa(pershiftPivotSourceAoa)
: nextAoa; }, [ bpDerived?.filteredAoa,
eepeDerived?.aoaWithTotalGroup, eepeDerived?.filteredAoa, source,
]); const hiddenRowCount = Math.max( 0,
(source === "bp" ? aoaWithAggregates.length : aoaWithEepeEstimasi.length) - filteredAoa.length, );
const visibleCutoffDayCount = source === "bp" ? (bpDerived?.visibleCutoffDayCount ?? 0)
: (eepeDerived?.visibleCutoffDayCount ?? 0); const defaultSheetName = source === "bp"
? "BP_BS" : source === "eepe-manual-pershift" ? "EEPE_MANUAL_PERSHIFT_MONTHLY"
: "EEPE_MANUAL_MONTHLY"; const gridViewModel = useMemo( () =>
buildLightweightSheetPreviewModel( filteredAoa, data?.metadata.sheetName || defaultSheetName,
), [data?.metadata.sheetName, defaultSheetName, filteredAoa], );
const preview = gridViewModel.preview; const tableModel = gridViewModel.tableModel; useEffect(() => {
setColumnWidths([]); setJumpRowInput(""); setJumpColInput("");
}, [columnVisibility, cutoffDay, hideEmptyRows, source]); const eepeSchema = useMemo( () => resolveEepeManualSchema(filteredAoa),
[filteredAoa], ); const bpMetricHeaderRowIndex = useMemo(
() => findBpMetricHeaderRowIndex(filteredAoa), [filteredAoa], );
const bpHeaderRows = Math.max(3, bpMetricHeaderRowIndex + 1); const rowTintClassByIndex = useMemo( () =>
filteredAoa.map((row, rowIndex) => { if (source === "bp") { if (rowIndex < bpMetricHeaderRowIndex)
return getBsRowTintClass("header-light"); if (rowIndex === bpMetricHeaderRowIndex) return getBsRowTintClass("header-medium");
return getBsRowTintClass(getBsDataRowTint(row ?? [])); } const headerLastRowIndex = eepeSchema.headerRows - 1;
if (rowIndex < headerLastRowIndex) return getBsRowTintClass("header-light"); if (rowIndex === headerLastRowIndex)
return getBsRowTintClass("header-medium"); if (eepeSchema.rasaCol !== null) { const lineLabel = String(row?.[eepeSchema.lineCol] ?? "")
.trim() .toUpperCase(); if (lineLabel === "TOTAL") return getBsRowTintClass("total");
const rasa = String(row?.[eepeSchema.rasaCol] ?? "") .trim() .toUpperCase();
if (rasa === "TOTAL") return getBsRowTintClass("subtotal"); } return "";
}), [ bpMetricHeaderRowIndex,
eepeSchema.headerRows, eepeSchema.lineCol, eepeSchema.rasaCol,
filteredAoa, source, ],
); const getRowClassName = useCallback( (rowIndex: number) => rowTintClassByIndex[rowIndex] ?? "",
[rowTintClassByIndex], ); const grandColIndex = useMemo(
() => (filteredAoa[0] ?? []).findIndex( (value) => String(value ?? "").trim() === "GRAND",
), [filteredAoa], );
const eepeHeaderTintByColIndex = useMemo(() => { if (!isEepePanel) return new Map<number, string>(); const metricHeaderRowIndex = Math.max(0, eepeSchema.headerRows - 1);
const headerRow = filteredAoa[metricHeaderRowIndex] ?? []; const tintByCol = new Map<number, string>(); for (let colIndex = eepeSchema.dataStartCol; colIndex < headerRow.length; colIndex += 1) {
const headerVal = String(headerRow[colIndex] ?? "").trim(); if (isPeriodLabel(headerVal)) { tintByCol.set(colIndex, getBsCellTintClass("period"));
} else if (headerVal.startsWith("YTD")) { tintByCol.set(colIndex, getBsCellTintClass("ytd")); } else if (headerVal === "GRAND") {
tintByCol.set(colIndex, getBsCellTintClass("grand")); } }
return tintByCol; }, [eepeSchema.dataStartCol, eepeSchema.headerRows, filteredAoa, isEepePanel]); const eepeEstimasiComparisonRows = useMemo(() => {
if ( !supportsEepeEstimasi || eepeSchema.rasaCol === null ||
eepeSchema.estimasiCol === null ) { return new Map<number, number | null>();
} const comparisonRows = new Map<number, number | null>(); const rasaCol = eepeSchema.rasaCol;
const estimasiCol = eepeSchema.estimasiCol; filteredAoa.forEach((row, rowIndex) => { const rasa = String(row?.[rasaCol] ?? "").trim().toUpperCase();
const unit = eepeSchema.unitCol !== null ? String(row?.[eepeSchema.unitCol] ?? "").trim().toUpperCase()
: ""; if (rasa === "TOTAL" && unit === "%") { comparisonRows.set(
rowIndex, parsePercentValue(row?.[estimasiCol] ?? null), );
} }); return comparisonRows;
}, [ eepeSchema.estimasiCol, eepeSchema.rasaCol,
eepeSchema.unitCol, filteredAoa, supportsEepeEstimasi,
]); const getCellClassName = useCallback( (rowIndex: number, colIndex: number) => {
if (source === "bp") { return getBsCellTintClass( getBpCellTint(
filteredAoa, rowIndex, colIndex,
grandColIndex, bpMetricHeaderRowIndex, ),
); } if (colIndex < eepeSchema.dataStartCol) return "";
if (rowIndex < eepeSchema.headerRows) { const metricHeaderRowIndex = Math.max(0, eepeSchema.headerRows - 1); if (rowIndex < metricHeaderRowIndex) return "";
return eepeHeaderTintByColIndex.get(colIndex) ?? ""; } const estimasi = eepeEstimasiComparisonRows.get(rowIndex);
if (estimasi !== undefined) { const actual = parsePercentValue(filteredAoa[rowIndex]?.[colIndex] ?? null); const tint = getEstimasiComparisonTint(actual, estimasi);
if (tint !== "none") { return getBsCellTintClass(tint); }
} return ""; },
[ bpMetricHeaderRowIndex, eepeSchema.dataStartCol,
eepeSchema.headerRows, eepeEstimasiComparisonRows, eepeHeaderTintByColIndex,
filteredAoa, grandColIndex, source,
], ); function parseLineTotalInput(raw: string, fallback: number) {
const normalized = raw.trim(); if (!normalized) { return fallback;
} const parsed = Number.parseFloat(normalized.replace(/,/g, ".")); if (!Number.isFinite(parsed) || parsed < 0) {
return fallback; } return parsed;
} function parseBpThresholdInput(raw: string, fallback: number) { const normalized = raw.trim();
if (!normalized) { return fallback; }
const parsed = Number.parseFloat(normalized.replace(/,/g, ".")); if (!Number.isFinite(parsed) || parsed < 0) { return fallback;
} return parsed; }
const handleLineEstimationModeChange = useCallback( (lineLabel: string, nextMode: EepeManualEstimationMode) => { const currentMode = lineEstimationModes[lineLabel] ?? "total";
if (currentMode === nextMode) { return; }
if ( supportsEepeEstimasi && currentMode === "total" &&
nextMode === "per-metric" ) { const extracted =
extractEepeManualEstimationsFromTable(aoaWithEepeEstimasi); const extractedMetrics = extracted.metricsByLine[lineLabel] ?? {}; const extractedTotal = extracted.totalsByLine[lineLabel];
if ( typeof extractedTotal === "number" && Number.isFinite(extractedTotal)
) { setLineEstimationInputs((prev) => ({ ...prev,
[lineLabel]: extractedTotal.toFixed(2), })); }
if (Object.keys(extractedMetrics).length > 0) { setLineMetricEstimationInputs((prev) => { const nextRow = { ...(prev[lineLabel] ?? {}) };
Object.entries(extractedMetrics).forEach(([metric, value]) => { if (typeof value === "number" && Number.isFinite(value)) { nextRow[metric] = value.toFixed(2);
} }); return {
...prev, [lineLabel]: nextRow, };
}); } }
setLineEstimationModes((prev) => ({ ...prev, [lineLabel]: nextMode,
})); }, [aoaWithEepeEstimasi, lineEstimationModes, supportsEepeEstimasi],
); async function handleSaveBpEstimations() { if (source !== "bp" || !bpMonthKey || !user) {
return; } const payload: BpBsThresholds = {
allu: parseBpThresholdInput(bpAlluInput, effectiveBpThresholds.allu), nonAllu: parseBpThresholdInput( bpNonAlluInput,
effectiveBpThresholds.nonAllu, ), };
setIsSavingBpEstimation(true); const { error } = await saveBpBsEstimations(projectId, { monthKey: bpMonthKey,
alluThresholdPct: payload.allu, nonAlluThresholdPct: payload.nonAllu, updatedBy: {
uid: user.uid, fullName: userProfile?.fullName ?? undefined, },
}); setIsSavingBpEstimation(false); if (error) {
toast.error("Gagal menyimpan estimasi BP", { description: error }); return; }
toast.success("Estimasi BP berhasil disimpan"); } function handleResetBpEstimations() {
setBpAlluInput("3.00"); setBpNonAlluInput("0.50"); }
const handleSaveEstimations = useCallback(async () => { if (!supportsEepeEstimasi || !manualMonthKey || !user) { return;
} const nextTotals: EepeManualLineTotals = { ...previewLineTotals }; const nextMetrics: Record<string, Record<string, number>> = {};
const nextTotalModeConfigByLine: EepeManualTotalModeConfigByLine = {}; manualLineOrder.forEach((lineLabel) => { const sanitizedAutoAdjust = sanitizeEepeAutoAdjustConfig(
previewTotalModeConfigByLine[lineLabel]?.autoAdjust, ); nextTotalModeConfigByLine[lineLabel] = {
autoAdjust: sanitizedAutoAdjust, maxByMetric: { ...(previewTotalModeConfigByLine[lineLabel]?.maxByMetric ?? {}),
}, fixedByMetric: { ...(previewTotalModeConfigByLine[lineLabel]?.fixedByMetric ?? {}),
}, }; if ((lineEstimationModes[lineLabel] ?? "total") !== "per-metric") {
return; } const row = previewMetricsByLine[lineLabel] ?? {};
const cleanRow: Record<string, number> = {}; Object.entries(row).forEach(([metric, value]) => { if (typeof value === "number" && Number.isFinite(value)) {
cleanRow[metric] = value; } });
nextMetrics[lineLabel] = cleanRow; }); if ((lineEstimationModes.TOTAL ?? "total") === "per-metric") {
const totalRow = previewMetricsByLine.TOTAL ?? {}; const cleanTotalRow: Record<string, number> = {}; Object.entries(totalRow).forEach(([metric, value]) => {
if (typeof value === "number" && Number.isFinite(value)) { cleanTotalRow[metric] = value; }
}); if (Object.keys(cleanTotalRow).length > 0) { nextMetrics.TOTAL = cleanTotalRow;
} } const allModes = manualLineOrder.map(
(lineLabel) => lineEstimationModes[lineLabel] ?? "total", ); const legacyMode: EepeManualEstimationMode = allModes.every(
(mode) => mode === "per-metric", ) ? "per-metric"
: "total"; const modeByLine: EepeManualModeByLine = { ...defaultModeByLine }; manualLineOrder.forEach((lineLabel) => {
modeByLine[lineLabel] = lineEstimationModes[lineLabel] ?? "total"; }); modeByLine.TOTAL = lineEstimationModes.TOTAL ?? "total";
setIsSavingEstimations(true); const { error } = await saveEepeManualEstimations(projectId, { monthKey: manualMonthKey,
mode: legacyMode, modeByLine, totalsByLine: nextTotals,
metricsByLine: nextMetrics, totalModeConfigByLine: nextTotalModeConfigByLine, updatedBy: {
uid: user.uid, fullName: userProfile?.fullName ?? undefined, },
}); setIsSavingEstimations(false); if (error) {
toast.error("Gagal menyimpan estimasi EEPE Manual", { description: error, });
return; } toast.success("Estimasi EEPE Manual berhasil disimpan");
}, [ defaultModeByLine, lineEstimationModes,
manualLineOrder, manualMonthKey, previewLineTotals,
previewMetricsByLine, previewTotalModeConfigByLine, projectId,
supportsEepeEstimasi, user, userProfile?.fullName,
]); const handleResetEstimationsToDefault = useCallback(() => { const nextInputs: Record<string, string> = {};
const nextMetricInputs: Record<string, Record<string, string>> = {}; const nextAutoAdjustModes: Record<string, EepeManualAutoAdjustSourceMode> = {};
const nextAutoAdjustPeriodKeys: Record<string, string> = {}; const nextAutoAdjustYtdKeys: Record<string, string> = {}; const nextMaxThresholdInputs: Record<string, Record<string, string>> = {};
const nextFixedOverrideInputs: Record<string, Record<string, string>> = {}; manualLineOrder.forEach((lineLabel) => { nextAutoAdjustModes[lineLabel] = "off";
nextAutoAdjustPeriodKeys[lineLabel] = ""; nextAutoAdjustYtdKeys[lineLabel] = ""; const maxRow: Record<string, string> = {};
const fixedRow: Record<string, string> = {}; manualMetricOrder.forEach((metric) => { maxRow[metric] = "";
fixedRow[metric] = ""; }); nextMaxThresholdInputs[lineLabel] = maxRow;
nextFixedOverrideInputs[lineLabel] = fixedRow; if ((lineEstimationModes[lineLabel] ?? "total") === "per-metric") { const row: Record<string, string> = {};
manualMetricOrder.forEach((metric) => { const value = defaultMetricsByLine[lineLabel]?.[metric]; row[metric] =
typeof value === "number" && Number.isFinite(value) ? value.toFixed(2) : "";
}); nextMetricInputs[lineLabel] = row; return;
} const value = defaultLineTotals[lineLabel]; nextInputs[lineLabel] =
typeof value === "number" && Number.isFinite(value) ? value.toFixed(2) : "";
}); if ((lineEstimationModes.TOTAL ?? "total") === "per-metric") { const totalRow: Record<string, string> = {};
manualMetricOrder.forEach((metric) => { totalRow[metric] = ""; });
nextMetricInputs.TOTAL = totalRow; } nextInputs.TOTAL = "";
setLineEstimationInputs(nextInputs); setLineMetricEstimationInputs((prev) => ({ ...prev, ...nextMetricInputs })); setLineAutoAdjustSourceModeInputs(nextAutoAdjustModes);
setLineAutoAdjustPeriodKeyInputs(nextAutoAdjustPeriodKeys); setLineAutoAdjustYtdKeyInputs(nextAutoAdjustYtdKeys); setLineMaxThresholdInputs(nextMaxThresholdInputs);
setLineFixedOverrideInputs(nextFixedOverrideInputs); }, [ defaultLineTotals,
defaultMetricsByLine, lineEstimationModes, manualLineOrder,
manualMetricOrder, ]); const hasEstimasiBsData = Boolean(estimasiBsData?.aoa && estimasiBsData.aoa.length > 1); const handleImportFromEstimasiBs = useCallback(async () => { if (!supportsEepeEstimasi) return; if (estimasiBsLoading) { toast.info("Data Estimasi BS masih dimuat"); return; } if (!estimasiBsData?.aoa || estimasiBsData.aoa.length <= 1) { toast.error("Data Estimasi BS belum tersedia", { description: "Simpan data Estimasi BS di Rekap Data untuk bulan ini terlebih dahulu.", }); return; }
setIsImportingEstimasiBs(true); await new Promise((resolve) => setTimeout(resolve, 0)); const totalsByLine = aggregateEstimasiBsTotalsByLine(estimasiBsData.aoa); const pndTotal = aggregateEstimasiBsWeightedPndTotal(estimasiBsData.aoa); const importedLineLabels = manualLineOrder.filter((lineLabel) => Object.prototype.hasOwnProperty.call(totalsByLine, lineLabel)); setLineEstimationModes((prev) => { const next: EepeManualModeByLine = { ...prev }; manualLineOrder.forEach((lineLabel) => { next[lineLabel] = "total"; }); next.TOTAL = "total"; return next; }); setLineEstimationInputs((prev) => { const next = { ...prev }; manualLineOrder.forEach((lineLabel) => { const value = totalsByLine[lineLabel] ?? 0; next[lineLabel] = value.toFixed(2); }); next.TOTAL = pndTotal !== null ? pndTotal.toFixed(2) : ""; return next; }); setIsImportingEstimasiBs(false); toast.success("Estimasi BS berhasil di-import", { description: `${importedLineLabels.length} line cocok dengan EEPE Manual. TOTAL memakai akumulasi BS/Kg site PND/PDN.`, }); }, [estimasiBsData?.aoa, estimasiBsLoading, manualLineOrder, supportsEepeEstimasi]); const handleLoadEstimationsFromTable = useCallback(async () => {
if (!supportsEepeEstimasi) return; setIsLoadingEstimationsFromTable(true); await new Promise((resolve) => setTimeout(resolve, 0));
const extracted = extractEepeManualEstimationsFromTable(aoaWithEepeEstimasi); const loadedLineCount = new Set([
...Object.keys(extracted.metricsByLine), ...Object.keys(extracted.totalsByLine).filter( (lineLabel) => lineLabel !== "TOTAL",
), ]).size; if (loadedLineCount === 0) {
setIsLoadingEstimationsFromTable(false); toast.error("Tidak ada estimasi yang bisa di-load dari tabel", { description:
"Pastikan kolom Estimasi sudah terisi pada tabel Pengolahan BS.", }); return;
} setLineEstimationInputs((prev) => { const next = { ...prev };
Object.entries(extracted.totalsByLine).forEach(([lineLabel, value]) => { if (typeof value === "number" && Number.isFinite(value)) { next[lineLabel] = value.toFixed(2);
} }); return next;
}); setLineMetricEstimationInputs((prev) => { const next = { ...prev };
Object.entries(extracted.metricsByLine).forEach( ([lineLabel, metrics]) => { if (
(lineEstimationModes[lineLabel] ?? "total") !== "per-metric" ) { return;
} const currentRow = { ...(next[lineLabel] ?? {}) }; Object.entries(metrics).forEach(([metric, value]) => {
if (typeof value === "number" && Number.isFinite(value)) { currentRow[metric] = value.toFixed(2); }
}); next[lineLabel] = currentRow; },
); return next; });
if (eepeEstimationsDoc !== null) { const savedConfig = eepeEstimationsDoc.totalModeConfigByLine ?? {}; setLineAutoAdjustSourceModeInputs((prev) => {
const next = { ...prev }; Object.entries(savedConfig).forEach(([lineLabel, config]) => { const mode = config.autoAdjust?.mode ?? "off";
next[lineLabel] = mode; }); return next;
}); setLineAutoAdjustPeriodKeyInputs((prev) => { const next = { ...prev };
Object.entries(savedConfig).forEach(([lineLabel, config]) => { next[lineLabel] = config.autoAdjust?.periodKey ?? ""; });
return next; }); setLineAutoAdjustYtdKeyInputs((prev) => {
const next = { ...prev }; Object.entries(savedConfig).forEach(([lineLabel, config]) => { next[lineLabel] = config.autoAdjust?.ytdKey ?? "";
}); return next; });
setLineMaxThresholdInputs((prev) => { const next = { ...prev }; Object.entries(savedConfig).forEach(([lineLabel, config]) => {
const caps = config.maxByMetric ?? {}; const currentRow = { ...(next[lineLabel] ?? {}) }; Object.entries(caps).forEach(([metric, value]) => {
if (typeof value === "number" && Number.isFinite(value)) { currentRow[metric] = value.toFixed(2); }
}); next[lineLabel] = currentRow; });
return next; }); setLineFixedOverrideInputs((prev) => {
const next = { ...prev }; Object.entries(savedConfig).forEach(([lineLabel, config]) => { const fixed = config.fixedByMetric ?? {};
const currentRow = { ...(next[lineLabel] ?? {}) }; Object.entries(fixed).forEach(([metric, value]) => { if (typeof value === "number" && Number.isFinite(value)) {
currentRow[metric] = value.toFixed(2); } });
next[lineLabel] = currentRow; }); return next;
}); } setIsLoadingEstimationsFromTable(false);
toast.success("Estimasi dari tabel berhasil di-load", { description: "Nilai diambil dari kolom Estimasi yang sedang tampil dan diterapkan sesuai mode tiap line.",
}); }, [ aoaWithEepeEstimasi,
eepeEstimationsDoc, lineEstimationModes, supportsEepeEstimasi,
]); async function handleAutoFit() { if (!preview || !tableModel) return;
setIsAutoFitting(true); await new Promise((resolve) => setTimeout(resolve, 50)); const widths = await computeAutoFitColumnWidths(
preview, tableModel, density,
() => {}, headerMode, dateDisplayMode,
); setColumnWidths(widths); setIsAutoFitting(false);
} function updateRowStyleDraft( key: BsRowStyleKey,
field: "bg" | "text", value: string, ) {
setStyleDraft((prev) => ({ ...prev, row: {
...prev.row, [key]: { ...prev.row[key],
[field]: value, }, },
})); } function updateCellStyleDraft(
key: BsCellStyleKey, field: "bg" | "text", value: string,
) { setStyleDraft((prev) => ({ ...prev,
cell: { ...prev.cell, [key]: {
...prev.cell[key], [field]: value, },
}, })); }
function handleResetStyleDraft() { setStyleDraft(cloneTableStyle(defaultTableStyle)); }
async function handleSaveStyle() { const normalized = normalizeTableStyleDraft(styleDraft); if (!normalized) {
toast.error( "Format warna tidak valid. Gunakan HEX (#RRGGBB) atau RGB (rgb(r,g,b)).", );
return; } const nextConfig: BsProcessingStyleConfig =
source === "bp" ? { ...styleConfig,
bp: normalized, } : {
...styleConfig, eepeManual: normalized, };
setIsSavingStyle(true); const { error } = await saveBsProcessingStyleConfig(projectId, nextConfig); setIsSavingStyle(false);
if (error) { toast.error(error); return;
} toast.success( `Style ${getBsSourceLabel(source)} berhasil disimpan.`,
); setIsStyleOpen(false); }
const { handleExportAllExcel, handleExportCsv,
handleExportExcel, handleExportComparisonCsv, handleExportComparisonExcel,
isExportingCsv, isExportingExcel, isExportingAllExcel,
isExportingComparisonCsv, isExportingComparisonExcel, } = useBsProcessingExportHandlers({
source, data, projectId,
exportMonthKeys, activeTableStyle, defaultModeByLine,
defaultLineTotals, filteredAoa, dateDisplayMode,
bpMetricHeaderRowIndex, bpHeaderRows, defaultSheetName,
grandColIndex, eepeSchema, comparisonExportAoa,
filteredComparisonRows, supportsEepeRejectComparison, });
return { user, userProfile,
density, setDensity, headerMode,
setHeaderMode, dateDisplayMode, setDateDisplayMode,
jumpRowInput, setJumpRowInput, jumpColInput,
setJumpColInput, columnWidths, setColumnWidths,
isAutoFitting, isStyleOpen, setIsStyleOpen,
isSavingStyle, hideEmptyRows, setHideEmptyRows,
showBpLineSeparator, setShowBpLineSeparator, showBpSummaryMetrics,
setShowBpSummaryMetrics, bpDisplayMode, setBpDisplayMode,
sectionModeLine, setSectionModeLine, sectionModeTotal,
setSectionModeTotal, bpEstimationLoading, bpAlluInput,
setBpAlluInput, bpNonAlluInput, setBpNonAlluInput,
isSavingBpEstimation, eepeDisplayMode, setEepeDisplayMode,
eepeRasaMode, setEepeRasaMode, showEepeInputOutput,
setShowEepeInputOutput, showEepeLineSeparator, setShowEepeLineSeparator,
eepeTotalPlacement, setEepeTotalPlacement, lineEstimationModes,
lineEstimationInputs, lineMetricEstimationInputs, lineAutoAdjustSourceModeInputs,
lineAutoAdjustPeriodKeyInputs, lineAutoAdjustYtdKeyInputs, lineMaxThresholdInputs,
lineFixedOverrideInputs, isSavingEstimations, eepeEstimationsLoading,
isLoadingEstimationsFromTable, isImportingEstimasiBs, snapToStepByLine, setSnapToStepByLine,
eepeSubTab, setEepeSubTab, bpSubTab,
setBpSubTab, bpDisabledMetrics, setBpDisabledMetrics,
bpMetricVisibilityLoading, bpMetricVisibilitySaving, setBpMetricVisibilitySaving,
comparisonStatusFilter, setComparisonStatusFilter, hideMatchedRows,
setHideMatchedRows, hideZeroRows, setHideZeroRows,
cutoffDay, setCutoffDay, columnVisibility,
setColumnVisibility, activeTableStyle, defaultTableStyle,
styleDraft, bsStyleCssVars, manualLineOrder,
manualMetricOrder, defaultLineTotals, defaultModeByLine,
manualMonthKey, isEepePanel, supportsEepeEstimasi,
supportsEepeRejectComparison, bpMonthKey, comparisonResult,
comparisonRows, filteredComparisonRows, isComparisonLoading,
previewBpThresholds, previewLineTotals, previewTotalModeConfigByLine,
selectedReferenceMetricsByLine, bpMetricGroups, bpAllMetricKeys,
distributedEstimationTotalsByLine, missingBaselineLines, estimationWarningsByLine,
referenceHeaderOptions, activeColumnVisibilityCount, handleColumnVisibilityChange,
lineModeSummary, hiddenRowCount, visibleCutoffDayCount,
preview, tableModel, eepeSchema,
bpMetricHeaderRowIndex, bpHeaderRows, getRowClassName,
getCellClassName, handleLineEstimationModeChange, handleLineEstimationTotalChange,
handleAutoAdjustSourceModeChange, handleAutoAdjustPeriodKeyChange, handleAutoAdjustYtdKeyChange,
handleFixedOverrideChange, handleMaxThresholdChange, handleMetricEstimationChange,
handleSaveBpEstimations, handleResetBpEstimations, handleSaveEstimations,
handleResetEstimationsToDefault, handleLoadEstimationsFromTable, handleImportFromEstimasiBs, hasEstimasiBsData, handleAutoFit,
updateRowStyleDraft, updateCellStyleDraft, handleResetStyleDraft,
handleSaveStyle, handleExportAllExcel, handleExportCsv,
handleExportExcel, handleExportComparisonCsv, handleExportComparisonExcel,
isExportingCsv, isExportingExcel, isExportingAllExcel,
isExportingComparisonCsv, isExportingComparisonExcel, };
}
