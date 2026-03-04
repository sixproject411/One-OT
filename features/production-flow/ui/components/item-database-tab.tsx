"use client"

import { useEffect, useMemo, useState, type ChangeEvent, type ReactNode } from "react"
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core"
import { CSS } from "@dnd-kit/utilities"
import { ArrowRight, Check, ChevronsUpDown, Link2, Loader2, Package, Plus, RefreshCw, Sparkles, Trash2, Unlink2, Upload } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  getLhpInputFgLatest,
  subscribeLhpInputFgLatest,
  type LhpInputFgSavedDocument,
} from "@/features/production-flow/data/lhp-input-fg-firestore"
import {
  getRpWaferAwalLatest,
  subscribeRpWaferAwalLatest,
  type RpWaferAwalSavedDocument,
} from "@/features/production-flow/data/rp-wafer-awal-firestore"
import {
  addItemMappingByLine,
  deleteItemMappingByLine,
  subscribeItemMappingsByLine,
  type ItemMappingByLine,
} from "@/features/production-flow/data/item-mapping-by-line-firestore"
import {
  extractUniqueItems,
  saveLhpInputFgItems,
  saveRpWaferAwalItems,
  saveRpWaferItems,
  subscribeLhpInputFgItems,
  subscribeRpWaferAwalItems,
  subscribeRpWaferItems,
  type ProductionItemsDocument,
} from "@/features/production-flow/data/production-items-firestore"
import {
  getRpWaferLatest,
  subscribeRpWaferLatest,
  type RpWaferSavedDocument,
} from "@/features/production-flow/data/rp-wafer-firestore"
import { useAuth } from "@/lib/firebase/auth-context"
import { cn } from "@/lib/utils"

export function ItemDatabaseTab({ projectId }: { projectId: string }) {
  const { user, userProfile } = useAuth()
  const [rpUpdateItems, setRpUpdateItems] = useState<ProductionItemsDocument | null>(null)
  const [rpAwalItems, setRpAwalItems] = useState<ProductionItemsDocument | null>(null)
  const [lhpItems, setLhpItems] = useState<ProductionItemsDocument | null>(null)
  const [mappings, setMappings] = useState<ItemMappingByLine[]>([])
  const [rpUpdateLoading, setRpUpdateLoading] = useState(true)
  const [rpAwalLoading, setRpAwalLoading] = useState(true)
  const [lhpLoading, setLhpLoading] = useState(true)
  const [mappingsLoading, setMappingsLoading] = useState(true)
  const [isSyncing, setIsSyncing] = useState(false)
  const [rpSource, setRpSource] = useState<"update" | "awal">("update")

  useEffect(() => {
    const unsub = subscribeRpWaferItems(
      projectId,
      (data) => { setRpUpdateItems(data); setRpUpdateLoading(false) },
      () => { setRpUpdateLoading(false) },
    )
    return unsub
  }, [projectId])

  useEffect(() => {
    const unsub = subscribeRpWaferAwalItems(
      projectId,
      (data) => { setRpAwalItems(data); setRpAwalLoading(false) },
      () => { setRpAwalLoading(false) },
    )
    return unsub
  }, [projectId])

  useEffect(() => {
    const unsub = subscribeLhpInputFgItems(
      projectId,
      (data) => { setLhpItems(data); setLhpLoading(false) },
      () => { setLhpLoading(false) },
    )
    return unsub
  }, [projectId])

  useEffect(() => {
    const unsub = subscribeItemMappingsByLine(projectId, (data) => {
      setMappings(data)
      setMappingsLoading(false)
    })
    return unsub
  }, [projectId])

  async function handleSync() {
    if (!user) return
    setIsSyncing(true)
    let rpCount = 0
    let lhpCount = 0

    try {
      const rpData = await getRpWaferLatest(projectId)
      const rpAwalData = rpSource === "awal" ? await getRpWaferAwalLatest(projectId) : null
      const rpSelectedData = rpSource === "awal" ? rpAwalData : rpData
      if (rpSelectedData) {
        const items = extractUniqueItems(rpSelectedData.aoa)
        rpCount = items.length
        const saveRpItems = rpSource === "awal" ? saveRpWaferAwalItems : saveRpWaferItems
        await saveRpItems(projectId, {
          items,
          metadata: {
            presetId: "rp-wafer",
            fileName: rpSelectedData.metadata.fileName,
            monthKey: rpSelectedData.metadata.monthKey,
            itemCount: items.length,
          },
          savedBy: { uid: user.uid, fullName: userProfile?.fullName ?? undefined },
        })
      }

      const lhpData = await getLhpInputFgLatest(projectId)
      if (lhpData) {
        const items = extractUniqueItems(lhpData.aoa)
        lhpCount = items.length
        await saveLhpInputFgItems(projectId, {
          items,
          metadata: { presetId: "lhp-input-fg", fileName: lhpData.metadata.fileName, monthKey: lhpData.metadata.monthKey, itemCount: items.length },
          savedBy: { uid: user.uid, fullName: userProfile?.fullName ?? undefined },
        })
      }
    } catch {
      toast.error("Gagal sync item dari database")
      setIsSyncing(false)
      return
    }

    setIsSyncing(false)

    if (rpCount === 0 && lhpCount === 0) {
      toast.error("Tidak ada data pivot di database untuk di-sync")
    } else {
      const parts: string[] = []
      if (rpCount > 0) parts.push(`${rpCount} item RP ${rpSource === "awal" ? "Awal" : "Update"}`)
      if (lhpCount > 0) parts.push(`${lhpCount} item LHP`)
      toast.success("Sync berhasil", { description: parts.join(", ") })
    }
  }

  const isLoading = rpUpdateLoading || rpAwalLoading || lhpLoading || mappingsLoading

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16 sm:py-20">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Memuat item database...</p>
          </div>
        </CardContent>
      </Card>
    )
  }

  const matchedRpUpdateKeys = new Set(
    mappings
      .filter((m) => m.rpItemNo && m.lhpItemNo)
      .map((m) => makeLineItemKey(m.lineCode, m.rpItemNo)),
  )
  const registeredRpUpdateKeys = new Set(
    mappings
      .filter((m) => m.rpItemNo && !m.lhpItemNo)
      .map((m) => makeLineItemKey(m.lineCode, m.rpItemNo)),
  )
  const matchedRpAwalKeys = new Set(
    mappings
      .filter((m) => m.rpAwalItemNo && m.lhpItemNo)
      .map((m) => makeLineItemKey(m.lineCode, m.rpAwalItemNo)),
  )
  const registeredRpAwalKeys = new Set(
    mappings
      .filter((m) => m.rpAwalItemNo && !m.lhpItemNo)
      .map((m) => makeLineItemKey(m.lineCode, m.rpAwalItemNo)),
  )
  const matchedLhpKeys = new Set(
    mappings
      .filter((m) => (m.rpItemNo || m.rpAwalItemNo) && m.lhpItemNo)
      .map((m) => makeLineItemKey(m.lineCode, m.lhpItemNo)),
  )
  const registeredLhpKeys = new Set(
    mappings
      .filter((m) => !m.rpItemNo && !m.rpAwalItemNo && m.lhpItemNo)
      .map((m) => makeLineItemKey(m.lineCode, m.lhpItemNo)),
  )

  return (
    <Tabs defaultValue="item-list" className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <TabsList className="h-8 w-full sm:w-auto">
          <TabsTrigger value="item-list" className="h-7 flex-1 gap-1.5 text-xs sm:flex-none">
            <Package className="hidden h-3.5 w-3.5 sm:block" />
            Daftar Item
          </TabsTrigger>
          <TabsTrigger value="item-mapping" className="h-7 flex-1 gap-1.5 text-xs sm:flex-none">
            <Link2 className="hidden h-3.5 w-3.5 sm:block" />
            Mapping
            {mappings.length > 0 && (
              <Badge variant="secondary" className="ml-1 h-4 px-1 text-[10px]">{mappings.length}</Badge>
            )}
          </TabsTrigger>
        </TabsList>

        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <Label className="text-xs whitespace-nowrap">Sync Sumber RP</Label>
            <Select value={rpSource} onValueChange={(value) => setRpSource(value as "update" | "awal")}> 
              <SelectTrigger className="h-8 w-full text-xs sm:w-[170px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="update">RP Update (Default)</SelectItem>
                <SelectItem value="awal">RP Awal</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button variant="outline" size="sm" onClick={handleSync} disabled={isSyncing || !user} className="h-8 w-full gap-1.5 sm:w-auto">
            {isSyncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            <span className="text-xs">Sync dari Database</span>
          </Button>
        </div>
      </div>

      {/* Sub-tab: Daftar Item */}
      <TabsContent value="item-list" className="mt-0 space-y-4">
        {!rpUpdateItems && !rpAwalItems && !lhpItems ? (
          <Card>
            <CardContent className="flex items-center justify-center py-16 sm:py-20">
              <div className="flex flex-col items-center gap-4 text-center">
                <Package className="h-12 w-12 text-muted-foreground/50" />
                <div className="space-y-1.5">
                  <p className="text-base font-medium text-muted-foreground">Belum ada item tersimpan</p>
                  <p className="max-w-xs text-sm text-muted-foreground/70">
                    Klik &ldquo;Sync dari Database&rdquo; untuk mengambil item dari data pivot, atau simpan data dari tab &ldquo;Input&rdquo;.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        ) : (
          <>
            {rpAwalItems ? (
              <ItemPresetCard
                label="Item RP Awal"
                data={rpAwalItems}
                matchedKeys={matchedRpAwalKeys}
                registeredKeys={registeredRpAwalKeys}
              />
            ) : null}
            {rpUpdateItems ? (
              <ItemPresetCard
                label="Item RP Update"
                data={rpUpdateItems}
                matchedKeys={matchedRpUpdateKeys}
                registeredKeys={registeredRpUpdateKeys}
              />
            ) : null}
            {lhpItems ? <ItemPresetCard label="Item LHP Input FG" data={lhpItems} matchedKeys={matchedLhpKeys} registeredKeys={registeredLhpKeys} /> : null}
          </>
        )}
      </TabsContent>

      {/* Sub-tab: Mapping */}
      <TabsContent value="item-mapping" className="mt-0">
        <MappingEditor
          projectId={projectId}
          rpUpdateItems={rpUpdateItems?.items ?? []}
          rpAwalItems={rpAwalItems?.items ?? []}
          lhpItems={lhpItems?.items ?? []}
          mappings={mappings}
        />
      </TabsContent>
    </Tabs>
  )
}

