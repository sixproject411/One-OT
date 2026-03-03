"use client"

import { useEffect, useMemo, useState } from "react"
import { ArrowRight, Check, ChevronsUpDown, Link2, Loader2, Package, RefreshCw, Trash2, Unlink2 } from "lucide-react"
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
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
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

function ItemCombobox({
  items,
  value,
  onChange,
  placeholder,
  emptyLabel,
  disabled,
}: {
  items: ProductionItem[]
  value: string
  onChange: (val: string) => void
  placeholder: string
  emptyLabel: string
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const selected = items.find((i) => i.itemNo === value)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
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
      </PopoverTrigger>
      <PopoverContent className="w-[min(420px,_90vw)] p-0" align="start">
        <Command>
          <CommandInput placeholder="Cari kode atau nama item..." className="h-9 text-xs" />
          <CommandList className="max-h-64">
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
                              {[...m.rpLines, ...m.rpAwalLines].map((l) => (
                                <Badge key={l} variant="outline" className="px-1 py-0 text-[10px] opacity-50">{l}</Badge>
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
