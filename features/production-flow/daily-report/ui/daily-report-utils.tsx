import { type ReactNode } from "react"
import { CSS } from "@dnd-kit/utilities"
import { useSortable } from "@dnd-kit/sortable"

import {
  computeLossOutputCtn,
  computeOvenStopMinutes,
  computeDailyReportTotals,
  createEmptyLine,
  type DailyReportIssue,
  type DailyReportLine,
  type DailyReportValues,
} from "@/features/production-flow/daily-report/model/schema"

export interface DirtyChangeItem {
  id: string
  label: string
  rawPath: string
  lineNumber?: number
}

export const AUTOSAVE_MS = 700
export const UNDO_LIMIT = 30
export const UNDO_DEBOUNCE_MS = 500
export const DIRTY_FIELD_CLASS = "ring-1 ring-amber-500/40 bg-amber-500/10"

export function cloneDailyReportValues(values: DailyReportValues): DailyReportValues {
  if (typeof structuredClone === "function") {
    return structuredClone(values)
  }
  return JSON.parse(JSON.stringify(values)) as DailyReportValues
}

export function createValuesHistorySignature(values: DailyReportValues): string {
  return JSON.stringify(values, (_key, value) => {
    if (typeof value === "number" && Number.isNaN(value)) return null
    return value
  })
}

