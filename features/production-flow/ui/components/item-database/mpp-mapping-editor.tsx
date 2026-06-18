"use client"

import { useEffect, useMemo, useState } from "react"
import { Link2, Loader2, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  addMppItemMapping,
  deleteMppItemMapping,
  subscribeMppItemMappingsBySource,
  type MppItemMapping,
  type MppItemSourceKey,
} from "@/features/production-flow/data/mpp/mpp-item-mapping-firestore"
import { useMasterItems } from "@/features/production-flow/ui/hooks/use-master-items"
import { useAuth } from "@/lib/firebase/auth-context"

import { ItemCombobox, itemHasLine, makeLineItemKey, normalizeLineCode } from "./shared"
import type { ProductionItem } from "./types"

interface MppMappingEditorProps {
  projectId: string
  reportMonthKey: string
  sourceKey: MppItemSourceKey
  sourceLabel: string
  items: ProductionItem[]
}

interface MppLineItemRow {
  key: string
  lineCode: string
  itemNo: string
  itemName: string
}

export function MppMappingEditor({
  projectId,
  reportMonthKey,
  sourceKey,
  sourceLabel,
  items,
}: MppMappingEditorProps) {
  const { user } = useAuth()
  const { activeItems: masterItems, loading: masterItemsLoading, error: masterItemsError } = useMasterItems(projectId)

  const [mappings, setMappings] = useState<MppItemMapping[]>([])
  const [mappingsLoaded, setMappingsLoaded] = useState(false)
  const [selectedLine, setSelectedLine] = useState("")
  const [selectedMppItemNo, setSelectedMppItemNo] = useState("")
  const [selectedMasterItemNo, setSelectedMasterItemNo] = useState("")
  const [isAdding, setIsAdding] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  useEffect(() => {
    if (!reportMonthKey) {
      setMappings([])
      setMappingsLoaded(true)
      return () => {}
    }

    setMappingsLoaded(false)
    const unsubscribe = subscribeMppItemMappingsBySource(
      projectId,
      reportMonthKey,
      sourceKey,
      (data) => {
        setMappings(data)
        setMappingsLoaded(true)
      },
      () => {
        setMappings([])
        setMappingsLoaded(true)
      },
    )

    return unsubscribe
  }, [projectId, reportMonthKey, sourceKey])

  const lineItemRows = useMemo<MppLineItemRow[]>(() => {
    const rows: MppLineItemRow[] = []

    items.forEach((item) => {
      const lines = Array.from(new Set(item.lines.map((line) => normalizeLineCode(line)).filter(Boolean)))
      lines.forEach((lineCode) => {
        rows.push({
          key: makeLineItemKey(lineCode, item.itemNo),
          lineCode,
          itemNo: item.itemNo,
          itemName: item.item,
        })
      })
    })

    return rows.sort((left, right) => {
      const lineCompare = left.lineCode.localeCompare(right.lineCode, undefined, { numeric: true })
      if (lineCompare !== 0) return lineCompare
      return left.itemName.localeCompare(right.itemName)
    })
  }, [items])

  const lineOptions = useMemo(
    () => Array.from(new Set(lineItemRows.map((row) => row.lineCode))).sort((left, right) => left.localeCompare(right, undefined, { numeric: true })),
    [lineItemRows],
  )

  useEffect(() => {
    if (!selectedLine && lineOptions.length > 0) {
      setSelectedLine(lineOptions[0])
      return
    }
    if (selectedLine && !lineOptions.includes(selectedLine)) {
      setSelectedLine(lineOptions[0] ?? "")
    }
  }, [lineOptions, selectedLine])

  useEffect(() => {
    setSelectedMppItemNo("")
    setSelectedMasterItemNo("")
  }, [selectedLine, sourceKey])

  const mappingByLineItemKey = useMemo(
    () => new Map(mappings.map((mapping) => [makeLineItemKey(mapping.lineCode, mapping.itemNo), mapping])),
    [mappings],
  )

  const mappedCount = mappingByLineItemKey.size
  const unmappedCount = Math.max(lineItemRows.length - mappedCount, 0)

  const visibleRows = useMemo(
    () => (selectedLine ? lineItemRows.filter((row) => row.lineCode === selectedLine) : lineItemRows),
    [lineItemRows, selectedLine],
  )

  const availableMppItems = useMemo(
    () =>
      selectedLine
        ? items.filter(
            (item) => itemHasLine(item, selectedLine) && !mappingByLineItemKey.has(makeLineItemKey(selectedLine, item.itemNo)),
          )
        : [],
    [items, mappingByLineItemKey, selectedLine],
  )

  const masterComboboxItems = useMemo<ProductionItem[]>(
    () =>
      masterItems.map((item) => ({
        itemNo: item.itemNo,
        item: item.category ? `${item.itemName} · ${item.category}` : item.itemName,
        lines: item.lines.map((line) => normalizeLineCode(String(line))),
      })),
    [masterItems],
  )

  const availableMasterItems = useMemo(
    () =>
      selectedLine
        ? masterComboboxItems.filter((item) => itemHasLine(item, selectedLine))
        : [],
    [masterComboboxItems, selectedLine],
  )

  const selectedSourceItem = useMemo(
    () => (selectedLine ? items.find((item) => item.itemNo === selectedMppItemNo && itemHasLine(item, selectedLine)) ?? null : null),
    [items, selectedLine, selectedMppItemNo],
  )

  const selectedMasterItem = useMemo(
    () => masterItems.find((item) => item.itemNo === selectedMasterItemNo) ?? null,
    [masterItems, selectedMasterItemNo],
  )

  const visibleMappings = useMemo(
    () => (selectedLine ? mappings.filter((mapping) => mapping.lineCode === selectedLine) : mappings),
    [mappings, selectedLine],
  )

  const canAdd = Boolean(
    user
      && reportMonthKey
      && selectedLine
      && selectedSourceItem
      && selectedMasterItem
      && !mappingByLineItemKey.has(makeLineItemKey(selectedLine, selectedSourceItem.itemNo))
      && !isAdding,
  )

  async function handleAdd() {
    if (!user || !reportMonthKey || !selectedLine || !selectedSourceItem || !selectedMasterItem) {
      toast.error("Lengkapi LINE, item MPP, dan Master Item terlebih dahulu")
      return
    }

    setIsAdding(true)
    try {
      await addMppItemMapping(projectId, reportMonthKey, {
        lineCode: selectedLine,
        sourceKey,
        itemNo: selectedSourceItem.itemNo,
        itemName: selectedSourceItem.item,
        masterItemId: selectedMasterItem.id,
        masterItemNo: selectedMasterItem.itemNo,
        masterItemName: selectedMasterItem.itemName,
      })
      setSelectedMppItemNo("")
      setSelectedMasterItemNo("")
      toast.success(`Mapping ${sourceLabel} berhasil disimpan`)
    } catch (error) {
      console.error(error)
      toast.error(`Gagal menyimpan mapping ${sourceLabel}`)
    } finally {
      setIsAdding(false)
    }
  }

  async function handleDelete(id: string) {
    if (!reportMonthKey) return

    setDeletingId(id)
    try {
      await deleteMppItemMapping(projectId, reportMonthKey, id)
      toast.success(`Mapping ${sourceLabel} berhasil dihapus`)
    } catch (error) {
      console.error(error)
      toast.error(`Gagal menghapus mapping ${sourceLabel}`)
    } finally {
      setDeletingId(null)
    }
  }

  if (!items.length) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-xs text-muted-foreground">
          Tidak ada item {sourceLabel} yang bisa dipetakan untuk bulan ini.
        </CardContent>
      </Card>
    )
  }

  if (!mappingsLoaded) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Memuat mapping {sourceLabel}...
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <CardTitle className="text-sm sm:text-base">Mapping {sourceLabel} → Master Item</CardTitle>
              <CardDescription className="text-xs">
                Mapping MPP tetap dipisah dari RP/RP Awal/LHP. Pilih satu LINE aktif supaya item sumber dan target Master Item tetap relevan.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Badge variant="outline" className="text-[10px] sm:text-xs">{lineItemRows.length} item-line</Badge>
              <Badge variant="secondary" className="text-[10px] sm:text-xs">{mappedCount} mapped</Badge>
              <Badge variant="outline" className="text-[10px] sm:text-xs">{unmappedCount} unmapped</Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[220px_1fr] sm:items-end">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-muted-foreground">LINE Aktif</Label>
              <Select value={selectedLine || undefined} onValueChange={setSelectedLine}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Pilih LINE" />
                </SelectTrigger>
                <SelectContent>
                  {lineOptions.map((lineCode) => (
                    <SelectItem key={lineCode} value={lineCode}>LINE {lineCode}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Filter LINE ini dipakai untuk daftar item {sourceLabel}, pilihan Master Item, dan tabel status agar mapping tidak tercampur antar line.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-muted-foreground">Item {sourceLabel}</Label>
              <ItemCombobox
                items={availableMppItems}
                value={selectedMppItemNo}
                onChange={setSelectedMppItemNo}
                placeholder={`Pilih item ${sourceLabel}...`}
                emptyLabel={`Semua item ${sourceLabel} pada LINE ini sudah dipetakan`}
                title={`Pilih Item ${sourceLabel}`}
                lineContext={selectedLine}
                disabled={!selectedLine || isAdding}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-muted-foreground">Master Item</Label>
              <ItemCombobox
                items={availableMasterItems}
                value={selectedMasterItemNo}
                onChange={setSelectedMasterItemNo}
                placeholder="Pilih Master Item..."
                emptyLabel={selectedLine ? "Belum ada Master Item aktif untuk LINE ini" : "Pilih LINE terlebih dahulu"}
                title="Pilih Master Item"
                lineContext={selectedLine}
                disabled={!selectedLine || isAdding || masterItemsLoading}
              />
            </div>
          </div>

          {masterItemsError ? (
            <div className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
              {masterItemsError}
            </div>
          ) : null}

          <div className="flex justify-end">
            <Button size="sm" onClick={handleAdd} disabled={!canAdd} className="h-8 gap-1.5 text-xs">
              {isAdding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
              Tambah Mapping {sourceLabel}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm sm:text-base">Status Item {sourceLabel}</CardTitle>
          <CardDescription className="text-xs">
            Daftar ini menampilkan status mapped/unmapped untuk LINE {selectedLine || "aktif"} berdasarkan koleksi `productionFlowMppItemMappings`.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="whitespace-nowrap text-xs">LINE</TableHead>
                  <TableHead className="whitespace-nowrap text-xs">ITEM NO</TableHead>
                  <TableHead className="text-xs">NAMA PRODUK</TableHead>
                  <TableHead className="whitespace-nowrap text-xs">STATUS</TableHead>
                  <TableHead className="text-xs">MASTER ITEM</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleRows.map((row) => {
                  const mapping = mappingByLineItemKey.get(row.key)
                  return (
                    <TableRow key={row.key}>
                      <TableCell className="whitespace-nowrap text-[11px] font-medium">LINE {row.lineCode}</TableCell>
                      <TableCell className="whitespace-nowrap font-mono text-[11px] text-muted-foreground">{row.itemNo}</TableCell>
                      <TableCell className="text-xs leading-snug">{row.itemName}</TableCell>
                      <TableCell className="whitespace-nowrap">
                        <Badge variant={mapping ? "secondary" : "outline"} className="text-[10px] sm:text-xs">
                          {mapping ? "Mapped" : "Unmapped"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs leading-snug text-muted-foreground">
                        {mapping ? (
                          <span className="flex flex-col gap-0.5">
                            <span className="font-mono text-[11px]">{mapping.masterItemNo}</span>
                            <span>{mapping.masterItemName}</span>
                          </span>
                        ) : (
                          "Belum dipetakan"
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })}
                {visibleRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-xs text-muted-foreground">
                      Tidak ada item {sourceLabel} untuk LINE ini.
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm sm:text-base">Mapping Tersimpan</CardTitle>
          <CardDescription className="text-xs">
            Hanya mapping {sourceLabel} untuk LINE aktif yang ditampilkan agar review dan hapus mapping tetap fokus.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="whitespace-nowrap text-xs">LINE</TableHead>
                  <TableHead className="text-xs">ITEM {sourceLabel.toUpperCase()}</TableHead>
                  <TableHead className="text-xs">MASTER ITEM</TableHead>
                  <TableHead className="w-[80px] text-right text-xs">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleMappings.map((mapping) => (
                  <TableRow key={mapping.id}>
                    <TableCell className="whitespace-nowrap text-[11px] font-medium">LINE {mapping.lineCode}</TableCell>
                    <TableCell className="text-xs leading-snug">
                      <span className="flex flex-col gap-0.5">
                        <span className="font-mono text-[11px] text-muted-foreground">{mapping.itemNo}</span>
                        <span>{mapping.itemName}</span>
                      </span>
                    </TableCell>
                    <TableCell className="text-xs leading-snug">
                      <span className="flex flex-col gap-0.5">
                        <span className="font-mono text-[11px] text-muted-foreground">{mapping.masterItemNo}</span>
                        <span>{mapping.masterItemName}</span>
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        disabled={deletingId === mapping.id}
                        onClick={() => handleDelete(mapping.id)}
                      >
                        {deletingId === mapping.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                        <span className="sr-only">Hapus mapping</span>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {visibleMappings.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="py-8 text-center text-xs text-muted-foreground">
                      Belum ada mapping {sourceLabel} pada LINE ini.
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
