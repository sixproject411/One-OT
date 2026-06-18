"use client"

import { useMemo, useState } from "react"
import { Trash2 } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { type SicAction, type SicInterval } from "@/features/production-flow/data/shared/sic-types"

interface SicIntervalSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  interval: SicInterval | null
  actions: SicAction[]
  reasonCodes: string[]
  onIntervalChange: <K extends keyof SicInterval>(field: K, value: SicInterval[K]) => void
  onAddAction: (payload: { title: string; owner: string; dueHHmm: string }) => void
  onUpdateAction: (actionId: string, patch: Partial<Pick<SicAction, "title" | "owner" | "dueHHmm" | "status">>) => void
  onDeleteAction: (actionId: string) => void
}

export function SicIntervalSheet({
  open,
  onOpenChange,
  interval,
  actions,
  reasonCodes,
  onIntervalChange,
  onAddAction,
  onUpdateAction,
  onDeleteAction,
}: SicIntervalSheetProps) {
  const [newActionTitle, setNewActionTitle] = useState("")
  const [newActionOwner, setNewActionOwner] = useState("")
  const [newActionDue, setNewActionDue] = useState("")

  const availableReasonCodes = useMemo(
    () => (reasonCodes.length > 0 ? reasonCodes : ["Machine", "Material", "Manpower", "Quality", "Lainnya"]),
    [reasonCodes],
  )

  const handleAddAction = () => {
    const title = newActionTitle.trim()
    const owner = newActionOwner.trim()
    if (!title || !owner) return

    onAddAction({
      title,
      owner,
      dueHHmm: newActionDue.trim(),
    })

    setNewActionTitle("")
    setNewActionOwner("")
    setNewActionDue("")
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>Detail Interval {interval?.startHHmm ?? "-"}</SheetTitle>
          <SheetDescription>Catat penyebab dan aksi perbaikan pada interval ini.</SheetDescription>
        </SheetHeader>

        {!interval ? null : (
          <div className="mt-6 space-y-5 px-4 pb-6 sm:px-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="sic-target">Target Qty</Label>
                <Input
                  id="sic-target"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={interval.targetQty}
                  onChange={(event) => onIntervalChange("targetQty", Number(event.target.value) || 0)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="sic-actual">Actual Qty</Label>
                <Input
                  id="sic-actual"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={interval.actualQty}
                  onChange={(event) => onIntervalChange("actualQty", Number(event.target.value) || 0)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="sic-downtime">Downtime (menit)</Label>
                <Input
                  id="sic-downtime"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={interval.downtimeMin}
                  onChange={(event) => onIntervalChange("downtimeMin", Number(event.target.value) || 0)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="sic-scrap">Scrap Qty</Label>
                <Input
                  id="sic-scrap"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  value={interval.scrapQty}
                  onChange={(event) => onIntervalChange("scrapQty", Number(event.target.value) || 0)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Reason Code</Label>
              <Select
                value={interval.reasonCode || "-"}
                onValueChange={(value) => onIntervalChange("reasonCode", value === "-" ? "" : value)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Pilih alasan" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="-">-</SelectItem>
                  {availableReasonCodes.map((code) => (
                    <SelectItem key={code} value={code}>
                      {code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="sic-notes">Catatan</Label>
              <Textarea
                id="sic-notes"
                value={interval.notes}
                onChange={(event) => onIntervalChange("notes", event.target.value)}
                placeholder="Tuliskan detail masalah / observasi"
                rows={3}
              />
            </div>

            <div className="space-y-3 border-t pt-4">
              <h4 className="text-sm font-semibold">Action List</h4>

              {actions.length === 0 ? (
                <p className="text-sm text-muted-foreground">Belum ada aksi untuk interval ini.</p>
              ) : (
                <div className="space-y-2">
                  {actions.map((action) => (
                    <div key={action.id} className="rounded-md border p-3">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <Badge variant={action.status === "done" ? "default" : action.status === "doing" ? "secondary" : "outline"}>
                          {action.status.toUpperCase()}
                        </Badge>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => onDeleteAction(action.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <Input
                          value={action.title}
                          onChange={(event) => onUpdateAction(action.id, { title: event.target.value })}
                          placeholder="Aksi"
                        />
                        <Input
                          value={action.owner}
                          onChange={(event) => onUpdateAction(action.id, { owner: event.target.value })}
                          placeholder="PIC"
                        />
                        <Input
                          type="time"
                          value={action.dueHHmm}
                          onChange={(event) => onUpdateAction(action.id, { dueHHmm: event.target.value })}
                        />
                        <Select value={action.status} onValueChange={(value) => onUpdateAction(action.id, { status: value as SicAction["status"] })}>
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="open">OPEN</SelectItem>
                            <SelectItem value="doing">DOING</SelectItem>
                            <SelectItem value="done">DONE</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-md border border-dashed p-3">
                <div className="grid gap-2">
                  <Input value={newActionTitle} onChange={(event) => setNewActionTitle(event.target.value)} placeholder="Judul aksi" />
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input value={newActionOwner} onChange={(event) => setNewActionOwner(event.target.value)} placeholder="PIC" />
                    <Input type="time" value={newActionDue} onChange={(event) => setNewActionDue(event.target.value)} />
                  </div>
                  <Button type="button" onClick={handleAddAction}>Tambah Aksi</Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
