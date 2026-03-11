"use client"

import { useEffect, useState, type ReactNode } from "react"
import { useDraggable, useDroppable } from "@dnd-kit/core"
import { CSS } from "@dnd-kit/utilities"
import { Check, ChevronsUpDown } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

import type {
  AutoDnDMeta,
  AutoMatchConfidence,
  MappingDnDChipMeta,
  MappingDnDSlotMeta,
  ProductionItem,
} from "./types"

export const NAME_TOKEN_REPLACEMENTS: Record<string, string> = {
  CH: "CHOCOLATE",
  COKLAT: "CHOCOLATE",
  CHOCO: "CHOCOLATE",
  VNL: "VANILLA",
  VA: "VANILLA",
  STW: "STRAWBERRY",
  SBJ: "STRAWBERRY",
  REFILL: "RF",
  SERIES: "SR",
}

export const NAME_STOPWORDS = new Set([
  "WF",
  "WAFER",
  "TANGO",
  "PND",
  "BANDER",
  "BANDED",
  "PCS",
  "GR",
  "G",
  "LS",
])

export function normalizeCode(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "")
}

export function normalizeName(value: string): string {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

export function toNameTokens(value: string): string[] {
  return normalizeName(value)
    .split(" ")
    .filter(Boolean)
    .map((token) => NAME_TOKEN_REPLACEMENTS[token] ?? token)
    .filter((token) => !NAME_STOPWORDS.has(token))
}

export function toNumberTokens(value: string): string[] {
  const matches = normalizeName(value).match(/\d+/g)
  return matches ?? []
}

export function jaccardScore(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0
  const aSet = new Set(a)
  const bSet = new Set(b)
  let intersection = 0
  aSet.forEach((token) => {
    if (bSet.has(token)) intersection += 1
  })
  const union = aSet.size + bSet.size - intersection
  return union > 0 ? intersection / union : 0
}

export function lineOverlapScore(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0
  const aSet = new Set(a)
  return b.some((line) => aSet.has(line)) ? 1 : 0
}

export function codeSimilarity(left: string, right: string): number {
  const a = normalizeCode(left)
  const b = normalizeCode(right)
  if (!a || !b) return 0
  if (a === b) return 1
  if (a.length >= 6 && b.length >= 6 && (a.startsWith(b.slice(0, 6)) || b.startsWith(a.slice(0, 6)))) {
    return 0.65
  }
  if (a.includes(b) || b.includes(a)) return 0.55
  return 0
}

export function nameSimilarity(left: string, right: string): number {
  const leftTokens = toNameTokens(left)
  const rightTokens = toNameTokens(right)
  const base = jaccardScore(leftTokens, rightTokens)
  const leftNumbers = toNumberTokens(left)
  const rightNumbers = toNumberTokens(right)
  const numberScore = jaccardScore(leftNumbers, rightNumbers)
  return base * 0.72 + numberScore * 0.28
}

export function pairScore(
  left: ProductionItem,
  right: ProductionItem,
  mode: "rp-rp" | "rp-lhp",
): number {
  const code = codeSimilarity(left.itemNo, right.itemNo)
  const name = nameSimilarity(left.item, right.item)
  const line = lineOverlapScore(left.lines, right.lines)
  if (mode === "rp-rp") return code * 0.65 + name * 0.3 + line * 0.05
  return code * 0.1 + name * 0.8 + line * 0.1
}

export function confidenceFromScore(score: number): AutoMatchConfidence {
  if (score >= 0.82) return "high"
  if (score >= 0.62) return "medium"
  return "low"
}

export function confidenceBadgeClass(confidence: AutoMatchConfidence): string {
  if (confidence === "high") return "border-emerald-500/40 bg-emerald-50 text-emerald-700"
  if (confidence === "medium") return "border-amber-500/40 bg-amber-50 text-amber-700"
  return "border-slate-400/40 bg-slate-100 text-slate-700"
}

export function normalizeLineCode(value: string): string {
  const normalized = value.trim().toUpperCase()
  const match = normalized.match(/LINE\s*0*(\d{1,2})/) ?? normalized.match(/^0*(\d{1,2})$/)
  if (!match) return normalized
  return String(Number(match[1])).padStart(2, "0")
}

export function getNormalizedItemLines(item: ProductionItem): string[] {
  const set = new Set(
    item.lines
      .map((line) => normalizeLineCode(line))
      .filter(Boolean),
  )
  return Array.from(set).sort((left, right) => left.localeCompare(right, undefined, { numeric: true }))
}

export function itemHasLine(item: ProductionItem, lineCode: string): boolean {
  const normalizedTarget = normalizeLineCode(lineCode)
  return getNormalizedItemLines(item).includes(normalizedTarget)
}

export function makeLineItemKey(lineCode: string, itemNo: string): string {
  return `${normalizeLineCode(lineCode)}::${itemNo}`
}

export function parseCutoffDay(value: string): number | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const parsed = Number.parseInt(trimmed, 10)
  if (!Number.isFinite(parsed) || parsed < 1 || parsed > 31) return null
  return parsed
}

