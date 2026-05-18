"use client"

import * as React from "react"
import { format } from "date-fns"
import { zodResolver } from "@hookform/resolvers/zod"
import { ArrowDown, ArrowUp, Loader2, RotateCcw, Save } from "lucide-react"
import { useForm, useFormState, type Resolver } from "react-hook-form"
import { toast } from "sonner"
import { type ZodIssue } from "zod"

import { ProductionReportForm } from "./report-form"
import { MpManagement } from "./mp-management"
import { ProductManagement } from "./product-management"
import { SavedReports } from "./saved-reports"
import { ReportPreview } from "./report-preview"
import {
  createEmptyAccumulation,
  createDefaultReportValues,
  reportFormSchema,
  type ReportFormValues,
} from "../model/schema"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Form } from "@/components/ui/form"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ProjectDashboardHeader } from "@/components/dashboard/shared/project-dashboard-header"
import { useIsMobile } from "@/hooks/use-mobile"
import { useAuth } from "@/lib/firebase/auth-context"
import {
  normalizeProductNames,
  resolveCanonicalProductName,
  saveProductionDailyReportConfigLatest,
  subscribeProductionDailyReportConfigLatest,
  upsertProductNamesToCatalog,
  type ProductCatalogItem,
} from "@/features/production-daily-report-form/data/config"
import {
  saveProductionDailyReportReportByDate,
  type ProductionDailyReportSavedItem,
} from "@/features/production-daily-report-form/data/reports"
import {
  saveProductionDailyReportDraftLatest,
  subscribeProductionDailyReportDraftLatest,
} from "@/features/production-daily-report-form/data/draft"
import { type AccentColor, getAccentClasses } from "@/lib/constants/project-config"
import { cn } from "@/lib/utils"
import { getIconComponent } from "@/lib/utils/icon-mapper"

const FORM_SECTION_ID = "production-report-form-section"
const PREVIEW_SECTION_ID = "production-report-preview-section"
const UNDO_LIMIT = 30
const UNDO_DEBOUNCE_MS = 500

interface ProductionDailyReportDashboardProps {
  projectId: string
  projectName: string
  projectDescription: string
  iconName: string
  accentColor: AccentColor
}

interface ValidationIssueItem {
  id: string
  location: string
  rawPath: string
  message: string
}

