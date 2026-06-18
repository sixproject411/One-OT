"use client"

import { useEffect, useMemo, useState, type ChangeEvent } from "react"
import {
  DndContext,
  closestCenter,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core"
import { ArrowRight, Check, Link2, Loader2, Plus, Sparkles, Trash2, Unlink2, Upload } from "lucide-react"

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import type { ItemMappingByLine } from "@/features/production-flow/data/item-mapping/item-mapping-by-line-firestore"

import { AutoDraggableChip, AutoDropSlot, ItemCombobox, MappingDraggableChip, MappingDropSlot, confidenceBadgeClass } from "./shared"
import type {
  AutoMatchMode,
  AutoDraftLine,
  AutoMatchSuggestion,
  MappingDnDChipMeta,
  MappingDnDSlotMeta,
  MappingSlotType,
  ProductionItem,
} from "./types"

interface MappingEditorViewProps {
  noItemsAtAll: boolean
  manualLine: string
  setManualLine: (value: string) => void
  manualLineOptions: string[]
  availableRpAwalManual: ProductionItem[]
  selectedRpAwal: string
  setSelectedRpAwal: (value: string) => void
  availableRpUpdateManual: ProductionItem[]
  selectedRpUpdate: string
  setSelectedRpUpdate: (value: string) => void
  availableLhpManual: ProductionItem[]
  selectedLhp: string
  setSelectedLhp: (value: string) => void
  isAdding: boolean
  canAdd: boolean
  handleAdd: () => void
  bulkInput: string
  setBulkInput: (value: string) => void
  isBulkAdding: boolean
  handleBulkAdd: () => void
  hasUser: boolean
  selectedAutoLine: string
  setSelectedAutoLine: (value: string) => void
  autoMatchMode: AutoMatchMode
  setAutoMatchMode: (value: AutoMatchMode) => void
  autoLineOptions: string[]
  cutoffInput: string
  setCutoffInput: (value: string) => void
  isGeneratingAuto: boolean
  handleGenerateAutoMatch: () => void
  isApplyingAuto: boolean
  handleApplyAutoMatch: () => void
  selectedAutoSuggestions: AutoMatchSuggestion[]
  autoDraftLineEntries: Array<[string, AutoDraftLine]>
  autoSummary: { high: number; medium: number; low: number }
  sensors: React.ComponentProps<typeof DndContext>["sensors"]
  handleAutoDraftDragEnd: (event: DragEndEvent) => void
  handleAddAutoDraftRow: (lineCode: string) => void
  getItemShortLabel: (type: "rpAwal" | "rpUpdate" | "lhp", itemNo: string) => string
  getChipQty: (type: "rpAwal" | "rpUpdate" | "lhp", lineCode: string, itemNo: string) => number | null
  cutoffDay: number | null
  mappings: ItemMappingByLine[]
  visibleMappingRows: ItemMappingByLine[]
  selectedMappingLine: string
  setSelectedMappingLine: (value: string) => void
  mappingLineOptions: string[]
  mappingListDnDEnabled: boolean
  isSavingMappingDnD: boolean
  handleMappingListDragEnd: (event: DragEndEvent) => void
  deletingId: string | null
  handleDelete: (id: string) => void
  isDeletingAllMappings: boolean
  handleDeleteAllMappings: () => void
}

export function MappingEditorView({
  noItemsAtAll,
  manualLine,
  setManualLine,
  manualLineOptions,
  availableRpAwalManual,
  selectedRpAwal,
  setSelectedRpAwal,
  availableRpUpdateManual,
  selectedRpUpdate,
  setSelectedRpUpdate,
  availableLhpManual,
  selectedLhp,
  setSelectedLhp,
  isAdding,
  canAdd,
  handleAdd,
  bulkInput,
  setBulkInput,
  isBulkAdding,
  handleBulkAdd,
  hasUser,
  selectedAutoLine,
  setSelectedAutoLine,
  autoMatchMode,
  setAutoMatchMode,
  autoLineOptions,
  cutoffInput,
  setCutoffInput,
  isGeneratingAuto,
  handleGenerateAutoMatch,
  isApplyingAuto,
  handleApplyAutoMatch,
  selectedAutoSuggestions,
  autoDraftLineEntries,
  autoSummary,
  sensors,
  handleAutoDraftDragEnd,
  handleAddAutoDraftRow,
  getItemShortLabel,
  getChipQty,
  cutoffDay,
  mappings,
  visibleMappingRows,
  selectedMappingLine,
  setSelectedMappingLine,
  mappingLineOptions,
  mappingListDnDEnabled,
  isSavingMappingDnD,
  handleMappingListDragEnd,
  deletingId,
  handleDelete,
  isDeletingAllMappings,
  handleDeleteAllMappings,
}: MappingEditorViewProps) {
  const [activeMappingSlot, setActiveMappingSlot] = useState<MappingSlotType | null>(null)
  const [isDesktop, setIsDesktop] = useState(false)

  useEffect(() => {
    const mediaQuery = window.matchMedia("(min-width: 1024px)")
    const update = () => setIsDesktop(mediaQuery.matches)
    update()
    mediaQuery.addEventListener("change", update)
    return () => mediaQuery.removeEventListener("change", update)
  }, [])

  const visibleMappings = useMemo(
    () => (selectedMappingLine === "all" ? visibleMappingRows : visibleMappingRows.filter((mapping) => mapping.lineCode === selectedMappingLine)),
    [selectedMappingLine, visibleMappingRows],
  )

  function buildChipMeta(mapping: ItemMappingByLine, slot: MappingSlotType): MappingDnDChipMeta | null {
    const pair = slot === "rpAwal"
      ? { itemNo: mapping.rpAwalItemNo, itemName: mapping.rpAwalItemName }
      : slot === "rpUpdate"
        ? { itemNo: mapping.rpItemNo, itemName: mapping.rpItemName }
        : { itemNo: mapping.lhpItemNo, itemName: mapping.lhpItemName }

    if (!pair.itemNo) return null
    return {
      kind: "mapping-chip",
      mappingId: mapping.id,
      lineCode: mapping.lineCode,
      slot,
      itemNo: pair.itemNo,
      itemName: pair.itemName,
      qty: getChipQty(slot, mapping.lineCode, pair.itemNo),
    }
  }

  function buildSlotMeta(mapping: ItemMappingByLine, slot: MappingSlotType): MappingDnDSlotMeta {
    return {
      kind: "mapping-slot",
      mappingId: mapping.id,
      lineCode: mapping.lineCode,
      slot,
    }
  }

  function renderMappingSlot(mapping: ItemMappingByLine, slot: MappingSlotType) {
    const slotId = `mapslot:${mapping.id}:${slot}`
    const chipMeta = buildChipMeta(mapping, slot)
    const chipId = chipMeta ? `mapchip:${mapping.id}:${slot}` : null
    const emptyLabel = slot === "rpAwal" ? "Drop RP Awal" : slot === "rpUpdate" ? "Drop RP Update" : "Drop LHP"

    const slotDisabled = !mappingListDnDEnabled || (activeMappingSlot !== null && activeMappingSlot !== slot)

    return (
      <MappingDropSlot id={slotId} data={buildSlotMeta(mapping, slot)} disabled={slotDisabled}>
        {chipMeta && chipId ? (
          <MappingDraggableChip id={chipId} meta={chipMeta} />
        ) : (
          <div className="flex h-full min-h-8 items-center px-1 text-[11px] text-muted-foreground/60">{emptyLabel}</div>
        )}
      </MappingDropSlot>
    )
  }

  function handleMappingDragStart(event: DragStartEvent) {
    const meta = event.active.data.current as MappingDnDChipMeta | undefined
    if (meta?.kind === "mapping-chip") {
      setActiveMappingSlot(meta.slot)
    }
  }

  function handleMappingDragEnd(event: DragEndEvent) {
    setActiveMappingSlot(null)
    handleMappingListDragEnd(event)
  }

  function handleMappingDragCancel() {
    setActiveMappingSlot(null)
  }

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
                    disabled={isBulkAdding || !hasUser}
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
                    <p className="text-[11px] text-muted-foreground">
                      {autoMatchMode === "with-lhp"
                        ? "Sistem mencocokkan RP Awal, RP Update, dan LHP dengan constraint strict per LINE."
                        : "Sistem mencocokkan RP Awal dan RP Update per LINE tanpa mewajibkan LHP."}
                    </p>
                  </div>
                  <div className="flex w-full flex-col gap-1.5 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
                    <Select value={autoMatchMode} onValueChange={(value) => setAutoMatchMode(value as AutoMatchMode)}>
                      <SelectTrigger className="h-8 w-full text-xs sm:w-[220px]">
                        <SelectValue placeholder="Mode Auto-Match" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="with-lhp">Dengan LHP (Default)</SelectItem>
                        <SelectItem value="plan-only">Tanpa LHP (RP Awal ↔ RP Update)</SelectItem>
                      </SelectContent>
                    </Select>
                    <Select value={selectedAutoLine} onValueChange={setSelectedAutoLine}>
                      <SelectTrigger className="h-8 w-full text-xs sm:w-[190px]">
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
                      className="h-8 w-full text-xs sm:w-[120px]"
                      inputMode="numeric"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleGenerateAutoMatch}
                      disabled={isGeneratingAuto || !hasUser}
                      className="h-8 w-full gap-1.5 text-xs sm:w-auto"
                    >
                      {isGeneratingAuto ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                      Generate
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleApplyAutoMatch}
                      disabled={isApplyingAuto || selectedAutoSuggestions.length === 0 || !hasUser}
                      className="h-8 w-full gap-1.5 text-xs sm:w-auto"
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
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <CardTitle className="text-sm sm:text-base">
                Daftar Mapping
                {visibleMappings.length > 0 && (
                  <Badge variant="secondary" className="ml-2 text-[10px]">{visibleMappings.length} pasangan</Badge>
                )}
              </CardTitle>
              <CardDescription className="text-xs">
                Pasangan item RP Awal ↔ RP Update ↔ LHP yang sudah dikonfigurasi
              </CardDescription>
            </div>
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
              <Select value={selectedMappingLine} onValueChange={setSelectedMappingLine}>
                <SelectTrigger className="h-8 w-full text-xs sm:w-[180px]">
                  <SelectValue placeholder="Filter line" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua LINE</SelectItem>
                  {mappingLineOptions.map((lineCode) => (
                    <SelectItem key={lineCode} value={lineCode}>LINE {lineCode}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    disabled={isDeletingAllMappings || mappings.length === 0}
                    className="h-8 w-full gap-1.5 text-xs sm:w-auto"
                  >
                    {isDeletingAllMappings ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                    Hapus Semua Pasangan
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Hapus semua pasangan mapping?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Aksi ini akan menghapus {mappings.length} pasangan mapping pada project ini. Setelah dihapus, Anda bisa mapping ulang dari awal.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Batal</AlertDialogCancel>
                    <AlertDialogAction onClick={handleDeleteAllMappings}>
                      Ya, hapus semua
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {selectedMappingLine === "all" ? (
            <div className="mb-3 rounded-md border border-amber-500/30 bg-amber-50/60 px-3 py-2 text-xs text-amber-800">
              Mode drag & drop untuk edit mapping aktif setelah Anda memilih satu LINE.
            </div>
          ) : null}

          {isSavingMappingDnD ? (
            <div className="mb-3 rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-primary">
              Menyimpan perubahan mapping...
            </div>
          ) : null}

          {visibleMappings.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed py-10 text-center">
              <Unlink2 className="h-8 w-8 text-muted-foreground/40" />
              <p className="text-xs text-muted-foreground">Belum ada mapping untuk line ini.</p>
            </div>
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragStart={handleMappingDragStart}
              onDragEnd={handleMappingDragEnd}
              onDragCancel={handleMappingDragCancel}
            >
              {isDesktop ? (
                <div className="overflow-x-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="whitespace-nowrap text-xs">#</TableHead>
                        <TableHead className="whitespace-nowrap text-xs">LINE</TableHead>
                        <TableHead className="text-xs">RP Awal</TableHead>
                        <TableHead className="text-xs">RP Update</TableHead>
                        <TableHead className="text-xs">LHP</TableHead>
                        <TableHead className="whitespace-nowrap text-xs" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visibleMappings.map((m, idx) => (
                        <TableRow key={m.id}>
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{idx + 1}</TableCell>
                          <TableCell className="whitespace-nowrap text-[11px] text-muted-foreground">
                            {m.lineCode ? (
                              <Badge variant="secondary" className="mr-0.5 px-1 py-0 text-[10px]">{m.lineCode}</Badge>
                            ) : <span className="text-muted-foreground/40">—</span>}
                          </TableCell>
                          <TableCell className="min-w-[240px] align-top">
                            {renderMappingSlot(m, "rpAwal")}
                          </TableCell>
                          <TableCell className="min-w-[240px] align-top">
                            {renderMappingSlot(m, "rpUpdate")}
                          </TableCell>
                          <TableCell className="min-w-[240px] align-top">
                            {renderMappingSlot(m, "lhp")}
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
              ) : (
                <div className="space-y-3">
                  {visibleMappings.map((m, idx) => (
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
                      {renderMappingSlot(m, "rpAwal")}
                    </div>

                    {/* RP Update section */}
                    <div className="flex justify-center py-1.5">
                      <ArrowRight className="h-3.5 w-3.5 rotate-90 text-muted-foreground/50" />
                    </div>

                    <div className="space-y-1 rounded-md bg-muted/40 p-2.5">
                      <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">RP Update</p>
                      {renderMappingSlot(m, "rpUpdate")}
                    </div>

                    {/* Arrow divider */}
                    <div className="flex justify-center py-1.5">
                      <ArrowRight className="h-3.5 w-3.5 rotate-90 text-muted-foreground/50" />
                    </div>

                    {/* LHP section */}
                    <div className="space-y-1 rounded-md bg-muted/40 p-2.5">
                      <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">LHP (Aktual Oracle)</p>
                      {renderMappingSlot(m, "lhp")}
                    </div>
                    </div>
                  ))}
                </div>
              )}
            </DndContext>
          )}
        </CardContent>
      </Card>
    </div>
  )

}
