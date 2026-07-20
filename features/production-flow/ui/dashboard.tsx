"use client"

import { createElement, useEffect, useMemo, useState } from "react"
import { ArrowLeft, ArrowLeftRight, CalendarDays, ClipboardList, Cog, Database, FileText, GitCompareArrows, GitGraph, ListChecks, Package, Timer, UploadCloud, Users } from "lucide-react"

import { ProjectDashboardHeader } from "@/components/dashboard"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { useSharedMonth } from "@/hooks/use-shared-month"
import { useItemUnmatchedCounts } from "@/features/production-flow/ui/hooks/use-item-unmatched-counts"
import { useMasterLines } from "@/features/production-flow/ui/hooks/use-master-lines"
import { subscribeBpRekapBsMonthKeys } from "@/features/production-flow/data/bp-bs/bp-rekap-bs-firestore"
import { subscribeEstimasiBsMonthKeys } from "@/features/production-flow/data/estimasi-bs/estimasi-bs-firestore"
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
import { subscribeDtOvenMonthKeys } from "@/features/production-flow/data/downtime-oven/dt-oven-firestore"
import { subscribeMppTkMonthKeys } from "@/features/production-flow/data/mpp/mpp-tk-firestore"
import { DowntimeProcessingTab } from "@/features/production-flow/ui/components/downtime/downtime-processing-tab"
import { DtOvenProcessingTab } from "@/features/production-flow/ui/components/dt-oven-processing/dt-oven-processing-tab"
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
import { OeeDtComparisonTab } from "@/features/production-flow/ui/components/oee/oee-dt-comparison-tab"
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

type MasterView = "line" | "item" | "mesin"
type FeatureView = "master-data" | "input" | "database" | "item-database" | "data-processing" | "sic" | "daily-report" | "weekly"
type ProcessingView = "plan-vs-actual" | "attendance-processing" | "name-compare" | "bs-processing" | "oee-processing" | "oee-dt-comparison" | "downtime-processing" | "dt-oven-processing" | "mpp-tk-processing" | "analysis"
type ProcessingGroup = "perencanaan" | "produksi" | "kehadiran"

const FEATURE_VIEW_LABELS: Record<FeatureView, string> = {
  "master-data": "Master Data",
  input: "Upload Data",
  database: "Rekap Data",
  "item-database": "Item Database",
  "data-processing": "Pengolahan Data",
  sic: "SIC",
  "daily-report": "Daily Report",
  weekly: "Weekly Report",
}

const PROCESSING_GROUPS: Array<{ key: ProcessingGroup; label: string; values: ProcessingView[] }> = [
  { key: "perencanaan", label: "Perencanaan", values: ["plan-vs-actual", "analysis"] },
  { key: "produksi", label: "Produksi", values: ["bs-processing", "oee-processing", "oee-dt-comparison", "downtime-processing", "dt-oven-processing", "mpp-tk-processing"] },
  { key: "kehadiran", label: "Kehadiran", values: ["attendance-processing", "name-compare"] },
]

