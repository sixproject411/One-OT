"use client";

import { Database, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { BsProcessingStyleConfig } from "@/features/production-flow/data/config/bs-processing-style-firestore";
import { saveBpMetricVisibility } from "@/features/production-flow/data/config/bp-metric-visibility-firestore";
import type { BpRekapBsSavedDocument } from "@/features/production-flow/data/bp-bs/bp-rekap-bs-firestore";
import type { EepeManualSavedDocument } from "@/features/production-flow/data/eepe/eepe-manual-monthly-firestore";
import type { EepeManualPershiftSavedDocument } from "@/features/production-flow/data/eepe/eepe-manual-pershift-monthly-firestore";
import type { EstimasiBsSavedDocument } from "@/features/production-flow/data/estimasi-bs/estimasi-bs-firestore";
import type { OeeEntrySavedDocument } from "@/features/production-flow/data/oee/oee-entry-firestore";
import { DATE_DISPLAY_MODE_OPTIONS, formatDateTimeIndonesia } from "@/features/production-flow/ui/lib/shared/date-display";
import type { BpMetricGroup } from "@/features/production-flow/ui/lib/bp-bs/bp-metric-filter";
import { BsMonthCopyDialog } from "./bs-month-copy-dialog";
import { BsProcessingConfigPanel } from "./bs-processing-config-panel";
import { BsProcessingEstimationPanel } from "./bs-processing-estimation-panel";
import { BsProcessingGridPreview } from "./bs-processing-grid-preview";
import { BsProcessingRejectComparisonPanel } from "./bs-processing-reject-comparison-panel";
import { BsProcessingToolbar } from "./bs-processing-toolbar";
import { BpMetricSettingsPanel } from "./bs-processing-estimation-card";
import { getBsPanelTitle, getBsSourceLabel } from "./bs-processing-utils";
import type { BsBpSubTab, BsDataSource, BsEepeSubTab } from "./bs-processing-types";
import { useBsProcessingPanelModel } from "./use-bs-processing-panel-model";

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
  estimasiBsData?: EstimasiBsSavedDocument | null;
  estimasiBsLoading?: boolean;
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
  estimasiBsData = null,
  estimasiBsLoading = false,
}: BsProcessingPanelProps) {
  const {
    user,
    userProfile,
    density,
    setDensity,
    headerMode,
    setHeaderMode,
    dateDisplayMode,
    setDateDisplayMode,
    jumpRowInput,
    setJumpRowInput,
    jumpColInput,
    setJumpColInput,
    columnWidths,
    setColumnWidths,
    isAutoFitting,
    isStyleOpen,
    setIsStyleOpen,
    isSavingStyle,
    hideEmptyRows,
    setHideEmptyRows,
    showBpLineSeparator,
    setShowBpLineSeparator,
    showBpSummaryMetrics,
    setShowBpSummaryMetrics,
    bpDisplayMode,
    setBpDisplayMode,
    sectionModeLine,
    setSectionModeLine,
    sectionModeTotal,
    setSectionModeTotal,
    bpEstimationLoading,
    bpAlluInput,
    setBpAlluInput,
    bpNonAlluInput,
    setBpNonAlluInput,
    isSavingBpEstimation,
    eepeDisplayMode,
    setEepeDisplayMode,
    eepeRasaMode,
    setEepeRasaMode,
    showEepeInputOutput,
    setShowEepeInputOutput,
    showEepeLineSeparator,
    setShowEepeLineSeparator,
    eepeTotalPlacement,
    setEepeTotalPlacement,
    lineEstimationModes,
    lineEstimationInputs,
    lineMetricEstimationInputs,
    lineAutoAdjustSourceModeInputs,
    lineAutoAdjustPeriodKeyInputs,
    lineAutoAdjustYtdKeyInputs,
    lineMaxThresholdInputs,
    lineFixedOverrideInputs,
    isSavingEstimations,
    eepeEstimationsLoading,
    isLoadingEstimationsFromTable,
    isImportingEstimasiBs,
    snapToStepByLine,
    setSnapToStepByLine,
    eepeSubTab,
    setEepeSubTab,
    bpSubTab,
    setBpSubTab,
    bpDisabledMetrics,
    setBpDisabledMetrics,
    bpMetricVisibilityLoading,
    bpMetricVisibilitySaving,
    setBpMetricVisibilitySaving,
    comparisonStatusFilter,
    setComparisonStatusFilter,
    hideMatchedRows,
    setHideMatchedRows,
    hideZeroRows,
    setHideZeroRows,
    cutoffDay,
    setCutoffDay,
    columnVisibility,
    activeTableStyle,
    defaultTableStyle,
    styleDraft,
    bsStyleCssVars,
    manualLineOrder,
    manualMetricOrder,
    manualMonthKey,
    isEepePanel,
    supportsEepeEstimasi,
    supportsEepeRejectComparison,
    bpMonthKey,
    comparisonResult,
    comparisonRows,
    filteredComparisonRows,
    isComparisonLoading,
    previewBpThresholds,
    previewLineTotals,
    previewTotalModeConfigByLine,
    selectedReferenceMetricsByLine,
    bpMetricGroups,
    bpAllMetricKeys,
    distributedEstimationTotalsByLine,
    missingBaselineLines,
    estimationWarningsByLine,
    referenceHeaderOptions,
    activeColumnVisibilityCount,
    handleColumnVisibilityChange,
    lineModeSummary,
    hiddenRowCount,
    visibleCutoffDayCount,
    preview,
    tableModel,
    getRowClassName,
    getCellClassName,
    handleLineEstimationModeChange,
    handleLineEstimationTotalChange,
    handleAutoAdjustSourceModeChange,
    handleAutoAdjustPeriodKeyChange,
    handleAutoAdjustYtdKeyChange,
    handleFixedOverrideChange,
    handleMaxThresholdChange,
    handleMetricEstimationChange,
    handleSaveBpEstimations,
    handleResetBpEstimations,
    handleSaveEstimations,
    handleResetEstimationsToDefault,
    handleLoadEstimationsFromTable,
    handleImportFromEstimasiBs,
    hasEstimasiBsData,
    handleAutoFit,
    updateRowStyleDraft,
    updateCellStyleDraft,
    handleResetStyleDraft,
    handleSaveStyle,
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
  } = useBsProcessingPanelModel({
    source,
    data,
    loading,
    projectId,
    reportMonthKey,
    monthOptions,
    styleConfig,
    oeeData,
    oeeLoading,
    activeLineNumbers,
    estimasiBsData,
    estimasiBsLoading,
  });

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
          <BsProcessingConfigPanel
            source={source}
            configSummaryItems={configSummaryItems}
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
            cutoffDay={cutoffDay}
            setCutoffDay={setCutoffDay}
            visibleCutoffDayCount={visibleCutoffDayCount}
            activeColumnVisibilityCount={activeColumnVisibilityCount}
            columnVisibility={columnVisibility}
            handleColumnVisibilityChange={handleColumnVisibilityChange}
            bpDisplayMode={bpDisplayMode}
            setBpDisplayMode={setBpDisplayMode}
            eepeDisplayMode={eepeDisplayMode}
            setEepeDisplayMode={setEepeDisplayMode}
            sectionModeLine={sectionModeLine}
            setSectionModeLine={setSectionModeLine}
            sectionModeTotal={sectionModeTotal}
            setSectionModeTotal={setSectionModeTotal}
            showBpLineSeparator={showBpLineSeparator}
            setShowBpLineSeparator={setShowBpLineSeparator}
            showBpSummaryMetrics={showBpSummaryMetrics}
            setShowBpSummaryMetrics={setShowBpSummaryMetrics}
            eepeRasaMode={eepeRasaMode}
            setEepeRasaMode={setEepeRasaMode}
            eepeTotalPlacement={eepeTotalPlacement}
            setEepeTotalPlacement={setEepeTotalPlacement}
            showEepeInputOutput={showEepeInputOutput}
            setShowEepeInputOutput={setShowEepeInputOutput}
            showEepeLineSeparator={showEepeLineSeparator}
            setShowEepeLineSeparator={setShowEepeLineSeparator}
            hideEmptyRows={hideEmptyRows}
            setHideEmptyRows={setHideEmptyRows}
            hiddenRowCount={hiddenRowCount}
            bpMonthKey={bpMonthKey}
            bpAlluInput={bpAlluInput}
            setBpAlluInput={setBpAlluInput}
            bpNonAlluInput={bpNonAlluInput}
            setBpNonAlluInput={setBpNonAlluInput}
            handleSaveBpEstimations={handleSaveBpEstimations}
            hasUser={Boolean(user)}
            isSavingBpEstimation={isSavingBpEstimation}
            bpEstimationLoading={bpEstimationLoading}
            handleResetBpEstimations={handleResetBpEstimations}
          />
        ) : null}
        {supportsEepeEstimasi && eepeSubTab === "estimation" ? (
          <BsProcessingEstimationPanel
            source={source}
            manualMonthKey={manualMonthKey}
            manualLineOrder={manualLineOrder}
            lineEstimationModes={lineEstimationModes}
            lineEstimationInputs={lineEstimationInputs}
            distributedEstimationTotalsByLine={distributedEstimationTotalsByLine}
            lineMetricEstimationInputs={lineMetricEstimationInputs}
            lineMaxThresholdInputs={lineMaxThresholdInputs}
            lineFixedOverrideInputs={lineFixedOverrideInputs}
            lineAutoAdjustSourceModeInputs={lineAutoAdjustSourceModeInputs}
            lineAutoAdjustPeriodKeyInputs={lineAutoAdjustPeriodKeyInputs}
            lineAutoAdjustYtdKeyInputs={lineAutoAdjustYtdKeyInputs}
            selectedReferenceMetricsByLine={selectedReferenceMetricsByLine}
            estimationWarningsByLine={estimationWarningsByLine}
            referenceHeaderOptions={referenceHeaderOptions}
            manualMetricOrder={manualMetricOrder}
            previewTotalModeConfigByLine={previewTotalModeConfigByLine}
            handleLineEstimationModeChange={handleLineEstimationModeChange}
            handleLineEstimationTotalChange={handleLineEstimationTotalChange}
            handleAutoAdjustSourceModeChange={handleAutoAdjustSourceModeChange}
            handleAutoAdjustPeriodKeyChange={handleAutoAdjustPeriodKeyChange}
            handleAutoAdjustYtdKeyChange={handleAutoAdjustYtdKeyChange}
            handleFixedOverrideChange={handleFixedOverrideChange}
            handleMaxThresholdChange={handleMaxThresholdChange}
            handleMetricEstimationChange={handleMetricEstimationChange}
            snapToStepByLine={snapToStepByLine}
            setSnapToStepByLine={setSnapToStepByLine}
            previewLineTotals={previewLineTotals}
            handleLoadEstimationsFromTable={handleLoadEstimationsFromTable}
            isLoadingEstimationsFromTable={isLoadingEstimationsFromTable}
            handleImportFromEstimasiBs={handleImportFromEstimasiBs}
            hasEstimasiBsData={hasEstimasiBsData}
            isImportingEstimasiBs={isImportingEstimasiBs}
            handleSaveEstimations={handleSaveEstimations}
            hasUser={Boolean(user)}
            isSavingEstimations={isSavingEstimations}
            eepeEstimationsLoading={eepeEstimationsLoading}
            handleResetEstimationsToDefault={handleResetEstimationsToDefault}
          />
        ) : null}
        {supportsEepeRejectComparison && eepeSubTab === "reject-comparison" ? (
          <BsProcessingRejectComparisonPanel
            source={source}
            isComparisonLoading={isComparisonLoading}
            comparisonResult={comparisonResult}
            comparisonStatusFilter={comparisonStatusFilter}
            setComparisonStatusFilter={setComparisonStatusFilter}
            hideMatchedRows={hideMatchedRows}
            setHideMatchedRows={setHideMatchedRows}
            hideZeroRows={hideZeroRows}
            setHideZeroRows={setHideZeroRows}
            filteredComparisonRows={filteredComparisonRows}
            comparisonRows={comparisonRows}
            handleExportComparisonCsv={handleExportComparisonCsv}
            isExportingComparisonCsv={isExportingComparisonCsv}
            handleExportComparisonExcel={handleExportComparisonExcel}
            isExportingComparisonExcel={isExportingComparisonExcel}
          />
        ) : null}
        {(source === "bp" ? bpSubTab === "processing" : eepeSubTab === "processing") ? (
          <BsProcessingToolbar
            source={source}
            handleAutoFit={handleAutoFit}
            isAutoFitting={isAutoFitting}
            resetColumnWidths={() => setColumnWidths([])}
            isStyleOpen={isStyleOpen}
            setIsStyleOpen={setIsStyleOpen}
            styleDraft={styleDraft}
            activeTableStyle={activeTableStyle}
            defaultTableStyle={defaultTableStyle}
            updateRowStyleDraft={updateRowStyleDraft}
            updateCellStyleDraft={updateCellStyleDraft}
            handleResetStyleDraft={handleResetStyleDraft}
            handleSaveStyle={handleSaveStyle}
            isSavingStyle={isSavingStyle}
            handleExportCsv={handleExportCsv}
            isExportingCsv={isExportingCsv}
            handleExportAllExcel={handleExportAllExcel}
            isExportingAllExcel={isExportingAllExcel}
            handleExportExcel={handleExportExcel}
            isExportingExcel={isExportingExcel}
          />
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
