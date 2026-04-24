"use client"

import { Loader2, Save, Trash2 } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { Textarea } from "@/components/ui/textarea"
import { DailyReportAttachmentGallery } from "@/features/production-flow/daily-report/ui/components/daily-report-attachment-gallery"
import type {
  ProductionFlowSavedReportItem,
  ProductionFlowSavedReportListItem,
} from "@/features/production-flow/daily-report/data/reports"

interface DailyReportSavedContentProps {
  savedSearch: string
  setSavedSearch: (value: string) => void
  deleteAllOpen: boolean
  setDeleteAllOpen: (open: boolean) => void
  savedReports: ProductionFlowSavedReportListItem[]
  deleteAllConfirmText: string
  setDeleteAllConfirmText: (value: string) => void
  isDeletingAll: boolean
  handleDeleteAll: () => Promise<void>
  filteredSavedReports: ProductionFlowSavedReportListItem[]
  savedReportsStatus: "syncing" | "idle" | "error"
  selectedDateKey: string | null
  setSelectedDateKey: (value: string | null) => void
  selectedReport: ProductionFlowSavedReportItem | null
  isLoadingDetail: boolean
  isLoadingToForm: boolean
  selectedPreviewText: string
  handleLoadSelected: () => Promise<void>
  deleteSingleOpen: boolean
  setDeleteSingleOpen: (open: boolean) => void
  isDeletingSingle: boolean
  handleDeleteSelected: () => Promise<void>
  isMobile: boolean
  toDateLabel: (dateKey: string) => string
  reportMonthKey: string
}