export function ProductionFlowDashboard({ projectId, projectName, projectDescription, iconName, accentColor }: ProductionFlowDashboardProps) {
  const accent = getAccentClasses(accentColor)
  const iconElement = createElement(getIconComponent(iconName), { className: cn("h-6 w-6", accent.text) })
  const { hasLines, activeLineNumbers, activeLineLabels, loading: linesLoading } = useMasterLines(projectId)
  const [activeView, setActiveView] = useState<FeatureView | null>(null)
  const [masterView, setMasterView] = useState<MasterView>("line")
  const [processingView, setProcessingView] = useState<ProcessingView>("plan-vs-actual")
  const [processingGroup, setProcessingGroup] = useState<ProcessingGroup>("perencanaan")
  const [reportMonthOptions, setReportMonthOptions] = useState<string[]>([])
  const { month: reportMonthKey, setMonth: setReportMonthKey } = useSharedMonth(projectId)
  const [reportMonthsLoading, setReportMonthsLoading] = useState(true)
  const { notMatched, loading: countsLoading } = useItemUnmatchedCounts(projectId, reportMonthKey)
  const [mountedMasterViews, setMountedMasterViews] = useState({ line: true, item: false, mesin: false })
  const [mountedFeatureViews, setMountedFeatureViews] = useState<Record<FeatureView, boolean>>({
    "master-data": false,
    input: false,
    database: false,
    "item-database": false,
    "data-processing": false,
    sic: false,
    "daily-report": false,
    weekly: false,
  })

  const activeFeatureLabel = activeView ? FEATURE_VIEW_LABELS[activeView] : "Menu"

  const masterItems = useMemo(
    () => [
      { value: "line" as const, label: "LINE", icon: GitGraph },
      { value: "item" as const, label: "Item", icon: Package },
      { value: "mesin" as const, label: "Mesin", icon: Cog },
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
      { value: "oee-dt-comparison" as const, label: "DT vs OEE", fullLabel: "Perbandingan DT", icon: GitCompareArrows },
      { value: "downtime-processing" as const, label: "Downtime", fullLabel: "Pengolahan Downtime", icon: Database },
      { value: "dt-oven-processing" as const, label: "DT Oven", fullLabel: "Pengolahan Downtime Oven", icon: Timer },
      { value: "mpp-tk-processing" as const, label: "MPP TK", fullLabel: "Pengolahan MPP TK", icon: Database },
      { value: "analysis" as const, label: "Analisa", fullLabel: "Analisa", icon: ListChecks },
    ],
    [],
  )

  const featureItems = useMemo(
    () => [
      {
        value: "master-data" as const,
        label: "Master Data",
        description: "Kelola LINE, item, dan mesin produksi sebagai fondasi data pabrik.",
        icon: ListChecks,
        requiresLines: false,
        meta: "3 master",
      },
      {
        value: "input" as const,
        label: "Upload Data",
        description: "Upload dan proses file Excel bulanan untuk RP, LHP, OEE, attendance, MPP, dan data lain.",
        icon: UploadCloud,
        requiresLines: true,
        meta: "Bundle & single upload",
      },
      {
        value: "database" as const,
        label: "Rekap Data",
        description: "Lihat, ekspor, dan hapus snapshot data bulanan yang sudah tersimpan.",
        icon: Database,
        requiresLines: true,
        meta: "Data bulanan",
      },
      {
        value: "item-database" as const,
        label: "Item Database",
        description: "Kelola mapping item RP Awal, RP Update, LHP, cluster, dan relasi item produksi.",
        icon: Package,
        requiresLines: true,
        meta: "Mapping item",
      },
      {
        value: "data-processing" as const,
        label: "Pengolahan Data",
        description: "Analisis Plan vs Actual, attendance, BS, OEE, downtime, MPP TK, dan ringkasan analisa.",
        icon: ClipboardList,
        requiresLines: true,
        meta: "3 kategori",
      },
      {
        value: "sic" as const,
        label: "SIC",
        description: "Pantau dan susun Shopfloor Interval Control untuk periode produksi terpilih.",
        icon: Timer,
        requiresLines: true,
        meta: "Control board",
      },
      {
        value: "daily-report" as const,
        label: "Daily Report",
        description: "Bangun laporan harian produksi dari data bulanan yang sudah diproses.",
        icon: FileText,
        requiresLines: true,
        meta: "Laporan harian",
      },
      {
        value: "weekly" as const,
        label: "Weekly Report",
        description: "Susun laporan mingguan dan rekap performa produksi per periode.",
        icon: CalendarDays,
        requiresLines: true,
        meta: "Laporan mingguan",
      },
    ],
    [],
  )

  const handleMasterViewChange = (value: MasterView) => {
    setMasterView(value)
    setMountedMasterViews((prev) => ({ ...prev, [value]: true }))
  }

  const handleFeatureViewChange = (value: FeatureView) => {
    setActiveView(value)
    setMountedFeatureViews((prev) => ({ ...prev, [value]: true }))
  }

  const activeProcessingGroup = PROCESSING_GROUPS.find((group) => group.key === processingGroup) ?? PROCESSING_GROUPS[0]
  const groupProcessingItems = activeProcessingGroup.values.map((value) => processingItems.find((item) => item.value === value)).filter((item): item is (typeof processingItems)[number] => Boolean(item))

  const handleProcessingGroupChange = (value: ProcessingGroup) => {
    setProcessingGroup(value)
    const group = PROCESSING_GROUPS.find((g) => g.key === value)
    if (group && group.values.length > 0 && !group.values.includes(processingView)) {
      setProcessingView(group.values[0])
    }
  }

  const handleProcessingViewChange = (value: ProcessingView) => {
    setProcessingView(value)
    const containingGroup = PROCESSING_GROUPS.find((group) => group.values.includes(value))
    if (containingGroup && containingGroup.key !== processingGroup) {
      setProcessingGroup(containingGroup.key)
    }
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
      estimasiBs: [] as string[],
      oee: [] as string[],
        oeeReport: [] as string[],
      downtime: [] as string[],
      downtimeOven: [] as string[],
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
          ...sourceMonths.estimasiBs,
          ...sourceMonths.oee,
           ...sourceMonths.oeeReport,
           ...sourceMonths.downtime,
          ...sourceMonths.downtimeOven,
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
    const unsubEstimasiBs = subscribeEstimasiBsMonthKeys(projectId, (months) => {
      sourceMonths.estimasiBs = months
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
    const unsubDowntimeOven = subscribeDtOvenMonthKeys(projectId, (months) => {
      sourceMonths.downtimeOven = months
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
      unsubEstimasiBs()
      unsubOee()
      unsubOeeReport()
      unsubDowntime()
      unsubDowntimeOven()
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

      <div className="mt-6 space-y-5">
        <div className="flex flex-col gap-3 rounded-xl border bg-card/80 p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              {activeView ? (
                <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setActiveView(null)}>
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Menu
                </Button>
              ) : null}
              <p className="text-sm font-semibold">{activeView ? activeFeatureLabel : "Production Flow Menu"}</p>
            </div>
            <p className="text-xs text-muted-foreground">
              {activeView ? "Gunakan menu untuk kembali ke daftar modul." : "Pilih modul kerja utama. Fitur yang membutuhkan LINE aktif akan terkunci sampai Master Data LINE tersedia."}
            </p>
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <Select
              value={reportMonthKey || undefined}
              onValueChange={setReportMonthKey}
              disabled={reportMonthOptions.length === 0 || reportMonthsLoading}
            >
              <SelectTrigger className="w-full sm:w-[190px]">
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
        </div>

        {!activeView ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {featureItems.map((item) => {
              const Icon = item.icon
              const disabled = item.requiresLines && !hasLines && !linesLoading
              const showItemBadge = item.value === "item-database" && !countsLoading && notMatched > 0
              const card = (
                <Card
                  key={item.value}
                  className={cn(
                    "group h-full border-border/60 bg-card/80 transition focus-within:ring-2 focus-within:ring-primary/40",
                    disabled ? "opacity-60" : "hover:-translate-y-1 hover:border-primary/40 hover:shadow-lg",
                  )}
                >
                  <button
                    type="button"
                    className="flex h-full w-full flex-col gap-4 p-4 text-left sm:p-5"
                    onClick={() => {
                      if (!disabled) handleFeatureViewChange(item.value)
                    }}
                    disabled={disabled}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary transition group-hover:bg-primary group-hover:text-primary-foreground">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <Badge variant="outline" className="text-[10px]">
                          {item.meta}
                        </Badge>
                        {showItemBadge ? (
                          <Badge variant="destructive" className="text-[10px]">
                            {notMatched} belum match
                          </Badge>
                        ) : null}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <h2 className="text-base font-semibold tracking-tight sm:text-lg">{item.label}</h2>
                      <p className="line-clamp-3 text-sm text-muted-foreground">{item.description}</p>
                    </div>
                    <div className="mt-auto flex items-center justify-between gap-3 pt-2 text-xs text-muted-foreground">
                      <span>{disabled ? "Tambahkan LINE terlebih dahulu" : "Buka modul"}</span>
                      <span className="transition group-hover:translate-x-0.5">→</span>
                    </div>
                  </button>
                </Card>
              )

              if (!disabled) return card

              return (
                <TooltipProvider key={item.value}>
                  <Tooltip>
                    <TooltipTrigger asChild>{card}</TooltipTrigger>
                    <TooltipContent>
                      <p>Tambahkan LINE di Master Data terlebih dahulu</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )
            })}
          </div>
        ) : null}

        {activeView && activeView !== "master-data" && activeView !== "input" && !reportMonthKey ? (
          <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
            Belum ada data bulanan. Simpan data dari Upload Data terlebih dahulu.
          </div>
        ) : null}

        {mountedFeatureViews["master-data"] ? (
          <div className={cn(activeView === "master-data" ? "" : "hidden")} aria-hidden={activeView !== "master-data"}>
            <div className="space-y-4">
              <div className="flex flex-col gap-2 rounded-lg border bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm font-medium">Master Data View</p>
                <div className="sm:hidden">
                  <Select value={masterView} onValueChange={(value) => handleMasterViewChange(value as MasterView)}>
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
          </div>
        ) : null}

        {mountedFeatureViews.input ? (
          <div className={cn(activeView === "input" ? "" : "hidden")} aria-hidden={activeView !== "input"}>
            <RencanaProduksiTab
              projectId={projectId}
              activeLineNumbers={activeLineNumbers}
              activeLineLabels={activeLineLabels}
              reportMonth={reportMonthKey}
              setReportMonth={setReportMonthKey}
            />
          </div>
        ) : null}

        {mountedFeatureViews.database ? (
          <div className={cn(activeView === "database" ? "" : "hidden")} aria-hidden={activeView !== "database"}>
            <RencanaProduksiDatabaseTab projectId={projectId} reportMonthKey={reportMonthKey} />
          </div>
        ) : null}
        {mountedFeatureViews["item-database"] ? (
          <div className={cn(activeView === "item-database" ? "" : "hidden")} aria-hidden={activeView !== "item-database"}>
            <ItemDatabaseTab projectId={projectId} reportMonthKey={reportMonthKey} />
          </div>
        ) : null}
        {mountedFeatureViews["data-processing"] ? (
          <div className={cn(activeView === "data-processing" ? "" : "hidden")} aria-hidden={activeView !== "data-processing"}>
            <div className="space-y-4">
              <Card>
                <CardContent className="flex flex-col gap-3 p-3 sm:p-4">
                  <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
                    <div className="space-y-1">
                      <p className="text-sm font-medium">Pengolahan Data</p>
                      <p className="text-xs text-muted-foreground">
                        Pilih kategori pengolahan, lalu pilih tool yang ingin digunakan.
                      </p>
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <div className="sm:hidden">
                        <Select value={processingGroup} onValueChange={(value) => handleProcessingGroupChange(value as ProcessingGroup)}>
                          <SelectTrigger className="w-full text-xs">
                            <SelectValue placeholder="Pilih kategori" />
                          </SelectTrigger>
                          <SelectContent>
                            {PROCESSING_GROUPS.map((group) => (
                              <SelectItem key={group.key} value={group.key}>
                                {group.label} ({group.values.length})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="hidden sm:block">
                        <Tabs value={processingGroup} onValueChange={(value) => handleProcessingGroupChange(value as ProcessingGroup)} className="w-full">
                          <TabsList className="flex h-auto w-full justify-start gap-2 overflow-x-auto rounded-lg bg-muted/60 p-1">
                            {PROCESSING_GROUPS.map((group) => (
                              <TabsTrigger key={group.key} value={group.key} className="h-9 whitespace-nowrap rounded-md px-3 text-xs md:text-sm">
                                {group.label}
                                <Badge variant="outline" className="ml-1.5 text-[10px]">
                                  {group.values.length}
                                </Badge>
                              </TabsTrigger>
                            ))}
                          </TabsList>
                        </Tabs>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex flex-col gap-3 p-3 sm:p-4">
                  <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
                    <div className="space-y-1">
                      <p className="text-sm font-medium">{activeProcessingGroup.label}</p>
                      <p className="text-xs text-muted-foreground">{groupProcessingItems.length} tool tersedia di kategori ini.</p>
                    </div>
                    <div className="sm:hidden">
                      <Select value={processingView} onValueChange={(value) => handleProcessingViewChange(value as ProcessingView)}>
                        <SelectTrigger className="w-full text-xs">
                          <SelectValue placeholder="Pilih tool" />
                        </SelectTrigger>
                        <SelectContent>
                          {groupProcessingItems.map((item) => (
                            <SelectItem key={item.value} value={item.value}>
                              {item.fullLabel}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="hidden sm:block">
                    <Tabs value={processingView} onValueChange={(value) => handleProcessingViewChange(value as ProcessingView)} className="w-full">
                      <TabsList className="flex h-auto w-full justify-start gap-2 overflow-x-auto rounded-lg bg-muted/60 p-1">
                        {groupProcessingItems.map((item) => {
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
                </CardContent>
              </Card>

              {processingView === "plan-vs-actual" ? <PlanVsActualTab projectId={projectId} reportMonthKey={reportMonthKey} /> : null}
              {processingView === "attendance-processing" ? <AttendanceProcessingTab projectId={projectId} reportMonthKey={reportMonthKey} /> : null}
              {processingView === "name-compare" ? <AttendanceNameCompareTab projectId={projectId} reportMonthKey={reportMonthKey} /> : null}
              {processingView === "bs-processing" ? (
                <BsProcessingTab projectId={projectId} reportMonthKey={reportMonthKey} monthOptions={reportMonthOptions} />
              ) : null}
              {processingView === "oee-processing" ? (
                <OeeProcessingTab projectId={projectId} reportMonthKey={reportMonthKey} activeLineNumbers={activeLineNumbers} />
              ) : null}
              {processingView === "oee-dt-comparison" ? (
                <OeeDtComparisonTab projectId={projectId} reportMonthKey={reportMonthKey} activeLineNumbers={activeLineNumbers} />
              ) : null}
              {processingView === "downtime-processing" ? (
                <DowntimeProcessingTab projectId={projectId} reportMonthKey={reportMonthKey} activeLineNumbers={activeLineNumbers} />
              ) : null}
              {processingView === "dt-oven-processing" ? (
                <DtOvenProcessingTab projectId={projectId} reportMonthKey={reportMonthKey} />
              ) : null}
              {processingView === "mpp-tk-processing" ? <MppTkProcessingTab projectId={projectId} reportMonthKey={reportMonthKey} /> : null}
              {processingView === "analysis" ? (
                <AnalisaProcessingTab projectId={projectId} reportMonthKey={reportMonthKey} activeLineNumbers={activeLineNumbers} />
              ) : null}
            </div>
          </div>
        ) : null}
        {mountedFeatureViews.sic ? (
          <div className={cn(activeView === "sic" ? "" : "hidden")} aria-hidden={activeView !== "sic"}>
            <SicTab projectId={projectId} reportMonthKey={reportMonthKey} />
          </div>
        ) : null}
        {mountedFeatureViews["daily-report"] ? (
          <div className={cn(activeView === "daily-report" ? "" : "hidden")} aria-hidden={activeView !== "daily-report"}>
            <DailyReportTab projectId={projectId} reportMonthKey={reportMonthKey} />
          </div>
        ) : null}
        {mountedFeatureViews.weekly ? (
          <div className={cn(activeView === "weekly" ? "" : "hidden")} aria-hidden={activeView !== "weekly"}>
            <WeeklyReportTab projectId={projectId} reportMonthKey={reportMonthKey} />
          </div>
        ) : null}
      </div>
    </div>
  )
}
