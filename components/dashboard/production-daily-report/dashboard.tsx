"use client"

import * as React from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { ArrowDown, ArrowUp } from "lucide-react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"

import { ProductionReportForm } from "./report-form"
import { MpManagement } from "./mp-management"
import { ReportPreview } from "./report-preview"
import {
  createDefaultReportValues,
  reportFormSchema,
  type ReportFormValues,
} from "./schema"
import { Button } from "@/components/ui/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Form } from "@/components/ui/form"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ProjectDashboardHeader } from "@/components/dashboard/shared/project-dashboard-header"
import { useAuth } from "@/lib/firebase/auth-context"
import { subscribeProductionDailyReportConfigLatest } from "@/lib/firebase/production-daily-report-config"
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
  const [appliedSignature, setAppliedSignature] = React.useState(() =>
    createFormSignature(createDefaultReportValues())
  )
  const [remoteSignature, setRemoteSignature] = React.useState<string | null>(null)
  const [remoteDraftValues, setRemoteDraftValues] = React.useState<ReportFormValues | null>(null)
  const [remoteDraftUpdatedBy, setRemoteDraftUpdatedBy] = React.useState<string | null>(null)
  const [activeTab, setActiveTab] = React.useState("report")
  const [availableMpCodes, setAvailableMpCodes] = React.useState<string[]>([])
  const [confirmLoadOpen, setConfirmLoadOpen] = React.useState(false)
  const form = useForm<ReportFormValues>({
    resolver: zodResolver(reportFormSchema),
    defaultValues: createDefaultReportValues(),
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

  React.useEffect(() => {
    if (authLoading || !user) {
      return
    }

    setDraftStatus("syncing")

    const unsubscribe = subscribeProductionDailyReportDraftLatest(
      projectId,
      (draft) => {
        if (!draft) {
          setRemoteDraftValues(null)
          setRemoteDraftUpdatedBy(null)
          setRemoteSignature(null)
          setDraftStatus("idle")
          return
        }

        const incomingSignature = createFormSignature(draft.data)
        setRemoteDraftValues(draft.data)
        setRemoteDraftUpdatedBy(draft.updatedBy?.fullName ?? draft.updatedBy?.uid ?? null)
        setRemoteSignature(incomingSignature)
        setDraftStatus("idle")
      },
      () => {
        setDraftStatus("error")
      }
    )

    return () => {
      unsubscribe()
    }
  }, [authLoading, projectId, user])

  React.useEffect(() => {
    if (authLoading || !user) {
      return
    }

    const unsubscribe = subscribeProductionDailyReportConfigLatest(projectId, (config) => {
      setAvailableMpCodes(config?.mpCodes ?? [])
    })

    return () => {
      unsubscribe()
    }
  }, [authLoading, projectId, user])

  const hasRemoteUpdate = remoteSignature !== null && remoteSignature !== appliedSignature

  const handleLoadRemoteDraft = React.useCallback(() => {
    if (!remoteDraftValues) {
      return
    }

    const currentSignature = createFormSignature(form.getValues())
    const hasUnsavedChanges = currentSignature !== appliedSignature

    if (hasUnsavedChanges) {
      setConfirmLoadOpen(true)
      return
    }

    form.reset(remoteDraftValues)
    setAppliedSignature(createFormSignature(remoteDraftValues))
    setDraftStatus("idle")
    toast.success("Draft loaded")
  }, [appliedSignature, form, remoteDraftValues])

  const handleConfirmLoadRemoteDraft = React.useCallback(() => {
    if (!remoteDraftValues) {
      setConfirmLoadOpen(false)
      return
    }

    form.reset(remoteDraftValues)
    setAppliedSignature(createFormSignature(remoteDraftValues))
    setDraftStatus("idle")
    setConfirmLoadOpen(false)
    toast.success("Draft loaded")
  }, [form, remoteDraftValues])

  const handleSaveDraft = React.useCallback(async () => {
    if (!user) {
      toast.error("User is not authenticated")
      return
    }

    const currentValues = form.getValues()
    const validation = reportFormSchema.safeParse(currentValues)

    if (!validation.success) {
      const firstError = validation.error.issues.at(0)?.message ?? "Please complete report data before saving"
      toast.error(firstError)
      return
    }

    setDraftStatus("saving")
    const result = await saveProductionDailyReportDraftLatest({
      projectId,
      values: validation.data,
      updatedBy: {
        uid: user.uid,
        fullName: userProfile?.fullName ?? user.displayName ?? user.email ?? undefined,
      },
    })

    if (result.error) {
      setDraftStatus("error")
      toast.error(result.error)
      return
    }

    const savedSignature = createFormSignature(validation.data)
    setAppliedSignature(savedSignature)
    setRemoteSignature(savedSignature)
    setDraftStatus("saved")
    toast.success("Draft saved")
  }, [form, projectId, user, userProfile?.fullName])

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
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8"
                disabled={!remoteDraftValues}
                onClick={handleLoadRemoteDraft}
              >
                Load
              </Button>
              <Button type="button" size="sm" className="h-8" onClick={handleSaveDraft}>
                Save
              </Button>
              <Badge variant="outline" className={cn("h-8", accent.border, accent.text)}>
                Active
              </Badge>
              <Badge variant="secondary" className="h-8">
                {draftStatus === "saving" && "Saving"}
                {draftStatus === "syncing" && "Syncing"}
                {draftStatus === "saved" && "Saved"}
                {draftStatus === "error" && "Save Error"}
                {draftStatus === "idle" && (hasRemoteUpdate ? "Remote Update" : "Up to Date")}
              </Badge>
              {remoteDraftUpdatedBy ? <Badge variant="secondary" className="h-8">By {remoteDraftUpdatedBy}</Badge> : null}
            </div>
          }
        />

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="h-auto w-full flex-wrap justify-start gap-1 p-1 sm:w-auto">
            <TabsTrigger value="report" className="sm:flex-none">Daily Report</TabsTrigger>
            <TabsTrigger value="mp-management" className="sm:flex-none">MP Management</TabsTrigger>
          </TabsList>

          <TabsContent value="report" className="space-y-6">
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
                    <ProductionReportForm availableMpCodes={availableMpCodes} />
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
          </TabsContent>

          <TabsContent value="mp-management">
            <MpManagement projectId={projectId} />
          </TabsContent>
        </Tabs>

        {activeTab === "report" ? (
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
        ) : null}

        <AlertDialog open={confirmLoadOpen} onOpenChange={setConfirmLoadOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Load latest draft?</AlertDialogTitle>
              <AlertDialogDescription>
                Unsaved local changes will be overwritten by the latest shared draft.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={handleConfirmLoadRemoteDraft}>Load</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  )
}
