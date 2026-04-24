"use client"

import { memo, type ReactNode } from "react"
import {
  closestCenter,
  DndContext,
  type DragEndEvent,
} from "@dnd-kit/core"
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable"
import {
  CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Copy,
  GripVertical,
  List,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  RotateCw,
  Save,
  Trash2,
} from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import type {
  DailyReportLine,
  DailyReportProductRow,
  DailyReportValues,
} from "@/features/production-flow/daily-report/model/schema"
import { DailyReportAttachmentsSection } from "@/features/production-flow/daily-report/ui/components/daily-report-attachments-section"
import {
  DIRTY_FIELD_CLASS,
  SortableIssueItem,
  formatIssueSummary,
  padLineNumber,
} from "@/features/production-flow/daily-report/ui/daily-report-utils"
import { cn } from "@/lib/utils"

interface ProductRowProps {
  product: DailyReportProductRow
  lineId: string
  lineDatalistId: string
  isOnlyProduct: boolean
  isDirtyPath: (path: string) => boolean
  parseNumber: (value: string) => number
  setLine: (lineId: string, updater: (line: DailyReportLine) => DailyReportLine) => void
}

function updateProductField(
  lineId: string,
  productId: string,
  setLine: (lineId: string, updater: (line: DailyReportLine) => DailyReportLine) => void,
  updater: (row: DailyReportProductRow) => DailyReportProductRow,
) {
  setLine(lineId, (item) => ({
    ...item,
    products: item.products.map((row) => (row.id === productId ? updater(row) : row)),
  }))
}

const ProductRow = memo(function ProductRow({
  product,
  lineId,
  lineDatalistId,
  isOnlyProduct,
  isDirtyPath,
  parseNumber,
  setLine,
}: ProductRowProps) {
  return (
    <TableRow>
      <TableCell>
        <Input
          className={cn(isDirtyPath(`lines.${lineId}.products.${product.id}.name`) && DIRTY_FIELD_CLASS)}
          list={lineDatalistId}
          value={product.name}
          onChange={(event) => {
            const name = event.target.value
            updateProductField(lineId, product.id, setLine, (row) => ({ ...row, name }))
          }}
          placeholder="Nama produk"
        />
      </TableCell>
      <TableCell>
        <Input
          type="number"
          className={cn("text-right tabular-nums", isDirtyPath(`lines.${lineId}.products.${product.id}.plan`) && DIRTY_FIELD_CLASS)}
          value={product.plan}
          onChange={(event) => {
            const plan = parseNumber(event.target.value)
            updateProductField(lineId, product.id, setLine, (row) => ({ ...row, plan }))
          }}
        />
      </TableCell>
      <TableCell>
        <Input
          type="number"
          className={cn("text-right tabular-nums", isDirtyPath(`lines.${lineId}.products.${product.id}.actual`) && DIRTY_FIELD_CLASS)}
          value={product.actual}
          onChange={(event) => {
            const actual = parseNumber(event.target.value)
            updateProductField(lineId, product.id, setLine, (row) => ({ ...row, actual }))
          }}
        />
      </TableCell>
      <TableCell>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          disabled={isOnlyProduct}
          onClick={() => setLine(lineId, (item) => ({ ...item, products: item.products.filter((row) => row.id !== product.id) }))}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </TableCell>
    </TableRow>
  )
})

