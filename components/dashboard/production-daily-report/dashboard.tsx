"use client"

import * as React from "react"
import { ProductionReportForm } from "./report-form"
import { ReportPreview } from "./report-preview"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { ProjectDashboardHeader } from "@/components/dashboard/shared/project-dashboard-header"
import { type AccentColor, getAccentClasses } from "@/lib/constants/project-config"
import { cn } from "@/lib/utils"
import { getIconComponent } from "@/lib/utils/icon-mapper"

export interface DailyReportData {
  line: string
  shift: string
  date: Date
  productName: string
  targetPlan: number
  actualOutput: number
  wasteBB: string
  wasteAllu: string
  wasteKarton: string
  issues: { id: string; text: string }[]
}

const DEFAULT_REPORT: DailyReportData = {
  line: "19",
  shift: "1",
  date: new Date(),
  productName: "WF VA Jar 240 g (6 Jar x 5 pcs) 2026 PND 8496/9961",
  targetPlan: 8496,
  actualOutput: 9961,
  wasteBB: "0",
  wasteAllu: "0",
  wasteKarton: "0",
  issues: [
    { id: "1", text: "Speed oven 56 s/m, Oven stop 25 menit karena cuci depositor, loss output 147 ctn" },
    { id: "2", text: "Sheet ada yang pecah bagian locking" },
  ],
}

interface ProductionDailyReportDashboardProps {
  projectName: string
  projectDescription: string
  iconName: string
  accentColor: AccentColor
}

export function ProductionDailyReportDashboard({
  projectName,
  projectDescription,
  iconName,
  accentColor,
}: ProductionDailyReportDashboardProps) {
  const [reportData, setReportData] = React.useState<DailyReportData>(DEFAULT_REPORT)
  const accent = getAccentClasses(accentColor)
  const iconElement = React.useMemo(
    () => React.createElement(getIconComponent(iconName), { className: cn("h-6 w-6", accent.text) }),
    [accent.text, iconName]
  )

  return (
    <div className="px-4 pb-10 pt-6 sm:px-6 lg:px-10">
      <div className="flex flex-col gap-6">
        <ProjectDashboardHeader
          projectName={projectName}
          projectDescription={projectDescription}
          iconElement={iconElement}
          iconContainerClassName={accent.bg}
          eyebrow="Production Reporting"
          rightContent={
            <Badge variant="outline" className={cn("h-8", accent.border, accent.text)}>
              Active
            </Badge>
          }
        />

        <div className="grid gap-6 lg:grid-cols-2">
        {/* Left Column: Input Form */}
        <div className="space-y-6">
          <Card className="border-l-4 border-l-primary/50">
            <CardHeader>
              <CardTitle>Input Data</CardTitle>
              <CardDescription>Fill in the production details below.</CardDescription>
            </CardHeader>
            <CardContent>
              <ProductionReportForm 
                data={reportData} 
                onChange={setReportData} 
              />
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Live Preview */}
        <div className="space-y-6">
          <Card className="bg-muted/30 border-dashed lg:sticky lg:top-8">
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span>Live Preview</span>
                <Badge variant="secondary">WhatsApp Ready</Badge>
              </CardTitle>
              <CardDescription>
                This text updates in real-time. Click copy when you are done.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ReportPreview data={reportData} />
            </CardContent>
          </Card>
        </div>
        </div>
      </div>
    </div>
  )
}
