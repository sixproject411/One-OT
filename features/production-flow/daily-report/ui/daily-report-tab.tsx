"use client"

import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  type DragEndEvent,
  useSensor,
  useSensors,
} from "@dnd-kit/core"
import { CSS } from "@dnd-kit/utilities"
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  arrayMove,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable"
import {
  CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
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
import { toast } from "sonner"
import * as XLSX from "xlsx-js-style"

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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { MpManagement } from "@/features/production-flow/daily-report/ui/mp-management"
import {
  normalizeItemList,
  normalizeMpCodeList,
  saveProductionFlowDailyReportConfigLatest,
  subscribeProductionFlowDailyReportConfigLatest,
} from "@/features/production-flow/daily-report/data/config"
import {
  saveProductionFlowDailyReportDraftLatest,
  subscribeProductionFlowDailyReportDraftLatest,
} from "@/features/production-flow/daily-report/data/draft"
import {
  deleteAllProductionFlowDailyReportReports,
  deleteProductionFlowDailyReportByDate,
  getProductionFlowDailyReportByDate,
  saveProductionFlowDailyReportByDate,
  subscribeProductionFlowDailyReports,
  type ProductionFlowSavedReportItem,
  type ProductionFlowSavedReportListItem,
} from "@/features/production-flow/daily-report/data/reports"
import {
  computeLossOutputCtn,
  computeOvenStopMinutes,
  computeDailyReportTotals,
  createIssueEntry,
  createDefaultDailyReportValues,
  createEmptyLine,
  createOvenStopEntry,
  createEmptyProductRow,
  ISSUE_CATEGORIES,
  MP_CODE_REGEX,
  type DailyReportIssue,
  type DailyReportLine,
  type DailyReportOvenStop,
  type DailyReportValues,
  type IssueCategory,
  validateDailyReportValues,
} from "@/features/production-flow/daily-report/model/schema"
import { subscribeItemMappings, type ItemMapping } from "@/features/production-flow/data/item-mapping-firestore"
import { subscribeLhpInputFgLatest, type LhpInputFgSavedDocument } from "@/features/production-flow/data/lhp-input-fg-firestore"
import { buildPlanVsActualAoa } from "@/features/production-flow/data/plan-vs-actual-builder"
import { subscribeRpWaferLatest, type RpWaferSavedDocument } from "@/features/production-flow/data/rp-wafer-firestore"
import { subscribeBpRekapBsLatest, type BpRekapBsSavedDocument } from "@/features/production-flow/data/bp-rekap-bs-firestore"
import { subscribeEepePershiftMonthlyLatest, type EepePershiftSavedDocument } from "@/features/production-flow/data/eepe-pershift-monthly-firestore"
import { useMasterLines } from "@/features/production-flow/hooks/use-master-lines"
import { useMasterMesins } from "@/features/production-flow/hooks/use-master-mesins"
import { useIsMobile } from "@/hooks/use-mobile"
import { useAuth } from "@/lib/firebase/auth-context"
import { cn } from "@/lib/utils"

interface DailyReportTabProps {
  projectId: string
}

interface DirtyChangeItem {
  id: string
  label: string
  rawPath: string
  lineNumber?: number
}

const AUTOSAVE_MS = 700
const UNDO_LIMIT = 30
const UNDO_DEBOUNCE_MS = 500
const DIRTY_FIELD_CLASS = "ring-1 ring-amber-500/40 bg-amber-500/10"

function cloneDailyReportValues(values: DailyReportValues): DailyReportValues {
  if (typeof structuredClone === "function") {
    return structuredClone(values)
  }
  return JSON.parse(JSON.stringify(values)) as DailyReportValues
}

function createValuesHistorySignature(values: DailyReportValues): string {
  return JSON.stringify(values, (_key, value) => {
    if (typeof value === "number" && Number.isNaN(value)) return null
    return value
  })
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  const tagName = target.tagName.toLowerCase()
  return tagName === "input" || tagName === "textarea" || tagName === "select"
}

function isSameStringArray(left: string[], right: string[]): boolean {
  if (left.length !== right.length) return false
  return left.every((value, index) => value === right[index])
}

function isSameNumber(left: number, right: number): boolean {
  return Number(left) === Number(right)
}

function pushDirtyChange(
  changes: DirtyChangeItem[],
  id: string,
  label: string,
  rawPath: string,
  lineNumber?: number,
): void {
  changes.push({ id, label, rawPath, lineNumber })
}

function buildDirtyChanges(base: DailyReportValues, current: DailyReportValues): DirtyChangeItem[] {
  const changes: DirtyChangeItem[] = []

  if (base.meta.siteTitle !== current.meta.siteTitle) {
    pushDirtyChange(changes, "meta-site-title", "Meta > Judul", "meta.siteTitle")
  }
  if (base.meta.date !== current.meta.date) {
    pushDirtyChange(changes, "meta-date", "Meta > Tanggal", "meta.date")
  }
  if (base.additionalNotes !== current.additionalNotes) {
    pushDirtyChange(changes, "additional-notes", "Additional Notes", "additionalNotes")
  }

  const baseLineMap = new Map(base.lines.map((line) => [line.id, line]))
  const currentLineMap = new Map(current.lines.map((line) => [line.id, line]))

  current.lines.forEach((line, lineIndex) => {
    const baseLine = baseLineMap.get(line.id)
    const lineLabel = `LINE ${padLineNumber(line.lineNumber)}`
    if (!baseLine) {
      pushDirtyChange(changes, `line-added-${line.id}`, `${lineLabel} > Ditambahkan`, `lines.${line.id}`, line.lineNumber)
      return
    }

    if (baseLine.lineNumber !== line.lineNumber) {
      pushDirtyChange(
        changes,
        `line-number-${line.id}`,
        `${lineLabel} > Nomor LINE`,
        `lines.${line.id}.lineNumber`,
        line.lineNumber,
      )
    }
    if (baseLine.isOff !== line.isOff) {
      pushDirtyChange(changes, `line-off-${line.id}`, `${lineLabel} > Status OFF`, `lines.${line.id}.isOff`, line.lineNumber)
    }

    const sortedBaseMpCodes = [...baseLine.mpCodes].sort((a, b) => a.localeCompare(b))
    const sortedCurrentMpCodes = [...line.mpCodes].sort((a, b) => a.localeCompare(b))
    if (!isSameStringArray(sortedBaseMpCodes, sortedCurrentMpCodes)) {
      pushDirtyChange(changes, `line-mp-${line.id}`, `${lineLabel} > MP Codes`, `lines.${line.id}.mpCodes`, line.lineNumber)
    }

    if (!isSameNumber(baseLine.badstock.bb, line.badstock.bb)) {
      pushDirtyChange(changes, `line-bb-${line.id}`, `${lineLabel} > BS BB`, `lines.${line.id}.badstock.bb`, line.lineNumber)
    }
    if (!isSameNumber(baseLine.badstock.allu, line.badstock.allu)) {
      pushDirtyChange(changes, `line-allu-${line.id}`, `${lineLabel} > BS Allu`, `lines.${line.id}.badstock.allu`, line.lineNumber)
    }
    if (!isSameNumber(baseLine.badstock.karton, line.badstock.karton)) {
      pushDirtyChange(
        changes,
        `line-karton-${line.id}`,
        `${lineLabel} > BS Karton`,
        `lines.${line.id}.badstock.karton`,
        line.lineNumber,
      )
    }

    if (baseLine.notes !== line.notes) {
      pushDirtyChange(changes, `line-notes-${line.id}`, `${lineLabel} > Catatan Line`, `lines.${line.id}.notes`, line.lineNumber)
    }

    const baseProducts = new Map(baseLine.products.map((product) => [product.id, product]))
    const currentProducts = new Map(line.products.map((product) => [product.id, product]))

    line.products.forEach((product, productIndex) => {
      const baseProduct = baseProducts.get(product.id)
      const productLabel = `${lineLabel} > Produk #${productIndex + 1}`
      if (!baseProduct) {
        pushDirtyChange(changes, `product-added-${product.id}`, `${productLabel} > Ditambahkan`, `lines.${line.id}.products.${product.id}`, line.lineNumber)
        pushDirtyChange(changes, `product-name-${product.id}`, `${productLabel} > Nama`, `lines.${line.id}.products.${product.id}.name`, line.lineNumber)
        pushDirtyChange(changes, `product-plan-${product.id}`, `${productLabel} > Plan`, `lines.${line.id}.products.${product.id}.plan`, line.lineNumber)
        pushDirtyChange(changes, `product-actual-${product.id}`, `${productLabel} > Actual`, `lines.${line.id}.products.${product.id}.actual`, line.lineNumber)
        return
      }

      if (baseProduct.name !== product.name) {
        pushDirtyChange(changes, `product-name-${product.id}`, `${productLabel} > Nama`, `lines.${line.id}.products.${product.id}.name`, line.lineNumber)
      }
      if (!isSameNumber(baseProduct.plan, product.plan)) {
        pushDirtyChange(changes, `product-plan-${product.id}`, `${productLabel} > Plan`, `lines.${line.id}.products.${product.id}.plan`, line.lineNumber)
      }
      if (!isSameNumber(baseProduct.actual, product.actual)) {
        pushDirtyChange(changes, `product-actual-${product.id}`, `${productLabel} > Actual`, `lines.${line.id}.products.${product.id}.actual`, line.lineNumber)
      }
    })

    baseLine.products.forEach((product) => {
      if (!currentProducts.has(product.id)) {
        pushDirtyChange(
          changes,
          `product-removed-${product.id}`,
          `${lineLabel} > Produk Dihapus`,
          `lines.${line.id}.products.${product.id}`,
          line.lineNumber,
        )
      }
    })

    const baseIssues = new Map(baseLine.issues.map((issue) => [issue.id, issue]))
    const currentIssues = new Map(line.issues.map((issue) => [issue.id, issue]))

    line.issues.forEach((issue, issueIndex) => {
      const baseIssue = baseIssues.get(issue.id)
      const issueLabel = `${lineLabel} > Kendala #${issueIndex + 1}`
      if (!baseIssue) {
        pushDirtyChange(changes, `issue-added-${issue.id}`, `${issueLabel} > Ditambahkan`, `lines.${line.id}.issues.${issue.id}`, line.lineNumber)
        return
      }

      if (baseIssue.category !== issue.category) {
        pushDirtyChange(changes, `issue-category-${issue.id}`, `${issueLabel} > Kategori`, `lines.${line.id}.issues.${issue.id}.category`, line.lineNumber)
      }
      if (baseIssue.mpCode !== issue.mpCode) {
        pushDirtyChange(changes, `issue-mp-${issue.id}`, `${issueLabel} > MP Code`, `lines.${line.id}.issues.${issue.id}.mpCode`, line.lineNumber)
      }
      if (baseIssue.text !== issue.text) {
        pushDirtyChange(changes, `issue-text-${issue.id}`, `${issueLabel} > Deskripsi`, `lines.${line.id}.issues.${issue.id}.text`, line.lineNumber)
      }
      if (baseIssue.ovenTextStart !== issue.ovenTextStart) {
        pushDirtyChange(
          changes,
          `issue-oven-start-${issue.id}`,
          `${issueLabel} > Teks Awal Oven`,
          `lines.${line.id}.issues.${issue.id}.ovenTextStart`,
          line.lineNumber,
        )
      }
      if (baseIssue.ovenTextEnd !== issue.ovenTextEnd) {
        pushDirtyChange(
          changes,
          `issue-oven-end-${issue.id}`,
          `${issueLabel} > Teks Akhir Oven`,
          `lines.${line.id}.issues.${issue.id}.ovenTextEnd`,
          line.lineNumber,
        )
      }

      const baseStops = new Map(baseIssue.ovenStops.map((stop) => [stop.id, stop]))
      const currentStops = new Map(issue.ovenStops.map((stop) => [stop.id, stop]))

      issue.ovenStops.forEach((stop, stopIndex) => {
        const baseStop = baseStops.get(stop.id)
        const stopLabel = `${issueLabel} > Stop #${stopIndex + 1}`
        if (!baseStop) {
          pushDirtyChange(
            changes,
            `issue-stop-added-${stop.id}`,
            `${stopLabel} > Ditambahkan`,
            `lines.${line.id}.issues.${issue.id}.ovenStops.${stop.id}`,
            line.lineNumber,
          )
          return
        }

        if (baseStop.mode !== stop.mode) {
          pushDirtyChange(
            changes,
            `issue-stop-mode-${stop.id}`,
            `${stopLabel} > Mode`,
            `lines.${line.id}.issues.${issue.id}.ovenStops.${stop.id}.mode`,
            line.lineNumber,
          )
        }
        if (baseStop.showStopOvenText !== stop.showStopOvenText) {
          pushDirtyChange(
            changes,
            `issue-stop-show-${stop.id}`,
            `${stopLabel} > Tampilkan Stop Oven`,
            `lines.${line.id}.issues.${issue.id}.ovenStops.${stop.id}.showStopOvenText`,
            line.lineNumber,
          )
        }
        if (!isSameNumber(baseStop.targetPerHourCtn ?? 0, stop.targetPerHourCtn ?? 0)) {
          pushDirtyChange(
            changes,
            `issue-stop-target-${stop.id}`,
            `${stopLabel} > Target/Jam`,
            `lines.${line.id}.issues.${issue.id}.ovenStops.${stop.id}.targetPerHourCtn`,
            line.lineNumber,
          )
        }
        if (baseStop.reason !== stop.reason) {
          pushDirtyChange(
            changes,
            `issue-stop-reason-${stop.id}`,
            `${stopLabel} > Alasan`,
            `lines.${line.id}.issues.${issue.id}.ovenStops.${stop.id}.reason`,
            line.lineNumber,
          )
        }

        if (stop.mode === "minutes") {
          const baseMinutes = baseStop.mode === "minutes" ? baseStop.minutes ?? 0 : 0
          if (!isSameNumber(baseMinutes, stop.minutes ?? 0)) {
            pushDirtyChange(
              changes,
              `issue-stop-minutes-${stop.id}`,
              `${stopLabel} > Menit`,
              `lines.${line.id}.issues.${issue.id}.ovenStops.${stop.id}.minutes`,
              line.lineNumber,
            )
          }
        } else {
          const baseStart = baseStop.mode === "range" ? baseStop.start : ""
          const baseEnd = baseStop.mode === "range" ? baseStop.end : ""
          if (baseStart !== stop.start) {
            pushDirtyChange(
              changes,
              `issue-stop-start-${stop.id}`,
              `${stopLabel} > Jam Mulai`,
              `lines.${line.id}.issues.${issue.id}.ovenStops.${stop.id}.start`,
              line.lineNumber,
            )
          }
          if (baseEnd !== stop.end) {
            pushDirtyChange(
              changes,
              `issue-stop-end-${stop.id}`,
              `${stopLabel} > Jam Selesai`,
              `lines.${line.id}.issues.${issue.id}.ovenStops.${stop.id}.end`,
              line.lineNumber,
            )
          }
        }
      })

      baseIssue.ovenStops.forEach((stop) => {
        if (!currentStops.has(stop.id)) {
          pushDirtyChange(
            changes,
            `issue-stop-removed-${stop.id}`,
            `${issueLabel} > Stop Dihapus`,
            `lines.${line.id}.issues.${issue.id}.ovenStops.${stop.id}`,
            line.lineNumber,
          )
        }
      })
    })

    baseLine.issues.forEach((issue) => {
      if (!currentIssues.has(issue.id)) {
        pushDirtyChange(changes, `issue-removed-${issue.id}`, `${lineLabel} > Kendala Dihapus`, `lines.${line.id}.issues.${issue.id}`, line.lineNumber)
      }
    })

    if (base.lines[lineIndex] && base.lines[lineIndex].id !== line.id) {
      pushDirtyChange(changes, `line-order-${line.id}`, `${lineLabel} > Urutan LINE`, `lines.${line.id}.order`, line.lineNumber)
    }
  })

  base.lines.forEach((line) => {
    if (!currentLineMap.has(line.id)) {
      pushDirtyChange(changes, `line-removed-${line.id}`, `LINE ${padLineNumber(line.lineNumber)} > Dihapus`, `lines.${line.id}`, line.lineNumber)
    }
  })

  return changes
}

function parseNumber(value: string): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function padLineNumber(value: number): string {
  return String(value).padStart(2, "0")
}

type PlanVsActualCell = string | number | Date | null

function parseDateKeyFromCell(value: PlanVsActualCell, fallbackYear: number): string | null {
  if (value == null) return null
  if (value instanceof Date) return toDateKey(value)

  const raw = String(value).trim()
  if (!raw) return null

  let match = raw.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})$/)
  if (match) {
    const year = Number(match[1])
    const month = Number(match[2])
    const day = Number(match[3])
    if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null
    return toDateKey(new Date(Date.UTC(year, month - 1, day)))
  }

  match = raw.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/)
  if (match) {
    const day = Number(match[1])
    const month = Number(match[2])
    const year = Number(match[3])
    if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null
    return toDateKey(new Date(Date.UTC(year, month - 1, day)))
  }

  match = raw.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{2})$/)
  if (match) {
    const day = Number(match[1])
    const month = Number(match[2])
    const year = 2000 + Number(match[3])
    if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null
    return toDateKey(new Date(Date.UTC(year, month - 1, day)))
  }

  match = raw.match(/^(\d{1,2})[\/-](\d{1,2})$/)
  if (match) {
    const day = Number(match[1])
    const month = Number(match[2])
    if (!Number.isFinite(month) || !Number.isFinite(day)) return null
    return toDateKey(new Date(Date.UTC(fallbackYear, month - 1, day)))
  }

  return null
}

