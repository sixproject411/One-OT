"use client"

import { createElement, useEffect, useMemo, useState } from "react"
import { ArrowLeftRight, CalendarDays, ClipboardList, Cog, Database, FileText, GitCompareArrows, GitGraph, ListChecks, Package, Timer, UploadCloud, Users } from "lucide-react"

import { ProjectDashboardHeader } from "@/components/dashboard"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { useSharedMonth } from "@/hooks/use-shared-month"
import { useItemUnmatchedCounts } from "@/features/production-flow/ui/hooks/use-item-unmatched-counts"
import { useMasterLines } from "@/features/production-flow/ui/hooks/use-master-lines"
import { subscribeBpRekapBsMonthKeys } from "@/features/production-flow/data/bp-bs/bp-rekap-bs-firestore"
import { subscribeAttendanceMonthKeys } from "@/features/production-flow/data/attendance/attendance-firestore"
import { subscribeAttendanceManualMonthKeys } from "@/features/production-flow/data/attendance/attendance-manual-firestore"
import { subscribeEepePerGramasiMonthKeys } from "@/features/production-flow/data/eepe/eepe-per-gramasi-monthly-firestore"
import { subscribeEepeManualMonthKeys } from "@/features/production-flow/data/eepe/eepe-manual-monthly-firestore"
import { subscribeEepeManualPpicPershiftMonthKeys } from "@/features/production-flow/data/eepe/eepe-manual-ppic-pershift-monthly-firestore"
import { subscribeEepeManualPershiftMonthKeys } from "@/features/production-flow/data/eepe/eepe-manual-pershift-monthly-firestore"
import { subscribeEepePershiftMonthKeys } from "@/features/production-flow/data/eepe/eepe-pershift-monthly-firestore"
import { subscribeLhpInputFgMonthKeys } from "@/features/production-flow/data/lhp/lhp-input-fg-firestore"
import { subscribeLhpInputFgPershiftMonthKeys } from "@/features/production-flow/data/lhp/lhp-input-fg-pershift-firestore"
import { subscribeOeeEntryMonthKeys } from "@/features/production-flow/data/oee/oee-entry-firestore"
import { subscribeOeeReportMonthKeys } from "@/features/production-flow/data/oee/oee-report-firestore"
import { subscribeRpWaferAwalMonthKeys } from "@/features/production-flow/data/rp-wafer/rp-wafer-awal-firestore"
import { subscribeRpWaferMonthKeys } from "@/features/production-flow/data/rp-wafer/rp-wafer-firestore"
import { subscribeDowntimeMonthKeys } from "@/features/production-flow/data/downtime/downtime-firestore"
import { subscribeMppTkMonthKeys } from "@/features/production-flow/data/mpp/mpp-tk-firestore"
import { DowntimeProcessingTab } from "@/features/production-flow/ui/components/downtime/downtime-processing-tab"
import { ItemDatabaseTab } from "@/features/production-flow/ui/components/item-database/item-database-tab"
import { MasterItemTab } from "@/features/production-flow/ui/components/master-data/master-item-tab"
import { MasterLineTab } from "@/features/production-flow/ui/components/master-data/master-line-tab"
import { MasterMesinTab } from "@/features/production-flow/ui/components/master-data/master-mesin-tab"
import { MppTkProcessingTab } from "@/features/production-flow/ui/components/mpp/mpp-tk-processing-tab"
import { AnalisaProcessingTab } from "@/features/production-flow/ui/components/downtime/analisa-processing-tab"
import { AttendanceProcessingTab } from "@/features/production-flow/ui/components/attendance/attendance-processing-tab"
import { AttendanceNameCompareTab } from "@/features/production-flow/ui/components/attendance/attendance-name-compare-tab"
import { PlanVsActualTab } from "@/features/production-flow/ui/components/pva/plan-vs-actual-tab"
import { BsProcessingTab } from "@/features/production-flow/ui/components/bp-bs/bs-processing-tab"
import { OeeProcessingTab } from "@/features/production-flow/ui/components/oee/oee-processing-tab"
import { RencanaProduksiDatabaseTab } from "@/features/production-flow/ui/components/rencana-produksi/rencana-produksi-database-tab"
import { RencanaProduksiTab } from "@/features/production-flow/ui/components/rencana-produksi/rencana-produksi-tab"
import { SicTab } from "@/features/production-flow/ui/components/sic/sic-tab"
import { WeeklyReportTab } from "@/features/production-flow/ui/components/weekly/weekly-report-tab"
import { DailyReportTab } from "@/features/production-flow/daily-report/ui/daily-report-tab"
import { getAccentClasses } from "@/lib/constants/project-config"
import { cn } from "@/lib/utils"
import { getIconComponent } from "@/lib/utils/icon-mapper"