export function isEditableElement(target: EventTarget | null): boolean {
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

export function buildDirtyChanges(base: DailyReportValues, current: DailyReportValues): DirtyChangeItem[] {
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

  const attachmentGroups = [
    { key: "photos", label: "Foto" },
    { key: "videos", label: "Video" },
  ] as const

  for (const group of attachmentGroups) {
    const baseItems = new Map(base.attachments[group.key].map((item) => [item.id, item]))
    const currentItems = new Map(current.attachments[group.key].map((item) => [item.id, item]))

    current.attachments[group.key].forEach((attachment, index) => {
      const baseAttachment = baseItems.get(attachment.id)
      const attachmentLabel = `Dokumentasi > ${group.label} #${index + 1}`
      if (!baseAttachment) {
        pushDirtyChange(changes, `attachment-added-${attachment.id}`, `${attachmentLabel} > Ditambahkan`, `attachments.${group.key}.${attachment.id}`)
        return
      }

      if (baseAttachment.caption !== attachment.caption) {
        pushDirtyChange(changes, `attachment-caption-${attachment.id}`, `${attachmentLabel} > Caption`, `attachments.${group.key}.${attachment.id}.caption`)
      }

      if (base.attachments[group.key][index]?.id !== attachment.id) {
        pushDirtyChange(changes, `attachment-order-${attachment.id}`, `${attachmentLabel} > Urutan`, `attachments.${group.key}.${attachment.id}.order`)
      }
    })

    base.attachments[group.key].forEach((attachment, index) => {
      if (!currentItems.has(attachment.id)) {
        pushDirtyChange(changes, `attachment-removed-${attachment.id}`, `Dokumentasi > ${group.label} #${index + 1} > Dihapus`, `attachments.${group.key}.${attachment.id}`)
      }
    })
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
      pushDirtyChange(changes, `line-number-${line.id}`, `${lineLabel} > Nomor LINE`, `lines.${line.id}.lineNumber`, line.lineNumber)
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
      pushDirtyChange(changes, `line-karton-${line.id}`, `${lineLabel} > BS Karton`, `lines.${line.id}.badstock.karton`, line.lineNumber)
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
        pushDirtyChange(changes, `product-removed-${product.id}`, `${lineLabel} > Produk Dihapus`, `lines.${line.id}.products.${product.id}`, line.lineNumber)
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
        pushDirtyChange(changes, `issue-oven-start-${issue.id}`, `${issueLabel} > Teks Awal Oven`, `lines.${line.id}.issues.${issue.id}.ovenTextStart`, line.lineNumber)
      }
      if (baseIssue.ovenTextEnd !== issue.ovenTextEnd) {
        pushDirtyChange(changes, `issue-oven-end-${issue.id}`, `${issueLabel} > Teks Akhir Oven`, `lines.${line.id}.issues.${issue.id}.ovenTextEnd`, line.lineNumber)
      }

      const baseStops = new Map(baseIssue.ovenStops.map((stop) => [stop.id, stop]))
      const currentStops = new Map(issue.ovenStops.map((stop) => [stop.id, stop]))

      issue.ovenStops.forEach((stop, stopIndex) => {
        const baseStop = baseStops.get(stop.id)
        const stopLabel = `${issueLabel} > Stop #${stopIndex + 1}`
        if (!baseStop) {
          pushDirtyChange(changes, `issue-stop-added-${stop.id}`, `${stopLabel} > Ditambahkan`, `lines.${line.id}.issues.${issue.id}.ovenStops.${stop.id}`, line.lineNumber)
          return
        }

        if (baseStop.mode !== stop.mode) {
          pushDirtyChange(changes, `issue-stop-mode-${stop.id}`, `${stopLabel} > Mode`, `lines.${line.id}.issues.${issue.id}.ovenStops.${stop.id}.mode`, line.lineNumber)
        }
        if (baseStop.showStopOvenText !== stop.showStopOvenText) {
          pushDirtyChange(changes, `issue-stop-show-${stop.id}`, `${stopLabel} > Tampilkan Stop Oven`, `lines.${line.id}.issues.${issue.id}.ovenStops.${stop.id}.showStopOvenText`, line.lineNumber)
        }
        if (!isSameNumber(baseStop.targetPerHourCtn ?? 0, stop.targetPerHourCtn ?? 0)) {
          pushDirtyChange(changes, `issue-stop-target-${stop.id}`, `${stopLabel} > Target/Jam`, `lines.${line.id}.issues.${issue.id}.ovenStops.${stop.id}.targetPerHourCtn`, line.lineNumber)
        }
        if (baseStop.reason !== stop.reason) {
          pushDirtyChange(changes, `issue-stop-reason-${stop.id}`, `${stopLabel} > Alasan`, `lines.${line.id}.issues.${issue.id}.ovenStops.${stop.id}.reason`, line.lineNumber)
        }

        if (stop.mode === "minutes") {
          const baseMinutes = baseStop.mode === "minutes" ? baseStop.minutes ?? 0 : 0
          if (!isSameNumber(baseMinutes, stop.minutes ?? 0)) {
            pushDirtyChange(changes, `issue-stop-minutes-${stop.id}`, `${stopLabel} > Menit`, `lines.${line.id}.issues.${issue.id}.ovenStops.${stop.id}.minutes`, line.lineNumber)
          }
        } else {
          const baseStart = baseStop.mode === "range" ? baseStop.start : ""
          const baseEnd = baseStop.mode === "range" ? baseStop.end : ""
          if (baseStart !== stop.start) {
            pushDirtyChange(changes, `issue-stop-start-${stop.id}`, `${stopLabel} > Jam Mulai`, `lines.${line.id}.issues.${issue.id}.ovenStops.${stop.id}.start`, line.lineNumber)
          }
          if (baseEnd !== stop.end) {
            pushDirtyChange(changes, `issue-stop-end-${stop.id}`, `${stopLabel} > Jam Selesai`, `lines.${line.id}.issues.${issue.id}.ovenStops.${stop.id}.end`, line.lineNumber)
          }
        }
      })

      baseIssue.ovenStops.forEach((stop) => {
        if (!currentStops.has(stop.id)) {
          pushDirtyChange(changes, `issue-stop-removed-${stop.id}`, `${issueLabel} > Stop Dihapus`, `lines.${line.id}.issues.${issue.id}.ovenStops.${stop.id}`, line.lineNumber)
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

export function parseNumber(value: string): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

export function padLineNumber(value: number): string {
  return String(value).padStart(2, "0")
}

export type PlanVsActualCell = string | number | Date | null

export interface EepeManualDailyTotalRaw {
  totalBs: number | null
  input: number | null
}

export interface DailyReportAccumulationSummary {
  lines: Array<{ lineNumber: number; items: Array<{ name: string; plan: number; actual: number }> }>
  totalPlan: number
  totalActual: number
  badstock: {
    bb: number | null
    allu: number | null
    karton: number | null
  }
}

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

export function toNumeric(value: PlanVsActualCell): number {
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

export function getBpDailyValue(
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

export function getEepeDailyValue(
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

function parsePercentLikeCell(value: PlanVsActualCell): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null
  }
  if (value == null) return null

  const raw = String(value).trim().replace(/,/g, "")
  if (!raw) return null
  const normalized = raw.endsWith("%") ? raw.slice(0, -1).trim() : raw
  if (!normalized) return null

  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

function parseLineNumberCell(value: PlanVsActualCell): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? Math.trunc(value) : null
  }
  if (value == null) return null

  const raw = String(value).trim()
  if (!raw) return null

  const direct = Number(raw)
  if (Number.isFinite(direct)) return Math.trunc(direct)

  const match = raw.match(/(\d{1,3})/)
  if (!match) return null
  const parsed = Number(match[1])
  return Number.isFinite(parsed) ? Math.trunc(parsed) : null
}

interface EepeManualLookupSchema {
  headerRowIndex: number
  lineCol: number
  rasaCol: number | null
  metricCol: number
  unitCol: number | null
}

function resolveEepeManualLookupSchema(aoa: PlanVsActualCell[][]): EepeManualLookupSchema {
  for (let rowIndex = 0; rowIndex < aoa.length; rowIndex += 1) {
    const row = aoa[rowIndex] ?? []
    const col0 = normalizeCellText(row[0] ?? null)
    if (col0 !== "LINE") continue

    const hasRasa = normalizeCellText(row[1] ?? null) === "RASA"
    const metricCol = hasRasa ? 2 : 1
    if (normalizeCellText(row[metricCol] ?? null) !== "METRIC") continue

    const unitColCandidate = metricCol + 1
    const unitColHeader = normalizeCellText(row[unitColCandidate] ?? null)
    const unitCol = unitColHeader === "SATUAN" || unitColHeader === "UNIT" ? unitColCandidate : null

    return {
      headerRowIndex: rowIndex,
      lineCol: 0,
      rasaCol: hasRasa ? 1 : null,
      metricCol,
      unitCol,
    }
  }

  return {
    headerRowIndex: -1,
    lineCol: 0,
    rasaCol: 1,
    metricCol: 2,
    unitCol: null,
  }
}

export function getEepeManualDailyTotalPercent(aoa: PlanVsActualCell[][], dateKey: string, lineNumber: number): number | null {
  const totals = getEepeManualDailyTotalRaw(aoa, dateKey, lineNumber)
  if (totals.totalBs !== null && totals.input !== null && totals.input > 0) {
    return (totals.totalBs / totals.input) * 100
  }

  if (aoa.length < 2) return null
  const dateCol = findDateColumnIndex(aoa, dateKey)
  if (dateCol < 0) return null

  const schema = resolveEepeManualLookupSchema(aoa)

  const targetLineNumber = Math.trunc(lineNumber)
  const targetRasa = "TOTAL"
  const preferredMetrics = new Set([
    normalizeCellText(`BS LINE ${padLineNumber(targetLineNumber)} (TOTAL)`),
    normalizeCellText(`BS LINE ${targetLineNumber} (TOTAL)`),
  ])
  const fallbackMetric = normalizeCellText("TOTAL BS")
  const startIndex = schema.headerRowIndex >= 0 ? schema.headerRowIndex + 1 : 0
  let fallbackValue: number | null = null

  for (const row of aoa.slice(startIndex)) {
    const lineCellNumber = parseLineNumberCell(row[schema.lineCol] ?? null)
    if (lineCellNumber === null || lineCellNumber !== targetLineNumber) continue

    const rasaCell = normalizeCellText(schema.rasaCol !== null ? (row[schema.rasaCol] ?? null) : "TOTAL")
    if (rasaCell !== targetRasa) continue

    const metricRaw = String(row[schema.metricCol] ?? "").trim()
    if (!metricRaw) continue
    const metricBase = normalizeCellText(metricRaw.endsWith("(%)") ? metricRaw.slice(0, -4).trim() : metricRaw)
    const unitCell = normalizeCellText(schema.unitCol !== null ? (row[schema.unitCol] ?? null) : null)
    const isPercentRow = metricRaw.endsWith("(%)") || unitCell === "%"
    if (!isPercentRow) continue

    const value = parsePercentLikeCell(row[dateCol] ?? null)
    if (value === null) continue

    if (preferredMetrics.has(metricBase)) {
      return value
    }

    if (metricBase === fallbackMetric) {
      fallbackValue = value
    }
  }

  return fallbackValue
}

export function getEepeManualDailyTotalRaw(aoa: PlanVsActualCell[][], dateKey: string, lineNumber: number): EepeManualDailyTotalRaw {
  if (aoa.length < 2) {
    return {
      totalBs: null,
      input: null,
    }
  }
  const dateCol = findDateColumnIndex(aoa, dateKey)
  if (dateCol < 0) {
    return {
      totalBs: null,
      input: null,
    }
  }

  const schema = resolveEepeManualLookupSchema(aoa)

  const targetLineNumber = Math.trunc(lineNumber)
  const targetRasa = "TOTAL"
  const fallbackMetric = normalizeCellText("TOTAL BS")
  const startIndex = schema.headerRowIndex >= 0 ? schema.headerRowIndex + 1 : 0
  let totalBsValue: number | null = null
  let inputValue: number | null = null

  for (const row of aoa.slice(startIndex)) {
    const lineCellNumber = parseLineNumberCell(row[schema.lineCol] ?? null)
    if (lineCellNumber === null || lineCellNumber !== targetLineNumber) continue

    const rasaCell = normalizeCellText(schema.rasaCol !== null ? (row[schema.rasaCol] ?? null) : "TOTAL")
    if (rasaCell !== targetRasa) continue

    const metricRaw = String(row[schema.metricCol] ?? "").trim()
    if (!metricRaw) continue
    const metricBase = normalizeCellText(metricRaw.endsWith("(%)") ? metricRaw.slice(0, -4).trim() : metricRaw)
    const unitCell = normalizeCellText(schema.unitCol !== null ? (row[schema.unitCol] ?? null) : null)
    const isPercentRow = metricRaw.endsWith("(%)") || unitCell === "%"

    if (isPercentRow) {
      continue
    }

    const rawValue = toNumeric(row[dateCol] ?? null)
    if (!Number.isFinite(rawValue)) continue

    if (metricBase === fallbackMetric) {
      totalBsValue = rawValue
    } else if (metricBase === "INPUT") {
      inputValue = rawValue
    }
  }

  return {
    totalBs: totalBsValue,
    input: inputValue,
  }
}

export function computeRatioPercent(numerator: number | null, denominator: number | null): number | null {
  if (numerator === null || denominator === null || denominator <= 0) return null
  const pct = (numerator / denominator) * 100
  if (!Number.isFinite(pct)) return null
  return pct
}

export function findDailyColumnPair(aoa: PlanVsActualCell[][], dateKey: string): { planCol: number; actualCol: number } | null {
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

export function listDailyColumnPairsUpToDate(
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

export function toDateLabel(dateKey: string): string {
  if (!dateKey) return "-"
  const [year, month, day] = dateKey.split("-")
  if (!year || !month || !day) return dateKey
  return `${day}/${month}/${year}`
}

export function dateKeyToDate(dateKey: string): Date | undefined {
  const [yearText, monthText, dayText] = dateKey.split("-")
  const year = Number(yearText)
  const month = Number(monthText)
  const day = Number(dayText)
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return undefined
  return new Date(year, month - 1, day)
}

export function toDateKey(date: Date): string {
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

const twoDecimalFormatter = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function formatFixedTwoDecimals(value: number): string {
  if (!Number.isFinite(value)) return "0"
  return twoDecimalFormatter.format(value)
}

export function formatPreviewNumber(value: number): string {
  if (!Number.isFinite(value)) return "0"
  const formatted = twoDecimalFormatter.format(value)
  return formatted.endsWith(".00") ? formatted.slice(0, -3) : formatted
}

export function buildPreviewText(values: DailyReportValues): string {
  const totals = computeDailyReportTotals(values)
  const offLines = values.lines.filter((line) => line.isOff).sort((a, b) => a.lineNumber - b.lineNumber)
  const activeLines = values.lines.filter((line) => !line.isOff).sort((a, b) => a.lineNumber - b.lineNumber)

  const offText = offLines.length > 0 ? offLines.map((line) => `LINE ${padLineNumber(line.lineNumber)} OFF`).join("\n") : ""

  const linesText = activeLines
    .map((line) => {
      const products = line.products
        .filter((item) => item.name.trim())
        .map((item) => `- ${item.name} ${formatPreviewNumber(item.plan)} / ${formatPreviewNumber(item.actual)} (${formatPct(item.plan, item.actual)})`)
        .join("\n")
      const issuesText = line.issues.length > 0 ? line.issues.map((issue, index) => `${index + 1}. ${buildIssuePreviewText(issue)}`).join("\n") : ""
      return [
        `[LINE ${padLineNumber(line.lineNumber)}] :`,
        products || "- Tidak ada produk",
        `BS BB ${line.badstock.bb.toFixed(2)}%`,
        `BS Allu ${line.badstock.allu.toFixed(2)}%`,
        `BS Karton ${line.badstock.karton.toFixed(2)}%`,
        issuesText ? "Kendala :" : "",
        issuesText,
        line.notes ? `Catatan:\n${line.notes}` : "",
      ]
        .filter(Boolean)
        .join("\n")
    })
    .join("\n\n")

  const parts: string[] = [values.meta.siteTitle.toUpperCase(), `TANGGAL: ${toDateLabel(values.meta.date)}`, ""]

  if (offText) {
    parts.push(offText, "")
  }

  if (linesText) {
    parts.push(linesText, "")
  }

  parts.push(
    `TOTAL HARIAN: ${formatPreviewNumber(totals.totalPlan)} / ${formatPreviewNumber(totals.totalActual)} (${formatPct(totals.totalPlan, totals.totalActual)})`,
    `BS BB : ${totals.avgBadstockBb.toFixed(2)}%`,
    `BS ALLU : ${totals.avgBadstockAllu.toFixed(2)}%`,
    `BS KARTON : ${totals.avgBadstockKarton.toFixed(2)}%`,
  )

  if (values.additionalNotes) {
    parts.push(`\nCatatan Tambahan:\n${values.additionalNotes}`)
  }

  return parts.join("\n")
}

export function buildAccumulationText(
  accumulation: DailyReportAccumulationSummary | null,
  endDateKey: string,
): string {
  if (!accumulation || accumulation.lines.length === 0) return ""
  const [year, month] = endDateKey.split("-")
  const startLabel = year && month ? `01/${month}/${year}` : "01/--/----"

  const linesText = accumulation.lines
    .map((line) => {
      const header = `[LINE ${padLineNumber(line.lineNumber)}] :`
      const products = line.items
        .map((item) => `${item.name} ${formatPreviewNumber(item.plan)} / ${formatPreviewNumber(item.actual)} (${formatPct(item.plan, item.actual)})`)
        .join("\n")
      return [header, products].filter(Boolean).join("\n")
    })
    .join("\n\n")

  return [
    `AKUMULASI (${startLabel} - ${toDateLabel(endDateKey)})`,
    "=================================",
    linesText,
    "",
    `TOTAL AKUMULASI: ${formatPreviewNumber(accumulation.totalPlan)} / ${formatPreviewNumber(accumulation.totalActual)} (${formatPct(accumulation.totalPlan, accumulation.totalActual)})`,
    `BS BB : ${accumulation.badstock.bb === null ? "-" : `${accumulation.badstock.bb.toFixed(2)}%`}`,
    `BS ALLU : ${accumulation.badstock.allu === null ? "-" : `${accumulation.badstock.allu.toFixed(2)}%`}`,
    `BS KARTON : ${accumulation.badstock.karton === null ? "-" : `${accumulation.badstock.karton.toFixed(2)}%`}`,
  ].join("\n")
}

export function formatIssueSummary(issue: DailyReportIssue): string {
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

export function SortableIssueItem({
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
    <div ref={setNodeRef} style={style} className={isDragging ? "opacity-70" : undefined}>
      {children({
        attributes: attributes as unknown as Record<string, unknown>,
        listeners: listeners as unknown as Record<string, unknown>,
      })}
    </div>
  )
}

export function mergeLinesWithMaster(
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