function toNumeric(value: PlanVsActualCell): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0
  if (value == null) return 0
  const raw = String(value).replace(/,/g, "").trim()
  if (!raw || raw === "-" || raw === "—") return 0
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? parsed : 0
}

function normalizeCellText(value: PlanVsActualCell): string {
  if (value == null) return ""
  return String(value).trim().replace(/\s+/g, " ").toUpperCase()
}

function findDateColumnIndex(aoa: PlanVsActualCell[][], dateKey: string): number {
  if (aoa.length === 0) return -1
  const tglRow = aoa[0]
  const fallbackYear = dateKeyToDate(dateKey)?.getFullYear() ?? new Date().getFullYear()
  for (let col = 0; col < tglRow.length; col += 1) {
    const cellDateKey = parseDateKeyFromCell(tglRow[col] ?? null, fallbackYear)
    if (cellDateKey === dateKey) return col
  }
  return -1
}

function getBpDailyValue(
  aoa: PlanVsActualCell[][],
  dateKey: string,
  lineNumber: number,
  info: string,
  item: string,
): number | null {
  if (aoa.length < 4) return null
  const dateCol = findDateColumnIndex(aoa, dateKey)
  if (dateCol < 0) return null
  const targetLine = padLineNumber(lineNumber)
  const targetInfo = normalizeCellText(info)
  const targetItem = normalizeCellText(item)

  for (const row of aoa.slice(3)) {
    const lineCell = normalizeCellText(row[0] ?? null)
    if (!lineCell || lineCell !== targetLine) continue
    const infoCell = normalizeCellText(row[2] ?? null)
    if (infoCell !== targetInfo) continue
    const itemCell = normalizeCellText(row[3] ?? null)
    if (itemCell !== targetItem) continue
    const value = toNumeric(row[dateCol] ?? null)
    return Number.isFinite(value) ? value : null
  }

  return null
}

function getEepeDailyValue(
  aoa: PlanVsActualCell[][],
  dateKey: string,
  lineNumber: number,
  metric: string,
): number | null {
  if (aoa.length < 4) return null
  const dateCol = findDateColumnIndex(aoa, dateKey)
  if (dateCol < 0) return null
  const targetLine = padLineNumber(lineNumber)
  const targetMetric = normalizeCellText(metric)

  for (const row of aoa.slice(3)) {
    const lineCell = normalizeCellText(row[0] ?? null)
    if (!lineCell || lineCell !== targetLine) continue
    const metricCell = normalizeCellText(row[1] ?? null)
    if (metricCell !== targetMetric) continue
    const value = toNumeric(row[dateCol] ?? null)
    return Number.isFinite(value) ? value : null
  }

  return null
}

function computeRatioPercent(numerator: number | null, denominator: number | null): number | null {
  if (numerator === null || denominator === null || denominator <= 0) return null
  const pct = (numerator / denominator) * 100
  if (!Number.isFinite(pct)) return null
  return Number(pct.toFixed(2))
}

function findDailyColumnPair(aoa: PlanVsActualCell[][], dateKey: string): { planCol: number; actualCol: number } | null {
  if (aoa.length < 3) return null
  const tglRow = aoa[0]
  const headerRow = aoa[2]
  const fallbackYear = dateKeyToDate(dateKey)?.getFullYear() ?? new Date().getFullYear()

  for (let col = 0; col < headerRow.length - 1; col += 1) {
    if (String(headerRow[col] ?? "").trim() !== "Plan") continue
    if (String(headerRow[col + 1] ?? "").trim() !== "Actual") continue

    const cellDateKey = parseDateKeyFromCell(tglRow[col] ?? null, fallbackYear)
    if (!cellDateKey) continue
    if (cellDateKey === dateKey) return { planCol: col, actualCol: col + 1 }
  }

  return null
}

function listDailyColumnPairsUpToDate(
  aoa: PlanVsActualCell[][],
  endDateKey: string,
): Array<{ dateKey: string; planCol: number; actualCol: number }> {
  if (aoa.length < 3) return []
  const tglRow = aoa[0]
  const headerRow = aoa[2]
  const fallbackYear = dateKeyToDate(endDateKey)?.getFullYear() ?? new Date().getFullYear()
  const pairs: Array<{ dateKey: string; planCol: number; actualCol: number }> = []

  for (let col = 0; col < headerRow.length - 1; col += 1) {
    if (String(headerRow[col] ?? "").trim() !== "Plan") continue
    if (String(headerRow[col + 1] ?? "").trim() !== "Actual") continue

    const cellDateKey = parseDateKeyFromCell(tglRow[col] ?? null, fallbackYear)
    if (!cellDateKey) continue
    if (cellDateKey <= endDateKey) {
      pairs.push({ dateKey: cellDateKey, planCol: col, actualCol: col + 1 })
    }
  }

  return pairs
}

function toDateLabel(dateKey: string): string {
  if (!dateKey) return "-"
  const [year, month, day] = dateKey.split("-")
  if (!year || !month || !day) return dateKey
  return `${day}/${month}/${year}`
}

function dateKeyToDate(dateKey: string): Date | undefined {
  const [yearText, monthText, dayText] = dateKey.split("-")
  const year = Number(yearText)
  const month = Number(monthText)
  const day = Number(dayText)
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return undefined
  return new Date(year, month - 1, day)
}

function toDateKey(date: Date): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
  return formatter.format(date)
}

function formatPct(plan: number, actual: number): string {
  if (plan <= 0 || actual <= 0) return "- %"
  const pct = (actual / plan) * 100
  if (!Number.isFinite(pct)) return "- %"
  return `${pct.toFixed(2)} %`
}

const twoDecimalFormatter = new Intl.NumberFormat("id-ID", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})

function formatFixedTwoDecimals(value: number): string {
  if (!Number.isFinite(value)) return "0"
  return twoDecimalFormatter.format(value)
}

function buildPreviewText(values: DailyReportValues): string {
  const totals = computeDailyReportTotals(values)
  const offLines = values.lines.filter((line) => line.isOff).sort((a, b) => a.lineNumber - b.lineNumber)
  const activeLines = values.lines.filter((line) => !line.isOff).sort((a, b) => a.lineNumber - b.lineNumber)

  const offText = offLines.length > 0
    ? offLines.map((line) => `LINE ${padLineNumber(line.lineNumber)} OFF`).join("\n")
    : ""

  const linesText = activeLines
    .map((line) => {
      const products = line.products
        .filter((item) => item.name.trim())
        .map((item) => `- ${item.name} ${item.plan} / ${item.actual} (${formatPct(item.plan, item.actual)})`)
        .join("\n")
      const issuesText =
        line.issues.length > 0
          ? line.issues.map((issue, index) => `${index + 1}. ${buildIssuePreviewText(issue)}`).join("\n")
          : "1. -"
      return [
        `[LINE ${padLineNumber(line.lineNumber)}] :`,
        products || "- Tidak ada produk",
        `BS BB ${line.badstock.bb.toFixed(2)}% | Allu ${line.badstock.allu.toFixed(2)}% | Karton ${line.badstock.karton.toFixed(2)}%`,
        "Kendala :",
        issuesText,
        line.notes ? `Catatan: ${line.notes}` : "",
      ]
        .filter(Boolean)
        .join("\n")
    })
    .join("\n\n")

  const parts: string[] = [
    values.meta.siteTitle.toUpperCase(),
    `TANGGAL: ${toDateLabel(values.meta.date)}`,
    "",
  ]

  if (offText) {
    parts.push(offText, "")
  }

  if (linesText) {
    parts.push(linesText, "")
  }

  parts.push(
    `TOTAL HARIAN: ${totals.totalPlan} / ${totals.totalActual} (${formatPct(totals.totalPlan, totals.totalActual)})`,
    `BS BB : ${totals.avgBadstockBb.toFixed(2)}%`,
    `BS ALLU : ${totals.avgBadstockAllu.toFixed(2)}%`,
    `BS KARTON : ${totals.avgBadstockKarton.toFixed(2)}%`,
  )

  if (values.additionalNotes) {
    parts.push(`\nCatatan Tambahan:\n${values.additionalNotes}`)
  }

  return parts.join("\n")
}

function buildAccumulationText(
  accumulation: {
    lines: Array<{ lineNumber: number; items: Array<{ name: string; plan: number; actual: number }> }>
    totalPlan: number
    totalActual: number
  } | null,
  endDateKey: string,
): string {
  if (!accumulation || accumulation.lines.length === 0) return ""
  const [year, month] = endDateKey.split("-")
  const startLabel = year && month ? `01/${month}/${year}` : "01/--/----"

  const linesText = accumulation.lines
    .map((line) => {
      const header = `[LINE ${padLineNumber(line.lineNumber)}] :`
      const products = line.items
        .map((item) => `${item.name} ${item.plan} / ${item.actual} (${formatPct(item.plan, item.actual)})`)
        .join("\n")
      return [header, products].filter(Boolean).join("\n")
    })
    .join("\n\n")

  return [
    `AKUMULASI (${startLabel} - ${toDateLabel(endDateKey)})`,
    "=================================",
    linesText,
    "",
    `TOTAL AKUMULASI: ${accumulation.totalPlan} / ${accumulation.totalActual} (${formatPct(accumulation.totalPlan, accumulation.totalActual)})`,
  ].join("\n")
}

