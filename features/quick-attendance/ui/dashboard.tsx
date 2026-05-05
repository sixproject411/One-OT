"use client"

import { createElement } from "react"
import { ClipboardList, Database, FileSpreadsheet } from "lucide-react"

import { ProjectDashboardHeader } from "@/components/dashboard/shared/project-dashboard-header"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { getAccentClasses, type AccentColor } from "@/lib/constants/project-config"
import { getIconComponent } from "@/lib/utils/icon-mapper"
import { cn } from "@/lib/utils"

interface QuickAttendanceDashboardProps {
  projectId: string
  projectName: string
  projectDescription: string
  iconName: string
  accentColor: AccentColor
}

interface PlaceholderPanelProps {
  title: string
  description: string
  checklist: string[]
}

function PlaceholderPanel({ title, description, checklist }: PlaceholderPanelProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {checklist.map((item) => (
            <Badge key={item} variant="secondary">
              {item}
            </Badge>
          ))}
        </div>
        <div className="rounded-lg border border-dashed bg-muted/20 p-4 text-sm text-muted-foreground">
          Fondasi feature sudah terpasang. Tahap berikutnya adalah membangun CRUD
          master data dan workflow absensi exception-based.
        </div>
      </CardContent>
    </Card>
  )
}

export function QuickAttendanceDashboard({
  projectId,
  projectName,
  projectDescription,
  iconName,
  accentColor,
}: QuickAttendanceDashboardProps) {
  const accent = getAccentClasses(accentColor)
  const iconElement = createElement(getIconComponent(iconName), {
    className: cn("h-6 w-6", accent.text),
  })

  return (
    <div className="px-4 pb-10 pt-6 sm:px-6 lg:px-10">
      <div className="flex flex-col gap-6">
        <ProjectDashboardHeader
          projectName={projectName}
          projectDescription={projectDescription}
          iconElement={iconElement}
          iconContainerClassName={cn(accent.bg, accent.border)}
          eyebrow="Quick Attendance"
          rightContent={
            <Badge variant="outline" className="text-xs">
              Project ID: {projectId}
            </Badge>
          }
        />

        <Card className="border-emerald-200 bg-emerald-50/50 dark:border-emerald-900 dark:bg-emerald-950/20">
          <CardHeader>
            <CardTitle className="text-base">Foundation Ready</CardTitle>
            <CardDescription>
              Seed master data, Firestore collections, dan dashboard shell untuk Quick
              Attendance sudah siap dipakai sebagai fondasi implementasi berikutnya.
            </CardDescription>
          </CardHeader>
        </Card>

        <Tabs defaultValue="master-data" className="space-y-4">
          <TabsList className="h-auto w-full justify-start gap-1 overflow-x-auto bg-muted/50 p-1 sm:w-fit">
            <TabsTrigger
              value="master-data"
              className="shrink-0 gap-2 whitespace-nowrap text-xs sm:text-sm"
            >
              <Database className="h-4 w-4" />
              Master Data
            </TabsTrigger>
            <TabsTrigger
              value="input-absensi"
              className="shrink-0 gap-2 whitespace-nowrap text-xs sm:text-sm"
            >
              <ClipboardList className="h-4 w-4" />
              Input Absensi
            </TabsTrigger>
            <TabsTrigger
              value="rekap"
              className="shrink-0 gap-2 whitespace-nowrap text-xs sm:text-sm"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Rekap
            </TabsTrigger>
          </TabsList>

          <TabsContent value="master-data">
            <PlaceholderPanel
              title="Master Data Foundation"
              description="Collection mandiri untuk line, TK, regu, shift, status absensi, kategori kegiatan, dan assignment sudah dirancang terpisah dari production-flow."
              checklist={[
                "Production Lines",
                "Employees",
                "Teams",
                "Shifts",
                "Attendance Statuses",
                "Allocation Types",
                "Employee Assignments",
              ]}
            />
          </TabsContent>

          <TabsContent value="input-absensi">
            <PlaceholderPanel
              title="Input Absensi Cepat"
              description="Workflow exception-based akan dibangun di tahap berikutnya: generate data TK otomatis, edit exception saja, lalu hitung summary secara realtime."
              checklist={[
                "Generate Data TK",
                "Default Hadir + In Line",
                "Bulk Update",
                "Save Draft",
                "Submit Laporan",
              ]}
            />
          </TabsContent>

          <TabsContent value="rekap">
            <PlaceholderPanel
              title="Rekap & Export"
              description="Dashboard rekap harian dan export Excel 3 sheet akan mengikuti hasil input absensi exception-based."
              checklist={[
                "Absensi Detail",
                "Rekap MPP",
                "HK / HL / HT Summary",
                "Alokasi Lain-lain",
                "Export Excel",
              ]}
            />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
