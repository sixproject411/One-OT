"use client"

import { createElement } from "react"
import { ArrowLeftRight, Database, FileText, Package, UploadCloud } from "lucide-react"

import { ProjectDashboardHeader } from "@/components/dashboard"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ItemDatabaseTab } from "@/features/production-flow/ui/components/item-database-tab"
import { PlanVsActualTab } from "@/features/production-flow/ui/components/plan-vs-actual-tab"
import { RencanaProduksiDatabaseTab } from "@/features/production-flow/ui/components/rencana-produksi-database-tab"
import { RencanaProduksiTab } from "@/features/production-flow/ui/components/rencana-produksi-tab"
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

      <Tabs defaultValue="input" className="mt-6 gap-4">
        <TabsList className="w-full justify-start overflow-x-auto sm:w-fit">
          <TabsTrigger value="input" className="gap-1.5">
            <UploadCloud className="hidden h-3.5 w-3.5 sm:block" />
            Input
          </TabsTrigger>
          <TabsTrigger value="laporan" className="gap-1.5">
            <FileText className="hidden h-3.5 w-3.5 sm:block" />
            <span className="sm:hidden">Laporan</span>
            <span className="hidden sm:inline">Laporan Hasil Produksi</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="input">
          <RencanaProduksiTab projectId={projectId} />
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
            </TabsList>
            <TabsContent value="database"><RencanaProduksiDatabaseTab projectId={projectId} /></TabsContent>
            <TabsContent value="item-database"><ItemDatabaseTab projectId={projectId} /></TabsContent>
            <TabsContent value="plan-vs-actual"><PlanVsActualTab projectId={projectId} /></TabsContent>
          </Tabs>
        </TabsContent>
      </Tabs>
    </div>
  )
}