export function parseDateHeaderDay(value: unknown): number | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  const match = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/)
  if (!match) return null
  const day = Number.parseInt(match[1], 10)
  if (!Number.isFinite(day) || day < 1 || day > 31) return null
  return day
}

export function toNumericCell(value: unknown): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0
  if (typeof value !== "string") return 0
  const raw = value.trim()
  if (!raw) return 0

  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(raw)) {
    const normalized = raw.replace(/\./g, "").replace(",", ".")
    const parsed = Number.parseFloat(normalized)
    return Number.isFinite(parsed) ? parsed : 0
  }

  const normalized = raw.replace(/,/g, "")
  const parsed = Number.parseFloat(normalized)
  return Number.isFinite(parsed) ? parsed : 0
}

export function buildQtyByLineItemMap(
  aoa: Array<Array<string | number | null>>,
  cutoffDay: number | null,
): Map<string, number> {
  const map = new Map<string, number>()
  if (!Array.isArray(aoa) || aoa.length < 4) return map

  const headerRow = aoa[0] ?? []
  const maxCol = Math.max(...aoa.map((row) => row.length), 0)
  let grandCol = -1
  const dailyCols: Array<{ col: number; day: number }> = []

  for (let col = 3; col < maxCol; col += 1) {
    const headerVal = headerRow[col]
    if (typeof headerVal === "string" && headerVal.trim().toUpperCase() === "GRAND") {
      grandCol = col
      continue
    }
    const day = parseDateHeaderDay(headerVal)
    if (day !== null) {
      dailyCols.push({ col, day })
    }
  }

  const activeDailyCols = cutoffDay ? dailyCols.filter((entry) => entry.day <= cutoffDay) : dailyCols

  for (let rowIndex = 3; rowIndex < aoa.length; rowIndex += 1) {
    const row = aoa[rowIndex] ?? []
    const lineCode = normalizeLineCode(String(row[0] ?? "").trim())
    const itemNo = String(row[1] ?? "").trim()
    if (!lineCode || lineCode === "-" || !itemNo) continue

    const qty = cutoffDay !== null
      ? activeDailyCols.reduce((sum, entry) => sum + toNumericCell(row[entry.col]), 0)
      : grandCol >= 0
        ? toNumericCell(row[grandCol])
        : activeDailyCols.reduce((sum, entry) => sum + toNumericCell(row[entry.col]), 0)

    const key = makeLineItemKey(lineCode, itemNo)
    map.set(key, (map.get(key) ?? 0) + qty)
  }

  return map
}

export function formatQtyDisplay(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "-"
  return new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)
}

