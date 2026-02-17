"use client"

import * as React from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { ArrowDown, ArrowUp } from "lucide-react"
import { useForm } from "react-hook-form"

import { ProductionReportForm } from "./report-form"
import { ReportPreview } from "./report-preview"
import {
  createDefaultReportValues,
  reportFormSchema,
  type ReportFormValues,
} from "./schema"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Form } from "@/components/ui/form"
import { ProjectDashboardHeader } from "@/components/dashboard/shared/project-dashboard-header"
import { useAuth } from "@/lib/firebase/auth-context"
import {
  saveProductionDailyReportDraftLatest,
  subscribeProductionDailyReportDraftLatest,
} from "@/lib/firebase/production-daily-report-draft"
import { type AccentColor, getAccentClasses } from "@/lib/constants/project-config"
import { cn } from "@/lib/utils"
import { getIconComponent } from "@/lib/utils/icon-mapper"

const FORM_SECTION_ID = "production-report-form-section"
const PREVIEW_SECTION_ID = "production-report-preview-section"

interface ProductionDailyReportDashboardProps {
  projectId: string
  projectName: string
  projectDescription: string
  iconName: string
  accentColor: AccentColor
}

function createFormSignature(values: ReportFormValues): string {
  return JSON.stringify(values, (_, value) => {
    if (value instanceof Date) {
      return value.toISOString()
    }

    if (typeof value === "number" && Number.isNaN(value)) {
      return null
    }

    return value
  })
}

export function ProductionDailyReportDashboard({
  projectId,
  projectName,
  projectDescription,
  iconName,
  accentColor,
}: ProductionDailyReportDashboardProps) {
  const { user, userProfile, loading: authLoading } = useAuth()
  const [isPreviewInView, setIsPreviewInView] = React.useState(false)
  const [draftStatus, setDraftStatus] = React.useState<"idle" | "syncing" | "saving" | "saved" | "error">("idle")
  const form = useForm<ReportFormValues>({
    resolver: zodResolver(reportFormSchema),
    defaultValues: createDefaultReportValues(),
    mode: "onChange",
  })
  const isApplyingRemoteRef = React.useRef(false)
  const hasHydratedRef = React.useRef(false)
  const lastSavedSignatureRef = React.useRef<string | null>(null)
  const saveTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)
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

  React.useEffect(() => {
    if (authLoading || !user) {
      return
    }

    setDraftStatus("syncing")

    const unsubscribe = subscribeProductionDailyReportDraftLatest(
      projectId,
      (draft) => {
        if (!draft) {
          hasHydratedRef.current = true
          setDraftStatus("idle")
          return
        }

        const incomingSignature = createFormSignature(draft.data)
        if (incomingSignature === lastSavedSignatureRef.current) {
          hasHydratedRef.current = true
          setDraftStatus("saved")
          return
        }

        isApplyingRemoteRef.current = true
        form.reset(draft.data)
        hasHydratedRef.current = true
        lastSavedSignatureRef.current = incomingSignature
        setDraftStatus("saved")

        setTimeout(() => {
          isApplyingRemoteRef.current = false
        }, 0)
      },
      () => {
        setDraftStatus("error")
      }
    )

    return () => {
      unsubscribe()
    }
  }, [authLoading, form, projectId, user])

  React.useEffect(() => {
    if (authLoading || !user) {
      return
    }

    const subscription = form.subscribe({
      formState: {
        values: true,
      },
      callback: () => {
      if (!hasHydratedRef.current || isApplyingRemoteRef.current) {
        return
      }

      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current)
      }

      setDraftStatus("saving")

      saveTimeoutRef.current = setTimeout(async () => {
        const currentValues = form.getValues()
        const currentSignature = createFormSignature(currentValues)

        if (currentSignature === lastSavedSignatureRef.current) {
          setDraftStatus("saved")
          return
        }

        const result = await saveProductionDailyReportDraftLatest({
          projectId,
          values: currentValues,
          updatedBy: {
            uid: user.uid,
            fullName: userProfile?.fullName ?? user.displayName ?? user.email ?? undefined,
          },
        })

        if (result.error) {
          setDraftStatus("error")
          return
        }

        lastSavedSignatureRef.current = currentSignature
        setDraftStatus("saved")
      }, 600)
      },
    })

    return () => {
      subscription()

      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current)
      }
    }
  }, [authLoading, form, projectId, user, userProfile?.fullName])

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
              <Badge variant="secondary" className="h-8">
                {draftStatus === "saving" && "Saving"}
                {draftStatus === "syncing" && "Syncing"}
                {draftStatus === "saved" && "Saved"}
                {draftStatus === "error" && "Save Error"}
                {draftStatus === "idle" && "Draft Idle"}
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