const MobileProductRow = memo(function MobileProductRow({
  product,
  lineId,
  lineDatalistId,
  isOnlyProduct,
  isDirtyPath,
  parseNumber,
  setLine,
}: ProductRowProps) {
  return (
    <div className="space-y-3 rounded-lg border p-3">
      <div className="space-y-1.5">
        <Label htmlFor={`product-name-${product.id}`} className="text-xs text-muted-foreground">
          Produk
        </Label>
        <Input
          id={`product-name-${product.id}`}
          className={cn(isDirtyPath(`lines.${lineId}.products.${product.id}.name`) && DIRTY_FIELD_CLASS)}
          list={lineDatalistId}
          value={product.name}
          onChange={(event) => {
            const name = event.target.value
            updateProductField(lineId, product.id, setLine, (row) => ({ ...row, name }))
          }}
          placeholder="Nama produk"
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1.5">
          <Label htmlFor={`product-plan-${product.id}`} className="text-xs text-muted-foreground">
            Plan
          </Label>
          <Input
            id={`product-plan-${product.id}`}
            type="number"
            className={cn("text-right tabular-nums", isDirtyPath(`lines.${lineId}.products.${product.id}.plan`) && DIRTY_FIELD_CLASS)}
            value={product.plan}
            onChange={(event) => {
              const plan = parseNumber(event.target.value)
              updateProductField(lineId, product.id, setLine, (row) => ({ ...row, plan }))
            }}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`product-actual-${product.id}`} className="text-xs text-muted-foreground">
            Actual
          </Label>
          <Input
            id={`product-actual-${product.id}`}
            type="number"
            className={cn("text-right tabular-nums", isDirtyPath(`lines.${lineId}.products.${product.id}.actual`) && DIRTY_FIELD_CLASS)}
            value={product.actual}
            onChange={(event) => {
              const actual = parseNumber(event.target.value)
              updateProductField(lineId, product.id, setLine, (row) => ({ ...row, actual }))
            }}
          />
        </div>
      </div>

      <Button
        type="button"
        variant="ghost"
        className="h-8 w-full justify-center text-destructive hover:text-destructive"
        disabled={isOnlyProduct}
        onClick={() => setLine(lineId, (item) => ({ ...item, products: item.products.filter((row) => row.id !== product.id) }))}
      >
        <Trash2 className="mr-2 h-4 w-4" /> Hapus Produk
      </Button>
    </div>
  )
})

interface DailyReportFormContentProps {
  projectId: string
  reportMonthKey: string
  values: DailyReportValues
  setValues: React.Dispatch<React.SetStateAction<DailyReportValues>>
  isDirty: boolean
  dirtyChangesCount: number
  changedInputsPanelContent: ReactNode
  changesOpen: boolean
  setChangesOpen: (open: boolean) => void
  isMobile: boolean
  canUndo: boolean
  canRedo: boolean
  handleUndo: () => void
  handleRedo: () => void
  isSavingReport: boolean
  handleSaveReport: () => Promise<void>
  isLoadingProdukFromRekap: boolean
  handleLoadProdukFromRekap: () => Promise<void>
  isLoadingBsFromRekap: boolean
  handleLoadBsFromRekap: () => Promise<void>
  activeLines: Array<{ lineNumber: number; lineName: string }>
  rekapStatus: "loading" | "missing" | "date-missing" | "ready"
  rpSource: "update" | "awal"
  setRpSource: (source: "update" | "awal") => void
  productNameSource: "lhp" | "rp"
  setProductNameSource: (source: "lhp" | "rp") => void
  todayDate?: Date
  reportMonthDateRange?: { startDate: Date; endDate: Date } | null
  effectiveMonthEndDate?: Date
  toDateLabel: (dateKey: string) => string
  dateKeyToDate: (dateKey: string) => Date | undefined
  toDateKey: (date: Date) => string
  lineNameMap: Map<number, string>
  activeLine: DailyReportLine | null
  activeLineIndex: number
  activeLineNumber: number | null
  setActiveTab: (tab: string) => void
  lineSwitcherOpen: boolean
  handleLineSwitcherOpenChange: (open: boolean) => void
  lineSearch: string
  setLineSearch: (value: string) => void
  filteredLines: DailyReportLine[]
  hasDirtyLine: (lineId: string) => boolean
  handleSelectLine: (lineNumber: number) => void
  handlePrevLine: () => void
  handleNextLine: () => void
  setLine: (lineId: string, updater: (line: DailyReportLine) => DailyReportLine) => void
  hasDirtyPrefix: (prefix: string) => boolean
  isDirtyPath: (path: string) => boolean
  productNames: string[]
  createEmptyProductRow: () => { id: string; name: string; plan: number; actual: number }
  parseNumber: (value: string) => number
  issueSensors: React.ComponentProps<typeof DndContext>["sensors"]
  handleIssueDragEnd: (event: DragEndEvent) => void
  handleAddIssue: () => void
  handleEditIssue: (issueId: string) => void
  handleDeleteIssue: (issueId: string) => void
}

