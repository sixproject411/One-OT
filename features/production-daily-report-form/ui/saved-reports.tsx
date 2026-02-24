"use client"

import * as React from "react"
import { format, parseISO } from "date-fns"
import { Loader2, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { buildReportText } from "./report-preview"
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
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  deleteAllProductionDailyReportReports,
  deleteProductionDailyReportReportByDate,
  getProductionDailyReportReportByDate,
  subscribeProductionDailyReportReports,
  type ProductionDailyReportSavedItem,
  type ProductionDailyReportSavedListItem,
} from "@/features/production-daily-report-form/data/reports"

interface SavedReportsProps {
  projectId: string
  onLoadToDraft: (values: ProductionDailyReportSavedItem["data"]) => Promise<void>
}

export function SavedReports({ projectId, onLoadToDraft }: SavedReportsProps) {
  const [searchValue, setSearchValue] = React.useState("")
  const [listStatus, setListStatus] = React.useState<"syncing" | "idle" | "error">("syncing")
  const [reports, setReports] = React.useState<ProductionDailyReportSavedListItem[]>([])
  const [selectedDateKey, setSelectedDateKey] = React.useState<string | null>(null)
  const [selectedReport, setSelectedReport] = React.useState<ProductionDailyReportSavedItem | null>(null)
  const [isLoadingDetail, setIsLoadingDetail] = React.useState(false)
  const [isLoadingToDraft, setIsLoadingToDraft] = React.useState(false)
  const [isDeletingSingle, setIsDeletingSingle] = React.useState(false)
  const [isDeletingAll, setIsDeletingAll] = React.useState(false)
  const [deleteSingleOpen, setDeleteSingleOpen] = React.useState(false)
  const [deleteAllOpen, setDeleteAllOpen] = React.useState(false)
  const [deleteAllConfirmText, setDeleteAllConfirmText] = React.useState("")

  React.useEffect(() => {
    setListStatus("syncing")

    const unsubscribe = subscribeProductionDailyReportReports(
      projectId,
      (nextReports) => {
        setReports(nextReports)
        setListStatus("idle")
      },
      () => {
        setListStatus("error")
      }
    )

    return () => {
      unsubscribe()
    }
  }, [projectId])

  const filteredReports = React.useMemo(() => {
    const normalizedSearch = searchValue.trim().toLocaleLowerCase()
    if (!normalizedSearch) {
      return reports
    }

    return reports.filter((report) => {
      const formattedDate = format(parseISO(report.dateKey), "PP").toLocaleLowerCase()
      const updatedBy = report.updatedBy?.fullName?.toLocaleLowerCase() ?? report.updatedBy?.uid.toLocaleLowerCase() ?? ""
      return report.dateKey.toLocaleLowerCase().includes(normalizedSearch) || formattedDate.includes(normalizedSearch) || updatedBy.includes(normalizedSearch)
    })
  }, [reports, searchValue])

  const loadReportDetail = React.useCallback(
    async (dateKey: string) => {
      setSelectedDateKey(dateKey)
      setIsLoadingDetail(true)

      try {
        const report = await getProductionDailyReportReportByDate(projectId, dateKey)
        if (!report) {
          toast.error("Report data not found")
          setSelectedReport(null)
          return
        }

        setSelectedReport(report)
      } catch (error) {
        void error
        toast.error("Failed to load report")
        setSelectedReport(null)
      } finally {
        setIsLoadingDetail(false)
      }
    },
    [projectId]
  )

  const handleLoadToDraft = React.useCallback(async () => {
    if (!selectedReport) {
      return
    }

    setIsLoadingToDraft(true)
    try {
      await onLoadToDraft(selectedReport.data)
      toast.success(`Loaded report ${format(parseISO(selectedReport.dateKey), "PP")} to Daily Report`)
    } finally {
      setIsLoadingToDraft(false)
    }
  }, [onLoadToDraft, selectedReport])

  const handleDeleteSelectedReport = React.useCallback(async () => {
    if (!selectedReport) {
      return
    }

    setIsDeletingSingle(true)
    const result = await deleteProductionDailyReportReportByDate(projectId, selectedReport.dateKey)
    setIsDeletingSingle(false)

    if (result.error) {
      toast.error(result.error)
      return
    }

    toast.success(`Deleted saved report ${format(parseISO(selectedReport.dateKey), "PP")}`)
    setDeleteSingleOpen(false)
    setSelectedReport(null)
    setSelectedDateKey(null)
  }, [projectId, selectedReport])

  const handleDeleteAllReports = React.useCallback(async () => {
    setIsDeletingAll(true)
    const result = await deleteAllProductionDailyReportReports(projectId)
    setIsDeletingAll(false)

    if (result.error) {
      toast.error(result.error)
      return
    }

    toast.success(`Deleted ${result.deletedCount} saved report${result.deletedCount === 1 ? "" : "s"}`)
    setDeleteAllOpen(false)
    setDeleteAllConfirmText("")
    setSelectedReport(null)
    setSelectedDateKey(null)
  }, [projectId])

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <Card>
        <CardHeader className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <CardTitle>Saved Reports</CardTitle>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">{filteredReports.length} items</span>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="h-8"
                disabled={reports.length === 0 || isDeletingAll || isDeletingSingle}
                onClick={() => setDeleteAllOpen(true)}
              >
                {isDeletingAll ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
                Delete All
              </Button>
            </div>
          </div>
          <CardDescription>
            One report is stored per date. Saving the same date overwrites that date record.
          </CardDescription>
          <Input
            value={searchValue}
            onChange={(event) => setSearchValue(event.target.value)}
            placeholder="Search by date or user..."
          />
        </CardHeader>
        <CardContent>
          <ScrollArea className="h-[45svh] min-h-[280px] pr-2 lg:h-[60svh]">
            <div className="space-y-2">
              {filteredReports.map((report) => {
                const isSelected = selectedDateKey === report.dateKey
                return (
                  <button
                    key={report.dateKey}
                    type="button"
                    className={`w-full rounded-md border p-3 text-left transition-colors ${
                      isSelected ? "border-primary bg-primary/5" : "hover:bg-muted/40"
                    }`}
                    disabled={isDeletingAll || isDeletingSingle}
                    onClick={() => {
                      void loadReportDetail(report.dateKey)
                    }}
                  >
                    <p className="text-sm font-medium">{format(parseISO(report.dateKey), "PP")}</p>
                    <p className="text-xs text-muted-foreground">{report.dateKey}</p>
                    {report.updatedBy ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        By {report.updatedBy.fullName ?? report.updatedBy.uid}
                      </p>
                    ) : null}
                  </button>
                )
              })}

              {filteredReports.length === 0 ? (
                <div className="rounded-md border border-dashed py-8 text-center text-sm text-muted-foreground">
                  {listStatus === "syncing" ? "Loading saved reports..." : "No saved reports found."}
                </div>
              ) : null}

              {listStatus === "error" ? (
                <div className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                  Failed to sync saved reports list.
                </div>
              ) : null}
            </div>
          </ScrollArea>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Saved Report Preview</CardTitle>
          <CardDescription>
            Open a date from the left panel to preview and load it to Daily Report form.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {isLoadingDetail ? (
            <div className="flex min-h-[200px] items-center justify-center text-sm text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading report...
            </div>
          ) : selectedReport ? (
            <>
              <div className="rounded-md border bg-muted/30 p-3 text-sm text-muted-foreground">
                {format(parseISO(selectedReport.dateKey), "PP")}
              </div>
              <ScrollArea className="h-[45svh] min-h-[280px] rounded-md border bg-muted/30 p-3 font-mono text-xs sm:text-sm lg:h-[55svh]">
                <pre className="max-w-full whitespace-pre-wrap break-words">
                  {buildReportText(selectedReport.data)}
                </pre>
              </ScrollArea>
              <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center">
                <Button
                  type="button"
                  className="h-9 w-full sm:w-auto sm:min-w-[190px]"
                  onClick={() => void handleLoadToDraft()}
                  disabled={isLoadingToDraft}
                >
                  {isLoadingToDraft ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  {isLoadingToDraft ? "Loading..." : "Load to Daily Report"}
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  className="h-9 w-full sm:w-auto sm:min-w-[190px]"
                  onClick={() => setDeleteSingleOpen(true)}
                  disabled={isDeletingSingle || isDeletingAll}
                >
                  {isDeletingSingle ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
                  Delete Saved Report
                </Button>
              </div>
            </>
          ) : (
            <div className="rounded-md border border-dashed py-12 text-center text-sm text-muted-foreground">
              Select a saved report date to preview.
            </div>
          )}
        </CardContent>
      </Card>

      <AlertDialog
        open={deleteSingleOpen}
        onOpenChange={(open) => {
          if (isDeletingSingle) {
            return
          }
          setDeleteSingleOpen(open)
        }}
      >
        <AlertDialogContent className="w-[calc(100%-2rem)] max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Saved Report</AlertDialogTitle>
            <AlertDialogDescription>
              {selectedReport
                ? `This will permanently delete the saved report for ${format(parseISO(selectedReport.dateKey), "PP")}.`
                : "This will permanently delete the selected saved report."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel disabled={isDeletingSingle}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault()
                void handleDeleteSelectedReport()
              }}
              disabled={!selectedReport || isDeletingSingle}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeletingSingle ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={deleteAllOpen}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteAllConfirmText("")
          }
          if (isDeletingAll) {
            return
          }
          setDeleteAllOpen(open)
        }}
      >
        <AlertDialogContent className="w-[calc(100%-2rem)] max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete All Saved Reports</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. It will permanently delete all saved reports in this project. Draft latest will not be deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2">
            <Label htmlFor="delete-all-saved-reports-confirm">Type DELETE to confirm</Label>
            <Input
              id="delete-all-saved-reports-confirm"
              value={deleteAllConfirmText}
              onChange={(event) => setDeleteAllConfirmText(event.target.value)}
              placeholder="DELETE"
              disabled={isDeletingAll}
              className="font-mono"
            />
          </div>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel disabled={isDeletingAll}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault()
                void handleDeleteAllReports()
              }}
              disabled={isDeletingAll || deleteAllConfirmText !== "DELETE"}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeletingAll ? "Deleting..." : "Delete All"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