function mapValidationIssues(issues: ZodIssue[], values: ReportFormValues): ValidationIssueItem[] {
  return issues.map((issue, issueIndex) => ({
    id: `${issue.path.map((segment) => String(segment)).join(".")}-${issueIndex}`,
    location: formatIssueLocation(issue.path, values),
    rawPath: issue.path.length > 0 ? issue.path.map((segment) => String(segment)).join(".") : "root",
    message: issue.message,
  }))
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

function formatFieldName(segment: string): string {
  switch (segment) {
    case "lineNumber":
      return "Line Number"
    case "isOff":
      return "OFF Status"
    case "mpCodes":
      return "MP Codes"
    case "mpCode":
      return "MP Code"
    case "entries":
      return "Entries"
    case "issues":
      return "Issues"
    case "ovenStops":
      return "Oven Stops"
    case "ovenTextStart":
      return "Issue Awal"
    case "ovenTextEnd":
      return "Issue Akhir"
    case "text":
      return "Issue Description"
    case "name":
      return "Product Name"
    case "plan":
      return "Plan"
    case "actual":
      return "Actual"
    case "kind":
      return "Entry Type"
    case "waste":
      return "Waste"
    case "bb":
      return "Waste BB"
    case "allu":
      return "Waste Allu"
    case "karton":
      return "Waste Karton"
    case "mode":
      return "Stop Mode"
    case "minutes":
      return "Stop Minutes"
    case "start":
      return "Stop Start"
    case "end":
      return "Stop End"
    case "targetPerHourCtn":
      return "Target/Hour"
    case "reason":
      return "Stop Description"
    case "showStopOvenText":
      return "Stop Oven Text"
    default:
      return segment
  }
}

function formatIssueLocation(path: PropertyKey[], values: ReportFormValues): string {
  if (path.length === 0) {
    return "Report"
  }

  const parts: string[] = []

  let index = 0
  while (index < path.length) {
    const segment = path[index]

    if (segment === "lines" && typeof path[index + 1] === "number") {
      const lineIndex = path[index + 1] as number
      const lineNumber = values.lines[lineIndex]?.lineNumber
      const lineLabel = typeof lineNumber === "number" ? lineNumber.toString().padStart(2, "0") : (lineIndex + 1).toString().padStart(2, "0")
      parts.push(`Line ${lineLabel}`)
      index += 2
      continue
    }

    if (segment === "entries" && typeof path[index + 1] === "number") {
      parts.push(`Entry ${((path[index + 1] as number) + 1).toString()}`)
      index += 2
      continue
    }

    if (segment === "issues" && typeof path[index + 1] === "number") {
      parts.push(`Kendala ${((path[index + 1] as number) + 1).toString()}`)
      index += 2
      continue
    }

    if (segment === "ovenStops" && typeof path[index + 1] === "number") {
      parts.push(`Stop ${((path[index + 1] as number) + 1).toString()}`)
      index += 2
      continue
    }

    if (typeof segment === "string") {
      parts.push(formatFieldName(segment))
    }

    index += 1
  }

  return parts.join(" > ")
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
  const [remoteDraftUpdatedBy, setRemoteDraftUpdatedBy] = React.useState<string | null>(null)
  const [activeTab, setActiveTab] = React.useState("report")
  const [availableMpCodes, setAvailableMpCodes] = React.useState<string[]>([])
  const [availableProducts, setAvailableProducts] = React.useState<ProductCatalogItem[]>([])
  const [validationIssues, setValidationIssues] = React.useState<ValidationIssueItem[]>([])
  const [isValidationOpen, setIsValidationOpen] = React.useState(false)
  const [canUndo, setCanUndo] = React.useState(false)
  const lastAppliedSignatureRef = React.useRef<string | null>(null)
  const skipOwnDraftApplyRef = React.useRef(false)
  const undoStackRef = React.useRef<ReportFormValues[]>([])
  const undoIndexRef = React.useRef(-1)
  const lastRecordedHistorySignatureRef = React.useRef<string | null>(null)
  const isApplyingUndoRef = React.useRef(false)
  const historyTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const isMobile = useIsMobile()
  const form = useForm<ReportFormValues>({
    resolver: zodResolver(reportFormSchema) as Resolver<ReportFormValues>,
    defaultValues: createDefaultReportValues(),
    mode: "onChange",
  })
  const { isDirty } = useFormState({ control: form.control })
  const accent = getAccentClasses(accentColor)
  const iconElement = React.useMemo(
    () => React.createElement(getIconComponent(iconName), { className: cn("h-6 w-6", accent.text) }),
    [accent.text, iconName]
  )

  const cloneFormValues = React.useCallback((values: ReportFormValues): ReportFormValues => structuredClone(values), [])

  const resetUndoHistory = React.useCallback(
    (values: ReportFormValues) => {
      const snapshot = cloneFormValues(values)
      undoStackRef.current = [snapshot]
      undoIndexRef.current = 0
      lastRecordedHistorySignatureRef.current = createFormSignature(snapshot)
      setCanUndo(false)
    },
    [cloneFormValues]
  )

  const pushUndoSnapshot = React.useCallback(
    (values: ReportFormValues) => {
      const signature = createFormSignature(values)
      if (signature === lastRecordedHistorySignatureRef.current) {
        return
      }

      const snapshot = cloneFormValues(values)
      const stackBeforePush = undoStackRef.current.slice(0, undoIndexRef.current + 1)
      let nextStack = [...stackBeforePush, snapshot]

      if (nextStack.length > UNDO_LIMIT) {
        nextStack = nextStack.slice(nextStack.length - UNDO_LIMIT)
      }

      undoStackRef.current = nextStack
      undoIndexRef.current = nextStack.length - 1
      lastRecordedHistorySignatureRef.current = signature
      setCanUndo(undoIndexRef.current > 0)
    },
    [cloneFormValues]
  )

  React.useEffect(() => {
    resetUndoHistory(form.getValues())
  }, [form, resetUndoHistory])

  React.useEffect(() => {
    const unsubscribe = form.subscribe({
      formState: {
        values: true,
      },
      callback: ({ values }) => {
        if (isApplyingUndoRef.current) {
          return
        }

        if (historyTimerRef.current) {
          clearTimeout(historyTimerRef.current)
        }

        historyTimerRef.current = setTimeout(() => {
          pushUndoSnapshot(values as ReportFormValues)
        }, UNDO_DEBOUNCE_MS)
      },
    })

    return () => {
      if (historyTimerRef.current) {
        clearTimeout(historyTimerRef.current)
      }

      unsubscribe()
    }
  }, [form, pushUndoSnapshot])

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
    if (!isDirty) {
      return
    }

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ""
    }

    window.addEventListener("beforeunload", handleBeforeUnload)

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload)
    }
  }, [isDirty])

  React.useEffect(() => {
    if (authLoading || !user) {
      return
    }

    setDraftStatus("syncing")

    const unsubscribe = subscribeProductionDailyReportDraftLatest(
      projectId,
      (draft) => {
        if (!draft) {
          setRemoteDraftUpdatedBy(null)
          setDraftStatus("idle")
          skipOwnDraftApplyRef.current = false
          return
        }

        const incomingSignature = createFormSignature(draft.data)
        const isOwnDraft = draft.updatedBy?.uid === user.uid
        const shouldSkipApply = isOwnDraft && (draft.metadata.hasPendingWrites || skipOwnDraftApplyRef.current)

        if (shouldSkipApply) {
          lastAppliedSignatureRef.current = incomingSignature

          if (!draft.metadata.hasPendingWrites) {
            skipOwnDraftApplyRef.current = false
          }
        } else if (incomingSignature !== lastAppliedSignatureRef.current) {
          form.reset(draft.data)
          lastAppliedSignatureRef.current = incomingSignature
          resetUndoHistory(draft.data)
        }

        setRemoteDraftUpdatedBy(draft.updatedBy?.fullName ?? draft.updatedBy?.uid ?? null)
        setDraftStatus("idle")
      },
      () => {
        setDraftStatus("error")
      }
    )

    return () => {
      unsubscribe()
    }
  }, [authLoading, form, projectId, resetUndoHistory, user])

  React.useEffect(() => {
    if (authLoading || !user) {
      return
    }

    const unsubscribe = subscribeProductionDailyReportConfigLatest(projectId, (config) => {
      setAvailableMpCodes(config?.mpCodes ?? [])
      setAvailableProducts(config?.products ?? [])
    })

    return () => {
      unsubscribe()
    }
  }, [authLoading, projectId, user])

  const handleSaveDraft = React.useCallback(async () => {
    if (!user) {
      toast.error("User is not authenticated")
      return
    }

    const isValid = await form.trigger(undefined, { shouldFocus: true })
    const currentValues = form.getValues()
    const validation = reportFormSchema.safeParse(currentValues)

    if (!isValid || !validation.success) {
      const issues: ZodIssue[] = validation.success ? [] : validation.error.issues
      const formattedIssues = mapValidationIssues(issues, currentValues)

      setValidationIssues(formattedIssues)
      setIsValidationOpen(true)

      if (issues.length > 0) {
        toast.error(`Cannot save draft. Found ${issues.length} validation error${issues.length > 1 ? "s" : ""}.`)
      } else {
        toast.error("Cannot save draft. Please review highlighted fields.")
      }

      return
    }

    setDraftStatus("saving")
    skipOwnDraftApplyRef.current = true
    const canonicalizedLines = validation.data.lines.map((line) => ({
      ...line,
      entries: line.entries.map((entry) => {
        if (entry.kind !== "product") {
          return entry
        }

        const canonicalName = resolveCanonicalProductName(availableProducts, entry.name)
        if (!canonicalName) {
          return entry
        }

        return {
          ...entry,
          name: canonicalName,
        }
      }),
    }))

    const normalizedValues: ReportFormValues = {
      ...validation.data,
      lines: canonicalizedLines,
    }

    const result = await saveProductionDailyReportDraftLatest({
      projectId,
      values: normalizedValues,
      updatedBy: {
        uid: user.uid,
        fullName: userProfile?.fullName ?? user.displayName ?? user.email ?? undefined,
      },
    })

    if (result.error) {
      skipOwnDraftApplyRef.current = false
      setDraftStatus("error")
      toast.error(result.error)
      return
    }

    const savedSignature = createFormSignature(normalizedValues)
    lastAppliedSignatureRef.current = savedSignature

    const dateKey = format(normalizedValues.meta.date, "yyyy-MM-dd")
    const valuesForArchive: ReportFormValues = {
      ...normalizedValues,
      accumulation: createEmptyAccumulation(normalizedValues.meta.date),
    }
    const reportByDateResult = await saveProductionDailyReportReportByDate({
      projectId,
      dateKey,
      values: valuesForArchive,
      updatedBy: {
        uid: user.uid,
        fullName: userProfile?.fullName ?? user.displayName ?? user.email ?? undefined,
      },
    })

    if (reportByDateResult.error) {
      toast.warning("Draft saved, but failed to archive report by date")
    }

    const productNamesFromOnLines = normalizeProductNames(
      normalizedValues.lines
        .filter((line) => !line.isOff)
        .flatMap((line) =>
          line.entries
            .filter((entry) => entry.kind === "product")
            .map((entry) => entry.name)
        )
    )

    const catalogMergeResult = upsertProductNamesToCatalog(availableProducts, productNamesFromOnLines)
    const hasNewProductNames = catalogMergeResult.addedCount > 0

    if (hasNewProductNames) {
      const productSaveResult = await saveProductionDailyReportConfigLatest({
        projectId,
        products: catalogMergeResult.products,
        updatedBy: {
          uid: user.uid,
          fullName: userProfile?.fullName ?? user.displayName ?? user.email ?? undefined,
        },
      })

      if (productSaveResult.error) {
        toast.warning("Draft saved, but failed to update product master list")
      } else {
        setAvailableProducts(catalogMergeResult.products)
      }
    }

    form.reset(normalizedValues)
    resetUndoHistory(normalizedValues)
    setDraftStatus("saved")
    setValidationIssues([])
    setIsValidationOpen(false)
    if (hasNewProductNames) {
      const addedCount = catalogMergeResult.addedCount
      toast.success(`Draft saved (+${addedCount} new product${addedCount > 1 ? "s" : ""} to master list)`)
      return
    }

    toast.success("Draft saved")
  }, [availableProducts, form, projectId, resetUndoHistory, user, userProfile?.fullName])

  const handleLoadSavedReportToDraft = React.useCallback(
    async (values: ProductionDailyReportSavedItem["data"]) => {
      form.reset(values)
      resetUndoHistory(values)
      lastAppliedSignatureRef.current = createFormSignature(values)
      setActiveTab("report")

      if (!user) {
        return
      }

      setDraftStatus("saving")
      skipOwnDraftApplyRef.current = true

      const result = await saveProductionDailyReportDraftLatest({
        projectId,
        values,
        updatedBy: {
          uid: user.uid,
          fullName: userProfile?.fullName ?? user.displayName ?? user.email ?? undefined,
        },
      })

      if (result.error) {
        skipOwnDraftApplyRef.current = false
        setDraftStatus("error")
        toast.warning("Loaded report locally, but failed to sync shared draft")
        return
      }

      setDraftStatus("saved")
    },
    [form, projectId, resetUndoHistory, user, userProfile?.fullName]
  )

  const handleUndo = React.useCallback(() => {
    if (draftStatus === "saving") {
      return
    }

    if (undoIndexRef.current <= 0) {
      return
    }

    const nextUndoIndex = undoIndexRef.current - 1
    const snapshot = undoStackRef.current[nextUndoIndex]

    if (!snapshot) {
      return
    }

    if (historyTimerRef.current) {
      clearTimeout(historyTimerRef.current)
      historyTimerRef.current = null
    }

    isApplyingUndoRef.current = true
    form.reset(cloneFormValues(snapshot), { keepDefaultValues: true })
    undoIndexRef.current = nextUndoIndex
    lastRecordedHistorySignatureRef.current = createFormSignature(snapshot)
    setCanUndo(nextUndoIndex > 0)

    queueMicrotask(() => {
      isApplyingUndoRef.current = false
    })
  }, [cloneFormValues, draftStatus, form])

  const handlePreviewValidationFailure = React.useCallback((issues: ZodIssue[], values: ReportFormValues) => {
    const formattedIssues = mapValidationIssues(issues, values)
    setValidationIssues(formattedIssues)
    setIsValidationOpen(true)
    toast.error(`Cannot copy report. Found ${issues.length} validation error${issues.length > 1 ? "s" : ""}.`)
  }, [])

  const handleCopyValidationIssues = React.useCallback(async () => {
    if (validationIssues.length === 0) {
      return
    }

    const output = validationIssues
      .map((issue, index) => `${index + 1}. ${issue.location}\n   - ${issue.message}\n   - Path: ${issue.rawPath}`)
      .join("\n")

    try {
      await navigator.clipboard.writeText(output)
      toast.success("Validation errors copied")
    } catch {
      toast.error("Failed to copy validation errors")
    }
  }, [validationIssues])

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
                {draftStatus === "idle" && "Up to Date"}
              </Badge>
              {remoteDraftUpdatedBy ? <Badge variant="secondary" className="h-8">By {remoteDraftUpdatedBy}</Badge> : null}
            </div>
          }
        />

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="h-auto w-full flex-wrap justify-start gap-1 p-1 sm:w-auto">
            <TabsTrigger value="report" className="sm:flex-none">Daily Report</TabsTrigger>
            <TabsTrigger value="mp-management" className="sm:flex-none">MP Management</TabsTrigger>
            <TabsTrigger value="product-management" className="sm:flex-none">Product Management</TabsTrigger>
            <TabsTrigger value="saved-reports" className="sm:flex-none">Saved Reports</TabsTrigger>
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
                    <ProductionReportForm
                      projectId={projectId}
                      availableMpCodes={availableMpCodes}
                      availableProducts={availableProducts}
                    />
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
                    <ReportPreview onValidationFailed={handlePreviewValidationFailure} />
                  </CardContent>
                </Card>
              </div>
            </Form>
          </TabsContent>

          <TabsContent value="mp-management">
            <MpManagement projectId={projectId} />
          </TabsContent>

          <TabsContent value="product-management">
            <ProductManagement projectId={projectId} />
          </TabsContent>

          <TabsContent value="saved-reports">
            <SavedReports projectId={projectId} onLoadToDraft={handleLoadSavedReportToDraft} />
          </TabsContent>
        </Tabs>

        {activeTab === "report" ? (
          <div className="fixed bottom-[calc(env(safe-area-inset-bottom)+1rem)] right-4 z-50 flex flex-col items-end gap-2 sm:right-6">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-10 rounded-full px-4 shadow-lg"
              onClick={handleUndo}
              disabled={!canUndo || draftStatus === "saving"}
            >
              <RotateCcw className="mr-2 h-4 w-4" />
              Undo
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-10 rounded-full px-4 shadow-lg"
              onClick={handleSaveDraft}
              disabled={draftStatus === "saving"}
            >
              {draftStatus === "saving" ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              {draftStatus === "saving" ? "Saving..." : "Save"}
            </Button>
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

        {isMobile ? (
          <Sheet open={isValidationOpen} onOpenChange={setIsValidationOpen}>
            <SheetContent side="bottom" className="h-[90svh] p-0">
              <SheetHeader className="border-b px-4 py-3 text-left">
                <SheetTitle>Cannot Save Draft</SheetTitle>
                <SheetDescription>
                  Found {validationIssues.length} validation error{validationIssues.length !== 1 ? "s" : ""}. Fix all issues before saving.
                </SheetDescription>
              </SheetHeader>

              <div className="flex h-[calc(90svh-124px)] flex-col gap-3 px-4 py-3">
                <Button type="button" variant="outline" onClick={handleCopyValidationIssues} disabled={validationIssues.length === 0}>
                  Copy Errors
                </Button>

                <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
                  {validationIssues.map((issue, index) => (
                    <div key={issue.id} className="rounded-md border bg-muted/40 p-3">
                      <p className="text-xs font-medium text-muted-foreground">#{index + 1} - {issue.location}</p>
                      <p className="mt-1 text-sm">{issue.message}</p>
                      <p className="mt-1 break-all text-xs text-muted-foreground">Path: {issue.rawPath}</p>
                    </div>
                  ))}
                </div>
              </div>
            </SheetContent>
          </Sheet>
        ) : (
          <Dialog open={isValidationOpen} onOpenChange={setIsValidationOpen}>
            <DialogContent className="max-h-[90svh] overflow-hidden sm:max-w-3xl">
              <DialogHeader>
                <DialogTitle>Cannot Save Draft</DialogTitle>
                <DialogDescription>
                  Found {validationIssues.length} validation error{validationIssues.length !== 1 ? "s" : ""}. Fix all issues before saving.
                </DialogDescription>
              </DialogHeader>

              <div className="flex max-h-[65svh] flex-col gap-3 overflow-hidden">
                <div className="flex justify-end">
                  <Button type="button" variant="outline" onClick={handleCopyValidationIssues} disabled={validationIssues.length === 0}>
                    Copy Errors
                  </Button>
                </div>

                <div className="space-y-2 overflow-y-auto pr-1">
                  {validationIssues.map((issue, index) => (
                    <div key={issue.id} className="rounded-md border bg-muted/40 p-3">
                      <p className="text-xs font-medium text-muted-foreground">#{index + 1} - {issue.location}</p>
                      <p className="mt-1 text-sm">{issue.message}</p>
                      <p className="mt-1 break-all text-xs text-muted-foreground">Path: {issue.rawPath}</p>
                    </div>
                  ))}
                </div>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>
    </div>
  )
}
