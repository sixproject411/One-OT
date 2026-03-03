"use client"

import { useEffect, useMemo, useState } from "react"
import { ArrowRight, Check, ChevronsUpDown, Link2, Loader2, Package, RefreshCw, Sparkles, Trash2, Unlink2, Upload } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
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
import { Checkbox } from "@/components/ui/checkbox"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { getLhpInputFgLatest } from "@/features/production-flow/data/lhp-input-fg-firestore"
import { getRpWaferAwalLatest } from "@/features/production-flow/data/rp-wafer-awal-firestore"
import {
  addItemMapping,
  deleteItemMapping,
  subscribeItemMappings,
  type ItemMapping,
} from "@/features/production-flow/data/item-mapping-firestore"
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
import { getRpWaferLatest } from "@/features/production-flow/data/rp-wafer-firestore"
import { useAuth } from "@/lib/firebase/auth-context"
import { cn } from "@/lib/utils"

export function ItemDatabaseTab({ projectId }: { projectId: string }) {
  const { user, userProfile } = useAuth()
  const [rpUpdateItems, setRpUpdateItems] = useState<ProductionItemsDocument | null>(null)
  const [rpAwalItems, setRpAwalItems] = useState<ProductionItemsDocument | null>(null)
  const [lhpItems, setLhpItems] = useState<ProductionItemsDocument | null>(null)
  const [mappings, setMappings] = useState<ItemMapping[]>([])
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
    const unsub = subscribeItemMappings(projectId, (data) => {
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

  const matchedRpUpdateNos = new Set(mappings.filter((m) => m.rpItemNo && m.lhpItemNo).map((m) => m.rpItemNo))
  const registeredRpUpdateNos = new Set(mappings.filter((m) => m.rpItemNo && !m.lhpItemNo).map((m) => m.rpItemNo))
  const matchedRpAwalNos = new Set(mappings.filter((m) => m.rpAwalItemNo && m.lhpItemNo).map((m) => m.rpAwalItemNo))
  const registeredRpAwalNos = new Set(mappings.filter((m) => m.rpAwalItemNo && !m.lhpItemNo).map((m) => m.rpAwalItemNo))
  const matchedLhpNos = new Set(mappings.filter((m) => (m.rpItemNo || m.rpAwalItemNo) && m.lhpItemNo).map((m) => m.lhpItemNo))
  const registeredLhpNos = new Set(mappings.filter((m) => !m.rpItemNo && !m.rpAwalItemNo && m.lhpItemNo).map((m) => m.lhpItemNo))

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
            {rpUpdateItems ? (
              <ItemPresetCard
                label="Item RP Update"
                data={rpUpdateItems}
                matchedNos={matchedRpUpdateNos}
                registeredNos={registeredRpUpdateNos}
              />
            ) : null}
            {rpAwalItems ? (
              <ItemPresetCard
                label="Item RP Awal"
                data={rpAwalItems}
                matchedNos={matchedRpAwalNos}
                registeredNos={registeredRpAwalNos}
              />
            ) : null}
            {lhpItems ? <ItemPresetCard label="Item LHP Input FG" data={lhpItems} matchedNos={matchedLhpNos} registeredNos={registeredLhpNos} /> : null}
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
  rpAwal: ProductionItem | null
  rpUpdate: ProductionItem | null
  lhp: ProductionItem | null
  score: number
  confidence: AutoMatchConfidence
  reasons: string[]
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
}: {
  items: ProductionItem[]
  value: string
  onChange: (val: string) => void
  placeholder: string
  emptyLabel: string
  disabled?: boolean
  title: string
}) {
  const [open, setOpen] = useState(false)
  const isDesktop = useIsDesktop()
  const selected = items.find((i) => i.itemNo === value)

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
            {selected.lines.length > 0 && (
              <span className="text-[10px] text-muted-foreground/70">LINE {selected.lines.join(", ")}</span>
            )}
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
          {items.map((item) => (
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
                {item.lines.length > 0 && (
                  <span className="text-[10px] text-muted-foreground/60">LINE {item.lines.join(", ")}</span>
                )}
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
  mappings: ItemMapping[]
}) {
  const { user } = useAuth()
  const [selectedRpUpdate, setSelectedRpUpdate] = useState("")
  const [selectedRpAwal, setSelectedRpAwal] = useState("")
  const [selectedLhp, setSelectedLhp] = useState("")
  const [isAdding, setIsAdding] = useState(false)
  const [bulkInput, setBulkInput] = useState("")
  const [isBulkAdding, setIsBulkAdding] = useState(false)
  const [autoSuggestions, setAutoSuggestions] = useState<AutoMatchSuggestion[]>([])
  const [selectedSuggestionIds, setSelectedSuggestionIds] = useState<Set<string>>(new Set())
  const [isGeneratingAuto, setIsGeneratingAuto] = useState(false)
  const [isApplyingAuto, setIsApplyingAuto] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const mappedRpUpdateNos = useMemo(() => new Set(mappings.map((m) => m.rpItemNo)), [mappings])
  const mappedRpAwalNos = useMemo(() => new Set(mappings.map((m) => m.rpAwalItemNo)), [mappings])
  const mappedLhpNos = useMemo(() => new Set(mappings.map((m) => m.lhpItemNo)), [mappings])

  const availableRpUpdate = useMemo(
    () => rpUpdateItems.filter((i) => !mappedRpUpdateNos.has(i.itemNo)),
    [rpUpdateItems, mappedRpUpdateNos],
  )
  const availableRpAwal = useMemo(
    () => rpAwalItems.filter((i) => !mappedRpAwalNos.has(i.itemNo)),
    [rpAwalItems, mappedRpAwalNos],
  )
  const availableLhp = useMemo(
    () => lhpItems.filter((i) => !mappedLhpNos.has(i.itemNo)),
    [lhpItems, mappedLhpNos],
  )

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
      const lineA = a.rpLines?.[0] ?? a.rpAwalLines?.[0] ?? a.lhpLines?.[0] ?? "zzz"
      const lineB = b.rpLines?.[0] ?? b.rpAwalLines?.[0] ?? b.lhpLines?.[0] ?? "zzz"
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

  const selectedAutoSuggestions = useMemo(
    () => autoSuggestions.filter((suggestion) => selectedSuggestionIds.has(suggestion.id)),
    [autoSuggestions, selectedSuggestionIds],
  )

  function buildAutoSuggestions(): AutoMatchSuggestion[] {
    const rpAwalPool = [...availableRpAwal]
    const rpUpdatePool = [...availableRpUpdate]
    const lhpPool = [...availableLhp]

    const candidateList: AutoMatchSuggestion[] = []

    for (const rpAwal of rpAwalPool) {
      let bestRpUpdate: { item: ProductionItem; score: number } | null = null
      for (const rpUpdate of rpUpdatePool) {
        const score = pairScore(rpAwal, rpUpdate, "rp-rp")
        if (!bestRpUpdate || score > bestRpUpdate.score) {
          bestRpUpdate = { item: rpUpdate, score }
        }
      }

      let bestLhp: { item: ProductionItem; score: number } | null = null
      for (const lhp of lhpPool) {
        const scoreFromAwal = pairScore(rpAwal, lhp, "rp-lhp")
        const scoreFromUpdate = bestRpUpdate ? pairScore(bestRpUpdate.item, lhp, "rp-lhp") : 0
        const combined = scoreFromAwal * 0.65 + scoreFromUpdate * 0.35
        if (!bestLhp || combined > bestLhp.score) {
          bestLhp = { item: lhp, score: combined }
        }
      }

      const scoreAwalUpdate = bestRpUpdate ? pairScore(rpAwal, bestRpUpdate.item, "rp-rp") : 0
      const scoreAwalLhp = bestLhp ? pairScore(rpAwal, bestLhp.item, "rp-lhp") : 0
      const scoreUpdateLhp = bestRpUpdate && bestLhp ? pairScore(bestRpUpdate.item, bestLhp.item, "rp-lhp") : 0
      const score = scoreAwalUpdate * 0.45 + scoreAwalLhp * 0.35 + scoreUpdateLhp * 0.2

      if (score < 0.45 && !bestRpUpdate && !bestLhp) {
        continue
      }

      const reasons: string[] = []
      if (bestRpUpdate && codeSimilarity(rpAwal.itemNo, bestRpUpdate.item.itemNo) >= 0.99) {
        reasons.push("Kode RP Awal dan RP Update sama")
      }
      if (bestLhp && nameSimilarity(rpAwal.item, bestLhp.item.item) >= 0.55) {
        reasons.push("Nama RP Awal dan LHP mirip")
      }
      if (bestRpUpdate && bestLhp && nameSimilarity(bestRpUpdate.item.item, bestLhp.item.item) >= 0.55) {
        reasons.push("Nama RP Update dan LHP mirip")
      }
      if (reasons.length === 0) {
        reasons.push("Kandidat berdasarkan kombinasi kode, nama, dan line")
      }

      candidateList.push({
        id: `${rpAwal.itemNo}__${bestRpUpdate?.item.itemNo ?? ""}__${bestLhp?.item.itemNo ?? ""}`,
        rpAwal,
        rpUpdate: bestRpUpdate?.item ?? null,
        lhp: bestLhp?.item ?? null,
        score,
        confidence: confidenceFromScore(score),
        reasons,
      })
    }

    for (const rpUpdate of rpUpdatePool) {
      const alreadyAnchored = candidateList.some((candidate) => candidate.rpUpdate?.itemNo === rpUpdate.itemNo)
      if (alreadyAnchored) continue

      let bestLhp: { item: ProductionItem; score: number } | null = null
      for (const lhp of lhpPool) {
        const score = pairScore(rpUpdate, lhp, "rp-lhp")
        if (!bestLhp || score > bestLhp.score) {
          bestLhp = { item: lhp, score }
        }
      }
      const score = bestLhp ? bestLhp.score * 0.7 : 0.35
      candidateList.push({
        id: `__${rpUpdate.itemNo}__${bestLhp?.item.itemNo ?? ""}`,
        rpAwal: null,
        rpUpdate,
        lhp: bestLhp?.item ?? null,
        score,
        confidence: confidenceFromScore(score),
        reasons: ["Kandidat dibuat dari RP Update yang belum punya pasangan"],
      })
    }

    const uniqueSuggestions: AutoMatchSuggestion[] = []
    const usedRpAwal = new Set<string>()
    const usedRpUpdate = new Set<string>()
    const usedLhp = new Set<string>()

    candidateList
      .sort((left, right) => right.score - left.score)
      .forEach((candidate) => {
        if (candidate.rpAwal?.itemNo && usedRpAwal.has(candidate.rpAwal.itemNo)) return
        if (candidate.rpUpdate?.itemNo && usedRpUpdate.has(candidate.rpUpdate.itemNo)) return
        if (candidate.lhp?.itemNo && usedLhp.has(candidate.lhp.itemNo)) return

        uniqueSuggestions.push(candidate)
        if (candidate.rpAwal?.itemNo) usedRpAwal.add(candidate.rpAwal.itemNo)
        if (candidate.rpUpdate?.itemNo) usedRpUpdate.add(candidate.rpUpdate.itemNo)
        if (candidate.lhp?.itemNo) usedLhp.add(candidate.lhp.itemNo)
      })

    return uniqueSuggestions.slice(0, 60)
  }

  async function handleGenerateAutoMatch() {
    setIsGeneratingAuto(true)
    try {
      const suggestions = buildAutoSuggestions()
      setAutoSuggestions(suggestions)
      const defaults = new Set(
        suggestions
          .filter((suggestion) => suggestion.confidence === "high")
          .map((suggestion) => suggestion.id),
      )
      setSelectedSuggestionIds(defaults)
      if (suggestions.length === 0) {
        toast.error("Belum ada kandidat auto-match")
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
        await addItemMapping(projectId, {
          rpItemNo: suggestion.rpUpdate?.itemNo ?? "",
          rpItemName: suggestion.rpUpdate?.item ?? "",
          rpLines: suggestion.rpUpdate?.lines ?? [],
          rpAwalItemNo: suggestion.rpAwal?.itemNo ?? "",
          rpAwalItemName: suggestion.rpAwal?.item ?? "",
          rpAwalLines: suggestion.rpAwal?.lines ?? [],
          lhpItemNo: suggestion.lhp?.itemNo ?? "",
          lhpItemName: suggestion.lhp?.item ?? "",
          lhpLines: suggestion.lhp?.lines ?? [],
        })
        added += 1
      }

      setAutoSuggestions([])
      setSelectedSuggestionIds(new Set())
      toast.success("Auto-match diterapkan", { description: `${added} mapping ditambahkan` })
    } catch {
      toast.error("Gagal menerapkan auto-match")
    } finally {
      setIsApplyingAuto(false)
    }
  }

  function toggleSuggestion(id: string, checked: boolean): void {
    setSelectedSuggestionIds((prev) => {
      const next = new Set(prev)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  async function handleAdd() {
    if ((!selectedRpUpdate && !selectedRpAwal && !selectedLhp) || !user) return
    const rpUpdateItem = rpUpdateItems.find((i) => i.itemNo === selectedRpUpdate)
    const rpAwalItem = rpAwalItems.find((i) => i.itemNo === selectedRpAwal)
    const lhpItem = lhpItems.find((i) => i.itemNo === selectedLhp)

    setIsAdding(true)
    try {
      await addItemMapping(projectId, {
        rpItemNo: rpUpdateItem?.itemNo ?? "",
        rpItemName: rpUpdateItem?.item ?? "",
        rpLines: rpUpdateItem?.lines ?? [],
        rpAwalItemNo: rpAwalItem?.itemNo ?? "",
        rpAwalItemName: rpAwalItem?.item ?? "",
        rpAwalLines: rpAwalItem?.lines ?? [],
        lhpItemNo: lhpItem?.itemNo ?? "",
        lhpItemName: lhpItem?.item ?? "",
        lhpLines: lhpItem?.lines ?? [],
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
      await deleteItemMapping(projectId, id)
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

    const usedRpUpdate = new Set(mappedRpUpdateNos)
    const usedRpAwal = new Set(mappedRpAwalNos)
    const usedLhp = new Set(mappedLhpNos)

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

        const hasDuplicate =
          (rpUpdateItem?.itemNo ? usedRpUpdate.has(rpUpdateItem.itemNo) : false) ||
          (rpAwalItem?.itemNo ? usedRpAwal.has(rpAwalItem.itemNo) : false) ||
          (lhpItem?.itemNo ? usedLhp.has(lhpItem.itemNo) : false)

        if (hasDuplicate) {
          skippedDuplicate += 1
          continue
        }

        await addItemMapping(projectId, {
          rpItemNo: rpUpdateItem?.itemNo ?? "",
          rpItemName: rpUpdateItem?.item ?? "",
          rpLines: rpUpdateItem?.lines ?? [],
          rpAwalItemNo: rpAwalItem?.itemNo ?? "",
          rpAwalItemName: rpAwalItem?.item ?? "",
          rpAwalLines: rpAwalItem?.lines ?? [],
          lhpItemNo: lhpItem?.itemNo ?? "",
          lhpItemName: lhpItem?.item ?? "",
          lhpLines: lhpItem?.lines ?? [],
        })

        if (rpUpdateItem?.itemNo) usedRpUpdate.add(rpUpdateItem.itemNo)
        if (rpAwalItem?.itemNo) usedRpAwal.add(rpAwalItem.itemNo)
        if (lhpItem?.itemNo) usedLhp.add(lhpItem.itemNo)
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
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">Item RP Awal (Plan)</Label>
                  <ItemCombobox
                    items={availableRpAwal}
                    value={selectedRpAwal}
                    onChange={setSelectedRpAwal}
                    placeholder="Pilih item RP Awal..."
                    emptyLabel="Semua item RP Awal sudah dipasangkan"
                    title="Pilih Item RP Awal"
                    disabled={isAdding}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">Item RP Update (Plan)</Label>
                  <ItemCombobox
                    items={availableRpUpdate}
                    value={selectedRpUpdate}
                    onChange={setSelectedRpUpdate}
                    placeholder="Pilih item RP Update..."
                    emptyLabel="Semua item RP Update sudah dipasangkan"
                    title="Pilih Item RP Update"
                    disabled={isAdding}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">Item LHP (Aktual Oracle)</Label>
                  <ItemCombobox
                    items={availableLhp}
                    value={selectedLhp}
                    onChange={setSelectedLhp}
                    placeholder="Pilih item LHP..."
                    emptyLabel="Semua item LHP sudah dipasangkan"
                    title="Pilih Item LHP"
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
                    <p className="text-[11px] text-muted-foreground">Sistem mencocokkan RP Awal, RP Update, dan LHP berdasarkan kode, nama item, dan line.</p>
                  </div>
                  <div className="flex items-center gap-1.5">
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
                      disabled={isApplyingAuto || selectedSuggestionIds.size === 0 || !user}
                      className="h-8 gap-1.5 text-xs"
                    >
                      {isApplyingAuto ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                      Apply ({selectedSuggestionIds.size})
                    </Button>
                  </div>
                </div>

                {autoSuggestions.length > 0 ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge className={cn("text-[10px]", confidenceBadgeClass("high"))}>{autoSummary.high} High</Badge>
                      <Badge className={cn("text-[10px]", confidenceBadgeClass("medium"))}>{autoSummary.medium} Medium</Badge>
                      <Badge className={cn("text-[10px]", confidenceBadgeClass("low"))}>{autoSummary.low} Low</Badge>
                    </div>

                    <div className="max-h-64 overflow-auto rounded-md border bg-background">
                      <div className="hidden lg:block">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead className="w-10 text-xs" />
                              <TableHead className="text-xs">RP Awal</TableHead>
                              <TableHead className="text-xs">RP Update</TableHead>
                              <TableHead className="text-xs">LHP</TableHead>
                              <TableHead className="text-xs">Confidence</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {autoSuggestions.map((suggestion) => (
                              <TableRow key={suggestion.id}>
                                <TableCell>
                                  <Checkbox
                                    checked={selectedSuggestionIds.has(suggestion.id)}
                                    onCheckedChange={(checked) => toggleSuggestion(suggestion.id, checked === true)}
                                  />
                                </TableCell>
                                <TableCell className="text-[11px]">
                                  {suggestion.rpAwal ? `${suggestion.rpAwal.itemNo} - ${suggestion.rpAwal.item}` : "—"}
                                </TableCell>
                                <TableCell className="text-[11px]">
                                  {suggestion.rpUpdate ? `${suggestion.rpUpdate.itemNo} - ${suggestion.rpUpdate.item}` : "—"}
                                </TableCell>
                                <TableCell className="text-[11px]">
                                  {suggestion.lhp ? `${suggestion.lhp.itemNo} - ${suggestion.lhp.item}` : "—"}
                                </TableCell>
                                <TableCell>
                                  <div className="space-y-1">
                                    <Badge className={cn("text-[10px]", confidenceBadgeClass(suggestion.confidence))}>
                                      {suggestion.confidence.toUpperCase()} ({Math.round(suggestion.score * 100)}%)
                                    </Badge>
                                    <p className="line-clamp-2 text-[10px] text-muted-foreground">{suggestion.reasons.join("; ")}</p>
                                  </div>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>

                      <div className="space-y-2 p-2 lg:hidden">
                        {autoSuggestions.map((suggestion) => (
                          <div key={suggestion.id} className="space-y-1 rounded-md border p-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="space-y-1">
                                <Badge className={cn("text-[10px]", confidenceBadgeClass(suggestion.confidence))}>
                                  {suggestion.confidence.toUpperCase()} ({Math.round(suggestion.score * 100)}%)
                                </Badge>
                                <p className="line-clamp-2 text-[10px] text-muted-foreground">{suggestion.reasons.join("; ")}</p>
                              </div>
                              <Checkbox
                                checked={selectedSuggestionIds.has(suggestion.id)}
                                onCheckedChange={(checked) => toggleSuggestion(suggestion.id, checked === true)}
                              />
                            </div>
                            <p className="text-[11px]"><span className="font-medium">Awal:</span> {suggestion.rpAwal ? `${suggestion.rpAwal.itemNo}` : "—"}</p>
                            <p className="text-[11px]"><span className="font-medium">Update:</span> {suggestion.rpUpdate ? `${suggestion.rpUpdate.itemNo}` : "—"}</p>
                            <p className="text-[11px]"><span className="font-medium">LHP:</span> {suggestion.lhp ? `${suggestion.lhp.itemNo}` : "—"}</p>
                          </div>
                        ))}
                      </div>
                    </div>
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
                           {m.rpAwalLines && m.rpAwalLines.length > 0
                            ? m.rpAwalLines.map((l) => (
                                <Badge key={l} variant="secondary" className="mr-0.5 px-1 py-0 text-[10px]">{l}</Badge>
                              ))
                            : m.rpLines && m.rpLines.length > 0
                              ? m.rpLines.map((l) => (
                                  <Badge key={l} variant="outline" className="mr-0.5 px-1 py-0 text-[10px] opacity-70">{l}</Badge>
                                ))
                            : m.lhpLines && m.lhpLines.length > 0
                              ? m.lhpLines.map((l) => (
                                  <Badge key={l} variant="outline" className="mr-0.5 px-1 py-0 text-[10px] opacity-50">{l}</Badge>
                                ))
                              : <span className="text-muted-foreground/40">—</span>
                          }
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
                          {m.lhpLines && m.lhpLines.length > 0
                            ? m.lhpLines.map((l) => (
                                <Badge key={l} variant="secondary" className="mr-0.5 px-1 py-0 text-[10px]">{l}</Badge>
                              ))
                            : m.rpAwalLines && m.rpAwalLines.length > 0
                              ? m.rpAwalLines.map((l) => (
                                  <Badge key={l} variant="outline" className="mr-0.5 px-1 py-0 text-[10px] opacity-50">{l}</Badge>
                                ))
                              : m.rpLines && m.rpLines.length > 0
                                ? m.rpLines.map((l) => (
                                  <Badge key={l} variant="outline" className="mr-0.5 px-1 py-0 text-[10px] opacity-50">{l}</Badge>
                                ))
                              : <span className="text-muted-foreground/40">—</span>
                          }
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
                      <Badge variant="secondary" className="text-[10px]">#{idx + 1}</Badge>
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
                            {m.rpAwalLines && m.rpAwalLines.length > 0 ? (
                              <span className="flex flex-wrap gap-0.5">
                                {m.rpAwalLines.map((l) => (
                                  <Badge key={l} variant="secondary" className="px-1 py-0 text-[10px]">{l}</Badge>
                                ))}
                              </span>
                            ) : m.lhpLines && m.lhpLines.length > 0 ? (
                              <span className="flex flex-wrap gap-0.5">
                                {m.lhpLines.map((l) => (
                                  <Badge key={l} variant="outline" className="px-1 py-0 text-[10px] opacity-50">{l}</Badge>
                                ))}
                              </span>
                            ) : null}
                          </div>
                          <p className="break-words text-xs leading-snug">{m.rpAwalItemName}</p>
                        </div>
                      ) : (
                        <div className="space-y-0.5">
                          {m.lhpLines && m.lhpLines.length > 0 && (
                            <div className="flex flex-wrap gap-0.5">
                              {m.lhpLines.map((l) => (
                                <Badge key={l} variant="outline" className="px-1 py-0 text-[10px] opacity-50">{l}</Badge>
                              ))}
                            </div>
                          )}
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
                            {m.rpLines && m.rpLines.length > 0 ? (
                              <span className="flex flex-wrap gap-0.5">
                                {m.rpLines.map((l) => (
                                  <Badge key={l} variant="secondary" className="px-1 py-0 text-[10px]">{l}</Badge>
                                ))}
                              </span>
                            ) : m.lhpLines && m.lhpLines.length > 0 ? (
                              <span className="flex flex-wrap gap-0.5">
                                {m.lhpLines.map((l) => (
                                  <Badge key={l} variant="outline" className="px-1 py-0 text-[10px] opacity-50">{l}</Badge>
                                ))}
                              </span>
                            ) : null}
                          </div>
                          <p className="break-words text-xs leading-snug">{m.rpItemName}</p>
                        </div>
                      ) : (
                        <div className="space-y-0.5">
                          {m.lhpLines && m.lhpLines.length > 0 && (
                            <div className="flex flex-wrap gap-0.5">
                              {m.lhpLines.map((l) => (
                                <Badge key={l} variant="outline" className="px-1 py-0 text-[10px] opacity-50">{l}</Badge>
                              ))}
                            </div>
                          )}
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
                            {m.lhpLines && m.lhpLines.length > 0 ? (
                              <span className="flex flex-wrap gap-0.5">
                                {m.lhpLines.map((l) => (
                                  <Badge key={l} variant="secondary" className="px-1 py-0 text-[10px]">{l}</Badge>
                                ))}
                              </span>
                            ) : m.rpLines && m.rpLines.length > 0 ? (
                              <span className="flex flex-wrap gap-0.5">
                                {m.rpLines.map((l) => (
                                  <Badge key={l} variant="outline" className="px-1 py-0 text-[10px] opacity-50">{l}</Badge>
                                ))}
                              </span>
                            ) : m.rpAwalLines && m.rpAwalLines.length > 0 ? (
                              <span className="flex flex-wrap gap-0.5">
                                {m.rpAwalLines.map((l) => (
                                  <Badge key={l} variant="outline" className="px-1 py-0 text-[10px] opacity-50">{l}</Badge>
                                ))}
                              </span>
                            ) : null}
                          </div>
                          <p className="break-words text-xs leading-snug">{m.lhpItemName}</p>
                        </div>
                      ) : (
                        <div className="space-y-0.5">
                          {(m.rpLines.length > 0 || m.rpAwalLines.length > 0) && (
                            <div className="flex flex-wrap gap-0.5">
                              {Array.from(new Set([...m.rpAwalLines, ...m.rpLines]))
                                .filter(Boolean)
                                .map((lineCode) => (
                                  <Badge key={lineCode} variant="outline" className="px-1 py-0 text-[10px] opacity-50">
                                    {lineCode}
                                  </Badge>
                                ))}
                            </div>
                          )}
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
  matchedNos,
  registeredNos,
}: {
  label: string
  data: ProductionItemsDocument
  matchedNos: Set<string>
  registeredNos: Set<string>
}) {
  const meta = data.metadata
  const savedAtLabel = data.savedAt
    ? new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(data.savedAt)
    : "-"

  const matchedCount = data.items.filter((i) => matchedNos.has(i.itemNo)).length
  const registeredCount = data.items.filter((i) => registeredNos.has(i.itemNo)).length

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
              {data.items.map((item, idx) => {
                const isMatched = matchedNos.has(item.itemNo)
                const isRegistered = registeredNos.has(item.itemNo)
                return (
                  <TableRow key={`${item.itemNo}-${idx}`}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{idx + 1}</TableCell>
                    <TableCell className="whitespace-nowrap text-[11px]">
                      {item.lines.length > 0
                        ? item.lines.map((l) => (
                            <Badge key={l} variant="secondary" className="mr-0.5 px-1 py-0 text-[10px]">{l}</Badge>
                          ))
                        : <span className="text-muted-foreground/40">—</span>
                      }
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-mono text-xs">{item.itemNo}</TableCell>
                    <TableCell className="text-xs leading-snug">{item.item}</TableCell>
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
              {data.items.length === 0 ? (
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
