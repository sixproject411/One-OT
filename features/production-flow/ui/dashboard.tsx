"use client"

import { createElement } from "react"
import { ArrowLeftRight, ClipboardList, Cog, Database, FileText, GitGraph, ListChecks, Package, Timer, UploadCloud } from "lucide-react"

import { ProjectDashboardHeader } from "@/components/dashboard"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { useMasterLines } from "@/features/production-flow/hooks/use-master-lines"
import { ItemDatabaseTab } from "@/features/production-flow/ui/components/item-database-tab"
import { MasterItemTab } from "@/features/production-flow/ui/components/master-item-tab"
import { MasterLineTab } from "@/features/production-flow/ui/components/master-line-tab"
import { MasterMesinTab } from "@/features/production-flow/ui/components/master-mesin-tab"
import { PlanVsActualTab } from "@/features/production-flow/ui/components/plan-vs-actual-tab"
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
          <Tabs defaultValue="line" className="gap-4">
            <TabsList className="w-full justify-start overflow-x-auto sm:w-fit">
              <TabsTrigger value="line" className="gap-1.5">
                <GitGraph className="hidden h-3.5 w-3.5 sm:block" />
                LINE
              </TabsTrigger>
              <TabsTrigger value="item" className="gap-1.5">
                <Package className="hidden h-3.5 w-3.5 sm:block" />
                Item
              </TabsTrigger>
              <TabsTrigger value="mesin" className="gap-1.5">
                <Cog className="hidden h-3.5 w-3.5 sm:block" />
                Mesin
              </TabsTrigger>
            </TabsList>
            <TabsContent value="line"><MasterLineTab projectId={projectId} /></TabsContent>
            <TabsContent value="item"><MasterItemTab projectId={projectId} /></TabsContent>
            <TabsContent value="mesin"><MasterMesinTab projectId={projectId} /></TabsContent>
          </Tabs>
        </TabsContent>

        <TabsContent value="input">
          <RencanaProduksiTab
            projectId={projectId}
            activeLineNumbers={activeLineNumbers}
            activeLineLabels={activeLineLabels}
          />
        </TabsContent>

        <TabsContent value="laporan">
          <Tabs defaultValue="database" className="gap-4">
            <TabsList className="w-full justify-start overflow-x-auto sm:w-fit">
              <TabsTrigger value="database" className="gap-1.5">
                <Database className="hidden h-3.5 w-3.5 sm:block" />
                Rekap Data
              </TabsTrigger>
              <TabsTrigger value="item-database" className="gap-1.5">
                <Package className="hidden h-3.5 w-3.5 sm:block" />
                Item
              </TabsTrigger>
              <TabsTrigger value="plan-vs-actual" className="gap-1.5">
                <ArrowLeftRight className="hidden h-3.5 w-3.5 sm:block" />
                Plan vs Actual
              </TabsTrigger>
              <TabsTrigger value="sic" className="gap-1.5">
                <Timer className="hidden h-3.5 w-3.5 sm:block" />
                SIC
              </TabsTrigger>
              <TabsTrigger value="daily-report" className="gap-1.5">
                <ClipboardList className="hidden h-3.5 w-3.5 sm:block" />
                Daily Report
              </TabsTrigger>
            </TabsList>
            <TabsContent value="database"><RencanaProduksiDatabaseTab projectId={projectId} /></TabsContent>
            <TabsContent value="item-database"><ItemDatabaseTab projectId={projectId} /></TabsContent>
            <TabsContent value="plan-vs-actual"><PlanVsActualTab projectId={projectId} /></TabsContent>
            <TabsContent value="sic"><SicTab projectId={projectId} /></TabsContent>
            <TabsContent value="daily-report"><DailyReportTab projectId={projectId} /></TabsContent>
          </Tabs>
        </TabsContent>
      </Tabs>
    </div>
  )
}
