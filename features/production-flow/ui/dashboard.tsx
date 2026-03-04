"use client"

import { createElement, useMemo, useState } from "react"
import { ArrowLeftRight, ClipboardList, Cog, Database, FileText, GitGraph, ListChecks, Package, Timer, UploadCloud } from "lucide-react"

import { ProjectDashboardHeader } from "@/components/dashboard"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { useMasterLines } from "@/features/production-flow/hooks/use-master-lines"
import { ItemDatabaseTab } from "@/features/production-flow/ui/components/item-database-tab"
import { MasterItemTab } from "@/features/production-flow/ui/components/master-item-tab"
import { MasterLineTab } from "@/features/production-flow/ui/components/master-line-tab"
import { MasterMesinTab } from "@/features/production-flow/ui/components/master-mesin-tab"
import { PlanVsActualTab } from "@/features/production-flow/ui/components/plan-vs-actual-tab"
import { BsProcessingTab } from "@/features/production-flow/ui/components/bs-processing-tab"
import { RencanaProduksiDatabaseTab } from "@/features/production-flow/ui/components/rencana-produksi-database-tab"
import { RencanaProduksiTab } from "@/features/production-flow/ui/components/rencana-produksi-tab"
import { SicTab } from "@/features/production-flow/ui/components/sic-tab"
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
  const [reportView, setReportView] = useState<"database" | "item-database" | "plan-vs-actual" | "bs-processing" | "sic" | "daily-report">("database")
  const [mountedMasterViews, setMountedMasterViews] = useState({ line: true, item: false, mesin: false })
  const [mountedReportViews, setMountedReportViews] = useState({
    database: true,
    "item-database": false,
    "plan-vs-actual": false,
    "bs-processing": false,
    sic: false,
    "daily-report": false,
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
      { value: "item-database" as const, label: "Item", icon: Package },
      { value: "plan-vs-actual" as const, label: "Plan vs Actual", icon: ArrowLeftRight },
      { value: "bs-processing" as const, label: "Pengolahan BS", icon: ClipboardList },
      { value: "sic" as const, label: "SIC", icon: Timer },
      { value: "daily-report" as const, label: "Daily Report", icon: ClipboardList },
    ],
    [],
  )

  const handleMasterViewChange = (value: "line" | "item" | "mesin") => {
    setMasterView(value)
    setMountedMasterViews((prev) => ({ ...prev, [value]: true }))
  }

  const handleReportViewChange = (value: "database" | "item-database" | "plan-vs-actual" | "bs-processing" | "sic" | "daily-report") => {
    setReportView(value)
    setMountedReportViews((prev) => ({ ...prev, [value]: true }))
  }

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
          />
        </TabsContent>

        <TabsContent value="laporan">
          <div className="space-y-4">
            <div className="flex flex-col gap-2 rounded-lg border bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm font-medium">Laporan View</p>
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
              <div className="hidden flex-wrap gap-2 sm:flex">
                {reportItems.map((item) => {
                  const Icon = item.icon
                  const active = reportView === item.value
                  return (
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
                    </Button>
                  )
                })}
              </div>
            </div>

            {mountedReportViews.database ? (
              <div className={cn(reportView === "database" ? "" : "hidden")} aria-hidden={reportView !== "database"}>
                <RencanaProduksiDatabaseTab projectId={projectId} />
              </div>
            ) : null}
            {mountedReportViews["item-database"] ? (
              <div className={cn(reportView === "item-database" ? "" : "hidden")} aria-hidden={reportView !== "item-database"}>
                <ItemDatabaseTab projectId={projectId} />
              </div>
            ) : null}
            {mountedReportViews["plan-vs-actual"] ? (
              <div className={cn(reportView === "plan-vs-actual" ? "" : "hidden")} aria-hidden={reportView !== "plan-vs-actual"}>
                <PlanVsActualTab projectId={projectId} />
              </div>
            ) : null}
            {mountedReportViews["bs-processing"] ? (
              <div className={cn(reportView === "bs-processing" ? "" : "hidden")} aria-hidden={reportView !== "bs-processing"}>
                <BsProcessingTab projectId={projectId} />
              </div>
            ) : null}
            {mountedReportViews.sic ? (
              <div className={cn(reportView === "sic" ? "" : "hidden")} aria-hidden={reportView !== "sic"}>
                <SicTab projectId={projectId} />
              </div>
            ) : null}
            {mountedReportViews["daily-report"] ? (
              <div className={cn(reportView === "daily-report" ? "" : "hidden")} aria-hidden={reportView !== "daily-report"}>
                <DailyReportTab projectId={projectId} />
              </div>
            ) : null}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