interface ProductionFlowDashboardProps {
  projectId: string
  projectName: string
  projectDescription: string
  iconName: string
  accentColor: "amber" | "sky" | "orange" | "emerald" | "violet" | "rose" | "cyan" | "indigo"
}

export function ProductionFlowDashboard({ projectId, projectName, projectDescription, iconName, accentColor }: ProductionFlowDashboardProps) {
  const accent = getAccentClasses(accentColor)
  const iconElement = createElement(getIconComponent(iconName), { className: cn("h-6 w-6", accent.text) })
  const { hasLines, activeLineNumbers, activeLineLabels, loading: linesLoading } = useMasterLines(projectId)
  const [masterView, setMasterView] = useState<"line" | "item" | "mesin">("line")
  const [reportView, setReportView] = useState<"database" | "item-database" | "data-processing" | "sic" | "daily-report" | "weekly">("database")
  const [processingView, setProcessingView] = useState<"plan-vs-actual" | "attendance-processing" | "name-compare" | "bs-processing" | "oee-processing" | "downtime-processing" | "mpp-tk-processing" | "analysis">("plan-vs-actual")
  const [reportMonthOptions, setReportMonthOptions] = useState<string[]>([])
  const { month: reportMonthKey, setMonth: setReportMonthKey } = useSharedMonth(projectId)
  const [reportMonthsLoading, setReportMonthsLoading] = useState(true)
  const { notMatched, loading: countsLoading, rpUnmatched, rpAwalUnmatched, lhpUnmatched } =
    useItemUnmatchedCounts(projectId, reportMonthKey)
  const [mountedMasterViews, setMountedMasterViews] = useState({ line: true, item: false, mesin: false })
  const [mountedReportViews, setMountedReportViews] = useState({
    database: true,
    "item-database": false,
    "data-processing": false,
    sic: false,
    "daily-report": false,
    weekly: false,
  })

  const masterItems = useMemo(
    () => [
      { value: "line" as const, label: "LINE", icon: GitGraph },
      { value: "item" as const, label: "Item", icon: Package },
      { value: "mesin" as const, label: "Mesin", icon: Cog },
    ],
    [],
  )

  const reportItems = useMemo(
    () => [
      { value: "database" as const, label: "Rekap Data", icon: Database },
      { value: "data-processing" as const, label: "Pengolahan Data", icon: ClipboardList },
      { value: "item-database" as const, label: "Item", icon: Package },
      { value: "sic" as const, label: "SIC", icon: Timer },
      { value: "daily-report" as const, label: "Daily Report", icon: ClipboardList },
      { value: "weekly" as const, label: "Weekly", icon: CalendarDays },
    ],
    [],
  )

  const processingItems = useMemo(
    () => [
      { value: "plan-vs-actual" as const, label: "PvA", fullLabel: "Plan vs Actual", icon: ArrowLeftRight },
      { value: "attendance-processing" as const, label: "Attendance", fullLabel: "Attendance Compare", icon: GitCompareArrows },
      { value: "name-compare" as const, label: "Nama", fullLabel: "Perbandingan Nama", icon: Users },
      { value: "bs-processing" as const, label: "BS", fullLabel: "Pengolahan BS", icon: ClipboardList },
      { value: "oee-processing" as const, label: "OEE", fullLabel: "Pengolahan OEE", icon: Timer },
      { value: "downtime-processing" as const, label: "Downtime", fullLabel: "Pengolahan Downtime", icon: Database },
      { value: "mpp-tk-processing" as const, label: "MPP TK", fullLabel: "Pengolahan MPP TK", icon: Database },
      { value: "analysis" as const, label: "Analisa", fullLabel: "Analisa", icon: ListChecks },
    ],
    [],
  )

  const handleMasterViewChange = (value: "line" | "item" | "mesin") => {
    setMasterView(value)
    setMountedMasterViews((prev) => ({ ...prev, [value]: true }))
  }

  const handleReportViewChange = (value: "database" | "item-database" | "data-processing" | "sic" | "daily-report" | "weekly") => {
    setReportView(value)
    setMountedReportViews((prev) => ({ ...prev, [value]: true }))
  }

  const handleProcessingViewChange = (value: "plan-vs-actual" | "attendance-processing" | "name-compare" | "bs-processing" | "oee-processing" | "downtime-processing" | "mpp-tk-processing" | "analysis") => {
    setProcessingView(value)
  }

  useEffect(() => {
    const sourceMonths = {
      rpUpdate: [] as string[],
      rpAwal: [] as string[],
      attendance: [] as string[],
      attendanceManual: [] as string[],
      lhp: [] as string[],
      lhpPershift: [] as string[],
      eepe: [] as string[],
      eepePerGramasi: [] as string[],
      eepeManual: [] as string[],
      eepeManualPershift: [] as string[],
      eepeManualPpicPershift: [] as string[],
      bp: [] as string[],
      oee: [] as string[],
        oeeReport: [] as string[],
        downtime: [] as string[],
        mppTk: [] as string[],
      }

    const buildAndSet = () => {
      const merged = Array.from(
        new Set([
          ...sourceMonths.rpUpdate,
          ...sourceMonths.rpAwal,
          ...sourceMonths.attendance,
          ...sourceMonths.attendanceManual,
          ...sourceMonths.lhp,
          ...sourceMonths.lhpPershift,
          ...sourceMonths.eepe,
          ...sourceMonths.eepePerGramasi,
          ...sourceMonths.eepeManual,
          ...sourceMonths.eepeManualPershift,
          ...sourceMonths.eepeManualPpicPershift,
          ...sourceMonths.bp,
          ...sourceMonths.oee,
          ...sourceMonths.oeeReport,
          ...sourceMonths.downtime,
          ...sourceMonths.mppTk,
        ]),
      ).sort((left, right) => right.localeCompare(left))
      setReportMonthOptions(merged)
      if (!merged.includes(reportMonthKey)) {
        setReportMonthKey(merged[0] ?? "")
      }
      setReportMonthsLoading(false)
    }

    const unsubRpUpdate = subscribeRpWaferMonthKeys(projectId, (months) => {
      sourceMonths.rpUpdate = months
      buildAndSet()
    })
    const unsubRpAwal = subscribeRpWaferAwalMonthKeys(projectId, (months) => {
      sourceMonths.rpAwal = months
      buildAndSet()
    })
    const unsubAttendance = subscribeAttendanceMonthKeys(projectId, (months) => {
      sourceMonths.attendance = months
      buildAndSet()
    })
    const unsubAttendanceManual = subscribeAttendanceManualMonthKeys(projectId, (months) => {
      sourceMonths.attendanceManual = months
      buildAndSet()
    })
    const unsubLhp = subscribeLhpInputFgMonthKeys(projectId, (months) => {
      sourceMonths.lhp = months
      buildAndSet()
    })
    const unsubLhpPershift = subscribeLhpInputFgPershiftMonthKeys(projectId, (months) => {
      sourceMonths.lhpPershift = months
      buildAndSet()
    })
    const unsubEepe = subscribeEepePershiftMonthKeys(projectId, (months) => {
      sourceMonths.eepe = months
      buildAndSet()
    })
    const unsubEepePerGramasi = subscribeEepePerGramasiMonthKeys(projectId, (months) => {
      sourceMonths.eepePerGramasi = months
      buildAndSet()
    })
    const unsubEepeManual = subscribeEepeManualMonthKeys(projectId, (months) => {
      sourceMonths.eepeManual = months
      buildAndSet()
    })
    const unsubEepeManualPershift = subscribeEepeManualPershiftMonthKeys(projectId, (months) => {
      sourceMonths.eepeManualPershift = months
      buildAndSet()
    })
    const unsubEepeManualPpicPershift = subscribeEepeManualPpicPershiftMonthKeys(projectId, (months) => {
      sourceMonths.eepeManualPpicPershift = months
      buildAndSet()
    })
    const unsubBp = subscribeBpRekapBsMonthKeys(projectId, (months) => {
      sourceMonths.bp = months
      buildAndSet()
    })
    const unsubOee = subscribeOeeEntryMonthKeys(projectId, (months) => {
      sourceMonths.oee = months
      buildAndSet()
    })
    const unsubOeeReport = subscribeOeeReportMonthKeys(projectId, (months) => {
      sourceMonths.oeeReport = months
      buildAndSet()
    })
    const unsubDowntime = subscribeDowntimeMonthKeys(projectId, (months) => {
      sourceMonths.downtime = months
      buildAndSet()
    })
    const unsubMppTk = subscribeMppTkMonthKeys(projectId, (months) => {
      sourceMonths.mppTk = months
      buildAndSet()
    })

    return () => {
      unsubRpUpdate()
      unsubRpAwal()
      unsubAttendance()
      unsubAttendanceManual()
      unsubLhp()
      unsubLhpPershift()
      unsubEepe()
      unsubEepePerGramasi()
      unsubEepeManual()
      unsubEepeManualPershift()
      unsubEepeManualPpicPershift()
      unsubBp()
      unsubOee()
      unsubOeeReport()
      unsubDowntime()
      unsubMppTk()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId])

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pb-10 pt-6 sm:px-6 lg:px-8">
      <ProjectDashboardHeader
        projectName={projectName}
        projectDescription={projectDescription}
        eyebrow="Production Flow"
        iconElement={iconElement}
        iconContainerClassName={cn("border", accent.bg, accent.border)}
        rightContent={<Badge variant="secondary">Project: {projectId}</Badge>}
      />

      <Tabs defaultValue={hasLines ? "input" : "master-data"} className="mt-6 gap-4">
        <TabsList className="w-full justify-start overflow-x-auto sm:w-fit">
          <TabsTrigger value="master-data" className="gap-1.5">
            <ListChecks className="hidden h-3.5 w-3.5 sm:block" />
            <span className="sm:hidden">Master</span>
            <span className="hidden sm:inline">Master Data</span>
          </TabsTrigger>

          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <span>
                  <TabsTrigger value="input" className="gap-1.5" disabled={!hasLines && !linesLoading}>
                    <UploadCloud className="hidden h-3.5 w-3.5 sm:block" />
                    Input
                  </TabsTrigger>
                </span>
              </TooltipTrigger>
              {!hasLines && !linesLoading && (
                <TooltipContent>
                  <p>Tambahkan LINE di Master Data terlebih dahulu</p>
                </TooltipContent>
              )}
            </Tooltip>
          </TooltipProvider>

          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <span>
                  <TabsTrigger value="laporan" className="gap-1.5" disabled={!hasLines && !linesLoading}>
                    <FileText className="hidden h-3.5 w-3.5 sm:block" />
                    <span className="sm:hidden">Laporan</span>
                    <span className="hidden sm:inline">Laporan Hasil Produksi</span>
                  </TabsTrigger>
                </span>
              </TooltipTrigger>
              {!hasLines && !linesLoading && (
                <TooltipContent>
                  <p>Tambahkan LINE di Master Data terlebih dahulu</p>
                </TooltipContent>
              )}
            </Tooltip>
          </TooltipProvider>
        </TabsList>

        <TabsContent value="master-data">
          <div className="space-y-4">
            <div className="flex flex-col gap-2 rounded-lg border bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm font-medium">Master Data View</p>
              <div className="sm:hidden">
                <Select value={masterView} onValueChange={(value) => handleMasterViewChange(value as typeof masterView)}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {masterItems.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="hidden flex-wrap gap-2 sm:flex">
                {masterItems.map((item) => {
                  const Icon = item.icon
                  const active = masterView === item.value
                  return (
                    <Button
                      key={item.value}
                      type="button"
                      variant={active ? "default" : "outline"}
                      size="sm"
                      className="gap-1.5"
                      onClick={() => handleMasterViewChange(item.value)}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {item.label}
                    </Button>
                  )
                })}
              </div>
            </div>

            {mountedMasterViews.line ? (
              <div className={cn(masterView === "line" ? "" : "hidden")} aria-hidden={masterView !== "line"}>
                <MasterLineTab projectId={projectId} />
              </div>
            ) : null}
            {mountedMasterViews.item ? (
              <div className={cn(masterView === "item" ? "" : "hidden")} aria-hidden={masterView !== "item"}>
                <MasterItemTab projectId={projectId} />
              </div>
            ) : null}
            {mountedMasterViews.mesin ? (
              <div className={cn(masterView === "mesin" ? "" : "hidden")} aria-hidden={masterView !== "mesin"}>
                <MasterMesinTab projectId={projectId} />
              </div>
            ) : null}
          </div>
        </TabsContent>

        <TabsContent value="input">
          <RencanaProduksiTab
            projectId={projectId}
            activeLineNumbers={activeLineNumbers}
            activeLineLabels={activeLineLabels}
            reportMonth={reportMonthKey}
            setReportMonth={setReportMonthKey}
          />
        </TabsContent>

        <TabsContent value="laporan">
          <div className="space-y-4">
            <div className="flex flex-col gap-3 rounded-lg border bg-card p-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm font-medium">Laporan View</p>
                <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                  <div className="w-full sm:w-[190px]">
                    <Select
                      value={reportMonthKey || undefined}
                      onValueChange={setReportMonthKey}
                      disabled={reportMonthOptions.length === 0 || reportMonthsLoading}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder={reportMonthsLoading ? "Memuat bulan..." : "Pilih bulan laporan"} />
                      </SelectTrigger>
                      <SelectContent>
                        {reportMonthOptions.map((monthKey) => (
                          <SelectItem key={monthKey} value={monthKey}>
                            {monthKey}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="sm:hidden">
                    <Select value={reportView} onValueChange={(value) => handleReportViewChange(value as typeof reportView)}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {reportItems.map((item) => (
                          <SelectItem key={item.value} value={item.value}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
              <div className="hidden flex-wrap gap-2 sm:flex">
                {reportItems.map((item) => {
                  const Icon = item.icon
                  const active = reportView === item.value
                  const isItemTab = item.value === "item-database"
                  const showBadge = isItemTab && !countsLoading && notMatched > 0
                  const button = (
                    <Button
                      key={item.value}
                      type="button"
                      variant={active ? "default" : "outline"}
                      size="sm"
                      className="gap-1.5"
                      onClick={() => handleReportViewChange(item.value)}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {item.label}
                      {showBadge && (
                        <Badge variant="destructive" className="ml-0.5 h-4 px-1 text-[10px]">
                          {notMatched}
                        </Badge>
                      )}
                    </Button>
                  )
                  if (!showBadge) return button
                  return (
                    <TooltipProvider key={item.value}>
                      <Tooltip delayDuration={300}>
                        <TooltipTrigger asChild>
                          {button}
                        </TooltipTrigger>
                        <TooltipContent side="bottom" className="text-xs">
                          <p>{notMatched} item belum match</p>
                          {(rpUnmatched > 0 || rpAwalUnmatched > 0 || lhpUnmatched > 0) && (
                            <p className="text-muted-foreground">
                              RP {rpUnmatched} · Awal {rpAwalUnmatched} · LHP {lhpUnmatched}
                            </p>
                          )}
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  )
                })}
              </div>
            </div>

            {!reportMonthKey ? (
              <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                Belum ada data bulanan. Simpan data dari tab Input terlebih dahulu.
              </div>
            ) : null}

            {mountedReportViews.database ? (
              <div className={cn(reportView === "database" ? "" : "hidden")} aria-hidden={reportView !== "database"}>
                <RencanaProduksiDatabaseTab projectId={projectId} reportMonthKey={reportMonthKey} />
              </div>
            ) : null}
            {mountedReportViews["item-database"] ? (
              <div className={cn(reportView === "item-database" ? "" : "hidden")} aria-hidden={reportView !== "item-database"}>
                <ItemDatabaseTab projectId={projectId} reportMonthKey={reportMonthKey} />
              </div>
            ) : null}
            {reportView === "data-processing" ? (
              <div className={cn(reportView === "data-processing" ? "" : "hidden")} aria-hidden={reportView !== "data-processing"}>
                <div className="space-y-4">
                  <div className="flex flex-col gap-3 rounded-lg border bg-card p-3 sm:p-4">
                    <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
                      <div className="space-y-1">
                        <p className="text-sm font-medium">Pengolahan Data</p>
                        <p className="text-xs text-muted-foreground">
                          Gabungkan analisis Plan vs Actual, pengolahan BS, pengolahan OEE, dan pengolahan downtime dalam satu area yang lebih ringkas.
                        </p>
                      </div>
                      <div className="sm:hidden">
                        <Select value={processingView} onValueChange={(value) => handleProcessingViewChange(value as typeof processingView)}>
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {processingItems.map((item) => (
                              <SelectItem key={item.value} value={item.value}>
                                {item.fullLabel}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="hidden sm:block">
                      <Tabs value={processingView} onValueChange={(value) => handleProcessingViewChange(value as typeof processingView)} className="w-full">
                        <TabsList className="flex h-auto w-full justify-start gap-2 overflow-x-auto rounded-lg bg-muted/60 p-1">
                          {processingItems.map((item) => {
                            const Icon = item.icon
                            return (
                              <TabsTrigger key={item.value} value={item.value} className="h-9 whitespace-nowrap rounded-md px-3 text-xs md:text-sm">
                                <Icon className="mr-1.5 h-3.5 w-3.5" />
                                {item.fullLabel}
                              </TabsTrigger>
                            )
                          })}
                        </TabsList>
                      </Tabs>
                    </div>
                  </div>

                  {processingView === "plan-vs-actual" ? (
                    <div>
                      <PlanVsActualTab projectId={projectId} reportMonthKey={reportMonthKey} />
                    </div>
                  ) : null}
                  {processingView === "attendance-processing" ? (
                    <div>
                      <AttendanceProcessingTab projectId={projectId} reportMonthKey={reportMonthKey} />
                    </div>
                  ) : null}
                  {processingView === "name-compare" ? (
                    <div>
                      <AttendanceNameCompareTab projectId={projectId} reportMonthKey={reportMonthKey} />
                    </div>
                  ) : null}
                  {processingView === "bs-processing" ? (
                    <div>
                      <BsProcessingTab
                        projectId={projectId}
                        reportMonthKey={reportMonthKey}
                        monthOptions={reportMonthOptions}
                      />
                    </div>
                  ) : null}
                  {processingView === "oee-processing" ? (
                    <div>
                      <OeeProcessingTab
                        projectId={projectId}
                        reportMonthKey={reportMonthKey}
                        activeLineNumbers={activeLineNumbers}
                      />
                    </div>
                  ) : null}
                  {processingView === "downtime-processing" ? (
                    <div>
                      <DowntimeProcessingTab
                        projectId={projectId}
                        reportMonthKey={reportMonthKey}
                        activeLineNumbers={activeLineNumbers}
                      />
                    </div>
                  ) : null}
                  {processingView === "mpp-tk-processing" ? (
                    <div>
                      <MppTkProcessingTab projectId={projectId} reportMonthKey={reportMonthKey} />
                    </div>
                  ) : null}
                  {processingView === "analysis" ? (
                    <div>
                      <AnalisaProcessingTab
                        projectId={projectId}
                        reportMonthKey={reportMonthKey}
                        activeLineNumbers={activeLineNumbers}
                      />
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
            {mountedReportViews.sic ? (
              <div className={cn(reportView === "sic" ? "" : "hidden")} aria-hidden={reportView !== "sic"}>
                <SicTab projectId={projectId} reportMonthKey={reportMonthKey} />
              </div>
            ) : null}
            {mountedReportViews["daily-report"] ? (
              <div className={cn(reportView === "daily-report" ? "" : "hidden")} aria-hidden={reportView !== "daily-report"}>
                <DailyReportTab projectId={projectId} reportMonthKey={reportMonthKey} />
              </div>
            ) : null}
            {mountedReportViews.weekly ? (
              <div className={cn(reportView === "weekly" ? "" : "hidden")} aria-hidden={reportView !== "weekly"}>
                <WeeklyReportTab projectId={projectId} reportMonthKey={reportMonthKey} />
              </div>
            ) : null}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
