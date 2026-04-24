"use client"

import { ArrowLeft, FilePlus2, FolderOpen, Loader2 } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { DailyReportFormContent } from "@/features/production-flow/daily-report/ui/components/daily-report-form-content"
import { DailyReportIssueEditor } from "@/features/production-flow/daily-report/ui/components/daily-report-issue-editor"
import { DailyReportPreviewContent } from "@/features/production-flow/daily-report/ui/components/daily-report-preview-content"
import { DailyReportSavedContent } from "@/features/production-flow/daily-report/ui/components/daily-report-saved-content"
import { createEmptyProductRow } from "@/features/production-flow/daily-report/model/schema"
import { MpManagement } from "@/features/production-flow/daily-report/ui/mp-management"
import { useDailyReportSaved } from "@/features/production-flow/daily-report/ui/hooks/use-daily-report-saved"
import { useDailyReportTabActions } from "@/features/production-flow/daily-report/ui/hooks/use-daily-report-tab-actions"
import { useDailyReportTabCore } from "@/features/production-flow/daily-report/ui/hooks/use-daily-report-tab-core"
import { dateKeyToDate, parseNumber, toDateKey, toDateLabel } from "@/features/production-flow/daily-report/ui/daily-report-utils"
import { useIsMobile } from "@/hooks/use-mobile"

interface DailyReportTabProps {
  projectId: string
  reportMonthKey: string
}