export function maxWeightAssignments(weightMatrix: number[][]): Array<[number, number]> {
  const rowCount = weightMatrix.length
  const colCount = rowCount > 0 ? weightMatrix[0].length : 0
  if (rowCount === 0 || colCount === 0) return []

  let maxWeight = Number.NEGATIVE_INFINITY
  for (const row of weightMatrix) {
    for (const weight of row) {
      if (Number.isFinite(weight) && weight > maxWeight) maxWeight = weight
    }
  }
  if (!Number.isFinite(maxWeight)) maxWeight = 0

  const size = Math.max(rowCount, colCount)
  const padCost = maxWeight + 1
  const cost: number[][] = Array.from({ length: size }, (_, rowIndex) =>
    Array.from({ length: size }, (_, colIndex) => {
      if (rowIndex < rowCount && colIndex < colCount) {
        return maxWeight - weightMatrix[rowIndex][colIndex]
      }
      return padCost
    }),
  )

  const u = Array(size + 1).fill(0)
  const v = Array(size + 1).fill(0)
  const p = Array(size + 1).fill(0)
  const way = Array(size + 1).fill(0)

  for (let i = 1; i <= size; i += 1) {
    p[0] = i
    let j0 = 0
    const minv = Array(size + 1).fill(Number.POSITIVE_INFINITY)
    const used = Array(size + 1).fill(false)

    do {
      used[j0] = true
      const i0 = p[j0]
      let delta = Number.POSITIVE_INFINITY
      let j1 = 0

      for (let j = 1; j <= size; j += 1) {
        if (used[j]) continue
        const cur = cost[i0 - 1][j - 1] - u[i0] - v[j]
        if (cur < minv[j]) {
          minv[j] = cur
          way[j] = j0
        }
        if (minv[j] < delta) {
          delta = minv[j]
          j1 = j
        }
      }

      for (let j = 0; j <= size; j += 1) {
        if (used[j]) {
          u[p[j]] += delta
          v[j] -= delta
        } else {
          minv[j] -= delta
        }
      }
      j0 = j1
    } while (p[j0] !== 0)

    do {
      const j1 = way[j0]
      p[j0] = p[j1]
      j0 = j1
    } while (j0 !== 0)
  }

  const result: Array<[number, number]> = []
  for (let col = 1; col <= size; col += 1) {
    const row = p[col]
    if (row === 0) continue
    const rowIndex = row - 1
    const colIndex = col - 1
    if (rowIndex < rowCount && colIndex < colCount) {
      result.push([rowIndex, colIndex])
    }
  }
  return result
}

function useIsDesktop(minWidth = 1024): boolean {
  const [isDesktop, setIsDesktop] = useState(false)

  useEffect(() => {
    const media = window.matchMedia(`(min-width: ${minWidth}px)`)
    const onChange = () => setIsDesktop(media.matches)
    onChange()
    media.addEventListener("change", onChange)
    return () => media.removeEventListener("change", onChange)
  }, [minWidth])

  return isDesktop
}

