"use client"

import { useState } from "react"
import { Loader2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

import type { OeeComparisonTableRow } from "@/features/production-flow/ui/lib/oee/oee-comparison"

interface OeeAnomalyNoteDialogProps {
  open: boolean
  row: OeeComparisonTableRow | null
  initialNote: string
  isSaving: boolean
  onOpenChange: (open: boolean) => void
  onSave: (note: string) => void | Promise<void>
}

function formatComparisonDate(dateKey: string): string {
  const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return dateKey
  return `${match[3]}/${match[2]}/${match[1]}`
}

export function OeeAnomalyNoteDialog({
  open,
  row,
  initialNote,
  isSaving,
  onOpenChange,
  onSave,
}: OeeAnomalyNoteDialogProps) {
  const [noteInput, setNoteInput] = useState(initialNote)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Tandai Anomali</DialogTitle>
          <DialogDescription>
            {row
              ? `${formatComparisonDate(row.dateKey)} · ${row.lineLabel} · ${row.shiftLabel} · Regu ${row.reguKey}`
              : "Tambahkan alasan kenapa baris ini dianggap anomali."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label htmlFor="oee-anomaly-note">Catatan anomali</Label>
          <Textarea
            id="oee-anomaly-note"
            value={noteInput}
            onChange={(event) => setNoteInput(event.target.value)}
            placeholder="Contoh: nilai output aktual tidak masuk akal, kemungkinan salah input report."
            className="min-h-28 text-sm"
          />
          <p className="text-[11px] text-muted-foreground">
            Catatan ini manual, terpisah dari catatan sistem seperti duplikat atau item split.
          </p>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSaving}>
            Batal
          </Button>
          <Button type="button" onClick={() => onSave(noteInput)} disabled={isSaving || noteInput.trim().length === 0}>
            {isSaving ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
            Simpan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