export function DailyReportTab({ projectId, reportMonthKey }: DailyReportTabProps) {
  const isMobile = useIsMobile()
  const core = useDailyReportTabCore({ projectId, reportMonthKey })
  const saved = useDailyReportSaved({
    projectId,
    reportMonthKey,
    reportMonthDateKeyRange: core.reportMonthDateKeyRange,
    hydrateValuesFromExternal: core.hydrateValuesFromExternal,
    setActiveTab: core.setActiveTab,
  })

  const actions = useDailyReportTabActions({
    values: core.values,
    setValues: core.setValues,
    rekapStatus: core.rekapStatus,
    mergedAoa: core.mergedAoa,
    dailyColumnPair: core.dailyColumnPair,
    productNameSource: core.productNameSource,
    setIsLoadingProdukFromRekap: core.setIsLoadingProdukFromRekap,
    bpLoading: core.bpLoading,
    eepeLoading: core.eepeLoading,
    hasBpData: Boolean(core.bpData),
    hasEepeData: Boolean(core.eepeData),
    bpAoa: (core.bpData?.aoa ?? []) as Array<Array<string | number | Date | null>>,
    eepeAoa: (core.eepeData?.aoa ?? []) as Array<Array<string | number | Date | null>>,
    setIsLoadingBsFromRekap: core.setIsLoadingBsFromRekap,
    previewText: core.previewText,
  })

  if (core.isLoading || core.linesLoading) {
    return (
      <Card>
        <CardContent className="flex min-h-40 items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    )
  }

  if (core.linesError) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Gagal memuat LINE</AlertTitle>
        <AlertDescription>{core.linesError}</AlertDescription>
      </Alert>
    )
  }

  const handleTabChange = (nextTab: string) => {
    if (core.formMode === "chooser" && nextTab === "preview") {
      return
    }
    core.setActiveTab(nextTab)
  }

  return (
    <div className="space-y-3 sm:space-y-4">
      <Card className="py-4 sm:py-6">
        <CardHeader className="gap-2 px-4 pb-3 sm:px-6 sm:pb-4">
          <CardTitle>Daily Report</CardTitle>
          <CardDescription>Form ringkasan harian mandiri untuk Production Flow (tanpa import Excel sementara).</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2 px-4 sm:px-6">
          <Badge variant="secondary">Tanggal: {core.values.meta.date}</Badge>
          <Badge variant="secondary">Plan: {core.totals.totalPlan}</Badge>
          <Badge variant="secondary">Actual: {core.totals.totalActual}</Badge>
          <Badge variant={core.totals.achievementPct >= 100 ? "default" : core.totals.achievementPct >= 95 ? "secondary" : "destructive"}>
            {core.totals.achievementPct.toFixed(2)}%
          </Badge>
          <Badge variant="outline">Draft: {core.isSavingDraft ? "Saving..." : "Synced"}</Badge>
        </CardContent>
      </Card>

      {core.formMode === "editor" && core.errors.length > 0 ? (
        <Alert variant="destructive">
          <AlertTitle>Validasi belum lolos</AlertTitle>
          <AlertDescription>
            <ul className="list-disc space-y-1 pl-4">
              {core.errors.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}

      <Tabs value={core.activeTab} onValueChange={handleTabChange} className="gap-3 sm:gap-4">
        <TabsList className="grid h-auto w-full grid-cols-2 gap-1 sm:inline-flex sm:w-fit sm:justify-start sm:overflow-x-auto">
          <TabsTrigger value="form">Form</TabsTrigger>
          <TabsTrigger value="preview" disabled={core.formMode === "chooser"}>
            Preview
          </TabsTrigger>
          <TabsTrigger value="saved">Saved Reports</TabsTrigger>
          <TabsTrigger value="mp-management">MP Management</TabsTrigger>
        </TabsList>

        <TabsContent value="form" className="space-y-3 sm:space-y-4">
          {core.formMode === "chooser" ? (
            <Card className="py-4 sm:py-6">
              <CardHeader className="space-y-2 px-4 sm:px-6">
                <CardTitle>Mulai Form Daily Report</CardTitle>
                <CardDescription>
                  Pilih untuk memuat report yang sudah disimpan atau buat form baru dengan data master line aktif.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 px-4 sm:gap-4 sm:px-6 md:grid-cols-2">
                <Card className="gap-3 border-dashed py-4 shadow-none sm:gap-4 sm:py-5">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <FolderOpen className="h-5 w-5 text-primary" />
                      Load Saved Report
                    </CardTitle>
                    <CardDescription>
                      Buka daftar report tersimpan lalu pilih report yang ingin dimuat penuh ke form.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground">
                      Semua data report akan ikut dimuat: tanggal, produk, BS, issue, catatan line, dan notes tambahan.
                    </div>
                    <Button type="button" variant="outline" className="w-full" onClick={() => core.setActiveTab("saved")}>
                      <FolderOpen className="mr-2 h-4 w-4" /> Buka Saved Reports
                    </Button>
                  </CardContent>
                </Card>

                <Card className="gap-3 py-4 shadow-none sm:gap-4 sm:py-5">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <FilePlus2 className="h-5 w-5 text-primary" />
                      Buat Baru
                    </CardTitle>
                    <CardDescription>
                      Siapkan form baru dari data master saja. Produk dan BS tetap diisi manual lewat tombol load.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground">
                      Otomatis menyiapkan line aktif, nama line, opsi MP, dan referensi produk. Tidak memuat produk atau BS.
                    </div>
                    <Button type="button" className="w-full" onClick={() => void core.handleStartNewForm()} disabled={core.isStartingNewForm}>
                      {core.isStartingNewForm ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FilePlus2 className="mr-2 h-4 w-4" />}
                      {core.isStartingNewForm ? "Menyiapkan Form..." : "Buat Form Baru"}
                    </Button>
                  </CardContent>
                </Card>
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="flex flex-col gap-3 rounded-lg border bg-muted/20 p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <p className="text-sm font-medium">Mode editor aktif</p>
                  <p className="text-sm text-muted-foreground">Kembali ke pilihan awal untuk pilih saved report lain atau buat form baru.</p>
                </div>
                <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={core.handleBackToChooser}>
                  <ArrowLeft className="mr-2 h-4 w-4" /> Kembali ke Pilihan
                </Button>
              </div>

              <DailyReportFormContent
                projectId={projectId}
                reportMonthKey={reportMonthKey}
                values={core.values}
                setValues={core.setValues}
                isDirty={core.isDirty}
                dirtyChangesCount={core.dirtyChangesCount}
                changedInputsPanelContent={core.changedInputsPanelContent}
                changesOpen={core.changesOpen}
                setChangesOpen={core.setChangesOpen}
                isMobile={isMobile}
                canUndo={core.canUndo}
                canRedo={core.canRedo}
                handleUndo={core.handleUndo}
                handleRedo={core.handleRedo}
                isSavingReport={core.isSavingReport}
                handleSaveReport={core.handleSaveReport}
                isLoadingProdukFromRekap={core.isLoadingProdukFromRekap}
                handleLoadProdukFromRekap={actions.handleLoadProdukFromRekap}
                isLoadingBsFromRekap={core.isLoadingBsFromRekap}
                handleLoadBsFromRekap={actions.handleLoadBsFromRekap}
                activeLines={core.activeLines.map((line) => ({ lineNumber: line.lineNumber, lineName: line.lineName }))}
                rekapStatus={core.rekapStatus}
                rpSource={core.rpSource}
                setRpSource={core.setRpSource}
                productNameSource={core.productNameSource}
                setProductNameSource={core.setProductNameSource}
                todayDate={core.todayDate}
                toDateLabel={toDateLabel}
                dateKeyToDate={dateKeyToDate}
                toDateKey={toDateKey}
                reportMonthDateRange={core.reportMonthDateRange}
                effectiveMonthEndDate={core.effectiveMonthEndDate}
                lineNameMap={core.lineNameMap}
                activeLine={core.activeLine}
                activeLineIndex={core.activeLineIndex}
                activeLineNumber={core.activeLineNumber}
                setActiveTab={core.setActiveTab}
                lineSwitcherOpen={core.lineSwitcherOpen}
                handleLineSwitcherOpenChange={core.handleLineSwitcherOpenChange}
                lineSearch={core.lineSearch}
                setLineSearch={core.setLineSearch}
                filteredLines={core.filteredLines}
                hasDirtyLine={core.hasDirtyLine}
                handleSelectLine={core.handleSelectLine}
                handlePrevLine={core.handlePrevLine}
                handleNextLine={core.handleNextLine}
                setLine={core.setLine}
                hasDirtyPrefix={core.hasDirtyPrefix}
                isDirtyPath={core.isDirtyPath}
                productNames={core.productNames}
                createEmptyProductRow={createEmptyProductRow}
                parseNumber={parseNumber}
                issueSensors={core.issueSensors}
                handleIssueDragEnd={core.handleIssueDragEnd}
                handleAddIssue={core.handleAddIssue}
                handleEditIssue={core.handleEditIssue}
                handleDeleteIssue={core.handleDeleteIssue}
              />
              <DailyReportIssueEditor
                activeIssue={core.activeIssue}
                activeLine={core.activeLine}
                isMobile={isMobile}
                issueEditorOpen={core.issueEditorOpen}
                setIssueEditorOpen={core.setIssueEditorOpen}
                issueMpCodeOptions={core.issueMpCodeOptions}
                isDirtyPath={core.isDirtyPath}
                updateActiveIssue={core.updateActiveIssue}
                handleIssueCategoryChange={core.handleIssueCategoryChange}
                handleAddOvenStop={core.handleAddOvenStop}
                handleRemoveOvenStop={core.handleRemoveOvenStop}
                handleUpdateOvenStop={core.handleUpdateOvenStop}
                parseNumber={parseNumber}
              />
            </>
          )}
        </TabsContent>

        <TabsContent value="preview" className="space-y-3 sm:space-y-4">
          <DailyReportPreviewContent previewText={core.previewText} onExportXlsx={actions.exportPreviewXlsx} />
        </TabsContent>

        <TabsContent value="saved">
          <DailyReportSavedContent
            savedSearch={core.savedSearch}
            setSavedSearch={core.setSavedSearch}
            deleteAllOpen={saved.deleteAllOpen}
            setDeleteAllOpen={saved.setDeleteAllOpen}
            savedReports={core.savedReports}
            deleteAllConfirmText={saved.deleteAllConfirmText}
            setDeleteAllConfirmText={saved.setDeleteAllConfirmText}
            isDeletingAll={saved.isDeletingAll}
            handleDeleteAll={saved.handleDeleteAll}
            filteredSavedReports={core.filteredSavedReports}
            savedReportsStatus={core.savedReportsStatus}
            selectedDateKey={saved.selectedDateKey}
            setSelectedDateKey={saved.setSelectedDateKey}
            selectedReport={saved.selectedReport}
            isLoadingDetail={saved.isLoadingDetail}
            isLoadingToForm={saved.isLoadingToForm}
            selectedPreviewText={saved.selectedPreviewText}
            handleLoadSelected={saved.handleLoadSelected}
            deleteSingleOpen={saved.deleteSingleOpen}
            setDeleteSingleOpen={saved.setDeleteSingleOpen}
            isDeletingSingle={saved.isDeletingSingle}
            handleDeleteSelected={saved.handleDeleteSelected}
            isMobile={isMobile}
            toDateLabel={toDateLabel}
            reportMonthKey={reportMonthKey}
          />
        </TabsContent>

        <TabsContent value="mp-management" className="space-y-3 sm:space-y-4">
          <MpManagement
            masterMpCodes={core.masterMpCodes}
            lineOptions={core.activeLines.map((line) => ({
              lineNumber: line.lineNumber,
              lineName: line.lineName,
            }))}
            lineMpCodesByLineNumber={core.lineMpCodesByLineNumber}
            onSaveLineMpCodes={core.handleSaveLineMpCodesConfig}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}