function formatIssueSummary(issue: DailyReportIssue): string {
  if (issue.category === "Oven") {
    if (issue.ovenStops.length === 0) return "[Oven] Belum ada stop"
    const totalMinutes = issue.ovenStops.reduce((sum, stop) => sum + computeOvenStopMinutes(stop), 0)
    return `[Oven] ${issue.ovenStops.length} stop, total ${totalMinutes} menit`
  }
  if (issue.category === "MP") {
    return issue.mpCode ? `[${issue.mpCode}] ${issue.text || "-"}` : `[MP] ${issue.text || "-"}`
  }
  if (issue.category === "Sheet" || issue.category === "Book") {
    return `[${issue.category}] ${issue.text || "-"}`
  }
  return issue.text || "-"
}

function buildIssuePreviewText(issue: DailyReportIssue): string {
  if (issue.category === "Other") return issue.text || "-"

  if (issue.category === "Oven") {
    const parts: string[] = []
    if (issue.ovenTextStart.trim()) parts.push(issue.ovenTextStart.trim())
    for (const stop of issue.ovenStops) {
      const stopMinutes = computeOvenStopMinutes(stop)
      const stopText = stop.showStopOvenText ? `stop oven ${stopMinutes} menit` : `${stopMinutes} menit`
      const loss = computeLossOutputCtn(stopMinutes, stop.targetPerHourCtn)
      const segmentParts = [stopText]
      if (stop.reason.trim()) segmentParts.push(stop.reason.trim())
      segmentParts.push(`loss output ${formatFixedTwoDecimals(loss)} ctn`)
      parts.push(segmentParts.join(" "))
    }
    if (issue.ovenTextEnd.trim()) {
      parts.push(issue.ovenTextEnd.trim())
    } else if (issue.text.trim()) {
      parts.push(issue.text.trim())
    }
    return `[Oven] ${parts.join(", ") || "-"}`
  }

  if (issue.category === "MP") {
    return issue.mpCode ? `[${issue.mpCode}] ${issue.text || "-"}` : `[MP] ${issue.text || "-"}`
  }

  return `[${issue.category}] ${issue.text || "-"}`
}

function SortableIssueItem({
  id,
  disabled,
  children,
}: {
  id: string
  disabled?: boolean
  children: (dragHandleProps: { attributes: Record<string, unknown>; listeners: Record<string, unknown> }) => ReactNode
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled })
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={isDragging ? "opacity-70" : undefined}
    >
      {children({
        attributes: attributes as unknown as Record<string, unknown>,
        listeners: listeners as unknown as Record<string, unknown>,
      })}
    </div>
  )
}

function mergeLinesWithMaster(
  masterLines: { lineNumber: number }[],
  existingLines: DailyReportLine[],
): DailyReportLine[] {
  if (masterLines.length === 0) {
    return existingLines.length === 0 ? existingLines : []
  }

  const isSameOrder =
    masterLines.length === existingLines.length &&
    masterLines.every((line, index) => existingLines[index]?.lineNumber === line.lineNumber)
  if (isSameOrder) return existingLines

  const lineMap = new Map(existingLines.map((line) => [line.lineNumber, line]))
  return masterLines.map((line) => lineMap.get(line.lineNumber) ?? createEmptyLine(line.lineNumber))
}

