"use client"

import * as React from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { ArrowDown, ArrowUp } from "lucide-react"
import { useForm } from "react-hook-form"

import { ProductionReportForm } from "./report-form"
import { ReportPreview } from "./report-preview"
import { reportFormSchema, type ReportFormValues } from "./schema"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Form } from "@/components/ui/form"
import { ProjectDashboardHeader } from "@/components/dashboard/shared/project-dashboard-header"
import { type AccentColor, getAccentClasses } from "@/lib/constants/project-config"
import { cn } from "@/lib/utils"
import { getIconComponent } from "@/lib/utils/icon-mapper"

const FORM_SECTION_ID = "production-report-form-section"
const PREVIEW_SECTION_ID = "production-report-preview-section"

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
  const [isPreviewInView, setIsPreviewInView] = React.useState(false)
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

  React.useEffect(() => {
    const previewSection = document.getElementById(PREVIEW_SECTION_ID)
    if (!previewSection) {
      return
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsPreviewInView(entry.isIntersecting)
      },
      { threshold: 0.3 }
    )

    observer.observe(previewSection)
    return () => observer.disconnect()
  }, [])

  const scrollToSection = React.useCallback((sectionId: string) => {
    const target = document.getElementById(sectionId)
    if (!target) {
      return
    }

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    target.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "start" })

    if (target instanceof HTMLElement) {
      target.focus({ preventScroll: true })
    }
  }, [])

  const handleFloatingPreviewButton = React.useCallback(() => {
    scrollToSection(isPreviewInView ? FORM_SECTION_ID : PREVIEW_SECTION_ID)
  }, [isPreviewInView, scrollToSection])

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

        <Form {...form}>
          <div className="space-y-6">
            <Card
              id={FORM_SECTION_ID}
              tabIndex={-1}
              className="h-full scroll-mt-6 border-l-4 border-l-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <CardHeader>
                <CardTitle>Input Data</CardTitle>
                <CardDescription>Fill in the production details below.</CardDescription>
              </CardHeader>
              <CardContent>
                <ProductionReportForm />
              </CardContent>
            </Card>

            <Card
              id={PREVIEW_SECTION_ID}
              tabIndex={-1}
              className="scroll-mt-6 border-dashed bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center justify-between gap-2">
                  <span>Live Preview</span>
                  <Badge variant="secondary">WhatsApp Ready</Badge>
                </CardTitle>
                <CardDescription>This text updates in real-time. Click copy when you are done.</CardDescription>
              </CardHeader>
              <CardContent>
                <ReportPreview />
              </CardContent>
            </Card>
          </div>
        </Form>

        <div className="fixed bottom-[calc(env(safe-area-inset-bottom)+1rem)] right-4 z-50 sm:right-6">
          <Button
            type="button"
            size="sm"
            className="h-10 rounded-full px-4 shadow-lg"
            onClick={handleFloatingPreviewButton}
          >
            {isPreviewInView ? <ArrowUp className="mr-2 h-4 w-4" /> : <ArrowDown className="mr-2 h-4 w-4" />}
            {isPreviewInView ? "Ke Form" : "Preview"}
          </Button>
        </div>
      </div>
    </div>
  )
}
