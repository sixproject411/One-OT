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
    <Card className="gap-4 py-4 sm:gap-6 sm:py-6">
      <CardHeader className="gap-1.5 px-4 sm:px-6">
        <CardTitle className="text-base sm:text-lg">{title}</CardTitle>
        <CardDescription className="text-xs leading-relaxed sm:text-sm">
          {description}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2 px-4 sm:space-y-3 sm:px-6">
        <div className="flex flex-wrap gap-2">
          {checklist.map((item) => (
            <Badge key={item} variant="secondary" className="text-[11px] sm:text-xs">
              {item}
            </Badge>
          ))}
        </div>
        <div className="rounded-lg border border-dashed bg-muted/20 p-3 text-xs leading-relaxed text-muted-foreground sm:p-4 sm:text-sm">
          Fondasi sudah siap. Berikutnya tinggal bangun CRUD master data dan alur
          absensi exception-based.
        </div>
      </CardContent>
    </Card>
  )
}

export function QuickAttendanceDashboard({
  projectId: _projectId,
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
      <div className="flex flex-col gap-4 sm:gap-6">
        <ProjectDashboardHeader
          projectName={projectName}
          projectDescription={projectDescription}
          iconElement={iconElement}
          iconContainerClassName={cn(accent.bg, accent.border)}
          eyebrow="Quick Attendance"
        />

        <Tabs defaultValue="master-data" className="space-y-4">
          <TabsList className="h-auto w-full justify-start gap-1 overflow-x-auto bg-muted/50 p-1 sm:w-fit">
            <TabsTrigger
              value="master-data"
              className="min-h-11 shrink-0 gap-2 whitespace-nowrap px-3 py-2 text-xs sm:text-sm"
            >
              <Database className="hidden h-4 w-4 sm:block" />
              Master Data
            </TabsTrigger>
            <TabsTrigger
              value="input-absensi"
              className="min-h-11 shrink-0 gap-2 whitespace-nowrap px-3 py-2 text-xs sm:text-sm"
            >
              <ClipboardList className="hidden h-4 w-4 sm:block" />
              Input Absensi
            </TabsTrigger>
            <TabsTrigger
              value="rekap"
              className="min-h-11 shrink-0 gap-2 whitespace-nowrap px-3 py-2 text-xs sm:text-sm"
            >
              <FileSpreadsheet className="hidden h-4 w-4 sm:block" />
              Rekap
            </TabsTrigger>
          </TabsList>

          <TabsContent value="master-data">
            <PlaceholderPanel
              title="Master Data Foundation"
              description="Master data inti berdiri sendiri: line, TK, regu, shift, status absensi, kategori kegiatan, dan assignment."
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
              description="Alur mobile-first: data TK otomatis muncul, supervisor cukup ubah exception lalu cek summary realtime."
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
              description="Rekap harian dan export Excel akan mengikuti hasil input exception-based yang sama."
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