export function DailyReportTab({ projectId }: DailyReportTabProps) {
  const { user, userProfile } = useAuth()
  const { activeLines, loading: linesLoading, error: linesError } = useMasterLines(projectId)
  const { activeMesins } = useMasterMesins(projectId)

  const [values, setValues] = useState<DailyReportValues>(createDefaultDailyReportValues)
  const [productNames, setProductNames] = useState<string[]>([])
  const [savedReports, setSavedReports] = useState<ProductionFlowSavedReportListItem[]>([])
  const [savedReportsStatus, setSavedReportsStatus] = useState<"syncing" | "idle" | "error">("syncing")
  const [savedSearch, setSavedSearch] = useState("")
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null)
  const [selectedReport, setSelectedReport] = useState<ProductionFlowSavedReportItem | null>(null)
  const [isLoadingDetail, setIsLoadingDetail] = useState(false)
  const [isDeletingSingle, setIsDeletingSingle] = useState(false)
  const [isDeletingAll, setIsDeletingAll] = useState(false)
  const [deleteSingleOpen, setDeleteSingleOpen] = useState(false)
  const [deleteAllOpen, setDeleteAllOpen] = useState(false)
  const [deleteAllConfirmText, setDeleteAllConfirmText] = useState("")
  const [isLoading, setIsLoading] = useState(true)
  const [isSavingDraft, setIsSavingDraft] = useState(false)
  const [isSavingReport, setIsSavingReport] = useState(false)
  const [errors, setErrors] = useState<string[]>([])
  const [configInputProduct, setConfigInputProduct] = useState("")
  const [activeTab, setActiveTab] = useState("form")
  const [activeLineNumber, setActiveLineNumber] = useState<number | null>(null)
  const [lineSwitcherOpen, setLineSwitcherOpen] = useState(false)
  const [issueEditorOpen, setIssueEditorOpen] = useState(false)
  const [editingIssueId, setEditingIssueId] = useState<string | null>(null)
  const [lineSearch, setLineSearch] = useState("")
  const [productNameSource, setProductNameSource] = useState<"lhp" | "rp">("lhp")
  const [rpData, setRpData] = useState<RpWaferSavedDocument | null>(null)
  const [lhpData, setLhpData] = useState<LhpInputFgSavedDocument | null>(null)
  const [bpData, setBpData] = useState<BpRekapBsSavedDocument | null>(null)
  const [eepeData, setEepeData] = useState<EepePershiftSavedDocument | null>(null)
  const [mappings, setMappings] = useState<ItemMapping[]>([])
  const [rpLoading, setRpLoading] = useState(true)
  const [lhpLoading, setLhpLoading] = useState(true)
  const [bpLoading, setBpLoading] = useState(true)
  const [eepeLoading, setEepeLoading] = useState(true)
  const [mappingsLoading, setMappingsLoading] = useState(true)
  const [isLoadingProdukFromRekap, setIsLoadingProdukFromRekap] = useState(false)
  const [isLoadingBsFromRekap, setIsLoadingBsFromRekap] = useState(false)
  const [canUndo, setCanUndo] = useState(false)
  const [canRedo, setCanRedo] = useState(false)
  const [changesOpen, setChangesOpen] = useState(false)
  const [baselineSignature, setBaselineSignature] = useState(() => createValuesHistorySignature(values))

  const isMobile = useIsMobile()

  const skipAutosaveRef = useRef(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hasHydratedDraftRef = useRef(false)
  const undoStackRef = useRef<DailyReportValues[]>([cloneDailyReportValues(values)])
  const undoIndexRef = useRef(0)
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isApplyingUndoRedoRef = useRef(false)
  const lastHistorySignatureRef = useRef(createValuesHistorySignature(values))
  const pendingHistoryResetRef = useRef(false)
  const baselineValuesRef = useRef<DailyReportValues>(cloneDailyReportValues(values))
  const pendingBaselineResetRef = useRef(false)

  const refreshUndoRedoState = useCallback(() => {
    setCanUndo(undoIndexRef.current > 0)
    setCanRedo(undoIndexRef.current >= 0 && undoIndexRef.current < undoStackRef.current.length - 1)
  }, [])

  const resetUndoHistory = useCallback((snapshot: DailyReportValues) => {
    const cloned = cloneDailyReportValues(snapshot)
    undoStackRef.current = [cloned]
    undoIndexRef.current = 0
    lastHistorySignatureRef.current = createValuesHistorySignature(snapshot)
    refreshUndoRedoState()
  }, [refreshUndoRedoState])

  const pushUndoSnapshot = useCallback((snapshot: DailyReportValues) => {
    if (isApplyingUndoRedoRef.current) return
    const signature = createValuesHistorySignature(snapshot)
    if (signature === lastHistorySignatureRef.current) return

    const currentStack = undoStackRef.current.slice(0, undoIndexRef.current + 1)
    currentStack.push(cloneDailyReportValues(snapshot))
    if (currentStack.length > UNDO_LIMIT) {
      currentStack.splice(0, currentStack.length - UNDO_LIMIT)
    }

    undoStackRef.current = currentStack
    undoIndexRef.current = currentStack.length - 1
    lastHistorySignatureRef.current = signature
    refreshUndoRedoState()
  }, [refreshUndoRedoState])

  const flushPendingUndoSnapshot = useCallback(() => {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current)
      undoTimerRef.current = null
    }
    pushUndoSnapshot(values)
  }, [pushUndoSnapshot, values])

  const handleUndo = useCallback(() => {
    flushPendingUndoSnapshot()
    if (undoIndexRef.current <= 0) return

    const nextIndex = undoIndexRef.current - 1
    const snapshot = undoStackRef.current[nextIndex]
    if (!snapshot) return

    isApplyingUndoRedoRef.current = true
    undoIndexRef.current = nextIndex
    lastHistorySignatureRef.current = createValuesHistorySignature(snapshot)
    setValues(cloneDailyReportValues(snapshot))
    refreshUndoRedoState()
    queueMicrotask(() => {
      isApplyingUndoRedoRef.current = false
    })
  }, [flushPendingUndoSnapshot, refreshUndoRedoState])

  const handleRedo = useCallback(() => {
    flushPendingUndoSnapshot()
    if (undoIndexRef.current >= undoStackRef.current.length - 1) return

    const nextIndex = undoIndexRef.current + 1
    const snapshot = undoStackRef.current[nextIndex]
    if (!snapshot) return

    isApplyingUndoRedoRef.current = true
    undoIndexRef.current = nextIndex
    lastHistorySignatureRef.current = createValuesHistorySignature(snapshot)
    setValues(cloneDailyReportValues(snapshot))
    refreshUndoRedoState()
    queueMicrotask(() => {
      isApplyingUndoRedoRef.current = false
    })
  }, [flushPendingUndoSnapshot, refreshUndoRedoState])

  const resetDirtyBaseline = useCallback((snapshot: DailyReportValues) => {
    const cloned = cloneDailyReportValues(snapshot)
    baselineValuesRef.current = cloned
    setBaselineSignature(createValuesHistorySignature(cloned))
  }, [])

  const dirtyChanges = useMemo(
    () => {
      void baselineSignature
      return buildDirtyChanges(baselineValuesRef.current, values)
    },
    [baselineSignature, values],
  )

  const isDirty = dirtyChanges.length > 0
  const dirtyPathSet = useMemo(() => new Set(dirtyChanges.map((change) => change.rawPath)), [dirtyChanges])
  const isDirtyPath = useCallback((path: string) => dirtyPathSet.has(path), [dirtyPathSet])
  const hasDirtyPrefix = useCallback(
    (prefix: string) => dirtyChanges.some((change) => change.rawPath === prefix || change.rawPath.startsWith(`${prefix}.`)),
    [dirtyChanges],
  )
  const hasDirtyLine = useCallback(
    (lineId: string) => hasDirtyPrefix(`lines.${lineId}`),
    [hasDirtyPrefix],
  )

  const handleCopyChanges = useCallback(async () => {
    if (dirtyChanges.length === 0) {
      toast.info("Tidak ada perubahan untuk disalin.")
      return
    }
    const output = dirtyChanges.map((change, index) => `${index + 1}. ${change.label}\n   - Path: ${change.rawPath}`).join("\n")
    try {
      await navigator.clipboard.writeText(output)
      toast.success("Daftar perubahan disalin.")
    } catch {
      toast.error("Gagal menyalin perubahan.")
    }
  }, [dirtyChanges])

  const handleGoToChange = useCallback((lineNumber?: number) => {
    setActiveTab("form")
    if (typeof lineNumber === "number") {
      setActiveLineNumber(lineNumber)
    }
    setChangesOpen(false)
  }, [])

  const changedInputsPanelContent = (
    <div className="space-y-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{dirtyChanges.length} perubahan sejak terakhir simpan report.</p>
        <Button type="button" variant="outline" size="sm" onClick={() => void handleCopyChanges()} disabled={dirtyChanges.length === 0}>
          <Copy className="mr-2 h-4 w-4" /> Salin Perubahan
        </Button>
      </div>

      <ScrollArea className="h-[60vh] pr-3 sm:h-[65vh]">
        {dirtyChanges.length === 0 ? (
          <p className="text-sm text-muted-foreground">Belum ada perubahan.</p>
        ) : (
          <div className="space-y-2">
            {dirtyChanges.map((change, index) => (
              <div key={change.id} className="rounded-md border p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <p className="text-sm font-medium">
                      {index + 1}. {change.label}
                    </p>
                    <p className="font-mono text-xs text-muted-foreground">{change.rawPath}</p>
                  </div>
                  <Button type="button" size="sm" variant="outline" onClick={() => handleGoToChange(change.lineNumber)}>
                    Buka
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </ScrollArea>
    </div>
  )

  useEffect(() => {
    const unsubConfig = subscribeProductionFlowDailyReportConfigLatest(projectId, (config) => {
      if (!config) return
      setProductNames(config.productNames)
    })

    const unsubDraft = subscribeProductionFlowDailyReportDraftLatest(projectId, (draft) => {
      if (hasHydratedDraftRef.current) {
        setIsLoading(false)
        return
      }
      hasHydratedDraftRef.current = true
      if (!draft) {
        setIsLoading(false)
        return
      }
      skipAutosaveRef.current = true
      pendingHistoryResetRef.current = true
      pendingBaselineResetRef.current = true
      setValues(draft.values)
      setIsLoading(false)
      setTimeout(() => {
        skipAutosaveRef.current = false
      }, 100)
    })

    const unsubReports = subscribeProductionFlowDailyReports(
      projectId,
      (items) => {
        setSavedReports(items)
        setSavedReportsStatus("idle")
      },
      () => {
        setSavedReports([])
        setSavedReportsStatus("error")
      },
    )

    return () => {
      unsubConfig()
      unsubDraft()
      unsubReports()
      if (debounceRef.current) clearTimeout(debounceRef.current)
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current)
    }
  }, [projectId])

  useEffect(() => {
    const unsubRp = subscribeRpWaferLatest(
      projectId,
      (data) => {
        setRpData(data)
        setRpLoading(false)
      },
      () => {
        setRpLoading(false)
      },
    )

    const unsubLhp = subscribeLhpInputFgLatest(
      projectId,
      (data) => {
        setLhpData(data)
        setLhpLoading(false)
      },
      () => {
        setLhpLoading(false)
      },
    )

    const unsubMappings = subscribeItemMappings(projectId, (data) => {
      setMappings(data)
      setMappingsLoading(false)
    })

    const unsubBp = subscribeBpRekapBsLatest(
      projectId,
      (data) => {
        setBpData(data)
        setBpLoading(false)
      },
      () => {
        setBpLoading(false)
      },
    )

    const unsubEepe = subscribeEepePershiftMonthlyLatest(
      projectId,
      (data) => {
        setEepeData(data)
        setEepeLoading(false)
      },
      () => {
        setEepeLoading(false)
      },
    )

    return () => {
      unsubRp()
      unsubLhp()
      unsubMappings()
      unsubBp()
      unsubEepe()
    }
  }, [projectId])

  useEffect(() => {
    if (skipAutosaveRef.current || !user) return
    if (debounceRef.current) clearTimeout(debounceRef.current)

    debounceRef.current = setTimeout(async () => {
      setIsSavingDraft(true)
      const result = await saveProductionFlowDailyReportDraftLatest({
        projectId,
        values,
        updatedBy: {
          uid: user.uid,
          fullName: userProfile?.fullName,
        },
      })
      setIsSavingDraft(false)
      if (result.error) toast.error(result.error)
    }, AUTOSAVE_MS)
  }, [projectId, user, userProfile?.fullName, values])

  useEffect(() => {
    if (!pendingBaselineResetRef.current) return
    pendingBaselineResetRef.current = false
    resetDirtyBaseline(values)
  }, [resetDirtyBaseline, values])

  useEffect(() => {
    if (pendingHistoryResetRef.current) {
      pendingHistoryResetRef.current = false
      resetUndoHistory(values)
      return
    }

    if (isApplyingUndoRedoRef.current) return

    if (undoTimerRef.current) clearTimeout(undoTimerRef.current)
    undoTimerRef.current = setTimeout(() => {
      pushUndoSnapshot(values)
      undoTimerRef.current = null
    }, UNDO_DEBOUNCE_MS)

    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current)
    }
  }, [pushUndoSnapshot, resetUndoHistory, values])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return
      if (isEditableElement(event.target)) return

      const key = event.key.toLowerCase()
      if (key === "z" && event.shiftKey) {
        event.preventDefault()
        handleRedo()
        return
      }
      if (key === "z") {
        event.preventDefault()
        handleUndo()
        return
      }
      if (key === "y") {
        event.preventDefault()
        handleRedo()
      }
    }

    window.addEventListener("keydown", onKeyDown)
    return () => {
      window.removeEventListener("keydown", onKeyDown)
    }
  }, [handleRedo, handleUndo])

  useEffect(() => {
    if (!isDirty) return

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ""
    }

    window.addEventListener("beforeunload", handleBeforeUnload)
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload)
    }
  }, [isDirty])

  useEffect(() => {
    if (linesLoading) return
    setValues((prev) => {
      const mergedLines = mergeLinesWithMaster(activeLines, prev.lines)
      if (mergedLines === prev.lines) return prev
      return { ...prev, lines: mergedLines }
    })
  }, [activeLines, linesLoading])

  const mergedAoa = useMemo<PlanVsActualCell[][] | null>(() => {
    if (!rpData || !lhpData) return null
    const result = buildPlanVsActualAoa(rpData.aoa, lhpData.aoa, mappings)
    return result.length > 0 ? (result as PlanVsActualCell[][]) : null
  }, [lhpData, mappings, rpData])

  const dailyColumnPair = useMemo(
    () => (mergedAoa ? findDailyColumnPair(mergedAoa, values.meta.date) : null),
    [mergedAoa, values.meta.date],
  )

  const rekapStatus = useMemo(() => {
    if (rpLoading || lhpLoading || mappingsLoading) return "loading"
    if (!rpData || !lhpData) return "missing"
    if (!mergedAoa || mergedAoa.length === 0) return "missing"
    if (!dailyColumnPair) return "date-missing"
    return "ready"
  }, [dailyColumnPair, lhpData, lhpLoading, mappingsLoading, mergedAoa, rpData, rpLoading])


  const totals = useMemo(() => computeDailyReportTotals(values), [values])
  const lineNameMap = useMemo(
    () => new Map(activeLines.map((line) => [line.lineNumber, line.lineName])),
    [activeLines],
  )
  const accumulation = useMemo(() => {
    if (!mergedAoa) return null
    const pairs = listDailyColumnPairsUpToDate(mergedAoa, values.meta.date)
    if (pairs.length === 0) return null

    const offLineSet = new Set(values.lines.filter((line) => line.isOff).map((line) => line.lineNumber))

    const productsByLine = new Map<number, Map<string, { name: string; plan: number; actual: number }>>()

    for (const row of mergedAoa.slice(3)) {
      const lineLabel = String(row[0] ?? "").trim()
      if (!lineLabel || lineLabel.toUpperCase().startsWith("TOTAL")) continue
      const lineMatch = lineLabel.match(/(\d+)/)
      if (!lineMatch) continue
      const lineNumber = Number(lineMatch[1])
      if (!Number.isFinite(lineNumber)) continue
      if (offLineSet.has(lineNumber)) continue

      const planName = String(row[2] ?? "").trim()
      const actualName = String(row[4] ?? "").trim()
      const name = productNameSource === "lhp" ? actualName || planName : planName || actualName
      if (!name) continue

      let planSum = 0
      let actualSum = 0
      for (const pair of pairs) {
        planSum += toNumeric(row[pair.planCol] ?? null)
        actualSum += toNumeric(row[pair.actualCol] ?? null)
      }
      if (actualSum <= 0) continue

      const lineMap = productsByLine.get(lineNumber) ?? new Map<string, { name: string; plan: number; actual: number }>()
      const key = name.toLowerCase()
      const existing = lineMap.get(key)
      if (existing) {
        existing.plan += planSum
        existing.actual += actualSum
      } else {
        lineMap.set(key, { name, plan: planSum, actual: actualSum })
      }
      productsByLine.set(lineNumber, lineMap)
    }

    const lines = Array.from(productsByLine.entries())
      .map(([lineNumber, itemsMap]) => ({
        lineNumber,
        items: Array.from(itemsMap.values()).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" })),
      }))
      .sort((a, b) => a.lineNumber - b.lineNumber)

    if (lines.length === 0) return null

    let totalPlan = 0
    let totalActual = 0
    for (const line of lines) {
      for (const item of line.items) {
        totalPlan += item.plan
        totalActual += item.actual
      }
    }

    return { lines, totalPlan, totalActual }
  }, [mergedAoa, productNameSource, values.meta.date, values.lines])

  const accumulationText = useMemo(
    () => buildAccumulationText(accumulation, values.meta.date),
    [accumulation, values.meta.date],
  )

  const masterMpCodes = useMemo(
    () => normalizeMpCodeList(activeMesins.map((mesin) => mesin.mesinCode)),
    [activeMesins],
  )

  const previewText = useMemo(() => {
    const base = buildPreviewText(values)
    return accumulationText ? `${base}\n\n${accumulationText}` : base
  }, [accumulationText, values])
  const filteredSavedReports = useMemo(() => {
    const query = savedSearch.trim().toLowerCase()
    if (!query) return savedReports
    return savedReports.filter((report) => {
      const formattedDate = toDateLabel(report.dateKey).toLowerCase()
      const updatedBy = report.updatedBy?.fullName?.toLowerCase() ?? report.updatedBy?.uid?.toLowerCase() ?? ""
      return (
        report.dateKey.toLowerCase().includes(query) ||
        formattedDate.includes(query) ||
        updatedBy.includes(query)
      )
    })
  }, [savedReports, savedSearch])
  const selectedPreviewText = useMemo(() => {
    if (!selectedReport) return ""
    return selectedReport.previewText ?? buildPreviewText(selectedReport.values)
  }, [selectedReport])
  const todayDate = useMemo(() => dateKeyToDate(toDateKey(new Date())), [])

  useEffect(() => {
    if (values.lines.length === 0) {
      if (activeLineNumber !== null) setActiveLineNumber(null)
      return
    }
    if (activeLineNumber === null) {
      setActiveLineNumber(values.lines[0].lineNumber)
      return
    }
    const hasLine = values.lines.some((line) => line.lineNumber === activeLineNumber)
    if (!hasLine) setActiveLineNumber(values.lines[0].lineNumber)
  }, [activeLineNumber, values.lines])

  const activeLineIndex = useMemo(
    () => values.lines.findIndex((line) => line.lineNumber === activeLineNumber),
    [activeLineNumber, values.lines],
  )
  const activeLine = activeLineIndex >= 0 ? values.lines[activeLineIndex] : null
  const activeIssue = useMemo(
    () => activeLine?.issues.find((issue) => issue.id === editingIssueId) ?? null,
    [activeLine?.issues, editingIssueId],
  )
  const availableLineMpCodes = useMemo(() => {
    if (!activeLine) return []
    return normalizeMpCodeList([...masterMpCodes, ...activeLine.mpCodes])
  }, [activeLine, masterMpCodes])
  const issueMpCodeOptions = useMemo(() => {
    if (!activeLine) return []
    return normalizeMpCodeList(activeLine.mpCodes)
  }, [activeLine])
  const issueSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const filteredLines = useMemo(() => {
    const query = lineSearch.trim().toLowerCase()
    if (!query) return values.lines
    return values.lines.filter((line) => {
      const lineName = lineNameMap.get(line.lineNumber) ?? ""
      return padLineNumber(line.lineNumber).includes(query) || lineName.toLowerCase().includes(query)
    })
  }, [lineNameMap, lineSearch, values.lines])

  const setLine = (lineId: string, updater: (line: DailyReportLine) => DailyReportLine) => {
    setValues((prev) => ({
      ...prev,
      lines: prev.lines.map((line) => (line.id === lineId ? updater(line) : line)),
    }))
  }

  const updateActiveIssue = (updater: (issue: DailyReportIssue) => DailyReportIssue) => {
    if (!activeLine || !activeIssue) return
    setLine(activeLine.id, (line) => ({
      ...line,
      issues: line.issues.map((issue) => (issue.id === activeIssue.id ? updater(issue) : issue)),
    }))
  }

  useEffect(() => {
    if (!issueEditorOpen) return
    if (!activeLine || !activeIssue) {
      setIssueEditorOpen(false)
      setEditingIssueId(null)
    }
  }, [activeIssue, activeLine, issueEditorOpen])

  const handleToggleLineMpCode = (code: string) => {
    if (!activeLine) return
    const normalizedCode = code.trim().toUpperCase()
    if (!MP_CODE_REGEX.test(normalizedCode)) return

    setLine(activeLine.id, (line) => {
      const alreadySelected = line.mpCodes.includes(normalizedCode)
      const nextMpCodes = alreadySelected
        ? line.mpCodes.filter((item) => item !== normalizedCode)
        : normalizeMpCodeList([...line.mpCodes, normalizedCode])

      if (!alreadySelected) {
        return { ...line, mpCodes: nextMpCodes }
      }

      let clearedCount = 0
      const nextIssues = line.issues.map((issue) => {
        if (issue.category !== "MP" || issue.mpCode !== normalizedCode) return issue
        clearedCount += 1
        return { ...issue, mpCode: "" }
      })

      if (clearedCount > 0) {
        toast.info(`${clearedCount} kendala MP dibersihkan karena ${normalizedCode} dihapus dari LINE.`)
      }

      return {
        ...line,
        mpCodes: nextMpCodes,
        issues: nextIssues,
      }
    })
  }

  const handleAddIssue = () => {
    if (!activeLine) return
    const nextIssue = createIssueEntry()
    setLine(activeLine.id, (line) => ({
      ...line,
      issues: [...line.issues, nextIssue],
    }))
    setEditingIssueId(nextIssue.id)
    setIssueEditorOpen(true)
  }

  const handleDeleteIssue = (issueId: string) => {
    if (!activeLine) return
    setLine(activeLine.id, (line) => ({
      ...line,
      issues: line.issues.filter((issue) => issue.id !== issueId),
    }))
    if (editingIssueId === issueId) {
      setIssueEditorOpen(false)
      setEditingIssueId(null)
    }
  }

  const handleEditIssue = (issueId: string) => {
    setEditingIssueId(issueId)
    setIssueEditorOpen(true)
  }

  const handleIssueDragEnd = (event: DragEndEvent) => {
    if (!activeLine) return
    const { active, over } = event
    if (!over || active.id === over.id) return

    setLine(activeLine.id, (line) => {
      const oldIndex = line.issues.findIndex((issue) => issue.id === active.id)
      const newIndex = line.issues.findIndex((issue) => issue.id === over.id)
      if (oldIndex < 0 || newIndex < 0) return line
      return {
        ...line,
        issues: arrayMove(line.issues, oldIndex, newIndex),
      }
    })
  }

  const handleIssueCategoryChange = (nextCategory: IssueCategory) => {
    updateActiveIssue((issue) => {
      if (nextCategory === issue.category) return issue
      if (nextCategory === "Oven") {
        return {
          ...issue,
          category: "Oven",
          mpCode: "",
          ovenStops: issue.ovenStops.length > 0 ? issue.ovenStops : [createOvenStopEntry()],
          ovenTextStart: issue.ovenTextStart,
          ovenTextEnd: issue.ovenTextEnd || issue.text,
          text: "",
        }
      }
      return {
        ...issue,
        category: nextCategory,
        mpCode: nextCategory === "MP" ? issue.mpCode : "",
        ovenStops: [],
        ovenTextStart: "",
        ovenTextEnd: "",
        text: issue.text || issue.ovenTextEnd,
      }
    })
  }

  const handleAddOvenStop = () => {
    updateActiveIssue((issue) => {
      if (issue.category !== "Oven") return issue
      return {
        ...issue,
        ovenStops: [...issue.ovenStops, createOvenStopEntry()],
      }
    })
  }

  const handleRemoveOvenStop = (stopId: string) => {
    updateActiveIssue((issue) => {
      if (issue.category !== "Oven") return issue
      return {
        ...issue,
        ovenStops: issue.ovenStops.filter((stop) => stop.id !== stopId),
      }
    })
  }

  const handleUpdateOvenStop = (stopId: string, updater: (stop: DailyReportOvenStop) => DailyReportOvenStop) => {
    updateActiveIssue((issue) => {
      if (issue.category !== "Oven") return issue
      return {
        ...issue,
        ovenStops: issue.ovenStops.map((stop) => (stop.id === stopId ? updater(stop) : stop)),
      }
    })
  }

  const handleLineSwitcherOpenChange = (open: boolean) => {
    setLineSwitcherOpen(open)
    if (!open) setLineSearch("")
  }

  const handleSelectLine = (lineNumber: number) => {
    setActiveLineNumber(lineNumber)
    handleLineSwitcherOpenChange(false)
  }

  const handlePrevLine = () => {
    if (activeLineIndex <= 0) return
    setActiveLineNumber(values.lines[activeLineIndex - 1].lineNumber)
  }

  const handleNextLine = () => {
    if (activeLineIndex < 0 || activeLineIndex >= values.lines.length - 1) return
    setActiveLineNumber(values.lines[activeLineIndex + 1].lineNumber)
  }

  const handleSaveReport = async () => {
    const nextErrors = validateDailyReportValues(values)
    setErrors(nextErrors)
    if (nextErrors.length > 0) {
      toast.error("Periksa data form sebelum simpan report.")
      return
    }

    if (!user) {
      toast.error("Sesi user tidak ditemukan.")
      return
    }

    setIsSavingReport(true)
    const result = await saveProductionFlowDailyReportByDate({
      projectId,
      dateKey: values.meta.date,
      values,
      previewText,
      updatedBy: {
        uid: user.uid,
        fullName: userProfile?.fullName,
      },
    })
    setIsSavingReport(false)

    if (result.error) {
      toast.error(result.error)
      return
    }
    resetDirtyBaseline(values)
    resetUndoHistory(values)
    setChangesOpen(false)
    toast.success("Report harian berhasil disimpan.")
  }

  useEffect(() => {
    if (!selectedDateKey) {
      setSelectedReport(null)
      return
    }

    setIsLoadingDetail(true)
    getProductionFlowDailyReportByDate(projectId, selectedDateKey)
      .then((item) => {
        if (!item) {
          setSelectedReport(null)
          toast.error("Data report tidak ditemukan.")
          return
        }
        setSelectedReport(item)
      })
      .finally(() => setIsLoadingDetail(false))
  }, [projectId, selectedDateKey])

  useEffect(() => {
    if (!selectedDateKey) return
    const exists = savedReports.some((item) => item.dateKey === selectedDateKey)
    if (!exists) {
      setSelectedDateKey(null)
      setSelectedReport(null)
    }
  }, [savedReports, selectedDateKey])

  const handleLoadSelected = async () => {
    if (!selectedReport) return
    hasHydratedDraftRef.current = true
    skipAutosaveRef.current = true
    pendingHistoryResetRef.current = true
    pendingBaselineResetRef.current = true
    setValues(selectedReport.values)
    setTimeout(() => {
      skipAutosaveRef.current = false
    }, 100)
    setActiveTab("form")
    toast.success(`Report ${selectedReport.dateKey} dimuat ke form.`)
  }

  const handleDeleteSelected = async () => {
    if (!selectedReport) return
    setIsDeletingSingle(true)
    const result = await deleteProductionFlowDailyReportByDate(projectId, selectedReport.dateKey)
    setIsDeletingSingle(false)
    if (result.error) {
      toast.error(result.error)
      return
    }
    setSelectedDateKey(null)
    setSelectedReport(null)
    toast.success(`Report ${selectedReport.dateKey} dihapus.`)
  }

  const handleDeleteAll = async () => {
    setIsDeletingAll(true)
    const result = await deleteAllProductionFlowDailyReportReports(projectId)
    setIsDeletingAll(false)
    if (result.error) {
      toast.error(result.error)
      return
    }
    setSelectedDateKey(null)
    setSelectedReport(null)
    setDeleteAllConfirmText("")
    setDeleteAllOpen(false)
    toast.success(`Berhasil menghapus ${result.deletedCount} report.`)
  }

  const handleLoadProdukFromRekap = async () => {
    if (rekapStatus !== "ready" || !mergedAoa || !dailyColumnPair) {
      toast.error("Rekap Data belum siap untuk tanggal ini.")
      return
    }

    setIsLoadingProdukFromRekap(true)
    try {
      const { planCol, actualCol } = dailyColumnPair
      const productsByLine = new Map<number, Map<string, { name: string; plan: number; actual: number }>>()

      for (const row of mergedAoa.slice(3)) {
        const lineLabel = String(row[0] ?? "").trim()
        if (!lineLabel || lineLabel.toUpperCase().startsWith("TOTAL")) continue
        const lineMatch = lineLabel.match(/(\d+)/)
        if (!lineMatch) continue
        const lineNumber = Number(lineMatch[1])
        if (!Number.isFinite(lineNumber)) continue

        const planName = String(row[2] ?? "").trim()
        const actualName = String(row[4] ?? "").trim()
        const name = productNameSource === "lhp" ? actualName || planName : planName || actualName
        if (!name) continue

        const plan = toNumeric(row[planCol] ?? null)
        const actual = toNumeric(row[actualCol] ?? null)

        const lineMap = productsByLine.get(lineNumber) ?? new Map<string, { name: string; plan: number; actual: number }>()
        const key = name.toLowerCase()
        const existing = lineMap.get(key)
        if (existing) {
          existing.plan += plan
          existing.actual += actual
        } else {
          lineMap.set(key, { name, plan, actual })
        }
        productsByLine.set(lineNumber, lineMap)
      }

      setValues((prev) => ({
        ...prev,
        lines: prev.lines.map((line) => {
          if (line.isOff) return line
          const items = Array.from(productsByLine.get(line.lineNumber)?.values() ?? []).filter((item) =>
            productNameSource === "lhp" ? item.actual > 0 : item.plan > 0,
          )
          const rows = items.length
            ? items.map((item) => {
                const row = createEmptyProductRow()
                return { ...row, name: item.name, plan: item.plan, actual: item.actual }
              })
            : [createEmptyProductRow()]
          return { ...line, products: rows }
        }),
      }))
      toast.success(`Produk dimuat untuk ${toDateLabel(values.meta.date)}.`)
    } catch (_error) {
      toast.error("Gagal memuat produk.")
    } finally {
      setIsLoadingProdukFromRekap(false)
    }
  }

  const handleLoadBsFromRekap = async () => {
    if (bpLoading || eepeLoading) {
      toast.error("Data BS masih dimuat. Coba lagi sebentar.")
      return
    }
    if (!bpData && !eepeData) {
      toast.error("Data BS belum tersedia. Simpan EEPE/BP ke Rekap Data terlebih dahulu.")
      return
    }

    setIsLoadingBsFromRekap(true)
    try {
      const bpAoa = (bpData?.aoa ?? []) as PlanVsActualCell[][]
      const eepeAoa = (eepeData?.aoa ?? []) as PlanVsActualCell[][]
      const dateKey = values.meta.date

      setValues((prev) => {
        let hasChange = false

        const nextLines = prev.lines.map((line) => {
          if (line.isOff) return line
          const current = line.badstock
          let nextBb = current.bb
          let nextAllu = current.allu
          let nextKarton = current.karton

          if (eepeAoa.length > 0) {
            const totalBs = getEepeDailyValue(eepeAoa, dateKey, line.lineNumber, "TOTAL BS")
            const input = getEepeDailyValue(eepeAoa, dateKey, line.lineNumber, "INPUT")
            const bb = computeRatioPercent(totalBs, input)
            if (bb !== null && Math.abs(bb - current.bb) > 0.001) {
              nextBb = bb
            }
          }

          if (bpAoa.length > 0) {
            const pakaiAllu = getBpDailyValue(bpAoa, dateKey, line.lineNumber, "Total", "Pakai allu")
            const bsAllu = getBpDailyValue(bpAoa, dateKey, line.lineNumber, "Total", "BS allu")
            const alluDenom = (pakaiAllu ?? 0) + (bsAllu ?? 0)
            const allu = computeRatioPercent(bsAllu, alluDenom)
            if (allu !== null && Math.abs(allu - current.allu) > 0.001) {
              nextAllu = allu
            }

            const pakaiKarton = getBpDailyValue(bpAoa, dateKey, line.lineNumber, "Total", "Pakai karton")
            const bsKarton = getBpDailyValue(bpAoa, dateKey, line.lineNumber, "Total", "BS karton")
            const kartonDenom = (pakaiKarton ?? 0) + (bsKarton ?? 0)
            const karton = computeRatioPercent(bsKarton, kartonDenom)
            if (karton !== null && Math.abs(karton - current.karton) > 0.001) {
              nextKarton = karton
            }
          }

          if (nextBb !== current.bb || nextAllu !== current.allu || nextKarton !== current.karton) {
            hasChange = true
            return {
              ...line,
              badstock: {
                bb: nextBb,
                allu: nextAllu,
                karton: nextKarton,
              },
            }
          }

          return line
        })

        if (!hasChange) return prev
        return { ...prev, lines: nextLines }
      })

      toast.success(`BS dimuat untuk ${toDateLabel(values.meta.date)}.`)
    } catch (_error) {
      toast.error("Gagal memuat BS.")
    } finally {
      setIsLoadingBsFromRekap(false)
    }
  }

  const handleSaveConfig = async () => {
    if (!user) {
      toast.error("Sesi user tidak ditemukan.")
      return
    }

    const result = await saveProductionFlowDailyReportConfigLatest({
      projectId,
      productNames,
      updatedBy: {
        uid: user.uid,
        fullName: userProfile?.fullName,
      },
    })
    if (result.error) {
      toast.error(result.error)
      return
    }
    toast.success("Konfigurasi Daily Report tersimpan.")
  }

  const exportPreviewXlsx = () => {
    const workbook = XLSX.utils.book_new()
    const rows = previewText.split("\n").map((line) => [line])
    const sheet = XLSX.utils.aoa_to_sheet(rows)
    XLSX.utils.book_append_sheet(workbook, sheet, "Daily Report")
    XLSX.writeFile(workbook, `daily-report-${values.meta.date}.xlsx`)
  }

  if (isLoading || linesLoading) {
    return (
      <Card>
        <CardContent className="flex min-h-40 items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    )
  }

  if (linesError) {
    return (
      <Alert variant="destructive">
        <AlertTitle>Gagal memuat LINE</AlertTitle>
        <AlertDescription>{linesError}</AlertDescription>
      </Alert>
    )
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-4">
          <CardTitle>Daily Report</CardTitle>
          <CardDescription>Form ringkasan harian mandiri untuk Production Flow (tanpa import Excel sementara).</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">Tanggal: {values.meta.date}</Badge>
          <Badge variant="secondary">Plan: {totals.totalPlan}</Badge>
          <Badge variant="secondary">Actual: {totals.totalActual}</Badge>
          <Badge variant={totals.achievementPct >= 100 ? "default" : totals.achievementPct >= 95 ? "secondary" : "destructive"}>
            {totals.achievementPct.toFixed(2)}%
          </Badge>
          <Badge variant="outline">Draft: {isSavingDraft ? "Saving..." : "Synced"}</Badge>
        </CardContent>
      </Card>

      {errors.length > 0 ? (
        <Alert variant="destructive">
          <AlertTitle>Validasi belum lolos</AlertTitle>
          <AlertDescription>
            <ul className="list-disc space-y-1 pl-4">
              {errors.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}

      <Tabs value={activeTab} onValueChange={setActiveTab} className="gap-4">
        <TabsList className="w-full justify-start overflow-x-auto sm:w-fit">
          <TabsTrigger value="form">Form</TabsTrigger>
          <TabsTrigger value="preview">Preview</TabsTrigger>
          <TabsTrigger value="saved">Saved Reports</TabsTrigger>
          <TabsTrigger value="mp-management">MP Management</TabsTrigger>
          <TabsTrigger value="config">Config</TabsTrigger>
        </TabsList>

        <TabsContent value="form" className="space-y-4">
          <Card>
            <CardContent className="space-y-4 pt-6">
              <div className="grid gap-3 md:grid-cols-3">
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
                        disabled={todayDate ? { after: todayDate } : undefined}
                        onSelect={(selectedDate) => {
                          if (!selectedDate) return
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
                      ? "Menyiapkan data RP Wafer dan LHP Input FG."
                      : rekapStatus === "date-missing"
                        ? `Tanggal ${values.meta.date} belum ada di Rekap Data. Pastikan file bulan yang sesuai sudah disimpan.`
                        : "Simpan RP Wafer dan LHP Input FG di tab Input → Rekap Data terlebih dahulu."}
                  </AlertDescription>
                </Alert>
              ) : null}

              {isLoadingProdukFromRekap && rekapStatus === "ready" ? (
                <Alert>
                  <AlertTitle className="flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Memuat data harian
                  </AlertTitle>
                  <AlertDescription>
                    Mengisi produk dari Rekap Data untuk tanggal {toDateLabel(values.meta.date)}.
                  </AlertDescription>
                </Alert>
              ) : null}

              {activeLines.length === 0 ? (
                <Alert>
                  <AlertTitle>LINE belum tersedia</AlertTitle>
                  <AlertDescription>Tambahkan LINE aktif di tab Master Line agar form bisa diisi.</AlertDescription>
                </Alert>
              ) : null}

              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" onClick={handleUndo} disabled={!canUndo}>
                  <RotateCcw className="h-4 w-4 sm:mr-2" />
                  <span className="hidden sm:inline">Undo</span>
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={handleRedo} disabled={!canRedo}>
                  <RotateCw className="h-4 w-4 sm:mr-2" />
                  <span className="hidden sm:inline">Redo</span>
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => setChangesOpen(true)}>
                  <Copy className="h-4 w-4 sm:mr-2" />
                  <span className="hidden sm:inline">Perubahan Input</span>
                  {isDirty ? <span className="ml-2 h-2 w-2 rounded-full bg-amber-500" /> : null}
                  <Badge variant="secondary" className="ml-2 h-5 min-w-5 px-1 text-[10px]">
                    {dirtyChanges.length}
                  </Badge>
                </Button>
                <Button type="button" onClick={handleSaveReport} disabled={isSavingReport || activeLines.length === 0}>
                  <Save className="mr-2 h-4 w-4" /> {isSavingReport ? "Menyimpan..." : "Simpan Report"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleLoadProdukFromRekap}
                  disabled={isLoadingProdukFromRekap || rekapStatus !== "ready"}
                >
                  {isLoadingProdukFromRekap ? (
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" /> Memuat Produk
                    </span>
                  ) : (
                    "Load Produk"
                  )}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleLoadBsFromRekap}
                  disabled={isLoadingBsFromRekap}
                >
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
                  <SheetContent side="bottom" className="h-[90svh] overflow-y-auto">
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
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">LINE {activeLine ? padLineNumber(activeLine.lineNumber) : "-"}</Badge>
                    {activeLine ? (
                      <span className="text-sm text-muted-foreground">{lineNameMap.get(activeLine.lineNumber) || "-"}</span>
                    ) : null}
                    <Badge variant="outline">
                      {activeLineIndex >= 0 ? activeLineIndex + 1 : 0} / {values.lines.length}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={handlePrevLine} disabled={activeLineIndex <= 0}>
                      <ChevronLeft className="h-4 w-4 sm:mr-2" />
                      <span className="hidden sm:inline">Prev</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleNextLine}
                      disabled={activeLineIndex < 0 || activeLineIndex >= values.lines.length - 1}
                    >
                      <ChevronRight className="h-4 w-4 sm:mr-2" />
                      <span className="hidden sm:inline">Next</span>
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={() => handleLineSwitcherOpenChange(true)}>
                      <List className="h-4 w-4 sm:mr-2" />
                      <span className="hidden sm:inline">Pilih LINE</span>
                    </Button>
                  </div>
                </div>

                {isMobile ? (
                  <Sheet open={lineSwitcherOpen} onOpenChange={handleLineSwitcherOpenChange}>
                    <SheetContent side="bottom" className="max-h-[85vh]">
                      <SheetHeader>
                        <SheetTitle>Pilih LINE</SheetTitle>
                        <SheetDescription>Pilih line yang ingin diisi.</SheetDescription>
                      </SheetHeader>
                      <div className="space-y-3 pt-4">
                        <Input
                          placeholder="Cari LINE (contoh: 09 atau Nama Line)"
                          value={lineSearch}
                          onChange={(event) => setLineSearch(event.target.value)}
                        />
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
                                    <Button
                                      key={line.id}
                                      type="button"
                                      variant={isActive ? "default" : "outline"}
                                      className="w-full justify-between"
                                      onClick={() => handleSelectLine(line.lineNumber)}
                                    >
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
                        <Input
                          placeholder="Cari LINE (contoh: 09 atau Nama Line)"
                          value={lineSearch}
                          onChange={(event) => setLineSearch(event.target.value)}
                        />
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
                                    <Button
                                      key={line.id}
                                      type="button"
                                      variant={isActive ? "default" : "outline"}
                                      className="w-full justify-between"
                                      onClick={() => handleSelectLine(line.lineNumber)}
                                    >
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
                  <Card>
                    <CardHeader className="pb-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <CardTitle className="text-base">LINE {padLineNumber(activeLine.lineNumber)}</CardTitle>
                          {lineNameMap.get(activeLine.lineNumber) ? (
                            <CardDescription>{lineNameMap.get(activeLine.lineNumber)}</CardDescription>
                          ) : null}
                        </div>
                        <div className={cn("flex items-center gap-2 rounded-md px-2 py-1", isDirtyPath(`lines.${activeLine.id}.isOff`) && DIRTY_FIELD_CLASS)}>
                          <Label htmlFor={`line-off-${activeLine.id}`} className="text-sm">OFF</Label>
                          <Switch
                            id={`line-off-${activeLine.id}`}
                            checked={activeLine.isOff}
                            onCheckedChange={(checked) => setLine(activeLine.id, (item) => ({ ...item, isOff: checked }))}
                          />
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {activeLine.isOff ? (
                        <div className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
                          Line ini OFF. Ubah ke ON untuk menampilkan dan mengedit produk, BS, dan catatan.
                        </div>
                      ) : (
                        <>
                          <div className="space-y-2 rounded-md p-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <Label>MP Code LINE</Label>
                                {isDirtyPath(`lines.${activeLine.id}.mpCodes`) ? <span className="h-2 w-2 rounded-full bg-amber-500" /> : null}
                              </div>
                              <div className="flex items-center gap-2">
                                <Popover>
                                  <PopoverTrigger asChild>
                                    <Button type="button" variant="outline" size="sm">
                                      <Plus className="mr-2 h-4 w-4" />
                                      Tambah MP Code
                                    </Button>
                                  </PopoverTrigger>
                                  <PopoverContent className="w-[min(92vw,380px)] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto p-3">
                                    {availableLineMpCodes.length > 0 ? (
                                      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                                        {availableLineMpCodes.map((code) => {
                                          const selected = activeLine.mpCodes.includes(code)
                                          return (
                                            <Button
                                              key={`${activeLine.id}-${code}`}
                                              type="button"
                                              size="sm"
                                              variant={selected ? "secondary" : "outline"}
                                              className="font-mono tabular-nums"
                                              onClick={() => handleToggleLineMpCode(code)}
                                            >
                                              {code}
                                            </Button>
                                          )
                                        })}
                                      </div>
                                    ) : (
                                      <p className="text-xs text-muted-foreground">Belum ada MP code tersedia. Tambahkan di tab MP Management.</p>
                                    )}
                                  </PopoverContent>
                                </Popover>
                                <Badge variant="outline">{activeLine.mpCodes.length} dipilih</Badge>
                              </div>
                            </div>
                            {activeLine.mpCodes.length > 0 ? (
                              <div className="flex flex-wrap gap-2">
                                {activeLine.mpCodes.map((code) => (
                                  <Badge key={`${activeLine.id}-selected-${code}`} variant="secondary" className="gap-1">
                                    <span className="font-mono tabular-nums">{code}</span>
                                    <button
                                      type="button"
                                      className="rounded-sm px-1 text-muted-foreground transition hover:bg-black/10 hover:text-foreground"
                                      onClick={() => handleToggleLineMpCode(code)}
                                    >
                                      x
                                    </button>
                                  </Badge>
                                ))}
                              </div>
                            ) : (
                              <p className="text-xs text-muted-foreground">Belum ada MP code dipilih untuk line ini.</p>
                            )}
                          </div>

                          <Separator />

                          <div className="space-y-2 rounded-md p-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <Label>Produk (Plan/Actual)</Label>
                                {hasDirtyPrefix(`lines.${activeLine.id}.products`) ? <span className="h-2 w-2 rounded-full bg-amber-500" /> : null}
                              </div>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isLoadingProdukFromRekap}
                                onClick={() =>
                                  setLine(activeLine.id, (item) => ({ ...item, products: [...item.products, createEmptyProductRow()] }))
                                }
                              >
                                <Plus className="mr-2 h-4 w-4" /> Tambah Produk
                              </Button>
                            </div>
                            <ScrollArea className="w-full">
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
                                     <TableRow key={product.id}>
                                       <TableCell>
                                         <Input
                                           className={cn(isDirtyPath(`lines.${activeLine.id}.products.${product.id}.name`) && DIRTY_FIELD_CLASS)}
                                           list={`product-list-${activeLine.id}`}
                                           value={product.name}
                                          onChange={(event) =>
                                            setLine(activeLine.id, (item) => ({
                                              ...item,
                                              products: item.products.map((row) =>
                                                row.id === product.id ? { ...row, name: event.target.value } : row,
                                              ),
                                            }))
                                          }
                                          placeholder="Nama produk"
                                        />
                                      </TableCell>
                                      <TableCell>
                                         <Input
                                           type="number"
                                           className={cn("text-right tabular-nums", isDirtyPath(`lines.${activeLine.id}.products.${product.id}.plan`) && DIRTY_FIELD_CLASS)}
                                           value={product.plan}
                                          onChange={(event) =>
                                            setLine(activeLine.id, (item) => ({
                                              ...item,
                                              products: item.products.map((row) =>
                                                row.id === product.id ? { ...row, plan: parseNumber(event.target.value) } : row,
                                              ),
                                            }))
                                          }
                                        />
                                      </TableCell>
                                      <TableCell>
                                         <Input
                                           type="number"
                                           className={cn("text-right tabular-nums", isDirtyPath(`lines.${activeLine.id}.products.${product.id}.actual`) && DIRTY_FIELD_CLASS)}
                                           value={product.actual}
                                          onChange={(event) =>
                                            setLine(activeLine.id, (item) => ({
                                              ...item,
                                              products: item.products.map((row) =>
                                                row.id === product.id ? { ...row, actual: parseNumber(event.target.value) } : row,
                                              ),
                                            }))
                                          }
                                        />
                                      </TableCell>
                                      <TableCell>
                                        <Button
                                          type="button"
                                          size="icon"
                                          variant="ghost"
                                          disabled={activeLine.products.length <= 1}
                                          onClick={() =>
                                            setLine(activeLine.id, (item) => ({
                                              ...item,
                                              products: item.products.filter((row) => row.id !== product.id),
                                            }))
                                          }
                                        >
                                          <Trash2 className="h-4 w-4" />
                                        </Button>
                                      </TableCell>
                                    </TableRow>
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

                          <div className="grid gap-3 rounded-md p-2 sm:grid-cols-2 md:grid-cols-3">
                            <div className="space-y-1">
                              <Label>BS BB (%)</Label>
                              <Input
                                type="number"
                                className={cn(isDirtyPath(`lines.${activeLine.id}.badstock.bb`) && DIRTY_FIELD_CLASS)}
                                value={activeLine.badstock.bb}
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
                                value={activeLine.badstock.allu}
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
                                value={activeLine.badstock.karton}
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

                          <div className="space-y-3 rounded-md p-2">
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
                              <div className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
                                Belum ada kendala untuk line ini.
                              </div>
                            ) : (
                              <DndContext sensors={issueSensors} collisionDetection={closestCenter} onDragEnd={handleIssueDragEnd}>
                                <SortableContext
                                  items={activeLine.issues.map((issue) => issue.id)}
                                  strategy={verticalListSortingStrategy}
                                >
                                  <div className="space-y-2">
                                    {activeLine.issues.map((issue, index) => (
                                      <SortableIssueItem key={issue.id} id={issue.id}>
                                        {({ attributes, listeners }) => (
                                          <div
                                            className={cn(
                                              "rounded-md border p-3",
                                              hasDirtyPrefix(`lines.${activeLine.id}.issues.${issue.id}`) && DIRTY_FIELD_CLASS,
                                            )}
                                          >
                                            <div className="flex flex-wrap items-start justify-between gap-2">
                                              <div className="min-w-0 flex-1 space-y-1">
                                                <div className="flex items-center gap-2">
                                                  <Badge variant="outline">#{index + 1}</Badge>
                                                    <Badge>{issue.category}</Badge>
                                                    {hasDirtyPrefix(`lines.${activeLine.id}.issues.${issue.id}`) ? (
                                                      <span className="h-2 w-2 rounded-full bg-amber-500" />
                                                    ) : null}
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

                {activeIssue && activeLine ? (
                  isMobile ? (
                    <Sheet open={issueEditorOpen} onOpenChange={setIssueEditorOpen}>
                      <SheetContent side="bottom" className="max-h-[90vh] overflow-y-auto">
                        <SheetHeader>
                          <SheetTitle>Edit Kendala</SheetTitle>
                          <SheetDescription>Atur kategori dan detail kendala untuk line aktif.</SheetDescription>
                        </SheetHeader>
                        <div className="space-y-4 py-4">
                          <div className="space-y-1">
                            <Label>Kategori</Label>
                            <Select value={activeIssue.category} onValueChange={(value) => handleIssueCategoryChange(value as IssueCategory)}>
                              <SelectTrigger className={cn(isDirtyPath(`lines.${activeLine!.id}.issues.${activeIssue.id}.category`) && DIRTY_FIELD_CLASS)}>
                                <SelectValue placeholder="Pilih kategori" />
                              </SelectTrigger>
                              <SelectContent>
                                {ISSUE_CATEGORIES.map((category) => (
                                  <SelectItem key={category} value={category}>
                                    {category}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          {activeIssue.category === "MP" ? (
                            <>
                              <div className="space-y-1">
                                <Label>MP Code</Label>
                                {issueMpCodeOptions.length === 0 ? (
                                  <p className="text-xs text-muted-foreground">Pilih MP code di section MP Code LINE terlebih dahulu.</p>
                                ) : null}
                                <Select
                                  value={activeIssue.mpCode || undefined}
                                  onValueChange={(value) => updateActiveIssue((issue) => ({ ...issue, mpCode: value }))}
                                  disabled={issueMpCodeOptions.length === 0}
                                >
                                  <SelectTrigger className={cn(isDirtyPath(`lines.${activeLine!.id}.issues.${activeIssue.id}.mpCode`) && DIRTY_FIELD_CLASS)}>
                                    <SelectValue placeholder="Pilih MP code" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {issueMpCodeOptions.map((code) => (
                                      <SelectItem key={code} value={code}>
                                        {code}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                              <div className="space-y-1">
                                <Label>Deskripsi</Label>
                                <Textarea
                                  className={cn(isDirtyPath(`lines.${activeLine!.id}.issues.${activeIssue.id}.text`) && DIRTY_FIELD_CLASS)}
                                  rows={3}
                                  value={activeIssue.text}
                                  onChange={(event) => updateActiveIssue((issue) => ({ ...issue, text: event.target.value }))}
                                />
                              </div>
                            </>
                          ) : null}

                          {activeIssue.category === "Oven" ? (
                            <div className="space-y-3">
                              <div className="grid gap-3 sm:grid-cols-2">
                                <div className="space-y-1">
                                  <Label>Teks Awal</Label>
                                  <Input
                                    className={cn(isDirtyPath(`lines.${activeLine!.id}.issues.${activeIssue.id}.ovenTextStart`) && DIRTY_FIELD_CLASS)}
                                    value={activeIssue.ovenTextStart}
                                    onChange={(event) => updateActiveIssue((issue) => ({ ...issue, ovenTextStart: event.target.value }))}
                                  />
                                </div>
                                <div className="space-y-1">
                                  <Label>Teks Akhir</Label>
                                  <Input
                                    className={cn(isDirtyPath(`lines.${activeLine!.id}.issues.${activeIssue.id}.ovenTextEnd`) && DIRTY_FIELD_CLASS)}
                                    value={activeIssue.ovenTextEnd}
                                    onChange={(event) => updateActiveIssue((issue) => ({ ...issue, ovenTextEnd: event.target.value }))}
                                  />
                                </div>
                              </div>
                              <div className="flex items-center justify-between">
                                <Label>Stop Oven</Label>
                                <Button type="button" variant="outline" size="sm" onClick={handleAddOvenStop}>
                                  <Plus className="mr-2 h-4 w-4" /> Tambah Stop
                                </Button>
                              </div>
                              {activeIssue.ovenStops.length === 0 ? (
                                <p className="text-sm text-muted-foreground">Belum ada stop oven.</p>
                              ) : (
                                <div className="space-y-3">
                                  {activeIssue.ovenStops.map((stop) => {
                                    const minutes = computeOvenStopMinutes(stop)
                                    const loss = computeLossOutputCtn(minutes, stop.targetPerHourCtn)
                                    return (
                                      <div key={stop.id} className="space-y-3 rounded-md border p-3">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <Badge variant="outline">{stop.mode === "minutes" ? "Input Menit" : "Rentang Jam"}</Badge>
                                          <Button type="button" size="icon" variant="ghost" onClick={() => handleRemoveOvenStop(stop.id)}>
                                            <Trash2 className="h-4 w-4" />
                                          </Button>
                                        </div>
                                        <div className="space-y-1">
                                          <Label>Mode</Label>
                                          <Select
                                            value={stop.mode}
                                            onValueChange={(value) =>
                                              handleUpdateOvenStop(stop.id, (current) => {
                                                if (value === "range") {
                                                  return {
                                                    id: current.id,
                                                    mode: "range",
                                                    showStopOvenText: current.showStopOvenText,
                                                    start: "",
                                                    end: "",
                                                    targetPerHourCtn: current.targetPerHourCtn,
                                                    reason: current.reason,
                                                  }
                                                }
                                                return {
                                                  id: current.id,
                                                  mode: "minutes",
                                                  showStopOvenText: current.showStopOvenText,
                                                  minutes: current.mode === "minutes" ? current.minutes : null,
                                                  targetPerHourCtn: current.targetPerHourCtn,
                                                  reason: current.reason,
                                                }
                                              })
                                            }
                                          >
                                            <SelectTrigger className={cn(isDirtyPath(`lines.${activeLine!.id}.issues.${activeIssue.id}.ovenStops.${stop.id}.mode`) && DIRTY_FIELD_CLASS)}>
                                              <SelectValue placeholder="Pilih mode" />
                                            </SelectTrigger>
                                            <SelectContent>
                                              <SelectItem value="minutes">Input Menit</SelectItem>
                                              <SelectItem value="range">Rentang Jam</SelectItem>
                                            </SelectContent>
                                          </Select>
                                        </div>
                                        <div className={cn("flex items-center justify-between rounded-md border px-3 py-2", isDirtyPath(`lines.${activeLine!.id}.issues.${activeIssue.id}.ovenStops.${stop.id}.showStopOvenText`) && DIRTY_FIELD_CLASS)}>
                                          <Label className="text-sm">Tampilkan teks &quot;stop oven&quot;</Label>
                                          <Switch
                                            checked={stop.showStopOvenText}
                                            onCheckedChange={(checked) =>
                                              handleUpdateOvenStop(stop.id, (current) => ({
                                                ...current,
                                                showStopOvenText: checked,
                                              }))
                                            }
                                          />
                                        </div>
                                        {stop.mode === "minutes" ? (
                                          <div className="space-y-1">
                                            <Label>Durasi (menit)</Label>
                                            <Input
                                              type="number"
                                              className={cn(isDirtyPath(`lines.${activeLine!.id}.issues.${activeIssue.id}.ovenStops.${stop.id}.minutes`) && DIRTY_FIELD_CLASS)}
                                              value={stop.minutes ?? ""}
                                              onChange={(event) =>
                                                handleUpdateOvenStop(stop.id, (current) => {
                                                  if (current.mode !== "minutes") return current
                                                  return { ...current, minutes: event.target.value === "" ? null : parseNumber(event.target.value) }
                                                })
                                              }
                                            />
                                          </div>
                                        ) : (
                                          <div className="grid grid-cols-2 gap-2">
                                            <div className="space-y-1">
                                              <Label>Jam Mulai</Label>
                                              <Input
                                                placeholder="HH:mm"
                                                className={cn(isDirtyPath(`lines.${activeLine!.id}.issues.${activeIssue.id}.ovenStops.${stop.id}.start`) && DIRTY_FIELD_CLASS)}
                                                value={stop.start}
                                                onChange={(event) =>
                                                  handleUpdateOvenStop(stop.id, (current) => {
                                                    if (current.mode !== "range") return current
                                                    return { ...current, start: event.target.value }
                                                  })
                                                }
                                              />
                                            </div>
                                            <div className="space-y-1">
                                              <Label>Jam Selesai</Label>
                                              <Input
                                                placeholder="HH:mm"
                                                className={cn(isDirtyPath(`lines.${activeLine!.id}.issues.${activeIssue.id}.ovenStops.${stop.id}.end`) && DIRTY_FIELD_CLASS)}
                                                value={stop.end}
                                                onChange={(event) =>
                                                  handleUpdateOvenStop(stop.id, (current) => {
                                                    if (current.mode !== "range") return current
                                                    return { ...current, end: event.target.value }
                                                  })
                                                }
                                              />
                                            </div>
                                          </div>
                                        )}
                                        <div className="grid gap-2 sm:grid-cols-2">
                                          <div className="space-y-1">
                                            <Label>Target / jam (ctn)</Label>
                                            <Input
                                              type="number"
                                              className={cn(isDirtyPath(`lines.${activeLine!.id}.issues.${activeIssue.id}.ovenStops.${stop.id}.targetPerHourCtn`) && DIRTY_FIELD_CLASS)}
                                              value={stop.targetPerHourCtn ?? ""}
                                              onChange={(event) =>
                                                handleUpdateOvenStop(stop.id, (current) => ({
                                                  ...current,
                                                  targetPerHourCtn: event.target.value === "" ? null : parseNumber(event.target.value),
                                                }))
                                              }
                                            />
                                          </div>
                                          <div className="space-y-1">
                                            <Label>Alasan</Label>
                                            <Input
                                              className={cn(isDirtyPath(`lines.${activeLine!.id}.issues.${activeIssue.id}.ovenStops.${stop.id}.reason`) && DIRTY_FIELD_CLASS)}
                                              value={stop.reason}
                                              onChange={(event) =>
                                                handleUpdateOvenStop(stop.id, (current) => ({
                                                  ...current,
                                                  reason: event.target.value,
                                                }))
                                              }
                                            />
                                          </div>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                          <Badge variant="secondary">{minutes} menit</Badge>
                                          <Badge variant="secondary">loss output {formatFixedTwoDecimals(loss)} ctn</Badge>
                                        </div>
                                      </div>
                                    )
                                  })}
                                </div>
                              )}
                            </div>
                          ) : null}

                          {activeIssue.category !== "MP" && activeIssue.category !== "Oven" ? (
                            <div className="space-y-1">
                              <Label>Deskripsi</Label>
                              <Textarea
                                className={cn(isDirtyPath(`lines.${activeLine!.id}.issues.${activeIssue.id}.text`) && DIRTY_FIELD_CLASS)}
                                rows={3}
                                value={activeIssue.text}
                                onChange={(event) => updateActiveIssue((issue) => ({ ...issue, text: event.target.value }))}
                              />
                            </div>
                          ) : null}

                          <div className="flex justify-end">
                            <Button type="button" onClick={() => setIssueEditorOpen(false)}>
                              Selesai
                            </Button>
                          </div>
                        </div>
                      </SheetContent>
                    </Sheet>
                  ) : (
                    <Dialog open={issueEditorOpen} onOpenChange={setIssueEditorOpen}>
                      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[760px]">
                        <DialogHeader>
                          <DialogTitle>Edit Kendala</DialogTitle>
                          <DialogDescription>Atur kategori dan detail kendala untuk line aktif.</DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4 py-2">
                          <div className="space-y-1">
                            <Label>Kategori</Label>
                            <Select value={activeIssue.category} onValueChange={(value) => handleIssueCategoryChange(value as IssueCategory)}>
                              <SelectTrigger className={cn(isDirtyPath(`lines.${activeLine!.id}.issues.${activeIssue.id}.category`) && DIRTY_FIELD_CLASS)}>
                                <SelectValue placeholder="Pilih kategori" />
                              </SelectTrigger>
                              <SelectContent>
                                {ISSUE_CATEGORIES.map((category) => (
                                  <SelectItem key={category} value={category}>
                                    {category}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          {activeIssue.category === "MP" ? (
                            <>
                              <div className="space-y-1">
                                <Label>MP Code</Label>
                                {issueMpCodeOptions.length === 0 ? (
                                  <p className="text-xs text-muted-foreground">Pilih MP code di section MP Code LINE terlebih dahulu.</p>
                                ) : null}
                                <Select
                                  value={activeIssue.mpCode || undefined}
                                  onValueChange={(value) => updateActiveIssue((issue) => ({ ...issue, mpCode: value }))}
                                  disabled={issueMpCodeOptions.length === 0}
                                >
                                  <SelectTrigger className={cn(isDirtyPath(`lines.${activeLine!.id}.issues.${activeIssue.id}.mpCode`) && DIRTY_FIELD_CLASS)}>
                                    <SelectValue placeholder="Pilih MP code" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {issueMpCodeOptions.map((code) => (
                                      <SelectItem key={code} value={code}>
                                        {code}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                              <div className="space-y-1">
                                <Label>Deskripsi</Label>
                                <Textarea
                                  className={cn(isDirtyPath(`lines.${activeLine!.id}.issues.${activeIssue.id}.text`) && DIRTY_FIELD_CLASS)}
                                  rows={3}
                                  value={activeIssue.text}
                                  onChange={(event) => updateActiveIssue((issue) => ({ ...issue, text: event.target.value }))}
                                />
                              </div>
                            </>
                          ) : null}

                          {activeIssue.category === "Oven" ? (
                            <div className="space-y-3">
                              <div className="grid gap-3 sm:grid-cols-2">
                                <div className="space-y-1">
                                  <Label>Teks Awal</Label>
                                  <Input
                                    className={cn(isDirtyPath(`lines.${activeLine!.id}.issues.${activeIssue.id}.ovenTextStart`) && DIRTY_FIELD_CLASS)}
                                    value={activeIssue.ovenTextStart}
                                    onChange={(event) => updateActiveIssue((issue) => ({ ...issue, ovenTextStart: event.target.value }))}
                                  />
                                </div>
                                <div className="space-y-1">
                                  <Label>Teks Akhir</Label>
                                  <Input
                                    className={cn(isDirtyPath(`lines.${activeLine!.id}.issues.${activeIssue.id}.ovenTextEnd`) && DIRTY_FIELD_CLASS)}
                                    value={activeIssue.ovenTextEnd}
                                    onChange={(event) => updateActiveIssue((issue) => ({ ...issue, ovenTextEnd: event.target.value }))}
                                  />
                                </div>
                              </div>
                              <div className="flex items-center justify-between">
                                <Label>Stop Oven</Label>
                                <Button type="button" variant="outline" size="sm" onClick={handleAddOvenStop}>
                                  <Plus className="mr-2 h-4 w-4" /> Tambah Stop
                                </Button>
                              </div>
                              {activeIssue.ovenStops.length === 0 ? (
                                <p className="text-sm text-muted-foreground">Belum ada stop oven.</p>
                              ) : (
                                <div className="space-y-3">
                                  {activeIssue.ovenStops.map((stop) => {
                                    const minutes = computeOvenStopMinutes(stop)
                                    const loss = computeLossOutputCtn(minutes, stop.targetPerHourCtn)
                                    return (
                                      <div key={stop.id} className="space-y-3 rounded-md border p-3">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <Badge variant="outline">{stop.mode === "minutes" ? "Input Menit" : "Rentang Jam"}</Badge>
                                          <Button type="button" size="icon" variant="ghost" onClick={() => handleRemoveOvenStop(stop.id)}>
                                            <Trash2 className="h-4 w-4" />
                                          </Button>
                                        </div>
                                        <div className="space-y-1">
                                          <Label>Mode</Label>
                                          <Select
                                            value={stop.mode}
                                            onValueChange={(value) =>
                                              handleUpdateOvenStop(stop.id, (current) => {
                                                if (value === "range") {
                                                  return {
                                                    id: current.id,
                                                    mode: "range",
                                                    showStopOvenText: current.showStopOvenText,
                                                    start: "",
                                                    end: "",
                                                    targetPerHourCtn: current.targetPerHourCtn,
                                                    reason: current.reason,
                                                  }
                                                }
                                                return {
                                                  id: current.id,
                                                  mode: "minutes",
                                                  showStopOvenText: current.showStopOvenText,
                                                  minutes: current.mode === "minutes" ? current.minutes : null,
                                                  targetPerHourCtn: current.targetPerHourCtn,
                                                  reason: current.reason,
                                                }
                                              })
                                            }
                                          >
                                            <SelectTrigger className={cn(isDirtyPath(`lines.${activeLine!.id}.issues.${activeIssue.id}.ovenStops.${stop.id}.mode`) && DIRTY_FIELD_CLASS)}>
                                              <SelectValue placeholder="Pilih mode" />
                                            </SelectTrigger>
                                            <SelectContent>
                                              <SelectItem value="minutes">Input Menit</SelectItem>
                                              <SelectItem value="range">Rentang Jam</SelectItem>
                                            </SelectContent>
                                          </Select>
                                        </div>
                                        <div className={cn("flex items-center justify-between rounded-md border px-3 py-2", isDirtyPath(`lines.${activeLine!.id}.issues.${activeIssue.id}.ovenStops.${stop.id}.showStopOvenText`) && DIRTY_FIELD_CLASS)}>
                                          <Label className="text-sm">Tampilkan teks &quot;stop oven&quot;</Label>
                                          <Switch
                                            checked={stop.showStopOvenText}
                                            onCheckedChange={(checked) =>
                                              handleUpdateOvenStop(stop.id, (current) => ({
                                                ...current,
                                                showStopOvenText: checked,
                                              }))
                                            }
                                          />
                                        </div>
                                        {stop.mode === "minutes" ? (
                                          <div className="space-y-1">
                                            <Label>Durasi (menit)</Label>
                                            <Input
                                              type="number"
                                              className={cn(isDirtyPath(`lines.${activeLine!.id}.issues.${activeIssue.id}.ovenStops.${stop.id}.minutes`) && DIRTY_FIELD_CLASS)}
                                              value={stop.minutes ?? ""}
                                              onChange={(event) =>
                                                handleUpdateOvenStop(stop.id, (current) => {
                                                  if (current.mode !== "minutes") return current
                                                  return { ...current, minutes: event.target.value === "" ? null : parseNumber(event.target.value) }
                                                })
                                              }
                                            />
                                          </div>
                                        ) : (
                                          <div className="grid grid-cols-2 gap-2">
                                            <div className="space-y-1">
                                              <Label>Jam Mulai</Label>
                                              <Input
                                                placeholder="HH:mm"
                                                className={cn(isDirtyPath(`lines.${activeLine!.id}.issues.${activeIssue.id}.ovenStops.${stop.id}.start`) && DIRTY_FIELD_CLASS)}
                                                value={stop.start}
                                                onChange={(event) =>
                                                  handleUpdateOvenStop(stop.id, (current) => {
                                                    if (current.mode !== "range") return current
                                                    return { ...current, start: event.target.value }
                                                  })
                                                }
                                              />
                                            </div>
                                            <div className="space-y-1">
                                              <Label>Jam Selesai</Label>
                                              <Input
                                                placeholder="HH:mm"
                                                className={cn(isDirtyPath(`lines.${activeLine!.id}.issues.${activeIssue.id}.ovenStops.${stop.id}.end`) && DIRTY_FIELD_CLASS)}
                                                value={stop.end}
                                                onChange={(event) =>
                                                  handleUpdateOvenStop(stop.id, (current) => {
                                                    if (current.mode !== "range") return current
                                                    return { ...current, end: event.target.value }
                                                  })
                                                }
                                              />
                                            </div>
                                          </div>
                                        )}
                                        <div className="grid gap-2 sm:grid-cols-2">
                                          <div className="space-y-1">
                                            <Label>Target / jam (ctn)</Label>
                                            <Input
                                              type="number"
                                              className={cn(isDirtyPath(`lines.${activeLine!.id}.issues.${activeIssue.id}.ovenStops.${stop.id}.targetPerHourCtn`) && DIRTY_FIELD_CLASS)}
                                              value={stop.targetPerHourCtn ?? ""}
                                              onChange={(event) =>
                                                handleUpdateOvenStop(stop.id, (current) => ({
                                                  ...current,
                                                  targetPerHourCtn: event.target.value === "" ? null : parseNumber(event.target.value),
                                                }))
                                              }
                                            />
                                          </div>
                                          <div className="space-y-1">
                                            <Label>Alasan</Label>
                                            <Input
                                              className={cn(isDirtyPath(`lines.${activeLine!.id}.issues.${activeIssue.id}.ovenStops.${stop.id}.reason`) && DIRTY_FIELD_CLASS)}
                                              value={stop.reason}
                                              onChange={(event) =>
                                                handleUpdateOvenStop(stop.id, (current) => ({
                                                  ...current,
                                                  reason: event.target.value,
                                                }))
                                              }
                                            />
                                          </div>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                          <Badge variant="secondary">{minutes} menit</Badge>
                                          <Badge variant="secondary">loss output {formatFixedTwoDecimals(loss)} ctn</Badge>
                                        </div>
                                      </div>
                                    )
                                  })}
                                </div>
                              )}
                            </div>
                          ) : null}

                          {activeIssue.category !== "MP" && activeIssue.category !== "Oven" ? (
                            <div className="space-y-1">
                              <Label>Deskripsi</Label>
                              <Textarea
                                className={cn(isDirtyPath(`lines.${activeLine!.id}.issues.${activeIssue.id}.text`) && DIRTY_FIELD_CLASS)}
                                rows={3}
                                value={activeIssue.text}
                                onChange={(event) => updateActiveIssue((issue) => ({ ...issue, text: event.target.value }))}
                              />
                            </div>
                          ) : null}

                          <div className="flex justify-end">
                            <Button type="button" onClick={() => setIssueEditorOpen(false)}>
                              Selesai
                            </Button>
                          </div>
                        </div>
                      </DialogContent>
                    </Dialog>
                  )
                ) : null}
              </div>

              <div className="space-y-1">
                <Label>Catatan Tambahan</Label>
                <Textarea
                  className={cn(isDirtyPath("additionalNotes") && DIRTY_FIELD_CLASS)}
                  value={values.additionalNotes}
                  onChange={(event) => setValues((prev) => ({ ...prev, additionalNotes: event.target.value }))}
                  rows={4}
                />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="preview" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Preview Teks</CardTitle>
              <CardDescription>Gunakan preview ini untuk copy ke WA/email dan arsip harian.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={async () => {
                    await navigator.clipboard.writeText(previewText)
                    toast.success("Preview disalin ke clipboard.")
                  }}
                >
                  Copy Text
                </Button>
                <Button type="button" variant="outline" onClick={exportPreviewXlsx}>
                  <Download className="mr-2 h-4 w-4" /> Export XLSX
                </Button>
              </div>
              <Textarea value={previewText} readOnly rows={22} className="font-mono text-xs" />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="saved">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
            <Card>
              <CardHeader>
                <CardTitle>Saved Reports</CardTitle>
                <CardDescription>Pilih laporan yang sudah disimpan lalu muat kembali ke form.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    value={savedSearch}
                    onChange={(event) => setSavedSearch(event.target.value)}
                    placeholder="Cari tanggal / nama"
                    className="flex-1 min-w-[200px]"
                  />
                  <AlertDialog open={deleteAllOpen} onOpenChange={setDeleteAllOpen}>
                    <AlertDialogTrigger asChild>
                      <Button type="button" variant="destructive" disabled={savedReports.length === 0}>
                        <Trash2 className="mr-2 h-4 w-4" /> Delete All
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Hapus semua report harian?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Tindakan ini akan menghapus semua laporan yang tersimpan dan tidak dapat dibatalkan.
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
                              isActive
                                ? "border-primary/60 bg-primary/5"
                                : "hover:bg-muted/60"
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

            <Card>
              <CardHeader>
                <CardTitle>Detail Laporan</CardTitle>
                <CardDescription>Preview dan aksi untuk laporan yang dipilih.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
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
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium">{selectedReport.dateKey}</p>
                        <p className="text-xs text-muted-foreground">
                          Updated by {selectedReport.updatedBy?.fullName || selectedReport.updatedBy?.uid || "-"}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" variant="outline" onClick={() => void handleLoadSelected()}>
                          <Save className="mr-2 h-4 w-4" /> Load ke Form
                        </Button>
                        <AlertDialog open={deleteSingleOpen} onOpenChange={setDeleteSingleOpen}>
                          <AlertDialogTrigger asChild>
                            <Button type="button" variant="destructive">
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

                    <Textarea value={selectedPreviewText} readOnly rows={20} className="font-mono text-xs" />
                  </>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="mp-management" className="space-y-4">
          <MpManagement projectId={projectId} />
        </TabsContent>

        <TabsContent value="config">
          <Card>
            <CardHeader>
              <CardTitle>Config</CardTitle>
              <CardDescription>
                Kelola daftar nama produk untuk Daily Report. MP code otomatis mengikuti Master Data Mesin.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-2">
                <Label>Product Names</Label>
                <div className="flex flex-wrap gap-2">
                  {productNames.map((item) => (
                    <Badge key={item} variant="outline" className="gap-1">
                      {item}
                      <button
                        type="button"
                        className="rounded-sm px-1 hover:bg-black/10"
                        onClick={() => setProductNames((prev) => prev.filter((name) => name !== item))}
                      >
                        x
                      </button>
                    </Badge>
                  ))}
                </div>
              
                <div className="flex gap-2">
                  <Input value={configInputProduct} onChange={(event) => setConfigInputProduct(event.target.value)} placeholder="Tambah nama produk" />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      const next = normalizeItemList([...productNames, configInputProduct])
                      setProductNames(next)
                      setConfigInputProduct("")
                    }}
                  >
                    Tambah
                  </Button>
                </div>
              </div>

              <Button type="button" onClick={() => void handleSaveConfig()}>
                Simpan Config
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