export function ItemCombobox({
  items,
  value,
  onChange,
  placeholder,
  emptyLabel,
  disabled,
  title,
  lineContext,
}: {
  items: ProductionItem[]
  value: string
  onChange: (val: string) => void
  placeholder: string
  emptyLabel: string
  disabled?: boolean
  title: string
  lineContext?: string
}) {
  const [open, setOpen] = useState(false)
  const isDesktop = useIsDesktop()
  const normalizedLineContext = lineContext ? normalizeLineCode(lineContext) : ""
  const displayLineLabel = normalizedLineContext || "-"
  const scopedItems = normalizedLineContext
    ? items.filter((item) => itemHasLine(item, normalizedLineContext))
    : items
  const selected = scopedItems.find((i) => i.itemNo === value) ?? null

  const triggerButton = (
    <Button
      variant="outline"
      role="combobox"
      aria-expanded={open}
      disabled={disabled}
      className="h-auto min-h-9 w-full justify-between gap-2 px-3 py-2 text-left font-normal"
    >
      <span className="min-w-0 flex-1 truncate text-xs">
            {selected ? (
              <span className="flex flex-col gap-0.5">
                <span className="font-mono text-[11px] text-muted-foreground">{selected.itemNo}</span>
                <span className="truncate text-xs">{selected.item}</span>
                <span className="text-[10px] text-muted-foreground/70">LINE {displayLineLabel}</span>
              </span>
            ) : (
              <span className="text-muted-foreground">{placeholder}</span>
        )}
      </span>
      <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 opacity-50" />
    </Button>
  )

  const commandList = (
    <Command>
      <CommandInput placeholder="Cari kode atau nama item..." className="h-9 text-xs" />
      <CommandList className="max-h-[55vh]">
        <CommandEmpty>
          <span className="text-xs text-muted-foreground">{emptyLabel}</span>
        </CommandEmpty>
        <CommandGroup>
          {scopedItems.map((item) => (
            <CommandItem
              key={item.itemNo}
              value={`${item.itemNo} ${item.item}`}
              onSelect={() => {
                onChange(item.itemNo === value ? "" : item.itemNo)
                setOpen(false)
              }}
              className="flex items-start gap-2 py-2"
            >
              <Check className={cn("mt-0.5 h-3.5 w-3.5 shrink-0", value === item.itemNo ? "opacity-100" : "opacity-0")} />
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="font-mono text-[11px] text-muted-foreground">{item.itemNo}</span>
                <span className="break-words text-xs leading-snug">{item.item}</span>
                <span className="text-[10px] text-muted-foreground/60">LINE {displayLineLabel}</span>
              </span>
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </Command>
  )

  if (!isDesktop) {
    return (
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>{triggerButton}</DialogTrigger>
        <DialogContent className="max-h-[calc(100vh-1rem)] w-[calc(100%-1rem)] max-w-[calc(100%-1rem)] p-0 sm:max-w-md">
          <DialogHeader className="px-4 pt-4 pb-0">
            <DialogTitle className="text-sm">{title}</DialogTitle>
            <DialogDescription className="text-xs">Pilih item dari daftar untuk mempercepat mapping.</DialogDescription>
          </DialogHeader>
          <div className="p-4 pt-2">{commandList}</div>
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{triggerButton}</PopoverTrigger>
      <PopoverContent className="w-[min(420px,_90vw)] p-0" align="start">
        {commandList}
      </PopoverContent>
    </Popover>
  )
}

export function AutoDraggableChip({
  id,
  meta,
  label,
  qty,
  cutoffDay,
}: {
  id: string
  meta: AutoDnDMeta
  label: string
  qty: number | null
  cutoffDay: number | null
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id,
    data: meta,
  })

  const style = {
    transform: CSS.Translate.toString(transform),
    opacity: isDragging ? 0.6 : 1,
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      className="cursor-grab rounded-md border bg-background px-2 py-1 active:cursor-grabbing"
    >
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap gap-1">
          <Badge variant="outline" className="w-fit px-1.5 py-0 text-[10px] text-muted-foreground">
            LINE {meta.line}
          </Badge>
          <Badge variant="secondary" className="w-fit px-1.5 py-0 text-[10px]">
            {cutoffDay !== null ? `QTY<=${cutoffDay}` : "QTY"} {formatQtyDisplay(qty)}
          </Badge>
        </div>
        <span className="whitespace-normal break-words text-[11px] leading-snug">{label}</span>
      </div>
    </div>
  )
}

export function AutoDropSlot({
  id,
  data,
  children,
}: {
  id: string
  data: Omit<AutoDnDMeta, "itemNo">
  children: ReactNode
}) {
  const { setNodeRef, isOver } = useDroppable({ id, data })
  return (
    <div ref={setNodeRef} className={cn("min-h-9 rounded-md border border-dashed p-1.5", isOver && "border-primary bg-primary/5")}>
      {children}
    </div>
  )
}

export function MappingDraggableChip({
  id,
  meta,
}: {
  id: string
  meta: MappingDnDChipMeta
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id,
    data: meta,
  })

  const style = {
    transform: CSS.Translate.toString(transform),
    opacity: isDragging ? 0.65 : 1,
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      className="cursor-grab rounded-md border bg-background px-2 py-1 active:cursor-grabbing"
    >
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-1">
          <Badge variant="outline" className="px-1.5 py-0 font-mono text-[10px] text-muted-foreground">
            {meta.itemNo}
          </Badge>
          <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
            QTY {formatQtyDisplay(meta.qty)}
          </Badge>
        </div>
        <span className="line-clamp-2 break-words text-xs leading-snug">{meta.itemName || "Tanpa nama"}</span>
      </div>
    </div>
  )
}

export function MappingDropSlot({
  id,
  data,
  disabled,
  children,
}: {
  id: string
  data: MappingDnDSlotMeta
  disabled?: boolean
  children: ReactNode
}) {
  const { setNodeRef, isOver } = useDroppable({
    id,
    data,
    disabled,
  })

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "min-h-10 rounded-md border border-dashed p-1.5",
        !disabled && isOver && "border-primary bg-primary/5",
        disabled && "opacity-70",
      )}
    >
      {children}
    </div>
  )
}
