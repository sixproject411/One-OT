"use client"

import { AlertCircle, Check, Copy, Loader2, Trash2 } from "lucide-react"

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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import type {
  MasterMesin,
  MasterMesinFormData,
} from "@/features/production-flow/data/master/master-mesin-firestore"
import type {
  MasterMesinType,
  MasterMesinTypeFormData,
} from "@/features/production-flow/data/master/master-mesin-type-firestore"
import { formatLineNumber, MESIN_COLOR_PRESETS } from "@/features/production-flow/ui/components/master-data/master-mesin-tab-helpers"
import { cn } from "@/lib/utils"

// ── Copy LINE Dialog ───────────────────────────────────────────────────────────

interface CopyLineDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  copyError: string | null
  setCopyError: (error: string | null) => void
  copySourceLine: number
  setCopySourceLine: (line: number) => void
  copyTargetLine: number
  setCopyTargetLine: (line: number) => void
  copyAllTargets: boolean
  setCopyAllTargets: (value: boolean) => void
  copyOverwrite: boolean
  setCopyOverwrite: (value: boolean) => void
  copying: boolean
  copyConfirmOpen: boolean
  setCopyConfirmOpen: (open: boolean) => void
  sourceLineOptions: { id: string; lineNumber: number; lineName: string }[]
  targetLineOptions: { id: string; lineNumber: number; lineName: string }[]
  mesinCountByLine: Map<number, number>
  copySourceMesins: MasterMesin[]
  copyTargetCount: number
  copyAllTargetLines: number[]
  copyAllTargetNonEmptyCount: number
  copyAllTargetExistingMesins: number
  invalidCopyTypeNames: string[]
  activeLines: { id: string; lineNumber: number; lineName: string }[]
  handleCopyLine: () => Promise<void>
}

