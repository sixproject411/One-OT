"use client"

import { useCallback, useMemo, useState } from "react"
import {
  AlertCircle,
  Check,
  ChevronsUpDown,
  Edit,
  Loader2,
  PackagePlus,
  Search,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  type MasterItem,
  type MasterItemFormData,
  addMasterItem,
  deleteMasterItem,
  updateMasterItem,
} from "@/features/production-flow/data/master/master-item-firestore"
import { useMasterItems } from "@/features/production-flow/ui/hooks/use-master-items"
import { useMasterLines } from "@/features/production-flow/ui/hooks/use-master-lines"
import { cn } from "@/lib/utils"

// ── Types ──────────────────────────────────────────────────────────────────────

interface MasterItemTabProps {
  projectId: string
}

type StatusFilter = "all" | "active" | "inactive"

const INITIAL_FORM: MasterItemFormData = {
  itemNo: "",
  itemName: "",
  lines: [],
  category: "",
  isActive: true,
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function fuzzyMatch(query: string, ...targets: string[]): boolean {
  if (!query) return true
  const lower = query.toLowerCase()
  return targets.some((t) => t.toLowerCase().includes(lower))
}

function formatLineNumber(n: number): string {
  return String(n).padStart(2, "0")
}

// ── Component ──────────────────────────────────────────────────────────────────

export function MasterItemTab({ projectId }: MasterItemTabProps) {
  const { items, categories, loading, error } = useMasterItems(projectId)
  const { activeLines } = useMasterLines(projectId)

  // Filters
  const [searchQuery, setSearchQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")
  const [categoryFilter, setCategoryFilter] = useState("all")

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<MasterItem | null>(null)
  const [form, setForm] = useState<MasterItemFormData>(INITIAL_FORM)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Popover state
  const [linePopoverOpen, setLinePopoverOpen] = useState(false)

  // Delete state
  const [deleteTarget, setDeleteTarget] = useState<MasterItem | null>(null)
  const [deleting, setDeleting] = useState(false)

  // ── Filtered data ──────────────────────────────────────────────────────────

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (statusFilter === "active" && !item.isActive) return false
      if (statusFilter === "inactive" && item.isActive) return false
      if (categoryFilter !== "all" && item.category !== categoryFilter) return false
      return fuzzyMatch(
        searchQuery,
        item.itemNo,
        item.itemName,
        item.category,
        item.lines.map(formatLineNumber).join(" "),
      )
    })
  }, [items, searchQuery, statusFilter, categoryFilter])

  // ── Line toggle helper ─────────────────────────────────────────────────────

  const toggleLine = useCallback((lineNumber: number) => {
    setForm((f) => {
      const exists = f.lines.includes(lineNumber)
      const next = exists
        ? f.lines.filter((n) => n !== lineNumber)
        : [...f.lines, lineNumber].sort((a, b) => a - b)
      return { ...f, lines: next }
    })
  }, [])

  // ── Dialog handlers ────────────────────────────────────────────────────────

  const openAddDialog = useCallback(() => {
    setEditingItem(null)
    setForm(INITIAL_FORM)
    setFormError(null)
    setDialogOpen(true)
  }, [])

  const openEditDialog = useCallback((item: MasterItem) => {
    setEditingItem(item)
    setForm({
      itemNo: item.itemNo,
      itemName: item.itemName,
      lines: item.lines,
      category: item.category,
      isActive: item.isActive,
    })
    setFormError(null)
    setDialogOpen(true)
  }, [])

  const handleSave = useCallback(async () => {
    if (!form.itemNo.trim()) {
      setFormError("Item No tidak boleh kosong.")
      return
    }
    if (!form.itemName.trim()) {
      setFormError("Nama Item tidak boleh kosong.")
      return
    }

    setSaving(true)
    setFormError(null)

    if (editingItem) {
      const result = await updateMasterItem(
        projectId,
        editingItem.id,
        form,
        editingItem.itemNo,
      )
      if (result.error) {
        setFormError(result.error)
        setSaving(false)
        return
      }
      toast.success(`Item "${form.itemNo}" berhasil diperbarui.`)
    } else {
      const result = await addMasterItem(projectId, form)
      if (result.error) {
        setFormError(result.error)
        setSaving(false)
        return
      }
      toast.success(`Item "${form.itemNo}" berhasil ditambahkan.`)
    }

    setSaving(false)
    setDialogOpen(false)
  }, [projectId, form, editingItem])

  // ── Delete handler ─────────────────────────────────────────────────────────

  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return
    setDeleting(true)

    const result = await deleteMasterItem(projectId, deleteTarget.id)
    if (result.error) {
      toast.error(result.error)
    } else {
      toast.success(`Item "${deleteTarget.itemNo}" berhasil dihapus.`)
    }

    setDeleting(false)
    setDeleteTarget(null)
  }, [projectId, deleteTarget])

  // ── Render ─────────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-muted-foreground" />
        <span className="text-sm text-muted-foreground">Memuat data item...</span>
      </div>
    )
  }

  if (error) {
    return (
      <Card>
        <CardContent className="flex items-center gap-3 py-8">
          <AlertCircle className="h-5 w-5 text-destructive" />
          <p className="text-sm text-destructive">{error}</p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      {/* Header + Add button */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-semibold">Master Data Item</h3>
          <p className="text-xs text-muted-foreground">
            Kelola data item produksi. Item dapat dikaitkan dengan LINE yang tersedia.
          </p>
        </div>
        <Button onClick={openAddDialog} size="sm" className="w-full sm:w-auto">
          <PackagePlus className="mr-1.5 h-4 w-4" />
          Tambah Item
        </Button>
      </div>

      {/* Search + Filters */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Cari item no, nama, atau kategori..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 text-sm"
          />
        </div>
        <div className="flex gap-2">
          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
            <SelectTrigger className="w-full sm:w-[130px] text-sm">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Status</SelectItem>
              <SelectItem value="active">Aktif</SelectItem>
              <SelectItem value="inactive">Nonaktif</SelectItem>
            </SelectContent>
          </Select>
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="w-full sm:w-[150px] text-sm">
              <SelectValue placeholder="Kategori" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Kategori</SelectItem>
              {categories.map((cat) => (
                <SelectItem key={cat} value={cat}>
                  {cat}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Table / Empty state */}
      {items.length === 0 ? (
        <EmptyState onAdd={openAddDialog} />
      ) : filteredItems.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center">
            <Search className="mx-auto mb-2 h-8 w-8 text-muted-foreground/50" />
            <p className="text-sm text-muted-foreground">
              Tidak ada item yang cocok dengan filter.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Desktop table (hidden on mobile) */}
          <div className="hidden sm:block">
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[100px]">Item No</TableHead>
                      <TableHead>Nama Item</TableHead>
                      <TableHead className="hidden lg:table-cell w-[180px]">LINE</TableHead>
                      <TableHead className="hidden md:table-cell w-[120px]">Kategori</TableHead>
                      <TableHead className="w-[90px]">Status</TableHead>
                      <TableHead className="w-[100px] text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredItems.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="font-mono text-sm font-medium">
                          {item.itemNo}
                        </TableCell>
                        <TableCell>
                          <div className="min-w-0">
                            <span className="font-medium">{item.itemName}</span>
                            {/* Show LINE + category inline on tablet when columns are hidden */}
                            <div className="mt-0.5 flex flex-wrap items-center gap-1 lg:hidden">
                              {item.lines.length > 0 && (
                                <span className="text-xs text-muted-foreground">
                                  LINE {item.lines.map(formatLineNumber).join(", ")}
                                </span>
                              )}
                              {item.category && (
                                <Badge variant="outline" className="text-[10px] px-1.5 py-0 md:hidden">
                                  {item.category}
                                </Badge>
                              )}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="hidden lg:table-cell">
                          {item.lines.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {item.lines.map((n) => (
                                <Badge key={n} variant="outline" className="font-mono text-xs px-1.5 py-0">
                                  {formatLineNumber(n)}
                                </Badge>
                              ))}
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="hidden md:table-cell">
                          {item.category ? (
                            <Badge variant="outline" className="text-xs">{item.category}</Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={item.isActive ? "default" : "secondary"}
                            className={cn(
                              "text-xs",
                              item.isActive
                                ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-900/40 dark:text-emerald-400"
                                : "bg-gray-100 text-gray-500 hover:bg-gray-100 dark:bg-gray-800 dark:text-gray-400",
                            )}
                          >
                            {item.isActive ? "Aktif" : "Nonaktif"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => openEditDialog(item)}
                            >
                              <Edit className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-destructive hover:text-destructive"
                              onClick={() => setDeleteTarget(item)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>

          {/* Mobile card layout (hidden on tablet+) */}
          <div className="flex flex-col gap-2 sm:hidden">
            {filteredItems.map((item) => (
              <Card key={item.id}>
                <CardContent className="flex items-center justify-between p-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-9 shrink-0 items-center justify-center rounded-md bg-muted px-2 font-mono text-xs font-semibold">
                      {item.itemNo}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{item.itemName}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1">
                        {item.lines.length > 0 && (
                          <span className="text-[10px] text-muted-foreground">
                            LINE {item.lines.map(formatLineNumber).join(", ")}
                          </span>
                        )}
                        {item.category && (
                          <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                            {item.category}
                          </Badge>
                        )}
                        <Badge
                          variant={item.isActive ? "default" : "secondary"}
                          className={cn(
                            "text-[10px] px-1.5 py-0",
                            item.isActive
                              ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-900/40 dark:text-emerald-400"
                              : "bg-gray-100 text-gray-500 hover:bg-gray-100 dark:bg-gray-800 dark:text-gray-400",
                          )}
                        >
                          {item.isActive ? "Aktif" : "Nonaktif"}
                        </Badge>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEditDialog(item)}>
                      <Edit className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive hover:text-destructive"
                      onClick={() => setDeleteTarget(item)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Footer count */}
          <p className="text-xs text-muted-foreground">
            Menampilkan {filteredItems.length} dari {items.length} item
          </p>
        </>
      )}

      {/* ── Add/Edit Dialog ─────────────────────────────────────────────────── */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>
              {editingItem ? `Edit Item ${editingItem.itemNo}` : "Tambah Item Baru"}
            </DialogTitle>
            <DialogDescription>
              {editingItem
                ? "Perbarui informasi item produksi."
                : "Masukkan detail item produksi baru."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {formError && (
              <div className="flex items-center gap-2 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {formError}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="itemNo">Item No</Label>
              <Input
                id="itemNo"
                value={form.itemNo}
                onChange={(e) => setForm((f) => ({ ...f, itemNo: e.target.value }))}
                placeholder="Contoh: WF-001, BC-012"
                className="font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="itemName">Nama Item</Label>
              <Input
                id="itemName"
                value={form.itemName}
                onChange={(e) => setForm((f) => ({ ...f, itemName: e.target.value }))}
                placeholder="Contoh: WAFER COKLAT 250G"
              />
            </div>

            {/* LINE multi-select popover */}
            <div className="space-y-1.5">
              <Label>LINE Produksi</Label>
              <Popover open={linePopoverOpen} onOpenChange={setLinePopoverOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={linePopoverOpen}
                    className="w-full justify-between font-normal"
                  >
                    <span className="truncate">
                      {form.lines.length > 0
                        ? `${form.lines.length} LINE dipilih (${form.lines.map(formatLineNumber).join(", ")})`
                        : "Pilih LINE..."}
                    </span>
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Cari LINE..." />
                    <CommandList>
                      <CommandEmpty>Tidak ada LINE ditemukan.</CommandEmpty>
                      <CommandGroup>
                        {activeLines.map((line) => {
                          const selected = form.lines.includes(line.lineNumber)
                          return (
                            <CommandItem
                              key={line.id}
                              value={`${line.lineNumber} ${line.lineName}`}
                              onSelect={() => toggleLine(line.lineNumber)}
                            >
                              <div
                                className={cn(
                                  "mr-2 flex h-4 w-4 items-center justify-center rounded-sm border",
                                  selected
                                    ? "border-primary bg-primary text-primary-foreground"
                                    : "border-muted-foreground/30 bg-transparent",
                                )}
                              >
                                {selected && <Check className="h-3 w-3" />}
                              </div>
                              <span className="font-mono text-sm mr-2">
                                {formatLineNumber(line.lineNumber)}
                              </span>
                              <span className="truncate text-sm">{line.lineName}</span>
                            </CommandItem>
                          )
                        })}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
              {activeLines.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  Belum ada LINE aktif. Tambahkan LINE di tab Master Data &gt; LINE.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="itemCategory">Kategori</Label>
              <Input
                id="itemCategory"
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                placeholder="Contoh: Wafer, Biscuit, Packing"
                list="item-category-suggestions"
              />
              {categories.length > 0 && (
                <datalist id="item-category-suggestions">
                  {categories.map((cat) => (
                    <option key={cat} value={cat} />
                  ))}
                </datalist>
              )}
            </div>

            <div className="flex items-center justify-between rounded-md border px-3 py-2.5">
              <div>
                <Label htmlFor="itemIsActive" className="cursor-pointer">Status</Label>
                <p className="text-xs text-muted-foreground">
                  {form.isActive ? "Item aktif dan tersedia untuk digunakan" : "Item nonaktif, tidak ditampilkan di daftar pilihan"}
                </p>
              </div>
              <Switch
                id="itemIsActive"
                checked={form.isActive}
                onCheckedChange={(checked) => setForm((f) => ({ ...f, isActive: checked }))}
              />
            </div>
          </div>

          <DialogFooter className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <DialogClose asChild>
              <Button variant="outline" disabled={saving}>
                Batal
              </Button>
            </DialogClose>
            <Button onClick={handleSave} disabled={saving}>
              {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              {editingItem ? "Simpan Perubahan" : "Tambah Item"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Delete Confirmation ─────────────────────────────────────────────── */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Item {deleteTarget?.itemNo}?</AlertDialogTitle>
            <AlertDialogDescription>
              Item <strong>{deleteTarget?.itemName}</strong> akan dihapus permanen.
              Data yang sudah menggunakan item ini tidak akan terpengaruh,
              tetapi item ini tidak akan tersedia lagi di daftar master.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

// ── Empty state ────────────────────────────────────────────────────────────────

function EmptyState({ onAdd }: { onAdd: () => void }) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center justify-center py-16 text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-muted">
          <PackagePlus className="h-7 w-7 text-muted-foreground" />
        </div>
        <h4 className="mb-1 text-sm font-semibold">Belum Ada Data Item</h4>
        <p className="mb-4 max-w-[280px] text-xs text-muted-foreground">
          Tambahkan item produksi untuk mengelola katalog produk yang diproduksi di setiap LINE.
        </p>
        <Button onClick={onAdd} size="sm">
          <PackagePlus className="mr-1.5 h-4 w-4" />
          Tambah Item Pertama
        </Button>
      </CardContent>
    </Card>
  )
}