export const DailyReportFormContent = memo(function DailyReportFormContent({
  projectId,
  reportMonthKey,
  values,
  setValues,
  isDirty,
  dirtyChangesCount,
  changedInputsPanelContent,
  changesOpen,
  setChangesOpen,
  isMobile,
  canUndo,
  canRedo,
  handleUndo,
  handleRedo,
  isSavingReport,
  handleSaveReport,
  isLoadingProdukFromRekap,
  handleLoadProdukFromRekap,
  isLoadingBsFromRekap,
  handleLoadBsFromRekap,
  activeLines,
  rekapStatus,
  rpSource,
  setRpSource,
  productNameSource,
  setProductNameSource,
  todayDate,
  reportMonthDateRange,
  effectiveMonthEndDate,
  toDateLabel,
  dateKeyToDate,
  toDateKey,
  lineNameMap,
  activeLine,
  activeLineIndex,
  activeLineNumber,
  setActiveTab,
  lineSwitcherOpen,
  handleLineSwitcherOpenChange,
  lineSearch,
  setLineSearch,
  filteredLines,
  hasDirtyLine,
  handleSelectLine,
  handlePrevLine,
  handleNextLine,
  setLine,
  hasDirtyPrefix,
  isDirtyPath,
  productNames,
  createEmptyProductRow,
  parseNumber,
  issueSensors,
  handleIssueDragEnd,
  handleAddIssue,
  handleEditIssue,
  handleDeleteIssue,
}: DailyReportFormContentProps) {
  const formatPercentDisplayValue = (value: number): string => {
    if (!Number.isFinite(value)) return "0.00"
    return value.toFixed(2)
  }

  return (
    <Card className="py-4 sm:py-6">
      <CardContent className="space-y-3 px-4 pt-4 sm:space-y-4 sm:px-6 sm:pt-6">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="space-y-1.5">
            <Label>Judul</Label>
            <Input
              value={values.meta.siteTitle}
              className={cn(isDirtyPath("meta.siteTitle") && DIRTY_FIELD_CLASS)}
              onChange={(event) => setValues((prev) => ({ ...prev, meta: { ...prev.meta, siteTitle: event.target.value } }))}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Tanggal</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={cn("w-full justify-start text-left font-normal", isDirtyPath("meta.date") && DIRTY_FIELD_CLASS)}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {toDateLabel(values.meta.date)}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={dateKeyToDate(values.meta.date)}
                  defaultMonth={dateKeyToDate(values.meta.date) ?? reportMonthDateRange?.startDate}
                  disabled={(date) => {
                    if (reportMonthDateRange) {
                      if (date < reportMonthDateRange.startDate || date > reportMonthDateRange.endDate) return true
                    }
                    if (effectiveMonthEndDate && date > effectiveMonthEndDate) return true
                    if (todayDate && date > todayDate) return true
                    return false
                  }}
                  onSelect={(selectedDate) => {
                    if (!selectedDate) return
                    if (reportMonthDateRange) {
                      if (selectedDate < reportMonthDateRange.startDate || selectedDate > reportMonthDateRange.endDate) return
                    }
                    if (effectiveMonthEndDate && selectedDate > effectiveMonthEndDate) return
                    if (todayDate && selectedDate > todayDate) return
                    setValues((prev) => ({
                      ...prev,
                      meta: { ...prev.meta, date: toDateKey(selectedDate) },
                    }))
                  }}
                  initialFocus
                />
              </PopoverContent>
            </Popover>
          </div>
          <div className="space-y-1.5">
            <Label>Nama Produk</Label>
            <Select value={productNameSource} onValueChange={(value) => setProductNameSource(value as "lhp" | "rp")}>
              <SelectTrigger>
                <SelectValue placeholder="Pilih sumber" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="lhp">LHP (Actual)</SelectItem>
                <SelectItem value="rp">RP (Plan)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Sumber RP</Label>
            <Select value={rpSource} onValueChange={(value) => setRpSource(value as "update" | "awal")}>
              <SelectTrigger>
                <SelectValue placeholder="Pilih sumber RP" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="update">RP Update (Default)</SelectItem>
                <SelectItem value="awal">RP Awal</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {rekapStatus !== "ready" ? (
          <Alert variant={rekapStatus === "loading" ? "default" : "destructive"}>
            <AlertTitle>
              {rekapStatus === "loading"
                ? "Memuat Rekap Data"
                : rekapStatus === "date-missing"
                  ? "Tanggal tidak ditemukan"
                  : "Rekap Data belum tersedia"}
            </AlertTitle>
            <AlertDescription>
              {rekapStatus === "loading"
                ? `Menyiapkan data ${rpSource === "awal" ? "RP Awal" : "RP Update"} dan LHP Input FG.`
                : rekapStatus === "date-missing"
                  ? `Tanggal ${values.meta.date} belum ada di Rekap Data. Pastikan file bulan yang sesuai sudah disimpan.`
                  : `Simpan ${rpSource === "awal" ? "RP Awal" : "RP Update"} dan LHP Input FG di tab Input → Rekap Data terlebih dahulu.`}
            </AlertDescription>
          </Alert>
        ) : null}

        {isLoadingProdukFromRekap && rekapStatus === "ready" ? (
          <Alert>
            <AlertTitle className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Memuat data harian
            </AlertTitle>
            <AlertDescription>Mengisi produk dari Rekap Data untuk tanggal {toDateLabel(values.meta.date)}.</AlertDescription>
          </Alert>
        ) : null}

        {activeLines.length === 0 ? (
          <Alert>
            <AlertTitle>LINE belum tersedia</AlertTitle>
            <AlertDescription>Tambahkan LINE aktif di tab Master Line agar form bisa diisi.</AlertDescription>
          </Alert>
        ) : null}

        <div className="grid grid-cols-2 gap-2 lg:flex lg:flex-wrap">
          <Button type="button" variant="outline" size="sm" className="w-full justify-center lg:w-auto" onClick={handleUndo} disabled={!canUndo}>
            <RotateCcw className="h-4 w-4 sm:mr-2" />
            <span className="hidden sm:inline">Undo</span>
          </Button>
          <Button type="button" variant="outline" size="sm" className="w-full justify-center lg:w-auto" onClick={handleRedo} disabled={!canRedo}>
            <RotateCw className="h-4 w-4 sm:mr-2" />
            <span className="hidden sm:inline">Redo</span>
          </Button>
          <Button type="button" variant="outline" size="sm" className="w-full justify-center lg:w-auto" onClick={() => setChangesOpen(true)}>
            <Copy className="h-4 w-4 sm:mr-2" />
            <span className="hidden sm:inline">Perubahan Input</span>
            {isDirty ? <span className="ml-2 h-2 w-2 rounded-full bg-amber-500" /> : null}
            <Badge variant="secondary" className="ml-2 h-5 min-w-5 px-1 text-[10px]">
              {dirtyChangesCount}
            </Badge>
          </Button>
          <Button type="button" className="w-full justify-center lg:w-auto" onClick={() => void handleSaveReport()} disabled={isSavingReport || activeLines.length === 0}>
            <Save className="mr-2 h-4 w-4" /> {isSavingReport ? "Menyimpan..." : "Simpan Report"}
          </Button>
          <Button type="button" variant="outline" className="w-full justify-center lg:w-auto" onClick={() => void handleLoadProdukFromRekap()} disabled={isLoadingProdukFromRekap || rekapStatus !== "ready"}>
            {isLoadingProdukFromRekap ? (
              <span className="inline-flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" /> Memuat Produk
              </span>
            ) : (
              "Load Produk"
            )}
          </Button>
          <Button type="button" variant="outline" className="w-full justify-center lg:w-auto" onClick={() => void handleLoadBsFromRekap()} disabled={isLoadingBsFromRekap}>
            {isLoadingBsFromRekap ? (
              <span className="inline-flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" /> Memuat BS
              </span>
            ) : (
              "Load BS"
            )}
          </Button>
        </div>

        {isMobile ? (
          <Sheet open={changesOpen} onOpenChange={setChangesOpen}>
              <SheetContent side="bottom" className="h-[90svh] overflow-y-auto px-0">
              <SheetHeader>
                <SheetTitle>Perubahan Input</SheetTitle>
                <SheetDescription>Perubahan sejak terakhir simpan report.</SheetDescription>
              </SheetHeader>
              {changedInputsPanelContent}
            </SheetContent>
          </Sheet>
        ) : (
          <Dialog open={changesOpen} onOpenChange={setChangesOpen}>
            <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-3xl">
              <DialogHeader>
                <DialogTitle>Perubahan Input</DialogTitle>
                <DialogDescription>Perubahan sejak terakhir simpan report.</DialogDescription>
              </DialogHeader>
              {changedInputsPanelContent}
            </DialogContent>
          </Dialog>
        )}

        <div className="space-y-3">
          <div className="flex flex-col gap-3 rounded-lg border bg-muted/30 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <Badge variant="secondary">LINE {activeLine ? padLineNumber(activeLine.lineNumber) : "-"}</Badge>
              {activeLine ? <span className="min-w-0 text-sm text-muted-foreground">{lineNameMap.get(activeLine.lineNumber) || "-"}</span> : null}
              <Badge variant="outline">
                {activeLineIndex >= 0 ? activeLineIndex + 1 : 0} / {values.lines.length}
              </Badge>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <Button type="button" variant="outline" size="sm" className="w-full justify-center sm:w-auto" onClick={handlePrevLine} disabled={activeLineIndex <= 0}>
                <ChevronLeft className="h-4 w-4 sm:mr-2" />
                <span className="hidden sm:inline">Prev</span>
              </Button>
              <Button type="button" variant="outline" size="sm" className="w-full justify-center sm:w-auto" onClick={handleNextLine} disabled={activeLineIndex < 0 || activeLineIndex >= values.lines.length - 1}>
                <ChevronRight className="h-4 w-4 sm:mr-2" />
                <span className="hidden sm:inline">Next</span>
              </Button>
              <Button type="button" variant="outline" size="sm" className="w-full justify-center sm:w-auto" onClick={() => handleLineSwitcherOpenChange(true)}>
                <List className="h-4 w-4 sm:mr-2" />
                <span className="hidden sm:inline">Pilih LINE</span>
              </Button>
            </div>
          </div>

          {isMobile ? (
            <Sheet open={lineSwitcherOpen} onOpenChange={handleLineSwitcherOpenChange}>
              <SheetContent side="bottom" className="max-h-[85vh] px-0">
                <SheetHeader>
                  <SheetTitle>Pilih LINE</SheetTitle>
                  <SheetDescription>Pilih line yang ingin diisi.</SheetDescription>
                </SheetHeader>
                <div className="space-y-3 pt-4">
                  <Input placeholder="Cari LINE (contoh: 09 atau Nama Line)" value={lineSearch} onChange={(event) => setLineSearch(event.target.value)} />
                  {filteredLines.length === 0 ? (
                    <p className="text-sm text-muted-foreground">LINE tidak ditemukan.</p>
                  ) : (
                    <ScrollArea className="max-h-[55vh]">
                      <div className="space-y-2 pr-2">
                        {filteredLines.map((line) => {
                          const lineName = lineNameMap.get(line.lineNumber)
                          const isActive = line.lineNumber === activeLineNumber
                          const lineDirty = hasDirtyLine(line.id)
                          return (
                            <Button key={line.id} type="button" variant={isActive ? "default" : "outline"} className="w-full justify-between" onClick={() => handleSelectLine(line.lineNumber)}>
                              <span className="flex items-center gap-2">
                                <span className="font-mono text-xs">LINE {padLineNumber(line.lineNumber)}</span>
                                {lineDirty ? <span className="h-2 w-2 rounded-full bg-amber-500" /> : null}
                                <span className="text-xs text-muted-foreground">{lineName || "-"}</span>
                              </span>
                              {line.isOff ? <Badge variant="outline">OFF</Badge> : null}
                            </Button>
                          )
                        })}
                      </div>
                    </ScrollArea>
                  )}
                </div>
              </SheetContent>
            </Sheet>
          ) : (
            <Dialog open={lineSwitcherOpen} onOpenChange={handleLineSwitcherOpenChange}>
              <DialogContent className="sm:max-w-[520px]">
                <DialogHeader>
                  <DialogTitle>Pilih LINE</DialogTitle>
                  <DialogDescription>Pilih line yang ingin diisi.</DialogDescription>
                </DialogHeader>
                <div className="space-y-3">
                  <Input placeholder="Cari LINE (contoh: 09 atau Nama Line)" value={lineSearch} onChange={(event) => setLineSearch(event.target.value)} />
                  {filteredLines.length === 0 ? (
                    <p className="text-sm text-muted-foreground">LINE tidak ditemukan.</p>
                  ) : (
                    <ScrollArea className="max-h-[60vh]">
                      <div className="space-y-2 pr-2">
                        {filteredLines.map((line) => {
                          const lineName = lineNameMap.get(line.lineNumber)
                          const isActive = line.lineNumber === activeLineNumber
                          const lineDirty = hasDirtyLine(line.id)
                          return (
                            <Button key={line.id} type="button" variant={isActive ? "default" : "outline"} className="w-full justify-between" onClick={() => handleSelectLine(line.lineNumber)}>
                              <span className="flex items-center gap-2">
                                <span className="font-mono text-xs">LINE {padLineNumber(line.lineNumber)}</span>
                                {lineDirty ? <span className="h-2 w-2 rounded-full bg-amber-500" /> : null}
                                <span className="text-xs text-muted-foreground">{lineName || "-"}</span>
                              </span>
                              {line.isOff ? <Badge variant="outline">OFF</Badge> : null}
                            </Button>
                          )
                        })}
                      </div>
                    </ScrollArea>
                  )}
                </div>
              </DialogContent>
            </Dialog>
          )}

          {activeLine ? (
            <Card className="py-4 sm:py-6">
              <CardHeader className="px-4 pb-3 sm:px-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <CardTitle className="text-base">LINE {padLineNumber(activeLine.lineNumber)}</CardTitle>
                    {lineNameMap.get(activeLine.lineNumber) ? <CardDescription>{lineNameMap.get(activeLine.lineNumber)}</CardDescription> : null}
                  </div>
                  <div className={cn("flex items-center gap-2 rounded-md px-2 py-1", isDirtyPath(`lines.${activeLine.id}.isOff`) && DIRTY_FIELD_CLASS)}>
                    <Label htmlFor={`line-off-${activeLine.id}`} className="text-sm">OFF</Label>
                    <Switch id={`line-off-${activeLine.id}`} checked={activeLine.isOff} onCheckedChange={(checked) => setLine(activeLine.id, (item) => ({ ...item, isOff: checked }))} />
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 px-4 sm:px-6">
                {activeLine.isOff ? (
                  <div className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">Line ini OFF. Ubah ke ON untuk menampilkan dan mengedit produk, BS, dan catatan.</div>
                ) : (
                  <>
                    <div className="space-y-2 rounded-md border bg-muted/20 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Label>MP Code LINE</Label>
                          {isDirtyPath(`lines.${activeLine.id}.mpCodes`) ? <span className="h-2 w-2 rounded-full bg-amber-500" /> : null}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline">{activeLine.mpCodes.length} dipilih</Badge>
                          <Button type="button" variant="outline" size="sm" className="w-full sm:w-auto" onClick={() => setActiveTab("mp-management")}>Atur di MP Management</Button>
                        </div>
                      </div>
                      {activeLine.mpCodes.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {activeLine.mpCodes.map((code) => (
                            <Badge key={`${activeLine.id}-selected-${code}`} variant="secondary">
                              <span className="font-mono tabular-nums">{code}</span>
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground">Belum ada MP code aktif. Atur di tab MP Management.</p>
                      )}
                    </div>

                    <Separator />

                    <div className="space-y-2 rounded-md border bg-muted/20 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Label>Produk (Plan/Actual)</Label>
                          {hasDirtyPrefix(`lines.${activeLine.id}.products`) ? <span className="h-2 w-2 rounded-full bg-amber-500" /> : null}
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="w-full sm:w-auto"
                          disabled={isLoadingProdukFromRekap}
                          onClick={() => setLine(activeLine.id, (item) => ({ ...item, products: [...item.products, createEmptyProductRow()] }))}
                        >
                          <Plus className="mr-2 h-4 w-4" /> Tambah Produk
                        </Button>
                      </div>
                      <div className="space-y-3 sm:hidden">
                        {activeLine.products.map((product) => (
                          <MobileProductRow
                            key={product.id}
                            product={product}
                            lineId={activeLine.id}
                            lineDatalistId={`product-list-${activeLine.id}`}
                            isOnlyProduct={activeLine.products.length <= 1}
                            isDirtyPath={isDirtyPath}
                            parseNumber={parseNumber}
                            setLine={setLine}
                          />
                        ))}
                      </div>
                      <ScrollArea className="hidden w-full sm:block">
                        <Table className="w-full table-fixed">
                          <colgroup>
                            <col className="w-[320px] sm:w-[420px] lg:w-[560px]" />
                            <col className="w-[96px] sm:w-[110px]" />
                            <col className="w-[96px] sm:w-[110px]" />
                            <col className="w-[60px]" />
                          </colgroup>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Produk</TableHead>
                              <TableHead className="text-right">Plan</TableHead>
                              <TableHead className="text-right">Actual</TableHead>
                              <TableHead className="w-[80px]">Aksi</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {activeLine.products.map((product) => (
                              <ProductRow
                                key={product.id}
                                product={product}
                                lineId={activeLine.id}
                                lineDatalistId={`product-list-${activeLine.id}`}
                                isOnlyProduct={activeLine.products.length <= 1}
                                isDirtyPath={isDirtyPath}
                                parseNumber={parseNumber}
                                setLine={setLine}
                              />
                            ))}
                          </TableBody>
                        </Table>
                      </ScrollArea>
                      <datalist id={`product-list-${activeLine.id}`}>
                        {productNames.map((item) => (
                          <option key={`${activeLine.id}-${item}`} value={item} />
                        ))}
                      </datalist>
                    </div>

                    <Separator />

                    <div className="grid gap-3 rounded-md border bg-muted/20 p-3 sm:grid-cols-2 md:grid-cols-3">
                      <div className="space-y-1">
                        <Label>BS BB (%)</Label>
                        <Input
                          type="number"
                          className={cn(isDirtyPath(`lines.${activeLine.id}.badstock.bb`) && DIRTY_FIELD_CLASS)}
                          step="0.01"
                          value={formatPercentDisplayValue(activeLine.badstock.bb)}
                          onChange={(event) =>
                            setLine(activeLine.id, (item) => ({
                              ...item,
                              badstock: { ...item.badstock, bb: parseNumber(event.target.value) },
                            }))
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>BS Allu (%)</Label>
                        <Input
                          type="number"
                          className={cn(isDirtyPath(`lines.${activeLine.id}.badstock.allu`) && DIRTY_FIELD_CLASS)}
                          step="0.01"
                          value={formatPercentDisplayValue(activeLine.badstock.allu)}
                          onChange={(event) =>
                            setLine(activeLine.id, (item) => ({
                              ...item,
                              badstock: { ...item.badstock, allu: parseNumber(event.target.value) },
                            }))
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>BS Karton (%)</Label>
                        <Input
                          type="number"
                          className={cn(isDirtyPath(`lines.${activeLine.id}.badstock.karton`) && DIRTY_FIELD_CLASS)}
                          step="0.01"
                          value={formatPercentDisplayValue(activeLine.badstock.karton)}
                          onChange={(event) =>
                            setLine(activeLine.id, (item) => ({
                              ...item,
                              badstock: { ...item.badstock, karton: parseNumber(event.target.value) },
                            }))
                          }
                        />
                      </div>
                    </div>

                    <Separator />

                    <div className="space-y-3 rounded-md border bg-muted/20 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Label>Kendala</Label>
                          {hasDirtyPrefix(`lines.${activeLine.id}.issues`) ? <span className="h-2 w-2 rounded-full bg-amber-500" /> : null}
                        </div>
                        <Button type="button" variant="outline" size="sm" onClick={handleAddIssue}>
                          <Plus className="mr-2 h-4 w-4" /> Tambah Kendala
                        </Button>
                      </div>

                      {activeLine.issues.length === 0 ? (
                        <div className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">Belum ada kendala untuk line ini.</div>
                      ) : (
                        <DndContext sensors={issueSensors} collisionDetection={closestCenter} onDragEnd={handleIssueDragEnd}>
                          <SortableContext items={activeLine.issues.map((issue) => issue.id)} strategy={verticalListSortingStrategy}>
                            <div className="space-y-2">
                              {activeLine.issues.map((issue, index) => (
                                <SortableIssueItem key={issue.id} id={issue.id}>
                                  {({ attributes, listeners }: { attributes: Record<string, unknown>; listeners: Record<string, unknown> }) => (
                                    <div className={cn("rounded-md border p-3", hasDirtyPrefix(`lines.${activeLine.id}.issues.${issue.id}`) && DIRTY_FIELD_CLASS)}>
                                      <div className="flex flex-wrap items-start justify-between gap-2">
                                        <div className="min-w-0 flex-1 space-y-1">
                                          <div className="flex items-center gap-2">
                                            <Badge variant="outline">#{index + 1}</Badge>
                                            <Badge>{issue.category}</Badge>
                                            {hasDirtyPrefix(`lines.${activeLine.id}.issues.${issue.id}`) ? <span className="h-2 w-2 rounded-full bg-amber-500" /> : null}
                                          </div>
                                          <p className="line-clamp-2 text-sm text-muted-foreground">{formatIssueSummary(issue)}</p>
                                        </div>
                                        <div className="flex items-center gap-1">
                                          <Button type="button" size="icon" variant="ghost" {...attributes} {...listeners}>
                                            <GripVertical className="h-4 w-4" />
                                          </Button>
                                          <Button type="button" size="icon" variant="ghost" onClick={() => handleEditIssue(issue.id)}>
                                            <Pencil className="h-4 w-4" />
                                          </Button>
                                          <Button type="button" size="icon" variant="ghost" onClick={() => handleDeleteIssue(issue.id)}>
                                            <Trash2 className="h-4 w-4" />
                                          </Button>
                                        </div>
                                      </div>
                                    </div>
                                  )}
                                </SortableIssueItem>
                              ))}
                            </div>
                          </SortableContext>
                        </DndContext>
                      )}
                    </div>

                    <Separator />

                    <div className="space-y-1">
                      <Label>Catatan Line</Label>
                      <Textarea
                        className={cn(isDirtyPath(`lines.${activeLine.id}.notes`) && DIRTY_FIELD_CLASS)}
                        value={activeLine.notes}
                        onChange={(event) => setLine(activeLine.id, (item) => ({ ...item, notes: event.target.value }))}
                        rows={2}
                      />
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          ) : (
            <Alert>
              <AlertTitle>LINE tidak tersedia</AlertTitle>
              <AlertDescription>Aktifkan minimal satu LINE di Master Line.</AlertDescription>
            </Alert>
          )}
        </div>

        <div className="space-y-1">
          <Label>Catatan Tambahan</Label>
          <Textarea
            className={cn(isDirtyPath("additionalNotes") && DIRTY_FIELD_CLASS)}
            value={values.additionalNotes}
            onChange={(event) => setValues((prev) => ({ ...prev, additionalNotes: event.target.value }))}
            rows={3}
          />
        </div>

        <DailyReportAttachmentsSection
          projectId={projectId}
          reportMonthKey={reportMonthKey}
          values={values}
          setValues={setValues}
          isMobile={isMobile}
          isDirtyPath={isDirtyPath}
        />

      </CardContent>
    </Card>
  )
})
