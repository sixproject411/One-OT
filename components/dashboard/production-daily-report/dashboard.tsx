"use client"

import * as React from "react"
import { ClipboardList } from "lucide-react"
import { ProductionReportForm } from "./report-form"
import { ReportPreview } from "./report-preview"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"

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
  accentColor: string
}

export function ProductionDailyReportDashboard({
  projectName,
  projectDescription,
  accentColor,
}: ProductionDailyReportDashboardProps) {
  const [reportData, setReportData] = React.useState<DailyReportData>(DEFAULT_REPORT)

  return (
    <div className="flex flex-col gap-6 p-4 md:p-8 max-w-[1600px] mx-auto w-full">
      {/* Header */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-lg bg-${accentColor}-500/10`}>
            <ClipboardList className={`w-6 h-6 text-${accentColor}-500`} />
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">{projectName}</h1>
          <Badge variant="outline" className={`ml-2 border-${accentColor}-500/20 text-${accentColor}-500`}>
            Active
          </Badge>
        </div>
        <p className="text-muted-foreground max-w-2xl">
          {projectDescription}
        </p>
      </div>

      {/* Main Content Grid */}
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
                This text updates in real-time. Click copy when you're done.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ReportPreview data={reportData} />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