export function CopyLineDialog({
  open,
  onOpenChange,
  copyError,
  setCopyError,
  copySourceLine,
  setCopySourceLine,
  copyTargetLine,
  setCopyTargetLine,
  copyAllTargets,
  setCopyAllTargets,
  copyOverwrite,
  setCopyOverwrite,
  copying,
  copyConfirmOpen,
  setCopyConfirmOpen,
  sourceLineOptions,
  targetLineOptions,
  mesinCountByLine,
  copySourceMesins,
  copyTargetCount,
  copyAllTargetLines,
  copyAllTargetNonEmptyCount,
  copyAllTargetExistingMesins,
  invalidCopyTypeNames,
  activeLines,
  handleCopyLine,
}: CopyLineDialogProps) {
  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          onOpenChange(nextOpen)
          if (!nextOpen) {
            setCopyError(null)
            setCopyConfirmOpen(false)
          }
        }}
      >
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>Copy Mesin Antar LINE</DialogTitle>
            <DialogDescription>
              Copy semua mesin dari LINE sumber ke LINE tujuan, termasuk layout kanvas.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {copyError ? (
              <div className="flex items-center gap-2 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {copyError}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label>LINE Sumber</Label>
              <Select
                value={copySourceLine > 0 ? String(copySourceLine) : ""}
                onValueChange={(value) => {
                  const source = Number(value)
                  setCopySourceLine(source)
                  const nextTarget = activeLines.find((line) => line.lineNumber !== source)
                  setCopyTargetLine(nextTarget?.lineNumber ?? 0)
                  setCopyOverwrite(false)
                  setCopyError(null)
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Pilih LINE sumber" />
                </SelectTrigger>
                <SelectContent>
                  {sourceLineOptions.map((line) => (
                    <SelectItem key={line.id} value={String(line.lineNumber)}>
                      LINE {formatLineNumber(line.lineNumber)} — {line.lineName} ({mesinCountByLine.get(line.lineNumber) ?? 0} mesin)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-2 rounded-md border px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <Label htmlFor="copyAllTargets" className="cursor-pointer">
                  Copy ke semua LINE tujuan
                </Label>
                <p className="text-xs text-muted-foreground">
                  Menyalin dari LINE sumber ke semua LINE lain sekaligus.
                </p>
              </div>
              <Switch
                id="copyAllTargets"
                checked={copyAllTargets}
                onCheckedChange={(checked) => {
                  setCopyAllTargets(checked)
                  setCopyError(null)
                }}
              />
            </div>

            {copyAllTargets ? (
              <div className="space-y-1.5">
                <Label>Target Semua LINE</Label>
                <div className="rounded-md border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                  <p>
                    Jumlah LINE tujuan: <strong>{copyAllTargetLines.length}</strong>
                  </p>
                  <p>
                    LINE berisi mesin: <strong>{copyAllTargetNonEmptyCount}</strong>
                  </p>
                  <p>
                    Total mesin existing di tujuan: <strong>{copyAllTargetExistingMesins}</strong>
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label>LINE Tujuan</Label>
                <Select
                  value={copyTargetLine > 0 ? String(copyTargetLine) : ""}
                  onValueChange={(value) => {
                    setCopyTargetLine(Number(value))
                    setCopyOverwrite(false)
                    setCopyError(null)
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Pilih LINE tujuan" />
                  </SelectTrigger>
                  <SelectContent>
                    {targetLineOptions.map((line) => (
                      <SelectItem key={line.id} value={String(line.lineNumber)}>
                        LINE {formatLineNumber(line.lineNumber)} — {line.lineName} ({mesinCountByLine.get(line.lineNumber) ?? 0} mesin)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="flex flex-col gap-2 rounded-md border px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <Label htmlFor="copyOverwrite" className="cursor-pointer">
                  Overwrite LINE tujuan
                </Label>
                <p className="text-xs text-muted-foreground">
                  Jika aktif, semua mesin di LINE tujuan akan dihapus lalu diganti dari LINE sumber.
                </p>
              </div>
              <Switch
                id="copyOverwrite"
                checked={copyOverwrite}
                onCheckedChange={(checked) => {
                  setCopyOverwrite(checked)
                  setCopyError(null)
                }}
              />
            </div>

            <div className="rounded-md border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
              <p>
                Mesin sumber: <strong>{copySourceMesins.length}</strong>
              </p>
              {copyAllTargets ? (
                <>
                  <p>
                    Total LINE tujuan: <strong>{copyAllTargetLines.length}</strong>
                  </p>
                  <p>
                    LINE tujuan berisi mesin: <strong>{copyAllTargetNonEmptyCount}</strong>
                  </p>
                </>
              ) : (
                <p>
                  Mesin tujuan saat ini: <strong>{copyTargetCount}</strong>
                </p>
              )}
              <p>Layout kanvas akan ikut dicopy (posisi + koneksi + waypoints).</p>
            </div>

            {invalidCopyTypeNames.length > 0 ? (
              <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700">
                Tipe mesin sumber belum aktif/terdaftar: {invalidCopyTypeNames.join(", ")}. Aktifkan atau tambah tipe dulu.
              </div>
            ) : null}

            {!copyAllTargets && copyTargetCount > 0 && !copyOverwrite ? (
              <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700">
                LINE tujuan berisi {copyTargetCount} mesin. Aktifkan overwrite untuk melanjutkan.
              </div>
            ) : null}

            {copyAllTargets && copyAllTargetNonEmptyCount > 0 && !copyOverwrite ? (
              <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700">
                Ada {copyAllTargetNonEmptyCount} LINE tujuan yang sudah berisi mesin. Aktifkan overwrite untuk copy ke semua LINE.
              </div>
            ) : null}
          </div>

          <DialogFooter className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <DialogClose asChild>
              <Button variant="outline" disabled={copying}>Batal</Button>
            </DialogClose>
            <Button
              onClick={() => {
                if (!copyAllTargets && copyTargetCount > 0 && copyOverwrite) {
                  setCopyConfirmOpen(true)
                  return
                }
                if (copyAllTargets && copyAllTargetNonEmptyCount > 0 && copyOverwrite) {
                  setCopyConfirmOpen(true)
                  return
                }
                void handleCopyLine()
              }}
              disabled={
                copying ||
                copySourceLine <= 0 ||
                (!copyAllTargets && copyTargetLine <= 0) ||
                (copyAllTargets && copyAllTargetLines.length <= 0) ||
                (!copyAllTargets && copyTargetCount > 0 && !copyOverwrite) ||
                (copyAllTargets && copyAllTargetNonEmptyCount > 0 && !copyOverwrite) ||
                invalidCopyTypeNames.length > 0
              }
            >
              {copying ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Copy className="mr-1.5 h-4 w-4" />}
              {copyAllTargets
                ? copyOverwrite
                  ? "Copy Semua / Overwrite"
                  : "Copy ke Semua LINE"
                : copyOverwrite
                  ? "Copy / Overwrite"
                  : "Copy Sekarang"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={copyConfirmOpen} onOpenChange={setCopyConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {copyAllTargets
                ? `Overwrite semua LINE tujuan (${copyAllTargetNonEmptyCount} LINE)?`
                : `Overwrite LINE ${formatLineNumber(copyTargetLine)}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {copyAllTargets ? (
                <>
                  Semua mesin di seluruh LINE tujuan ({copyAllTargetExistingMesins} mesin) akan dihapus permanen dan
                  diganti dari LINE sumber. Layout setiap LINE tujuan juga akan ditimpa layout dari LINE sumber.
                </>
              ) : (
                <>
                  Semua mesin di LINE tujuan ({copyTargetCount} mesin) akan dihapus permanen dan diganti dari LINE sumber.
                  Layout LINE tujuan juga akan ditimpa layout dari LINE sumber.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={copying}>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleCopyLine()}
              disabled={copying}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {copying ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
              Ya, Overwrite
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

// ── Mesin Form Dialog (Add/Edit) ───────────────────────────────────────────────

interface MesinFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editingMesin: MasterMesin | null
  form: MasterMesinFormData
  setForm: React.Dispatch<React.SetStateAction<MasterMesinFormData>>
  formError: string | null
  saving: boolean
  handleSave: () => Promise<void>
  handleDeleteFromDialog: () => void
  activeLines: { id: string; lineNumber: number; lineName: string }[]
  activeMesinTypes: MasterMesinType[]
  activeTypeNames: string[]
  mesinTypeLoading: boolean
}

export function MesinFormDialog({
  open,
  onOpenChange,
  editingMesin,
  form,
  setForm,
  formError,
  saving,
  handleSave,
  handleDeleteFromDialog,
  activeLines,
  activeMesinTypes,
  activeTypeNames,
  mesinTypeLoading,
}: MesinFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle>
            {editingMesin ? `Edit Mesin ${editingMesin.mesinCode}` : "Tambah Mesin Baru"}
          </DialogTitle>
          <DialogDescription>
            {editingMesin
              ? "Perbarui informasi mesin produksi."
              : "Masukkan detail mesin produksi baru."}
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
            <Label htmlFor="mesinCode">Kode Mesin</Label>
            <Input
              id="mesinCode"
              value={form.mesinCode}
              onChange={(e) => setForm((f) => ({ ...f, mesinCode: e.target.value }))}
              placeholder="Contoh: MP12, OVEN-19, ATM-23"
              className="font-mono"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="mesinName">Nama Mesin</Label>
            <Input
              id="mesinName"
              value={form.mesinName}
              onChange={(e) => setForm((f) => ({ ...f, mesinName: e.target.value }))}
              placeholder="Contoh: Mesin Packing 12, Oven Lini 19"
            />
          </div>

          <div className="space-y-1.5">
            <Label>LINE</Label>
            <Select
              value={form.lineNumber > 0 ? String(form.lineNumber) : ""}
              onValueChange={(v) => setForm((f) => ({ ...f, lineNumber: Number(v) }))}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Pilih LINE..." />
              </SelectTrigger>
              <SelectContent>
                {activeLines.map((line) => (
                  <SelectItem key={line.id} value={String(line.lineNumber)}>
                    <span className="font-mono mr-1">{formatLineNumber(line.lineNumber)}</span>
                    <span className="text-muted-foreground">— {line.lineName}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {activeLines.length === 0 && (
              <p className="text-xs text-muted-foreground">
                Belum ada LINE aktif. Tambahkan LINE di tab Master Data &gt; LINE.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label>Tipe Mesin</Label>
            <Select
              value={activeTypeNames.includes(form.mesinType) ? form.mesinType : ""}
              onValueChange={(value) => setForm((f) => ({ ...f, mesinType: value }))}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder={mesinTypeLoading ? "Memuat tipe..." : "Pilih Tipe Mesin..."} />
              </SelectTrigger>
              <SelectContent>
                {activeMesinTypes.map((type) => (
                  <SelectItem key={type.id} value={type.typeName}>
                    {type.typeName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!mesinTypeLoading && activeMesinTypes.length === 0 ? (
              <p className="text-xs text-amber-600">
                Belum ada tipe aktif. Tambahkan dulu di tombol <strong>Kelola Tipe</strong>.
              </p>
            ) : null}
            {form.mesinType && !activeTypeNames.includes(form.mesinType) ? (
              <p className="text-xs text-amber-600">Tipe lama tidak valid. Pilih ulang dari daftar tipe aktif.</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label>Warna</Label>
            <div className="flex flex-wrap gap-2">
              {MESIN_COLOR_PRESETS.map((preset) => (
                <button
                  key={preset.value || "default"}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, color: preset.value }))}
                  className={cn(
                    "flex h-7 w-7 items-center justify-center rounded-full transition-all",
                    preset.value === ""
                      ? "border-2 border-dashed border-muted-foreground/30"
                      : "border-2 border-transparent",
                    form.color === preset.value && "ring-2 ring-offset-2 ring-primary",
                  )}
                  style={preset.value ? { backgroundColor: preset.value } : undefined}
                  title={preset.label}
                >
                  {form.color === preset.value && (
                    <Check
                      className={cn(
                        "h-3.5 w-3.5",
                        preset.value ? "text-white" : "text-muted-foreground",
                      )}
                    />
                  )}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Warna outline mesin di visualisasi. Default mengikuti status aktif/nonaktif.
            </p>
          </div>

          <div className="flex items-center justify-between rounded-md border px-3 py-2.5">
            <div>
              <Label htmlFor="mesinIsActive" className="cursor-pointer">Status</Label>
              <p className="text-xs text-muted-foreground">
                {form.isActive ? "Mesin aktif dan beroperasi" : "Mesin nonaktif, tidak ditampilkan di daftar pilihan"}
              </p>
            </div>
            <Switch
              id="mesinIsActive"
              checked={form.isActive}
              onCheckedChange={(checked) => setForm((f) => ({ ...f, isActive: checked }))}
            />
          </div>
        </div>

        <DialogFooter className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {editingMesin && (
            <Button
              type="button"
              variant="destructive"
              className="sm:mr-auto"
              onClick={handleDeleteFromDialog}
              disabled={saving}
            >
              Hapus Mesin
            </Button>
          )}
          <DialogClose asChild>
            <Button variant="outline" disabled={saving}>
              Batal
            </Button>
          </DialogClose>
          <Button onClick={handleSave} disabled={saving}>
            {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            {editingMesin ? "Simpan Perubahan" : "Tambah Mesin"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ── Mesin Type Dialog ──────────────────────────────────────────────────────────

interface MesinTypeDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editingType: MasterMesinType | null
  typeForm: MasterMesinTypeFormData
  setTypeForm: React.Dispatch<React.SetStateAction<MasterMesinTypeFormData>>
  typeFormError: string | null
  typeSaving: boolean
  mesinTypeMaster: MasterMesinType[]
  handleSaveType: () => Promise<void>
  resetTypeForm: () => void
  setEditingType: (type: MasterMesinType | null) => void
  setTypeFormError: (error: string | null) => void
  setDeleteTypeTarget: (type: MasterMesinType | null) => void
}

export function MesinTypeDialog({
  open,
  onOpenChange,
  editingType,
  typeForm,
  setTypeForm,
  typeFormError,
  typeSaving,
  mesinTypeMaster,
  handleSaveType,
  resetTypeForm,
  setEditingType,
  setTypeFormError,
  setDeleteTypeTarget,
}: MesinTypeDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        onOpenChange(nextOpen)
        if (!nextOpen) resetTypeForm()
      }}
    >
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-[620px]">
        <DialogHeader>
          <DialogTitle>Kelola Tipe Mesin</DialogTitle>
          <DialogDescription>
            Tambah, ubah, dan atur status tipe mesin. Tipe yang masih dipakai mesin tidak bisa dihapus.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {typeFormError ? (
            <div className="flex items-center gap-2 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {typeFormError}
            </div>
          ) : null}

          <div className="grid gap-3 rounded-md border p-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <div className="space-y-2">
              <Label htmlFor="mesinTypeName">Nama Tipe</Label>
              <Input
                id="mesinTypeName"
                value={typeForm.typeName}
                onChange={(event) => setTypeForm((prev) => ({ ...prev, typeName: event.target.value }))}
                placeholder="Contoh: Packing, Oven, Depositor"
              />
              <div className="flex items-center justify-between rounded-md border px-3 py-2">
                <div>
                  <Label htmlFor="mesinTypeIsActive" className="cursor-pointer">Status</Label>
                  <p className="text-xs text-muted-foreground">{typeForm.isActive ? "Aktif" : "Nonaktif"}</p>
                </div>
                <Switch
                  id="mesinTypeIsActive"
                  checked={typeForm.isActive}
                  onCheckedChange={(checked) => setTypeForm((prev) => ({ ...prev, isActive: checked }))}
                />
              </div>
            </div>

            <div className="flex gap-2 sm:flex-col">
              <Button type="button" onClick={() => void handleSaveType()} disabled={typeSaving} className="flex-1 sm:w-[120px]">
                {typeSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                {editingType ? "Simpan" : "Tambah"}
              </Button>
              <Button type="button" variant="outline" onClick={resetTypeForm} disabled={typeSaving} className="flex-1 sm:w-[120px]">
                Reset
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium">Daftar Tipe</p>
            {mesinTypeMaster.length === 0 ? (
              <p className="text-xs text-muted-foreground">Belum ada tipe mesin. Tambahkan tipe pertama.</p>
            ) : (
              <div className="overflow-x-auto rounded-md border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-left">
                    <tr>
                      <th className="px-3 py-2 font-medium">Nama</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      <th className="px-3 py-2 text-right font-medium">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mesinTypeMaster.map((type) => (
                      <tr key={type.id} className="border-t">
                        <td className="px-3 py-2">{type.typeName}</td>
                        <td className="px-3 py-2">
                          <Badge variant={type.isActive ? "default" : "secondary"}>
                            {type.isActive ? "Aktif" : "Nonaktif"}
                          </Badge>
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setEditingType(type)
                                setTypeForm({ typeName: type.typeName, isActive: type.isActive })
                                setTypeFormError(null)
                              }}
                            >
                              Edit
                            </Button>
                            <Button
                              type="button"
                              variant="destructive"
                              size="sm"
                              onClick={() => setDeleteTypeTarget(type)}
                            >
                              <Trash2 className="mr-1 h-3.5 w-3.5" />
                              Hapus
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// ── Delete Mesin Dialog ────────────────────────────────────────────────────────

interface DeleteMesinDialogProps {
  deleteTarget: MasterMesin | null
  setDeleteTarget: (target: MasterMesin | null) => void
  deleting: boolean
  handleDelete: () => Promise<void>
}

export function DeleteMesinDialog({
  deleteTarget,
  setDeleteTarget,
  deleting,
  handleDelete,
}: DeleteMesinDialogProps) {
  return (
    <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus Mesin {deleteTarget?.mesinCode}?</AlertDialogTitle>
          <AlertDialogDescription>
            Mesin <strong>{deleteTarget?.mesinName}</strong> akan dihapus permanen.
            Data yang sudah menggunakan mesin ini tidak akan terpengaruh,
            tetapi mesin ini tidak akan tersedia lagi di daftar master.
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
  )
}

// ── Delete Mesin Type Dialog ───────────────────────────────────────────────────

interface DeleteMesinTypeDialogProps {
  deleteTypeTarget: MasterMesinType | null
  setDeleteTypeTarget: (target: MasterMesinType | null) => void
  deletingType: boolean
  handleDeleteType: () => Promise<void>
}

export function DeleteMesinTypeDialog({
  deleteTypeTarget,
  setDeleteTypeTarget,
  deletingType,
  handleDeleteType,
}: DeleteMesinTypeDialogProps) {
  return (
    <AlertDialog open={!!deleteTypeTarget} onOpenChange={(open) => !open && setDeleteTypeTarget(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Hapus Tipe &quot;{deleteTypeTarget?.typeName}&quot;?</AlertDialogTitle>
          <AlertDialogDescription>
            Tipe yang masih dipakai mesin tidak bisa dihapus. Jika tipe ini tidak dipakai, proses hapus bersifat permanen.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deletingType}>Batal</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleDeleteType}
            disabled={deletingType}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {deletingType ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
            Hapus
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