// ---------------------------------------------------------------------------
// Mapping Editor
// ---------------------------------------------------------------------------

interface ProductionItem { itemNo: string; item: string; lines: string[] }

type AutoMatchConfidence = "high" | "medium" | "low"

interface AutoMatchSuggestion {
  id: string
  line: string
  rpAwal: ProductionItem | null
  rpUpdate: ProductionItem | null
  lhp: ProductionItem | null
  score: number
  confidence: AutoMatchConfidence
  reasons: string[]
}

interface AutoDraftRow {
  id: string
  rpAwalItemNo: string | null
  rpUpdateItemNo: string | null
  lhpItemNo: string | null
  score: number
  confidence: AutoMatchConfidence
  reasons: string[]
}

interface AutoDraftLine {
  line: string
  rows: AutoDraftRow[]
  pool: {
    rpAwal: string[]
    rpUpdate: string[]
    lhp: string[]
  }
}

interface AutoDnDMeta {
  line: string
  area: "pool" | "slot"
  type: "rpAwal" | "rpUpdate" | "lhp"
  rowId?: string
  itemNo: string
}

const NAME_TOKEN_REPLACEMENTS: Record<string, string> = {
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

const NAME_STOPWORDS = new Set([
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

function normalizeCode(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "")
}

function normalizeName(value: string): string {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

function toNameTokens(value: string): string[] {
  return normalizeName(value)
    .split(" ")
    .filter(Boolean)
    .map((token) => NAME_TOKEN_REPLACEMENTS[token] ?? token)
    .filter((token) => !NAME_STOPWORDS.has(token))
}

function toNumberTokens(value: string): string[] {
  const matches = normalizeName(value).match(/\d+/g)
  return matches ?? []
}

function jaccardScore(a: string[], b: string[]): number {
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

function lineOverlapScore(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0
  const aSet = new Set(a)
  return b.some((line) => aSet.has(line)) ? 1 : 0
}

function codeSimilarity(left: string, right: string): number {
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

function nameSimilarity(left: string, right: string): number {
  const leftTokens = toNameTokens(left)
  const rightTokens = toNameTokens(right)
  const base = jaccardScore(leftTokens, rightTokens)
  const leftNumbers = toNumberTokens(left)
  const rightNumbers = toNumberTokens(right)
  const numberScore = jaccardScore(leftNumbers, rightNumbers)
  return base * 0.72 + numberScore * 0.28
}

function pairScore(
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

function confidenceFromScore(score: number): AutoMatchConfidence {
  if (score >= 0.82) return "high"
  if (score >= 0.62) return "medium"
  return "low"
}

function confidenceBadgeClass(confidence: AutoMatchConfidence): string {
  if (confidence === "high") return "border-emerald-500/40 bg-emerald-50 text-emerald-700"
  if (confidence === "medium") return "border-amber-500/40 bg-amber-50 text-amber-700"
  return "border-slate-400/40 bg-slate-100 text-slate-700"
}

function normalizeLineCode(value: string): string {
  const normalized = value.trim().toUpperCase()
  const match = normalized.match(/LINE\s*0*(\d{1,2})/) ?? normalized.match(/^0*(\d{1,2})$/)
  if (!match) return normalized
  return String(Number(match[1])).padStart(2, "0")
}

function getNormalizedItemLines(item: ProductionItem): string[] {
  const set = new Set(
    item.lines
      .map((line) => normalizeLineCode(line))
      .filter(Boolean),
  )
  return Array.from(set).sort((left, right) => left.localeCompare(right, undefined, { numeric: true }))
}

function itemHasLine(item: ProductionItem, lineCode: string): boolean {
  const normalizedTarget = normalizeLineCode(lineCode)
  return getNormalizedItemLines(item).includes(normalizedTarget)
}

function makeLineItemKey(lineCode: string, itemNo: string): string {
  return `${normalizeLineCode(lineCode)}::${itemNo}`
}

function parseCutoffDay(value: string): number | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const parsed = Number.parseInt(trimmed, 10)
  if (!Number.isFinite(parsed) || parsed < 1 || parsed > 31) return null
  return parsed
}

function parseDateHeaderDay(value: unknown): number | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  const match = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/)
  if (!match) return null
  const day = Number.parseInt(match[1], 10)
  if (!Number.isFinite(day) || day < 1 || day > 31) return null
  return day
}

function toNumericCell(value: unknown): number {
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

function buildQtyByLineItemMap(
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

function formatQtyDisplay(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "-"
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(value)
}

function maxWeightAssignments(weightMatrix: number[][]): Array<[number, number]> {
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

function ItemCombobox({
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

function AutoDraggableChip({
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

function AutoDropSlot({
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

function MappingEditor({
  projectId,
  rpUpdateItems,
  rpAwalItems,
  lhpItems,
  mappings,
}: {
  projectId: string
  rpUpdateItems: ProductionItem[]
  rpAwalItems: ProductionItem[]
  lhpItems: ProductionItem[]
  mappings: ItemMappingByLine[]
}) {
  const { user } = useAuth()
  const [selectedRpUpdate, setSelectedRpUpdate] = useState("")
  const [selectedRpAwal, setSelectedRpAwal] = useState("")
  const [selectedLhp, setSelectedLhp] = useState("")
  const [manualLine, setManualLine] = useState("")
  const [isAdding, setIsAdding] = useState(false)
  const [bulkInput, setBulkInput] = useState("")
  const [isBulkAdding, setIsBulkAdding] = useState(false)
  const [autoSuggestions, setAutoSuggestions] = useState<AutoMatchSuggestion[]>([])
  const [autoDraftLines, setAutoDraftLines] = useState<Record<string, AutoDraftLine>>({})
  const [selectedAutoLine, setSelectedAutoLine] = useState<string>("all")
  const [cutoffInput, setCutoffInput] = useState("")
  const [isGeneratingAuto, setIsGeneratingAuto] = useState(false)
  const [isApplyingAuto, setIsApplyingAuto] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [rpUpdateLatest, setRpUpdateLatest] = useState<RpWaferSavedDocument | null>(null)
  const [rpAwalLatest, setRpAwalLatest] = useState<RpWaferAwalSavedDocument | null>(null)
  const [lhpLatest, setLhpLatest] = useState<LhpInputFgSavedDocument | null>(null)

  const mappedRpUpdateLineKeys = useMemo(
    () => new Set(mappings.filter((m) => m.rpItemNo).map((m) => makeLineItemKey(m.lineCode, m.rpItemNo))),
    [mappings],
  )
  const mappedRpAwalLineKeys = useMemo(
    () => new Set(mappings.filter((m) => m.rpAwalItemNo).map((m) => makeLineItemKey(m.lineCode, m.rpAwalItemNo))),
    [mappings],
  )
  const mappedLhpLineKeys = useMemo(
    () => new Set(mappings.filter((m) => m.lhpItemNo).map((m) => makeLineItemKey(m.lineCode, m.lhpItemNo))),
    [mappings],
  )

  const availableRpUpdate = rpUpdateItems
  const availableRpAwal = rpAwalItems
  const availableLhp = lhpItems

  const rpUpdateItemByCode = useMemo(
    () => new Map(rpUpdateItems.map((item) => [item.itemNo.trim().toUpperCase(), item])),
    [rpUpdateItems],
  )
  const rpAwalItemByCode = useMemo(
    () => new Map(rpAwalItems.map((item) => [item.itemNo.trim().toUpperCase(), item])),
    [rpAwalItems],
  )
  const lhpItemByCode = useMemo(
    () => new Map(lhpItems.map((item) => [item.itemNo.trim().toUpperCase(), item])),
    [lhpItems],
  )

  const sortedMappings = useMemo(
    () => [...mappings].sort((a, b) => {
      const lineA = a.lineCode ?? "zzz"
      const lineB = b.lineCode ?? "zzz"
      const lineCmp = lineA.localeCompare(lineB, undefined, { numeric: true })
      if (lineCmp !== 0) return lineCmp

      const rankA = a.rpItemNo && a.rpAwalItemNo && a.lhpItemNo ? 0 : (a.rpItemNo || a.rpAwalItemNo) && a.lhpItemNo ? 1 : (a.rpItemNo || a.rpAwalItemNo) ? 2 : 3
      const rankB = b.rpItemNo && b.rpAwalItemNo && b.lhpItemNo ? 0 : (b.rpItemNo || b.rpAwalItemNo) && b.lhpItemNo ? 1 : (b.rpItemNo || b.rpAwalItemNo) ? 2 : 3
      if (rankA !== rankB) return rankA - rankB

      const codeA = a.rpItemNo || a.rpAwalItemNo || a.lhpItemNo
      const codeB = b.rpItemNo || b.rpAwalItemNo || b.lhpItemNo
      return codeA.localeCompare(codeB)
    }),
    [mappings],
  )

  const autoSummary = useMemo(() => {
    const high = autoSuggestions.filter((suggestion) => suggestion.confidence === "high").length
    const medium = autoSuggestions.filter((suggestion) => suggestion.confidence === "medium").length
    const low = autoSuggestions.filter((suggestion) => suggestion.confidence === "low").length
    return { high, medium, low }
  }, [autoSuggestions])

  const autoLineOptions = useMemo(() => {
    const lineSet = new Set<string>()
    for (const item of [...availableRpAwal, ...availableRpUpdate, ...availableLhp]) {
      const normalizedLines = getNormalizedItemLines(item)
      normalizedLines.forEach((line) => lineSet.add(line))
    }
    return Array.from(lineSet).sort((left, right) => left.localeCompare(right, undefined, { numeric: true }))
  }, [availableLhp, availableRpAwal, availableRpUpdate])

  const manualLineOptions = autoLineOptions

  const availableRpAwalManual = useMemo(
    () =>
      manualLine
        ? availableRpAwal.filter(
            (item) =>
              itemHasLine(item, manualLine)
              && !mappedRpAwalLineKeys.has(makeLineItemKey(manualLine, item.itemNo)),
          )
        : availableRpAwal,
    [availableRpAwal, manualLine, mappedRpAwalLineKeys],
  )

  const availableRpUpdateManual = useMemo(
    () =>
      manualLine
        ? availableRpUpdate.filter(
            (item) =>
              itemHasLine(item, manualLine)
              && !mappedRpUpdateLineKeys.has(makeLineItemKey(manualLine, item.itemNo)),
          )
        : availableRpUpdate,
    [availableRpUpdate, manualLine, mappedRpUpdateLineKeys],
  )

  const availableLhpManual = useMemo(
    () =>
      manualLine
        ? availableLhp.filter(
            (item) =>
              itemHasLine(item, manualLine)
              && !mappedLhpLineKeys.has(makeLineItemKey(manualLine, item.itemNo)),
          )
        : availableLhp,
    [availableLhp, manualLine, mappedLhpLineKeys],
  )

  const autoDraftLineEntries = useMemo(
    () => Object.entries(autoDraftLines).sort(([left], [right]) => left.localeCompare(right, undefined, { numeric: true })),
    [autoDraftLines],
  )

  useEffect(() => {
    if (
      selectedAutoLine !== "all"
      && !autoLineOptions.includes(selectedAutoLine)
    ) {
      setSelectedAutoLine("all")
    }
  }, [autoLineOptions, selectedAutoLine])

  useEffect(() => {
    const unsubRpUpdate = subscribeRpWaferLatest(
      projectId,
      (data) => setRpUpdateLatest(data),
      () => setRpUpdateLatest(null),
    )
    const unsubRpAwal = subscribeRpWaferAwalLatest(
      projectId,
      (data) => setRpAwalLatest(data),
      () => setRpAwalLatest(null),
    )
    const unsubLhp = subscribeLhpInputFgLatest(
      projectId,
      (data) => setLhpLatest(data),
      () => setLhpLatest(null),
    )

    return () => {
      unsubRpUpdate()
      unsubRpAwal()
      unsubLhp()
    }
  }, [projectId])

  useEffect(() => {
    if (!manualLine && manualLineOptions.length > 0) {
      setManualLine(manualLineOptions[0])
      return
    }
    if (manualLine && !manualLineOptions.includes(manualLine)) {
      setManualLine(manualLineOptions[0] ?? "")
      return
    }
    if (manualLine) {
      if (selectedRpAwal && !itemHasLine(rpAwalItems.find((item) => item.itemNo === selectedRpAwal) ?? { itemNo: "", item: "", lines: [] }, manualLine)) {
        setSelectedRpAwal("")
      }
      if (selectedRpUpdate && !itemHasLine(rpUpdateItems.find((item) => item.itemNo === selectedRpUpdate) ?? { itemNo: "", item: "", lines: [] }, manualLine)) {
        setSelectedRpUpdate("")
      }
      if (selectedLhp && !itemHasLine(lhpItems.find((item) => item.itemNo === selectedLhp) ?? { itemNo: "", item: "", lines: [] }, manualLine)) {
        setSelectedLhp("")
      }
    }
  }, [
    lhpItems,
    manualLine,
    manualLineOptions,
    rpAwalItems,
    rpUpdateItems,
    selectedLhp,
    selectedRpAwal,
    selectedRpUpdate,
  ])

  const cutoffDay = useMemo(() => parseCutoffDay(cutoffInput), [cutoffInput])

  const rpUpdateQtyMap = useMemo(
    () => buildQtyByLineItemMap(rpUpdateLatest?.aoa ?? [], cutoffDay),
    [cutoffDay, rpUpdateLatest?.aoa],
  )
  const rpAwalQtyMap = useMemo(
    () => buildQtyByLineItemMap(rpAwalLatest?.aoa ?? [], cutoffDay),
    [cutoffDay, rpAwalLatest?.aoa],
  )
  const lhpQtyMap = useMemo(
    () => buildQtyByLineItemMap(lhpLatest?.aoa ?? [], cutoffDay),
    [cutoffDay, lhpLatest?.aoa],
  )

  function getChipQty(type: "rpAwal" | "rpUpdate" | "lhp", lineCode: string, itemNo: string): number | null {
    const key = makeLineItemKey(lineCode, itemNo)
    if (type === "rpAwal") return rpAwalQtyMap.get(key) ?? null
    if (type === "rpUpdate") return rpUpdateQtyMap.get(key) ?? null
    return lhpQtyMap.get(key) ?? null
  }

  const selectedAutoSuggestions = useMemo(
    () => autoDraftLineEntries.flatMap(([, lineDraft]) =>
      lineDraft.rows
        .filter((row) => row.rpAwalItemNo || row.rpUpdateItemNo || row.lhpItemNo)
        .map((row) => {
          const rpAwal = row.rpAwalItemNo ? rpAwalItems.find((item) => item.itemNo === row.rpAwalItemNo) ?? null : null
          const rpUpdate = row.rpUpdateItemNo ? rpUpdateItems.find((item) => item.itemNo === row.rpUpdateItemNo) ?? null : null
          const lhp = row.lhpItemNo ? lhpItems.find((item) => item.itemNo === row.lhpItemNo) ?? null : null
          return {
            id: row.id,
            line: lineDraft.line,
            rpAwal,
            rpUpdate,
            lhp,
            score: row.score,
            confidence: row.confidence,
            reasons: row.reasons,
          } satisfies AutoMatchSuggestion
        }),
    ),
    [autoDraftLineEntries, lhpItems, rpAwalItems, rpUpdateItems],
  )

  function buildAutoSuggestionsForLine(
    lineCode: string,
    usedRpAwalGlobal: Set<string>,
    usedRpUpdateGlobal: Set<string>,
    usedLhpGlobal: Set<string>,
  ): AutoMatchSuggestion[] {
    const rpAwalPool = availableRpAwal.filter(
      (item) =>
        itemHasLine(item, lineCode)
        && !mappedRpAwalLineKeys.has(makeLineItemKey(lineCode, item.itemNo))
        && !usedRpAwalGlobal.has(makeLineItemKey(lineCode, item.itemNo)),
    )
    const rpUpdatePool = availableRpUpdate.filter(
      (item) =>
        itemHasLine(item, lineCode)
        && !mappedRpUpdateLineKeys.has(makeLineItemKey(lineCode, item.itemNo))
        && !usedRpUpdateGlobal.has(makeLineItemKey(lineCode, item.itemNo)),
    )
    const lhpPool = availableLhp.filter(
      (item) =>
        itemHasLine(item, lineCode)
        && !mappedLhpLineKeys.has(makeLineItemKey(lineCode, item.itemNo))
        && !usedLhpGlobal.has(makeLineItemKey(lineCode, item.itemNo)),
    )

    if (lhpPool.length === 0 || (rpAwalPool.length === 0 && rpUpdatePool.length === 0)) {
      return []
    }

    const awalToUpdate =
      rpAwalPool.length > 0 && rpUpdatePool.length > 0
        ? maxWeightAssignments(
            rpAwalPool.map((rpAwal) => rpUpdatePool.map((rpUpdate) => pairScore(rpAwal, rpUpdate, "rp-rp"))),
          )
        : []

    const updateByAwal = new Map<number, number>()
    const usedUpdateIndexes = new Set<number>()
    awalToUpdate.forEach(([awalIndex, updateIndex]) => {
      updateByAwal.set(awalIndex, updateIndex)
      usedUpdateIndexes.add(updateIndex)
    })

    const planPairs: Array<{ rpAwal: ProductionItem | null; rpUpdate: ProductionItem | null; planScore: number }> = []
    rpAwalPool.forEach((rpAwal, awalIndex) => {
      const updateIndex = updateByAwal.get(awalIndex)
      const rpUpdate = updateIndex !== undefined ? rpUpdatePool[updateIndex] : null
      const planScore = rpUpdate ? pairScore(rpAwal, rpUpdate, "rp-rp") : 0
      planPairs.push({ rpAwal, rpUpdate, planScore })
    })
    rpUpdatePool.forEach((rpUpdate, updateIndex) => {
      if (!usedUpdateIndexes.has(updateIndex)) {
        planPairs.push({ rpAwal: null, rpUpdate, planScore: 0 })
      }
    })

    const lhpToPlanAssignments = maxWeightAssignments(
      lhpPool.map((lhp) =>
        planPairs.map((planPair) => {
          const scoreAwalLhp = planPair.rpAwal ? pairScore(planPair.rpAwal, lhp, "rp-lhp") : 0
          const scoreUpdateLhp = planPair.rpUpdate ? pairScore(planPair.rpUpdate, lhp, "rp-lhp") : 0
          const score =
            scoreAwalLhp * (planPair.rpAwal ? 0.45 : 0) +
            scoreUpdateLhp * (planPair.rpUpdate ? 0.45 : 0) +
            planPair.planScore * (planPair.rpAwal && planPair.rpUpdate ? 0.1 : 0)
          return score
        }),
      ),
    )

    const suggestions: AutoMatchSuggestion[] = []
    lhpToPlanAssignments.forEach(([lhpIndex, pairIndex]) => {
      const lhp = lhpPool[lhpIndex]
      const pair = planPairs[pairIndex]
      if (!lhp || !pair) return

      const scoreAwalLhp = pair.rpAwal ? pairScore(pair.rpAwal, lhp, "rp-lhp") : 0
      const scoreUpdateLhp = pair.rpUpdate ? pairScore(pair.rpUpdate, lhp, "rp-lhp") : 0
      const score =
        scoreAwalLhp * (pair.rpAwal ? 0.45 : 0) +
        scoreUpdateLhp * (pair.rpUpdate ? 0.45 : 0) +
        pair.planScore * (pair.rpAwal && pair.rpUpdate ? 0.1 : 0)

      if (score < 0.38) return

      const reasons: string[] = [`Strict LINE ${lineCode}`]
      if (pair.rpAwal && pair.rpUpdate && codeSimilarity(pair.rpAwal.itemNo, pair.rpUpdate.itemNo) >= 0.99) {
        reasons.push("Kode RP Awal dan RP Update sama")
      }
      if (pair.rpAwal && nameSimilarity(pair.rpAwal.item, lhp.item) >= 0.52) {
        reasons.push("Nama RP Awal dan LHP mirip")
      }
      if (pair.rpUpdate && nameSimilarity(pair.rpUpdate.item, lhp.item) >= 0.52) {
        reasons.push("Nama RP Update dan LHP mirip")
      }

      suggestions.push({
        id: `${lineCode}__${pair.rpAwal?.itemNo ?? ""}__${pair.rpUpdate?.itemNo ?? ""}__${lhp.itemNo}`,
        line: lineCode,
        rpAwal: pair.rpAwal,
        rpUpdate: pair.rpUpdate,
        lhp,
        score,
        confidence: confidenceFromScore(score),
        reasons,
      })

      if (pair.rpAwal) usedRpAwalGlobal.add(makeLineItemKey(lineCode, pair.rpAwal.itemNo))
      if (pair.rpUpdate) usedRpUpdateGlobal.add(makeLineItemKey(lineCode, pair.rpUpdate.itemNo))
      usedLhpGlobal.add(makeLineItemKey(lineCode, lhp.itemNo))
    })

    return suggestions.sort((left, right) => right.score - left.score)
  }

  function buildAutoSuggestions(): AutoMatchSuggestion[] {
    const usedRpAwalGlobal = new Set<string>()
    const usedRpUpdateGlobal = new Set<string>()
    const usedLhpGlobal = new Set<string>()
    const targetLines = selectedAutoLine === "all" ? autoLineOptions : [selectedAutoLine]

    const suggestions: AutoMatchSuggestion[] = []
    for (const lineCode of targetLines) {
      if (!lineCode) continue
      const lineSuggestions = buildAutoSuggestionsForLine(
        lineCode,
        usedRpAwalGlobal,
        usedRpUpdateGlobal,
        usedLhpGlobal,
      )
      suggestions.push(...lineSuggestions)
    }

    return suggestions.slice(0, 120)
  }

  function buildDraftLinesFromSuggestions(suggestions: AutoMatchSuggestion[]): Record<string, AutoDraftLine> {
    const byLine = new Map<string, AutoMatchSuggestion[]>()
    const targetLines = selectedAutoLine === "all" ? autoLineOptions : [selectedAutoLine]
    targetLines.forEach((lineCode) => {
      if (lineCode) byLine.set(lineCode, [])
    })

    suggestions.forEach((suggestion) => {
      const list = byLine.get(suggestion.line) ?? []
      list.push(suggestion)
      byLine.set(suggestion.line, list)
    })

    const draft: Record<string, AutoDraftLine> = {}
    for (const [line, lineSuggestions] of byLine.entries()) {
      const rows: AutoDraftRow[] = lineSuggestions.map((suggestion, index) => ({
        id: `${line}::row-${index + 1}`,
        rpAwalItemNo: suggestion.rpAwal?.itemNo ?? null,
        rpUpdateItemNo: suggestion.rpUpdate?.itemNo ?? null,
        lhpItemNo: suggestion.lhp?.itemNo ?? null,
        score: suggestion.score,
        confidence: suggestion.confidence,
        reasons: suggestion.reasons,
      }))

      const usedAwal = new Set(
        rows
          .map((row) => row.rpAwalItemNo)
          .filter((value): value is string => Boolean(value))
          .map((itemNo) => makeLineItemKey(line, itemNo)),
      )
      const usedUpdate = new Set(
        rows
          .map((row) => row.rpUpdateItemNo)
          .filter((value): value is string => Boolean(value))
          .map((itemNo) => makeLineItemKey(line, itemNo)),
      )
      const usedLhp = new Set(
        rows
          .map((row) => row.lhpItemNo)
          .filter((value): value is string => Boolean(value))
          .map((itemNo) => makeLineItemKey(line, itemNo)),
      )

      const selectPoolItems = (
        items: ProductionItem[],
        used: Set<string>,
        mapped: Set<string>,
      ): string[] => {
        return items
          .filter((item) => {
            const lineItemKey = makeLineItemKey(line, item.itemNo)
            if (used.has(lineItemKey)) return false
            if (mapped.has(lineItemKey)) return false
            return itemHasLine(item, line)
          })
          .map((item) => item.itemNo)
      }

      const poolAwal = selectPoolItems(availableRpAwal, usedAwal, mappedRpAwalLineKeys)
      const poolUpdate = selectPoolItems(availableRpUpdate, usedUpdate, mappedRpUpdateLineKeys)
      const poolLhp = selectPoolItems(availableLhp, usedLhp, mappedLhpLineKeys)

      const totalPoolCount = poolAwal.length + poolUpdate.length + poolLhp.length
      if (rows.length === 0 && totalPoolCount > 0) {
        rows.push({
          id: `${line}::manual-${Date.now()}-${Math.random().toString(16).slice(2)}`,
          rpAwalItemNo: null,
          rpUpdateItemNo: null,
          lhpItemNo: null,
          score: 0,
          confidence: "low",
          reasons: ["Baris manual"],
        })
      }

      if (rows.length === 0 && totalPoolCount === 0) {
        continue
      }

      draft[line] = {
        line,
        rows,
        pool: {
          rpAwal: poolAwal,
          rpUpdate: poolUpdate,
          lhp: poolLhp,
        },
      }
    }

    return draft
  }

  function moveItemBetweenSlots(
    lineDraft: AutoDraftLine,
    source: { area: "pool" | "slot"; type: "rpAwal" | "rpUpdate" | "lhp"; rowId?: string },
    target: { area: "pool" | "slot"; type: "rpAwal" | "rpUpdate" | "lhp"; rowId?: string },
    itemNo: string,
  ): AutoDraftLine {
    if (source.type !== target.type) return lineDraft
    const key = source.type
    const next: AutoDraftLine = {
      ...lineDraft,
      rows: lineDraft.rows.map((row) => ({ ...row })),
      pool: {
        rpAwal: [...lineDraft.pool.rpAwal],
        rpUpdate: [...lineDraft.pool.rpUpdate],
        lhp: [...lineDraft.pool.lhp],
      },
    }

    const field = key === "rpAwal" ? "rpAwalItemNo" : key === "rpUpdate" ? "rpUpdateItemNo" : "lhpItemNo"

    if (source.area === "pool") {
      next.pool[key] = next.pool[key].filter((value) => value !== itemNo)
    } else if (source.rowId) {
      const sourceRow = next.rows.find((row) => row.id === source.rowId)
      if (sourceRow) {
        sourceRow[field] = null
      }
    }

    if (target.area === "pool") {
      if (!next.pool[key].includes(itemNo)) next.pool[key].push(itemNo)
    } else if (target.rowId) {
      const targetRow = next.rows.find((row) => row.id === target.rowId)
      if (targetRow) {
        const existing = targetRow[field]
        if (existing && existing !== itemNo) {
          if (source.area === "slot" && source.rowId) {
            const sourceRow = next.rows.find((row) => row.id === source.rowId)
            if (sourceRow) {
              sourceRow[field] = existing
            } else if (!next.pool[key].includes(existing)) {
              next.pool[key].push(existing)
            }
          } else if (!next.pool[key].includes(existing)) {
            next.pool[key].push(existing)
          }
        }
        targetRow[field] = itemNo
      }
    }

    return next
  }

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  function handleAutoDraftDragEnd(event: DragEndEvent): void {
    const { active, over } = event
    if (!over) return
    const activeData = active.data.current as
      | { line: string; area: "pool" | "slot"; type: "rpAwal" | "rpUpdate" | "lhp"; rowId?: string; itemNo: string }
      | undefined
    const overData = over.data.current as
      | { line: string; area: "pool" | "slot"; type: "rpAwal" | "rpUpdate" | "lhp"; rowId?: string }
      | undefined
    if (!activeData || !overData) return
    if (activeData.line !== overData.line) return
    if (activeData.type !== overData.type) return

    setAutoDraftLines((prev) => {
      const lineDraft = prev[activeData.line]
      if (!lineDraft) return prev
      const updatedLine = moveItemBetweenSlots(
        lineDraft,
        { area: activeData.area, type: activeData.type, rowId: activeData.rowId },
        { area: overData.area, type: overData.type, rowId: overData.rowId },
        activeData.itemNo,
      )
      return {
        ...prev,
        [activeData.line]: updatedLine,
      }
    })
  }

  async function handleGenerateAutoMatch() {
    setIsGeneratingAuto(true)
    try {
      const suggestions = buildAutoSuggestions()
      const draftLines = buildDraftLinesFromSuggestions(suggestions)
      setAutoSuggestions(suggestions)
      setAutoDraftLines(draftLines)

      if (Object.keys(draftLines).length === 0) {
        toast.error("Semua item sudah terpasangkan, tidak ada yang bisa dimatch")
      } else if (suggestions.length === 0) {
        toast.info("Tidak ada kandidat auto-match, silakan assign manual via drag & drop")
      } else {
        toast.success("Auto-match selesai", {
          description: `${suggestions.length} kandidat ditemukan`,
        })
      }
    } finally {
      setIsGeneratingAuto(false)
    }
  }

  async function handleApplyAutoMatch() {
    if (!user) return
    if (selectedAutoSuggestions.length === 0) {
      toast.error("Pilih minimal satu kandidat auto-match")
      return
    }

    setIsApplyingAuto(true)
    let added = 0
    try {
      for (const suggestion of selectedAutoSuggestions) {
        await addItemMappingByLine(projectId, {
          lineCode: suggestion.line,
          rpItemNo: suggestion.rpUpdate?.itemNo ?? "",
          rpItemName: suggestion.rpUpdate?.item ?? "",
          rpAwalItemNo: suggestion.rpAwal?.itemNo ?? "",
          rpAwalItemName: suggestion.rpAwal?.item ?? "",
          lhpItemNo: suggestion.lhp?.itemNo ?? "",
          lhpItemName: suggestion.lhp?.item ?? "",
        })
        added += 1
      }

      setAutoSuggestions([])
      setAutoDraftLines({})
      toast.success("Auto-match diterapkan", { description: `${added} mapping ditambahkan` })
    } catch {
      toast.error("Gagal menerapkan auto-match")
    } finally {
      setIsApplyingAuto(false)
    }
  }

  async function handleAdd() {
    if ((!selectedRpUpdate && !selectedRpAwal && !selectedLhp) || !user) return
    const rpUpdateItem = rpUpdateItems.find((i) => i.itemNo === selectedRpUpdate)
    const rpAwalItem = rpAwalItems.find((i) => i.itemNo === selectedRpAwal)
    const lhpItem = lhpItems.find((i) => i.itemNo === selectedLhp)

    setIsAdding(true)
    try {
      const lineCode = normalizeLineCode(manualLine)
      if (!lineCode) {
        toast.error("Pilih LINE manual terlebih dahulu")
        setIsAdding(false)
        return
      }
      const isDuplicateForLine =
        (rpUpdateItem?.itemNo ? mappedRpUpdateLineKeys.has(makeLineItemKey(lineCode, rpUpdateItem.itemNo)) : false)
        || (rpAwalItem?.itemNo ? mappedRpAwalLineKeys.has(makeLineItemKey(lineCode, rpAwalItem.itemNo)) : false)
        || (lhpItem?.itemNo ? mappedLhpLineKeys.has(makeLineItemKey(lineCode, lhpItem.itemNo)) : false)
      if (isDuplicateForLine) {
        toast.error(`Pasangan untuk LINE ${lineCode} sudah ada`)
        setIsAdding(false)
        return
      }
      await addItemMappingByLine(projectId, {
        lineCode,
        rpItemNo: rpUpdateItem?.itemNo ?? "",
        rpItemName: rpUpdateItem?.item ?? "",
        rpAwalItemNo: rpAwalItem?.itemNo ?? "",
        rpAwalItemName: rpAwalItem?.item ?? "",
        lhpItemNo: lhpItem?.itemNo ?? "",
        lhpItemName: lhpItem?.item ?? "",
      })
      setSelectedRpUpdate("")
      setSelectedRpAwal("")
      setSelectedLhp("")
      toast.success("Mapping berhasil ditambahkan")
    } catch {
      toast.error("Gagal menambahkan mapping")
    } finally {
      setIsAdding(false)
    }
  }

  async function handleDelete(id: string) {
    setDeletingId(id)
    try {
      await deleteItemMappingByLine(projectId, id)
      toast.success("Mapping dihapus")
    } catch {
      toast.error("Gagal menghapus mapping")
    } finally {
      setDeletingId(null)
    }
  }

  async function handleBulkAdd() {
    if (!user) return

    const rows = bulkInput
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0)

    if (rows.length === 0) {
      toast.error("Bulk input masih kosong")
      return
    }

    const usedRpUpdate = new Set(mappedRpUpdateLineKeys)
    const usedRpAwal = new Set(mappedRpAwalLineKeys)
    const usedLhp = new Set(mappedLhpLineKeys)

    let added = 0
    let skippedInvalid = 0
    let skippedNotFound = 0
    let skippedDuplicate = 0

    setIsBulkAdding(true)
    try {
      for (const row of rows) {
        const parts = row.split(/[;,\t|]/).map((part) => part.trim())
        const rpAwalCode = (parts[0] ?? "").toUpperCase()
        const rpUpdateCode = (parts[1] ?? "").toUpperCase()
        const lhpCode = (parts[2] ?? "").toUpperCase()

        if (!rpAwalCode && !rpUpdateCode && !lhpCode) {
          skippedInvalid += 1
          continue
        }

        const rpAwalItem = rpAwalCode ? rpAwalItemByCode.get(rpAwalCode) : undefined
        const rpUpdateItem = rpUpdateCode ? rpUpdateItemByCode.get(rpUpdateCode) : undefined
        const lhpItem = lhpCode ? lhpItemByCode.get(lhpCode) : undefined

        const hasMissingCode =
          (rpAwalCode && !rpAwalItem) ||
          (rpUpdateCode && !rpUpdateItem) ||
          (lhpCode && !lhpItem)

        if (hasMissingCode) {
          skippedNotFound += 1
          continue
        }

        const lineCode = normalizeLineCode(
          rpAwalItem?.lines[0] ?? rpUpdateItem?.lines[0] ?? lhpItem?.lines[0] ?? "",
        )
        if (!lineCode) {
          skippedInvalid += 1
          continue
        }

        const rpUpdateKey = rpUpdateItem?.itemNo ? makeLineItemKey(lineCode, rpUpdateItem.itemNo) : null
        const rpAwalKey = rpAwalItem?.itemNo ? makeLineItemKey(lineCode, rpAwalItem.itemNo) : null
        const lhpKey = lhpItem?.itemNo ? makeLineItemKey(lineCode, lhpItem.itemNo) : null

        const hasDuplicate =
          (rpUpdateKey ? usedRpUpdate.has(rpUpdateKey) : false)
          || (rpAwalKey ? usedRpAwal.has(rpAwalKey) : false)
          || (lhpKey ? usedLhp.has(lhpKey) : false)

        if (hasDuplicate) {
          skippedDuplicate += 1
          continue
        }

        await addItemMappingByLine(projectId, {
          lineCode,
          rpItemNo: rpUpdateItem?.itemNo ?? "",
          rpItemName: rpUpdateItem?.item ?? "",
          rpAwalItemNo: rpAwalItem?.itemNo ?? "",
          rpAwalItemName: rpAwalItem?.item ?? "",
          lhpItemNo: lhpItem?.itemNo ?? "",
          lhpItemName: lhpItem?.item ?? "",
        })

        if (rpUpdateKey) usedRpUpdate.add(rpUpdateKey)
        if (rpAwalKey) usedRpAwal.add(rpAwalKey)
        if (lhpKey) usedLhp.add(lhpKey)
        added += 1
      }

      if (added > 0) {
        setBulkInput("")
        toast.success("Bulk mapping selesai", {
          description: `${added} ditambahkan, ${skippedDuplicate} duplikat, ${skippedNotFound} tidak ditemukan, ${skippedInvalid} tidak valid`,
        })
      } else {
        toast.error("Tidak ada mapping yang ditambahkan", {
          description: `${skippedDuplicate} duplikat, ${skippedNotFound} tidak ditemukan, ${skippedInvalid} tidak valid`,
        })
      }
    } catch {
      toast.error("Gagal memproses bulk mapping")
    } finally {
      setIsBulkAdding(false)
    }
  }

  function getItemByType(type: "rpAwal" | "rpUpdate" | "lhp", itemNo: string | null): ProductionItem | null {
    if (!itemNo) return null
    if (type === "rpAwal") return rpAwalItems.find((item) => item.itemNo === itemNo) ?? null
    if (type === "rpUpdate") return rpUpdateItems.find((item) => item.itemNo === itemNo) ?? null
    return lhpItems.find((item) => item.itemNo === itemNo) ?? null
  }

  function getItemShortLabel(type: "rpAwal" | "rpUpdate" | "lhp", itemNo: string | null): string {
    const item = getItemByType(type, itemNo)
    if (!item) return "Kosong"
    return `${item.itemNo} - ${item.item}`
  }

  function handleAddAutoDraftRow(lineCode: string): void {
    setAutoDraftLines((prev) => {
      const lineDraft = prev[lineCode]
      if (!lineDraft) return prev

      const manualRow: AutoDraftRow = {
        id: `${lineCode}::manual-${Date.now()}-${Math.random().toString(16).slice(2)}`,
        rpAwalItemNo: null,
        rpUpdateItemNo: null,
        lhpItemNo: null,
        score: 0,
        confidence: "low",
        reasons: ["Baris manual"],
      }

      return {
        ...prev,
        [lineCode]: {
          ...lineDraft,
          rows: [...lineDraft.rows, manualRow],
        },
      }
    })
  }

  const canAdd = (!!selectedRpUpdate || !!selectedRpAwal || !!selectedLhp) && !isAdding

  const noItemsAtAll = rpUpdateItems.length === 0 && rpAwalItems.length === 0 && lhpItems.length === 0

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Editor card */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm sm:text-base">Tambah Mapping</CardTitle>
          <CardDescription className="text-xs">
            Cocokkan pasangan item RP Awal, RP Update, dan LHP. Item yang sudah dipasangkan tidak akan muncul di pilihan.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {noItemsAtAll ? (
            <div className="rounded-lg border border-dashed px-4 py-8 text-center text-xs text-muted-foreground">
              Belum ada item. Sync item terlebih dahulu dari tab ini atau simpan data dari tab &ldquo;Input&rdquo;.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[220px_1fr] sm:items-end">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">LINE Mapping Manual</Label>
                  <Select value={manualLine || undefined} onValueChange={setManualLine}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Pilih LINE" />
                    </SelectTrigger>
                    <SelectContent>
                      {manualLineOptions.map((lineCode) => (
                        <SelectItem key={lineCode} value={lineCode}>LINE {lineCode}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Dropdown item difilter sesuai LINE ini agar tidak muncul format gabungan seperti 09, 23, 24.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">Item RP Awal (Plan)</Label>
                  <ItemCombobox
                    items={availableRpAwalManual}
                    value={selectedRpAwal}
                    onChange={setSelectedRpAwal}
                    placeholder="Pilih item RP Awal..."
                    emptyLabel="Semua item RP Awal sudah dipasangkan"
                    title="Pilih Item RP Awal"
                    lineContext={manualLine}
                    disabled={isAdding}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">Item RP Update (Plan)</Label>
                  <ItemCombobox
                    items={availableRpUpdateManual}
                    value={selectedRpUpdate}
                    onChange={setSelectedRpUpdate}
                    placeholder="Pilih item RP Update..."
                    emptyLabel="Semua item RP Update sudah dipasangkan"
                    title="Pilih Item RP Update"
                    lineContext={manualLine}
                    disabled={isAdding}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">Item LHP (Aktual Oracle)</Label>
                  <ItemCombobox
                    items={availableLhpManual}
                    value={selectedLhp}
                    onChange={setSelectedLhp}
                    placeholder="Pilih item LHP..."
                    emptyLabel="Semua item LHP sudah dipasangkan"
                    title="Pilih Item LHP"
                    lineContext={manualLine}
                    disabled={isAdding}
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <Button size="sm" onClick={handleAdd} disabled={!canAdd} className="h-8 gap-1.5 text-xs">
                  {isAdding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
                  Tambah Mapping
                </Button>
              </div>

              <div className="rounded-lg border bg-muted/20 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-xs font-medium">Bulk Paste (Cepat)</p>
                  <Badge variant="outline" className="text-[10px]">Format: RP Awal, RP Update, LHP</Badge>
                </div>
                <Textarea
                  value={bulkInput}
                  onChange={(event) => setBulkInput(event.target.value)}
                  placeholder={"Contoh:\nAWL-001,UPD-001,LHP-001\nAWL-002,UPD-002,LHP-002"}
                  className="min-h-24 text-xs"
                />
                <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-[11px] text-muted-foreground">Pisahkan kolom dengan koma/semicolon/tab. Boleh kosong salah satu kolom.</p>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={handleBulkAdd}
                    disabled={isBulkAdding || !user}
                    className="h-8 gap-1.5 text-xs"
                  >
                    {isBulkAdding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                    Proses Bulk
                  </Button>
                </div>
              </div>

              <div className="rounded-lg border bg-muted/20 p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <p className="text-xs font-medium">Auto-Match (Rekomendasi)</p>
                    <p className="text-[11px] text-muted-foreground">Sistem mencocokkan RP Awal, RP Update, dan LHP dengan constraint strict per LINE.</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Select value={selectedAutoLine} onValueChange={setSelectedAutoLine}>
                      <SelectTrigger className="h-8 w-[150px] text-xs sm:w-[190px]">
                        <SelectValue placeholder="Pilih LINE" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Semua LINE</SelectItem>
                        {autoLineOptions.map((lineCode) => (
                          <SelectItem key={lineCode} value={lineCode}>LINE {lineCode}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Input
                      value={cutoffInput}
                      onChange={(event: ChangeEvent<HTMLInputElement>) => setCutoffInput(event.target.value)}
                      placeholder="Cutoff (1-31)"
                      className="h-8 w-[120px] text-xs"
                      inputMode="numeric"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleGenerateAutoMatch}
                      disabled={isGeneratingAuto || !user}
                      className="h-8 gap-1.5 text-xs"
                    >
                      {isGeneratingAuto ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                      Generate
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleApplyAutoMatch}
                      disabled={isApplyingAuto || selectedAutoSuggestions.length === 0 || !user}
                      className="h-8 gap-1.5 text-xs"
                    >
                      {isApplyingAuto ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                      Apply ({selectedAutoSuggestions.length})
                    </Button>
                  </div>
                </div>

                {autoDraftLineEntries.length > 0 ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge className={cn("text-[10px]", confidenceBadgeClass("high"))}>{autoSummary.high} High</Badge>
                      <Badge className={cn("text-[10px]", confidenceBadgeClass("medium"))}>{autoSummary.medium} Medium</Badge>
                      <Badge className={cn("text-[10px]", confidenceBadgeClass("low"))}>{autoSummary.low} Low</Badge>
                    </div>

                    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleAutoDraftDragEnd}>
                      <Accordion type="multiple" className="rounded-md border bg-background">
                        {autoDraftLineEntries.map(([lineCode, lineDraft]) => (
                        <AccordionItem value={`line-${lineCode}`} key={lineCode}>
                          <AccordionTrigger className="px-3 py-2 text-xs hover:no-underline">
                            <div className="flex w-full items-center justify-between gap-2 pr-2">
                              <span className="font-medium">LINE {lineCode}</span>
                              <div className="flex items-center gap-1.5">
                                <Badge variant="outline" className="text-[10px]">{lineDraft.rows.length} row</Badge>
                                <Badge variant="secondary" className="text-[10px]">pool {lineDraft.pool.rpAwal.length + lineDraft.pool.rpUpdate.length + lineDraft.pool.lhp.length}</Badge>
                              </div>
                            </div>
                          </AccordionTrigger>
                          <AccordionContent className="px-3 pb-3">
                            <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_320px]">
                              <div className="space-y-2">
                                <div className="flex justify-end">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-7 gap-1.5 text-[11px]"
                                    onClick={() => handleAddAutoDraftRow(lineCode)}
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                    Tambah Baris
                                  </Button>
                                </div>
                                {lineDraft.rows.map((row) => (
                                  <div key={row.id} className="space-y-2 rounded-md border bg-background p-2.5">
                                    <div className="flex items-center justify-between gap-2">
                                      <Badge className={cn("text-[10px]", confidenceBadgeClass(row.confidence))}>
                                        {row.confidence.toUpperCase()} ({Math.round(row.score * 100)}%)
                                      </Badge>
                                      <p className="line-clamp-1 text-[10px] text-muted-foreground">{row.reasons.join("; ")}</p>
                                    </div>

                                    <div className="grid gap-2 md:grid-cols-3">
                                      <div className="space-y-1">
                                        <p className="text-[10px] font-medium text-muted-foreground">RP Awal</p>
                                        <AutoDropSlot id={`slot-${lineCode}-${row.id}-rpAwal`} data={{ line: lineCode, area: "slot", type: "rpAwal", rowId: row.id }}>
                                          {row.rpAwalItemNo ? (
                                            <AutoDraggableChip
                                              id={`chip-${lineCode}-${row.id}-rpAwal-${row.rpAwalItemNo}`}
                                              meta={{ line: lineCode, area: "slot", type: "rpAwal", rowId: row.id, itemNo: row.rpAwalItemNo }}
                                              label={getItemShortLabel("rpAwal", row.rpAwalItemNo)}
                                              qty={getChipQty("rpAwal", lineCode, row.rpAwalItemNo)}
                                              cutoffDay={cutoffDay}
                                            />
                                          ) : <span className="text-[10px] text-muted-foreground">Drop item RP Awal</span>}
                                        </AutoDropSlot>
                                      </div>

                                      <div className="space-y-1">
                                        <p className="text-[10px] font-medium text-muted-foreground">RP Update</p>
                                        <AutoDropSlot id={`slot-${lineCode}-${row.id}-rpUpdate`} data={{ line: lineCode, area: "slot", type: "rpUpdate", rowId: row.id }}>
                                          {row.rpUpdateItemNo ? (
                                            <AutoDraggableChip
                                              id={`chip-${lineCode}-${row.id}-rpUpdate-${row.rpUpdateItemNo}`}
                                              meta={{ line: lineCode, area: "slot", type: "rpUpdate", rowId: row.id, itemNo: row.rpUpdateItemNo }}
                                              label={getItemShortLabel("rpUpdate", row.rpUpdateItemNo)}
                                              qty={getChipQty("rpUpdate", lineCode, row.rpUpdateItemNo)}
                                              cutoffDay={cutoffDay}
                                            />
                                          ) : <span className="text-[10px] text-muted-foreground">Drop item RP Update</span>}
                                        </AutoDropSlot>
                                      </div>

                                      <div className="space-y-1">
                                        <p className="text-[10px] font-medium text-muted-foreground">LHP</p>
                                        <AutoDropSlot id={`slot-${lineCode}-${row.id}-lhp`} data={{ line: lineCode, area: "slot", type: "lhp", rowId: row.id }}>
                                          {row.lhpItemNo ? (
                                            <AutoDraggableChip
                                              id={`chip-${lineCode}-${row.id}-lhp-${row.lhpItemNo}`}
                                              meta={{ line: lineCode, area: "slot", type: "lhp", rowId: row.id, itemNo: row.lhpItemNo }}
                                              label={getItemShortLabel("lhp", row.lhpItemNo)}
                                              qty={getChipQty("lhp", lineCode, row.lhpItemNo)}
                                              cutoffDay={cutoffDay}
                                            />
                                          ) : <span className="text-[10px] text-muted-foreground">Drop item LHP</span>}
                                        </AutoDropSlot>
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>

                              <div className="space-y-2 rounded-md border bg-muted/30 p-2.5">
                                <p className="text-[10px] font-medium text-muted-foreground">Pool Unmatched (drag ke slot)</p>

                                <div className="space-y-1">
                                  <p className="text-[10px] text-muted-foreground">RP Awal</p>
                                  <AutoDropSlot id={`pool-${lineCode}-rpAwal`} data={{ line: lineCode, area: "pool", type: "rpAwal" }}>
                                    <div className="flex flex-wrap gap-1">
                                      {lineDraft.pool.rpAwal.length > 0 ? lineDraft.pool.rpAwal.map((itemNo) => (
                                        <AutoDraggableChip
                                          key={`pool-chip-${lineCode}-rpAwal-${itemNo}`}
                                          id={`pool-chip-${lineCode}-rpAwal-${itemNo}`}
                                          meta={{ line: lineCode, area: "pool", type: "rpAwal", itemNo }}
                                          label={getItemShortLabel("rpAwal", itemNo)}
                                          qty={getChipQty("rpAwal", lineCode, itemNo)}
                                          cutoffDay={cutoffDay}
                                        />
                                      )) : <span className="text-[10px] text-muted-foreground">Tidak ada sisa item</span>}
                                    </div>
                                  </AutoDropSlot>
                                </div>

                                <div className="space-y-1">
                                  <p className="text-[10px] text-muted-foreground">RP Update</p>
                                  <AutoDropSlot id={`pool-${lineCode}-rpUpdate`} data={{ line: lineCode, area: "pool", type: "rpUpdate" }}>
                                    <div className="flex flex-wrap gap-1">
                                      {lineDraft.pool.rpUpdate.length > 0 ? lineDraft.pool.rpUpdate.map((itemNo) => (
                                        <AutoDraggableChip
                                          key={`pool-chip-${lineCode}-rpUpdate-${itemNo}`}
                                          id={`pool-chip-${lineCode}-rpUpdate-${itemNo}`}
                                          meta={{ line: lineCode, area: "pool", type: "rpUpdate", itemNo }}
                                          label={getItemShortLabel("rpUpdate", itemNo)}
                                          qty={getChipQty("rpUpdate", lineCode, itemNo)}
                                          cutoffDay={cutoffDay}
                                        />
                                      )) : <span className="text-[10px] text-muted-foreground">Tidak ada sisa item</span>}
                                    </div>
                                  </AutoDropSlot>
                                </div>

                                <div className="space-y-1">
                                  <p className="text-[10px] text-muted-foreground">LHP</p>
                                  <AutoDropSlot id={`pool-${lineCode}-lhp`} data={{ line: lineCode, area: "pool", type: "lhp" }}>
                                    <div className="flex flex-wrap gap-1">
                                      {lineDraft.pool.lhp.length > 0 ? lineDraft.pool.lhp.map((itemNo) => (
                                        <AutoDraggableChip
                                          key={`pool-chip-${lineCode}-lhp-${itemNo}`}
                                          id={`pool-chip-${lineCode}-lhp-${itemNo}`}
                                          meta={{ line: lineCode, area: "pool", type: "lhp", itemNo }}
                                          label={getItemShortLabel("lhp", itemNo)}
                                          qty={getChipQty("lhp", lineCode, itemNo)}
                                          cutoffDay={cutoffDay}
                                        />
                                      )) : <span className="text-[10px] text-muted-foreground">Tidak ada sisa item</span>}
                                    </div>
                                  </AutoDropSlot>
                                </div>
                              </div>
                            </div>
                          </AccordionContent>
                        </AccordionItem>
                        ))}
                      </Accordion>
                    </DndContext>
                  </div>
                ) : null}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Mapping list card */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <div className="space-y-0.5">
              <CardTitle className="text-sm sm:text-base">
                Daftar Mapping
                {mappings.length > 0 && (
                  <Badge variant="secondary" className="ml-2 text-[10px]">{mappings.length} pasangan</Badge>
                )}
              </CardTitle>
              <CardDescription className="text-xs">
                Pasangan item RP Awal ↔ RP Update ↔ LHP yang sudah dikonfigurasi
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {mappings.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed py-10 text-center">
              <Unlink2 className="h-8 w-8 text-muted-foreground/40" />
              <p className="text-xs text-muted-foreground">Belum ada mapping. Tambahkan pasangan item di atas.</p>
            </div>
          ) : (
            <>
              {/* Desktop (≥ 1024px): horizontal table */}
              <div className="hidden overflow-x-auto rounded-md border lg:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="whitespace-nowrap text-xs">#</TableHead>
                      <TableHead className="whitespace-nowrap text-xs">LINE</TableHead>
                      <TableHead className="whitespace-nowrap text-xs">RP Awal No</TableHead>
                      <TableHead className="text-xs">Nama RP Awal</TableHead>
                      <TableHead className="whitespace-nowrap text-xs">RP Update No</TableHead>
                      <TableHead className="text-xs">Nama RP Update</TableHead>
                      <TableHead className="whitespace-nowrap text-xs">LINE LHP</TableHead>
                      <TableHead className="whitespace-nowrap text-xs">LHP Item No</TableHead>
                      <TableHead className="text-xs">Nama LHP</TableHead>
                      <TableHead className="whitespace-nowrap text-xs" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedMappings.map((m, idx) => (
                      <TableRow key={m.id}>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{idx + 1}</TableCell>
                        <TableCell className="whitespace-nowrap text-[11px] text-muted-foreground">
                          {m.lineCode ? (
                            <Badge variant="secondary" className="mr-0.5 px-1 py-0 text-[10px]">{m.lineCode}</Badge>
                          ) : <span className="text-muted-foreground/40">—</span>}
                        </TableCell>
                        <TableCell className="whitespace-nowrap font-mono text-[11px]">
                          {m.rpAwalItemNo || <span className="text-muted-foreground/50">—</span>}
                        </TableCell>
                        <TableCell className="text-xs leading-snug">
                          {m.rpAwalItemName || (
                            <Badge variant="outline" className="px-1.5 py-0 text-[10px] text-muted-foreground">Tanpa pasangan</Badge>
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap font-mono text-[11px]">
                          {m.rpItemNo || <span className="text-muted-foreground/50">—</span>}
                        </TableCell>
                        <TableCell className="text-xs leading-snug">
                          {m.rpItemName || (
                            <Badge variant="outline" className="px-1.5 py-0 text-[10px] text-muted-foreground">Tanpa pasangan</Badge>
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-[11px] text-muted-foreground">
                          {m.lineCode ? (
                            <Badge variant="secondary" className="mr-0.5 px-1 py-0 text-[10px]">{m.lineCode}</Badge>
                          ) : <span className="text-muted-foreground/40">—</span>}
                        </TableCell>
                        <TableCell className="whitespace-nowrap font-mono text-[11px]">
                          {m.lhpItemNo || <span className="text-muted-foreground/50">—</span>}
                        </TableCell>
                        <TableCell className="text-xs leading-snug">
                          {m.lhpItemName || (
                            <Badge variant="outline" className="px-1.5 py-0 text-[10px] text-muted-foreground">Tanpa pasangan</Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            disabled={deletingId === m.id}
                            onClick={() => handleDelete(m.id)}
                          >
                            {deletingId === m.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile & Tablet (< 1024px): card layout */}
              <div className="space-y-3 lg:hidden">
                {sortedMappings.map((m, idx) => (
                  <div key={m.id} className="rounded-lg border bg-card p-3 sm:p-4">
                    {/* Header: number + delete */}
                    <div className="mb-3 flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <Badge variant="secondary" className="text-[10px]">#{idx + 1}</Badge>
                        {m.lineCode ? <Badge variant="outline" className="text-[10px]">LINE {m.lineCode}</Badge> : null}
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        disabled={deletingId === m.id}
                        onClick={() => handleDelete(m.id)}
                      >
                        {deletingId === m.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    </div>

                    {/* RP Awal section */}
                    <div className="space-y-1 rounded-md bg-muted/40 p-2.5">
                      <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">RP Awal</p>
                      {m.rpAwalItemNo ? (
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[11px]">{m.rpAwalItemNo}</span>
                            {m.lineCode ? <Badge variant="secondary" className="px-1 py-0 text-[10px]">{m.lineCode}</Badge> : null}
                          </div>
                          <p className="break-words text-xs leading-snug">{m.rpAwalItemName}</p>
                        </div>
                      ) : (
                        <div className="space-y-0.5">
                          {m.lineCode ? <Badge variant="outline" className="px-1 py-0 text-[10px] opacity-50">{m.lineCode}</Badge> : null}
                          <p className="text-xs text-muted-foreground/50">— Tanpa pasangan</p>
                        </div>
                      )}
                    </div>

                    {/* RP Update section */}
                    <div className="flex justify-center py-1.5">
                      <ArrowRight className="h-3.5 w-3.5 rotate-90 text-muted-foreground/50" />
                    </div>

                    <div className="space-y-1 rounded-md bg-muted/40 p-2.5">
                      <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">RP Update</p>
                      {m.rpItemNo ? (
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[11px]">{m.rpItemNo}</span>
                            {m.lineCode ? <Badge variant="secondary" className="px-1 py-0 text-[10px]">{m.lineCode}</Badge> : null}
                          </div>
                          <p className="break-words text-xs leading-snug">{m.rpItemName}</p>
                        </div>
                      ) : (
                        <div className="space-y-0.5">
                          {m.lineCode ? <Badge variant="outline" className="px-1 py-0 text-[10px] opacity-50">{m.lineCode}</Badge> : null}
                          <p className="text-xs text-muted-foreground/50">— Tanpa pasangan</p>
                        </div>
                      )}
                    </div>

                    {/* Arrow divider */}
                    <div className="flex justify-center py-1.5">
                      <ArrowRight className="h-3.5 w-3.5 rotate-90 text-muted-foreground/50" />
                    </div>

                    {/* LHP section */}
                    <div className="space-y-1 rounded-md bg-muted/40 p-2.5">
                      <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">LHP (Aktual Oracle)</p>
                      {m.lhpItemNo ? (
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[11px]">{m.lhpItemNo}</span>
                            {m.lineCode ? <Badge variant="secondary" className="px-1 py-0 text-[10px]">{m.lineCode}</Badge> : null}
                          </div>
                          <p className="break-words text-xs leading-snug">{m.lhpItemName}</p>
                        </div>
                      ) : (
                        <div className="space-y-0.5">
                          {m.lineCode ? <Badge variant="outline" className="px-1 py-0 text-[10px] opacity-50">{m.lineCode}</Badge> : null}
                          <p className="text-xs text-muted-foreground/50">— Tanpa pasangan</p>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Shared Card for displaying item list
// ---------------------------------------------------------------------------

function ItemPresetCard({
  label,
  data,
  matchedKeys,
  registeredKeys,
}: {
  label: string
  data: ProductionItemsDocument
  matchedKeys: Set<string>
  registeredKeys: Set<string>
}) {
  const meta = data.metadata
  const savedAtLabel = data.savedAt
    ? new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(data.savedAt)
    : "-"

  const expandedRows = useMemo(() => {
    const rows: Array<{ lineCode: string; itemNo: string; item: string }> = []

    data.items.forEach((item) => {
      const normalizedLines = Array.from(new Set(item.lines.map((line) => normalizeLineCode(line)).filter(Boolean)))
      if (normalizedLines.length === 0) {
        rows.push({ lineCode: "-", itemNo: item.itemNo, item: item.item })
        return
      }

      normalizedLines.forEach((lineCode) => {
        rows.push({ lineCode, itemNo: item.itemNo, item: item.item })
      })
    })

    return rows.sort((left, right) => {
      if (left.lineCode === "-" && right.lineCode !== "-") return 1
      if (left.lineCode !== "-" && right.lineCode === "-") return -1
      const lineCmp = left.lineCode.localeCompare(right.lineCode, undefined, { numeric: true })
      if (lineCmp !== 0) return lineCmp
      return left.itemNo.localeCompare(right.itemNo)
    })
  }, [data.items])

  const matchedCount = expandedRows.filter((row) => matchedKeys.has(`${row.lineCode}::${row.itemNo}`)).length
  const registeredCount = expandedRows.filter((row) => registeredKeys.has(`${row.lineCode}::${row.itemNo}`)).length

  return (
    <Card>
      <CardHeader className="space-y-2 pb-4">
        <div className="min-w-0 space-y-1">
          <CardTitle className="text-sm sm:text-base lg:text-lg">{label}</CardTitle>
          <CardDescription className="break-words text-[11px] leading-relaxed sm:text-xs">
            {meta.fileName ? <>{meta.fileName} &mdash; </> : null}{meta.itemCount} item &mdash; Disimpan {savedAtLabel}
          </CardDescription>
        </div>
        <div className="flex flex-wrap gap-1 sm:gap-1.5">
          {meta.monthKey ? <Badge variant="secondary" className="text-[10px] sm:text-xs">{meta.monthKey}</Badge> : null}
          <Badge variant="outline" className="text-[10px] sm:text-xs">{meta.itemCount} item</Badge>
          {matchedCount > 0 && (
            <Badge variant="outline" className="gap-1 border-emerald-500/40 bg-emerald-50 text-[10px] text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400 sm:text-xs">
              <Check className="h-2.5 w-2.5" />{matchedCount} matched
            </Badge>
          )}
          {registeredCount > 0 && (
            <Badge variant="outline" className="gap-1 border-amber-500/40 bg-amber-50 text-[10px] text-amber-700 dark:bg-amber-950/30 dark:text-amber-400 sm:text-xs">
              {registeredCount} terdaftar
            </Badge>
          )}
          {meta.itemCount - matchedCount - registeredCount > 0 && (
            <Badge variant="outline" className="text-[10px] text-muted-foreground sm:text-xs">
              {meta.itemCount - matchedCount - registeredCount} unmatched
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="whitespace-nowrap text-xs">#</TableHead>
                <TableHead className="whitespace-nowrap text-xs">LINE</TableHead>
                <TableHead className="whitespace-nowrap text-xs">ITEM NO</TableHead>
                <TableHead className="text-xs">ITEM</TableHead>
                <TableHead className="whitespace-nowrap text-xs">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {expandedRows.map((row, idx) => {
                const rowKey = `${row.lineCode}::${row.itemNo}`
                const isMatched = matchedKeys.has(rowKey)
                const isRegistered = registeredKeys.has(rowKey)
                return (
                  <TableRow key={`${row.lineCode}-${row.itemNo}-${idx}`}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{idx + 1}</TableCell>
                    <TableCell className="whitespace-nowrap text-[11px]">
                      {row.lineCode !== "-"
                        ? <Badge variant="secondary" className="mr-0.5 px-1 py-0 text-[10px]">{row.lineCode}</Badge>
                        : <span className="text-muted-foreground/40">—</span>}
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-mono text-xs">{row.itemNo}</TableCell>
                    <TableCell className="text-xs leading-snug">{row.item}</TableCell>
                    <TableCell>
                      {isMatched ? (
                        <Badge variant="outline" className="gap-1 border-emerald-500/40 bg-emerald-50 px-1.5 py-0 text-[10px] text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400">
                          <Check className="h-2.5 w-2.5" />Matched
                        </Badge>
                      ) : isRegistered ? (
                        <Badge variant="outline" className="px-1.5 py-0 text-[10px] text-amber-700 border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 dark:text-amber-400">
                          Terdaftar
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="px-1.5 py-0 text-[10px] text-muted-foreground">
                          Unmatched
                        </Badge>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}
              {expandedRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-8 text-center text-xs text-muted-foreground">
                    Tidak ada item
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  )
}
