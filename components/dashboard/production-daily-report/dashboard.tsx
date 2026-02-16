"use client"

import * as React from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"

import { ProductionReportForm } from "./report-form"
import { ReportPreview } from "./report-preview"
import { reportFormSchema, type ReportFormValues } from "./schema"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Form } from "@/components/ui/form"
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
  const form = useForm<ReportFormValues>({
    resolver: zodResolver(reportFormSchema),
    defaultValues: DEFAULT_REPORT,
    mode: "onChange",
  })
  const accent = getAccentClasses(accentColor)
  const iconElement = React.useMemo(
    () => React.createElement(getIconComponent(iconName), { className: cn("h-6 w-6", accent.text) }),
    [accent.text, iconName]
  )

  return (
    <div className="px-4 pb-10 pt-6 sm:px-6 lg:px-10">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
        <ProjectDashboardHeader
          projectName={projectName}
          projectDescription={projectDescription}
          iconElement={iconElement}
          iconContainerClassName={accent.bg}
          eyebrow="Production Reporting"
          rightContent={
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
              <Badge variant="outline" className={cn("h-8", accent.border, accent.text)}>
                Active
              </Badge>
            </div>
          }
        />

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.92fr)]">
          <Form {...form}>
            <div className="space-y-6">
              <Card className="h-full border-l-4 border-l-primary/50">
                <CardHeader>
                  <CardTitle>Input Data</CardTitle>
                  <CardDescription>Fill in the production details below.</CardDescription>
                </CardHeader>
                <CardContent>
                  <ProductionReportForm />
                </CardContent>
              </Card>
            </div>

            <div className="space-y-6 lg:min-h-0">
              <Card className="border-dashed bg-muted/30 lg:sticky lg:top-6 lg:max-h-[calc(100svh-7rem)]">
                <CardHeader>
                  <CardTitle className="flex flex-wrap items-center justify-between gap-2">
                    <span>Live Preview</span>
                    <Badge variant="secondary">WhatsApp Ready</Badge>
                  </CardTitle>
                  <CardDescription>This text updates in real-time. Click copy when you are done.</CardDescription>
                </CardHeader>
                <CardContent className="lg:min-h-0 lg:overflow-hidden">
                  <ReportPreview />
                </CardContent>
              </Card>
            </div>
          </Form>
        </div>
      </div>
    </div>
  )
}