export function DailyReportSavedContent({
  savedSearch,
  setSavedSearch,
  deleteAllOpen,
  setDeleteAllOpen,
  savedReports,
  deleteAllConfirmText,
  setDeleteAllConfirmText,
  isDeletingAll,
  handleDeleteAll,
  filteredSavedReports,
  savedReportsStatus,
  selectedDateKey,
  setSelectedDateKey,
  selectedReport,
  isLoadingDetail,
  isLoadingToForm,
  selectedPreviewText,
  handleLoadSelected,
  deleteSingleOpen,
  setDeleteSingleOpen,
  isDeletingSingle,
  handleDeleteSelected,
  isMobile,
  toDateLabel,
  reportMonthKey,
}: DailyReportSavedContentProps) {
  return (
    <div className="grid gap-3 sm:gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <Card className="py-4 sm:py-6">
        <CardHeader className="px-4 sm:px-6">
          <CardTitle>Saved Reports</CardTitle>
          <CardDescription>Pilih laporan yang sudah disimpan lalu muat kembali ke form.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 px-4 sm:px-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <Input
              value={savedSearch}
              onChange={(event) => setSavedSearch(event.target.value)}
              placeholder="Cari tanggal / nama"
              className="min-w-0 flex-1"
            />
            <AlertDialog open={deleteAllOpen} onOpenChange={setDeleteAllOpen}>
              <AlertDialogTrigger asChild>
                <Button type="button" variant="destructive" className="w-full sm:w-auto" disabled={savedReports.length === 0}>
                  <Trash2 className="mr-2 h-4 w-4" /> Delete Bulan
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Hapus semua report bulan {reportMonthKey}?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Tindakan ini akan menghapus semua laporan tersimpan pada bulan {reportMonthKey} dan tidak dapat dibatalkan.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <div className="space-y-2">
                  <Label>Konfirmasi</Label>
                  <Input
                    value={deleteAllConfirmText}
                    onChange={(event) => setDeleteAllConfirmText(event.target.value)}
                    placeholder="Ketik DELETE untuk konfirmasi"
                  />
                </div>
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={isDeletingAll}>Batal</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={(event) => {
                      event.preventDefault()
                      if (deleteAllConfirmText !== "DELETE") return
                      void handleDeleteAll()
                    }}
                    disabled={isDeletingAll || deleteAllConfirmText !== "DELETE"}
                  >
                    {isDeletingAll ? "Menghapus..." : "Hapus Semua"}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{filteredSavedReports.length} laporan</span>
            <span>{savedReportsStatus === "syncing" ? "Syncing..." : savedReportsStatus === "error" ? "Error" : ""}</span>
          </div>

          <ScrollArea className="h-[420px]">
            {savedReportsStatus === "syncing" ? (
              <div className="flex items-center justify-center py-6 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
              </div>
            ) : savedReportsStatus === "error" ? (
              <Alert variant="destructive">
                <AlertTitle>Gagal memuat laporan</AlertTitle>
                <AlertDescription>Silakan refresh halaman atau coba lagi.</AlertDescription>
              </Alert>
            ) : filteredSavedReports.length === 0 ? (
              <p className="text-sm text-muted-foreground">Belum ada report tersimpan.</p>
            ) : (
              <div className="space-y-2 pr-2">
                {filteredSavedReports.map((item) => {
                  const isActive = item.dateKey === selectedDateKey
                  return (
                    <button
                      key={item.dateKey}
                      type="button"
                      onClick={() => setSelectedDateKey(item.dateKey)}
                      className={`w-full rounded-md border px-3 py-2 text-left transition ${
                        isActive ? "border-primary/60 bg-primary/5" : "hover:bg-muted/60"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-medium">{item.dateKey}</p>
                          <p className="text-xs text-muted-foreground">{toDateLabel(item.dateKey)}</p>
                        </div>
                        <Badge variant="secondary">{item.updatedBy?.fullName || item.updatedBy?.uid || "-"}</Badge>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </ScrollArea>
        </CardContent>
      </Card>

      <Card className="py-4 sm:py-6">
        <CardHeader className="px-4 sm:px-6">
          <CardTitle>Detail Laporan</CardTitle>
          <CardDescription>Preview dan aksi untuk laporan yang dipilih.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 px-4 sm:px-6">
          {!selectedDateKey ? (
            <p className="text-sm text-muted-foreground">Pilih laporan di daftar sebelah kiri.</p>
          ) : isLoadingDetail ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Memuat detail...
            </div>
          ) : !selectedReport ? (
            <Alert variant="destructive">
              <AlertTitle>Detail tidak ditemukan</AlertTitle>
              <AlertDescription>Silakan pilih laporan lain.</AlertDescription>
            </Alert>
          ) : (
            <>
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-medium">{selectedReport.dateKey}</p>
                  <p className="text-xs text-muted-foreground">
                    Updated by {selectedReport.updatedBy?.fullName || selectedReport.updatedBy?.uid || "-"}
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
                  <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => void handleLoadSelected()} disabled={isLoadingToForm}>
                    {isLoadingToForm ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                    {isLoadingToForm ? "Memuat ke Form..." : "Load ke Form"}
                  </Button>
                  <AlertDialog open={deleteSingleOpen} onOpenChange={setDeleteSingleOpen}>
                    <AlertDialogTrigger asChild>
                      <Button type="button" variant="destructive" className="w-full sm:w-auto">
                        <Trash2 className="mr-2 h-4 w-4" /> Delete
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Hapus report {selectedReport.dateKey}?</AlertDialogTitle>
                        <AlertDialogDescription>Tindakan ini tidak dapat dibatalkan.</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel disabled={isDeletingSingle}>Batal</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={(event) => {
                            event.preventDefault()
                            void handleDeleteSelected()
                            setDeleteSingleOpen(false)
                          }}
                          disabled={isDeletingSingle}
                        >
                          {isDeletingSingle ? "Menghapus..." : "Hapus"}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </div>

              <Separator />

              <DailyReportAttachmentGallery
                attachments={selectedReport.values.attachments.photos}
                title="Foto"
                emptyLabel="Tidak ada foto tersimpan."
                isMobile={isMobile}
              />

              <DailyReportAttachmentGallery
                attachments={selectedReport.values.attachments.videos}
                title="Video"
                emptyLabel="Tidak ada video tersimpan."
                isMobile={isMobile}
              />

              <Separator />

              <Textarea value={selectedPreviewText} readOnly rows={20} className="font-mono text-xs" />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
