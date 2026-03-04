"use client"

import { Plus, Trash2 } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import {
  computeLossOutputCtn,
  computeOvenStopMinutes,
  ISSUE_CATEGORIES,
  type DailyReportIssue,
  type DailyReportLine,
  type DailyReportOvenStop,
  type IssueCategory,
} from "@/features/production-flow/daily-report/model/schema"
import { DIRTY_FIELD_CLASS, formatFixedTwoDecimals } from "@/features/production-flow/daily-report/ui/daily-report-utils"
import { cn } from "@/lib/utils"

interface DailyReportIssueEditorProps {
  activeIssue: DailyReportIssue | null
  activeLine: DailyReportLine | null
  isMobile: boolean
  issueEditorOpen: boolean
  setIssueEditorOpen: (open: boolean) => void
  issueMpCodeOptions: string[]
  isDirtyPath: (path: string) => boolean
  updateActiveIssue: (updater: (issue: DailyReportIssue) => DailyReportIssue) => void
  handleIssueCategoryChange: (nextCategory: IssueCategory) => void
  handleAddOvenStop: () => void
  handleRemoveOvenStop: (stopId: string) => void
  handleUpdateOvenStop: (stopId: string, updater: (stop: DailyReportOvenStop) => DailyReportOvenStop) => void
  parseNumber: (value: string) => number
}

export function DailyReportIssueEditor({
  activeIssue,
  activeLine,
  isMobile,
  issueEditorOpen,
  setIssueEditorOpen,
  issueMpCodeOptions,
  isDirtyPath,
  updateActiveIssue,
  handleIssueCategoryChange,
  handleAddOvenStop,
  handleRemoveOvenStop,
  handleUpdateOvenStop,
  parseNumber,
}: DailyReportIssueEditorProps) {
  if (!activeIssue || !activeLine) return null

  return isMobile ? (
    <Sheet open={issueEditorOpen} onOpenChange={setIssueEditorOpen}>
      <SheetContent side="bottom" className="max-h-[90vh] overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Edit Kendala</SheetTitle>
          <SheetDescription>Atur kategori dan detail kendala untuk line aktif.</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 py-4">
          <div className="space-y-1">
            <Label>Kategori</Label>
            <Select value={activeIssue.category} onValueChange={(value) => handleIssueCategoryChange(value as IssueCategory)}>
              <SelectTrigger className={cn(isDirtyPath(`lines.${activeLine.id}.issues.${activeIssue.id}.category`) && DIRTY_FIELD_CLASS)}>
                <SelectValue placeholder="Pilih kategori" />
              </SelectTrigger>
              <SelectContent>
                {ISSUE_CATEGORIES.map((category) => (
                  <SelectItem key={category} value={category}>
                    {category}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {activeIssue.category === "MP" ? (
            <>
              <div className="space-y-1">
                <Label>MP Code</Label>
                {issueMpCodeOptions.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Atur MP aktif untuk LINE ini di tab MP Management terlebih dahulu.</p>
                ) : null}
                <Select
                  value={activeIssue.mpCode || undefined}
                  onValueChange={(value) => updateActiveIssue((issue) => ({ ...issue, mpCode: value }))}
                  disabled={issueMpCodeOptions.length === 0}
                >
                  <SelectTrigger className={cn(isDirtyPath(`lines.${activeLine.id}.issues.${activeIssue.id}.mpCode`) && DIRTY_FIELD_CLASS)}>
                    <SelectValue placeholder="Pilih MP code" />
                  </SelectTrigger>
                  <SelectContent>
                    {issueMpCodeOptions.map((code) => (
                      <SelectItem key={code} value={code}>
                        {code}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Deskripsi</Label>
                <Textarea
                  className={cn(isDirtyPath(`lines.${activeLine.id}.issues.${activeIssue.id}.text`) && DIRTY_FIELD_CLASS)}
                  rows={3}
                  value={activeIssue.text}
                  onChange={(event) => updateActiveIssue((issue) => ({ ...issue, text: event.target.value }))}
                />
              </div>
            </>
          ) : null}

          {activeIssue.category === "Oven" ? (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Teks Awal</Label>
                  <Input
                    className={cn(isDirtyPath(`lines.${activeLine.id}.issues.${activeIssue.id}.ovenTextStart`) && DIRTY_FIELD_CLASS)}
                    value={activeIssue.ovenTextStart}
                    onChange={(event) => updateActiveIssue((issue) => ({ ...issue, ovenTextStart: event.target.value }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Teks Akhir</Label>
                  <Input
                    className={cn(isDirtyPath(`lines.${activeLine.id}.issues.${activeIssue.id}.ovenTextEnd`) && DIRTY_FIELD_CLASS)}
                    value={activeIssue.ovenTextEnd}
                    onChange={(event) => updateActiveIssue((issue) => ({ ...issue, ovenTextEnd: event.target.value }))}
                  />
                </div>
              </div>
              <div className="flex items-center justify-between">
                <Label>Stop Oven</Label>
                <Button type="button" variant="outline" size="sm" onClick={handleAddOvenStop}>
                  <Plus className="mr-2 h-4 w-4" /> Tambah Stop
                </Button>
              </div>
              {activeIssue.ovenStops.length === 0 ? (
                <p className="text-sm text-muted-foreground">Belum ada stop oven.</p>
              ) : (
                <div className="space-y-3">
                  {activeIssue.ovenStops.map((stop) => {
                    const minutes = computeOvenStopMinutes(stop)
                    const loss = computeLossOutputCtn(minutes, stop.targetPerHourCtn)
                    return (
                      <div key={stop.id} className="space-y-3 rounded-md border p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Badge variant="outline">{stop.mode === "minutes" ? "Input Menit" : "Rentang Jam"}</Badge>
                          <Button type="button" size="icon" variant="ghost" onClick={() => handleRemoveOvenStop(stop.id)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                        <div className="space-y-1">
                          <Label>Mode</Label>
                          <Select
                            value={stop.mode}
                            onValueChange={(value) =>
                              handleUpdateOvenStop(stop.id, (current) => {
                                if (value === "range") {
                                  return {
                                    id: current.id,
                                    mode: "range",
                                    showStopOvenText: current.showStopOvenText,
                                    start: "",
                                    end: "",
                                    targetPerHourCtn: current.targetPerHourCtn,
                                    reason: current.reason,
                                  }
                                }
                                return {
                                  id: current.id,
                                  mode: "minutes",
                                  showStopOvenText: current.showStopOvenText,
                                  minutes: current.mode === "minutes" ? current.minutes : null,
                                  targetPerHourCtn: current.targetPerHourCtn,
                                  reason: current.reason,
                                }
                              })
                            }
                          >
                            <SelectTrigger className={cn(isDirtyPath(`lines.${activeLine.id}.issues.${activeIssue.id}.ovenStops.${stop.id}.mode`) && DIRTY_FIELD_CLASS)}>
                              <SelectValue placeholder="Pilih mode" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="minutes">Input Menit</SelectItem>
                              <SelectItem value="range">Rentang Jam</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className={cn("flex items-center justify-between rounded-md border px-3 py-2", isDirtyPath(`lines.${activeLine.id}.issues.${activeIssue.id}.ovenStops.${stop.id}.showStopOvenText`) && DIRTY_FIELD_CLASS)}>
                          <Label className="text-sm">Tampilkan teks &quot;stop oven&quot;</Label>
                          <Switch
                            checked={stop.showStopOvenText}
                            onCheckedChange={(checked) =>
                              handleUpdateOvenStop(stop.id, (current) => ({
                                ...current,
                                showStopOvenText: checked,
                              }))
                            }
                          />
                        </div>
                        {stop.mode === "minutes" ? (
                          <div className="space-y-1">
                            <Label>Durasi (menit)</Label>
                            <Input
                              type="number"
                              className={cn(isDirtyPath(`lines.${activeLine.id}.issues.${activeIssue.id}.ovenStops.${stop.id}.minutes`) && DIRTY_FIELD_CLASS)}
                              value={stop.minutes ?? ""}
                              onChange={(event) =>
                                handleUpdateOvenStop(stop.id, (current) => {
                                  if (current.mode !== "minutes") return current
                                  return { ...current, minutes: event.target.value === "" ? null : parseNumber(event.target.value) }
                                })
                              }
                            />
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1">
                              <Label>Jam Mulai</Label>
                              <Input
                                placeholder="HH:mm"
                                className={cn(isDirtyPath(`lines.${activeLine.id}.issues.${activeIssue.id}.ovenStops.${stop.id}.start`) && DIRTY_FIELD_CLASS)}
                                value={stop.start}
                                onChange={(event) =>
                                  handleUpdateOvenStop(stop.id, (current) => {
                                    if (current.mode !== "range") return current
                                    return { ...current, start: event.target.value }
                                  })
                                }
                              />
                            </div>
                            <div className="space-y-1">
                              <Label>Jam Selesai</Label>
                              <Input
                                placeholder="HH:mm"
                                className={cn(isDirtyPath(`lines.${activeLine.id}.issues.${activeIssue.id}.ovenStops.${stop.id}.end`) && DIRTY_FIELD_CLASS)}
                                value={stop.end}
                                onChange={(event) =>
                                  handleUpdateOvenStop(stop.id, (current) => {
                                    if (current.mode !== "range") return current
                                    return { ...current, end: event.target.value }
                                  })
                                }
                              />
                            </div>
                          </div>
                        )}
                        <div className="grid gap-2 sm:grid-cols-2">
                          <div className="space-y-1">
                            <Label>Target / jam (ctn)</Label>
                            <Input
                              type="number"
                              className={cn(isDirtyPath(`lines.${activeLine.id}.issues.${activeIssue.id}.ovenStops.${stop.id}.targetPerHourCtn`) && DIRTY_FIELD_CLASS)}
                              value={stop.targetPerHourCtn ?? ""}
                              onChange={(event) =>
                                handleUpdateOvenStop(stop.id, (current) => ({
                                  ...current,
                                  targetPerHourCtn: event.target.value === "" ? null : parseNumber(event.target.value),
                                }))
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>Alasan</Label>
                            <Input
                              className={cn(isDirtyPath(`lines.${activeLine.id}.issues.${activeIssue.id}.ovenStops.${stop.id}.reason`) && DIRTY_FIELD_CLASS)}
                              value={stop.reason}
                              onChange={(event) =>
                                handleUpdateOvenStop(stop.id, (current) => ({
                                  ...current,
                                  reason: event.target.value,
                                }))
                              }
                            />
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <Badge variant="secondary">{minutes} menit</Badge>
                          <Badge variant="secondary">loss output {formatFixedTwoDecimals(loss)} ctn</Badge>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          ) : null}

          {activeIssue.category !== "MP" && activeIssue.category !== "Oven" ? (
            <div className="space-y-1">
              <Label>Deskripsi</Label>
              <Textarea
                className={cn(isDirtyPath(`lines.${activeLine.id}.issues.${activeIssue.id}.text`) && DIRTY_FIELD_CLASS)}
                rows={3}
                value={activeIssue.text}
                onChange={(event) => updateActiveIssue((issue) => ({ ...issue, text: event.target.value }))}
              />
            </div>
          ) : null}

          <div className="flex justify-end">
            <Button type="button" onClick={() => setIssueEditorOpen(false)}>
              Selesai
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  ) : (
    <Dialog open={issueEditorOpen} onOpenChange={setIssueEditorOpen}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[760px]">
        <DialogHeader>
          <DialogTitle>Edit Kendala</DialogTitle>
          <DialogDescription>Atur kategori dan detail kendala untuk line aktif.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1">
            <Label>Kategori</Label>
            <Select value={activeIssue.category} onValueChange={(value) => handleIssueCategoryChange(value as IssueCategory)}>
              <SelectTrigger className={cn(isDirtyPath(`lines.${activeLine.id}.issues.${activeIssue.id}.category`) && DIRTY_FIELD_CLASS)}>
                <SelectValue placeholder="Pilih kategori" />
              </SelectTrigger>
              <SelectContent>
                {ISSUE_CATEGORIES.map((category) => (
                  <SelectItem key={category} value={category}>
                    {category}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {activeIssue.category === "MP" ? (
            <>
              <div className="space-y-1">
                <Label>MP Code</Label>
                {issueMpCodeOptions.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Atur MP aktif untuk LINE ini di tab MP Management terlebih dahulu.</p>
                ) : null}
                <Select
                  value={activeIssue.mpCode || undefined}
                  onValueChange={(value) => updateActiveIssue((issue) => ({ ...issue, mpCode: value }))}
                  disabled={issueMpCodeOptions.length === 0}
                >
                  <SelectTrigger className={cn(isDirtyPath(`lines.${activeLine.id}.issues.${activeIssue.id}.mpCode`) && DIRTY_FIELD_CLASS)}>
                    <SelectValue placeholder="Pilih MP code" />
                  </SelectTrigger>
                  <SelectContent>
                    {issueMpCodeOptions.map((code) => (
                      <SelectItem key={code} value={code}>
                        {code}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Deskripsi</Label>
                <Textarea
                  className={cn(isDirtyPath(`lines.${activeLine.id}.issues.${activeIssue.id}.text`) && DIRTY_FIELD_CLASS)}
                  rows={3}
                  value={activeIssue.text}
                  onChange={(event) => updateActiveIssue((issue) => ({ ...issue, text: event.target.value }))}
                />
              </div>
            </>
          ) : null}

          {activeIssue.category === "Oven" ? (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Teks Awal</Label>
                  <Input
                    className={cn(isDirtyPath(`lines.${activeLine.id}.issues.${activeIssue.id}.ovenTextStart`) && DIRTY_FIELD_CLASS)}
                    value={activeIssue.ovenTextStart}
                    onChange={(event) => updateActiveIssue((issue) => ({ ...issue, ovenTextStart: event.target.value }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Teks Akhir</Label>
                  <Input
                    className={cn(isDirtyPath(`lines.${activeLine.id}.issues.${activeIssue.id}.ovenTextEnd`) && DIRTY_FIELD_CLASS)}
                    value={activeIssue.ovenTextEnd}
                    onChange={(event) => updateActiveIssue((issue) => ({ ...issue, ovenTextEnd: event.target.value }))}
                  />
                </div>
              </div>
              <div className="flex items-center justify-between">
                <Label>Stop Oven</Label>
                <Button type="button" variant="outline" size="sm" onClick={handleAddOvenStop}>
                  <Plus className="mr-2 h-4 w-4" /> Tambah Stop
                </Button>
              </div>
              {activeIssue.ovenStops.length === 0 ? (
                <p className="text-sm text-muted-foreground">Belum ada stop oven.</p>
              ) : (
                <div className="space-y-3">
                  {activeIssue.ovenStops.map((stop) => {
                    const minutes = computeOvenStopMinutes(stop)
                    const loss = computeLossOutputCtn(minutes, stop.targetPerHourCtn)
                    return (
                      <div key={stop.id} className="space-y-3 rounded-md border p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Badge variant="outline">{stop.mode === "minutes" ? "Input Menit" : "Rentang Jam"}</Badge>
                          <Button type="button" size="icon" variant="ghost" onClick={() => handleRemoveOvenStop(stop.id)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                        <div className="space-y-1">
                          <Label>Mode</Label>
                          <Select
                            value={stop.mode}
                            onValueChange={(value) =>
                              handleUpdateOvenStop(stop.id, (current) => {
                                if (value === "range") {
                                  return {
                                    id: current.id,
                                    mode: "range",
                                    showStopOvenText: current.showStopOvenText,
                                    start: "",
                                    end: "",
                                    targetPerHourCtn: current.targetPerHourCtn,
                                    reason: current.reason,
                                  }
                                }
                                return {
                                  id: current.id,
                                  mode: "minutes",
                                  showStopOvenText: current.showStopOvenText,
                                  minutes: current.mode === "minutes" ? current.minutes : null,
                                  targetPerHourCtn: current.targetPerHourCtn,
                                  reason: current.reason,
                                }
                              })
                            }
                          >
                            <SelectTrigger className={cn(isDirtyPath(`lines.${activeLine.id}.issues.${activeIssue.id}.ovenStops.${stop.id}.mode`) && DIRTY_FIELD_CLASS)}>
                              <SelectValue placeholder="Pilih mode" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="minutes">Input Menit</SelectItem>
                              <SelectItem value="range">Rentang Jam</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className={cn("flex items-center justify-between rounded-md border px-3 py-2", isDirtyPath(`lines.${activeLine.id}.issues.${activeIssue.id}.ovenStops.${stop.id}.showStopOvenText`) && DIRTY_FIELD_CLASS)}>
                          <Label className="text-sm">Tampilkan teks &quot;stop oven&quot;</Label>
                          <Switch
                            checked={stop.showStopOvenText}
                            onCheckedChange={(checked) =>
                              handleUpdateOvenStop(stop.id, (current) => ({
                                ...current,
                                showStopOvenText: checked,
                              }))
                            }
                          />
                        </div>
                        {stop.mode === "minutes" ? (
                          <div className="space-y-1">
                            <Label>Durasi (menit)</Label>
                            <Input
                              type="number"
                              className={cn(isDirtyPath(`lines.${activeLine.id}.issues.${activeIssue.id}.ovenStops.${stop.id}.minutes`) && DIRTY_FIELD_CLASS)}
                              value={stop.minutes ?? ""}
                              onChange={(event) =>
                                handleUpdateOvenStop(stop.id, (current) => {
                                  if (current.mode !== "minutes") return current
                                  return { ...current, minutes: event.target.value === "" ? null : parseNumber(event.target.value) }
                                })
                              }
                            />
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1">
                              <Label>Jam Mulai</Label>
                              <Input
                                placeholder="HH:mm"
                                className={cn(isDirtyPath(`lines.${activeLine.id}.issues.${activeIssue.id}.ovenStops.${stop.id}.start`) && DIRTY_FIELD_CLASS)}
                                value={stop.start}
                                onChange={(event) =>
                                  handleUpdateOvenStop(stop.id, (current) => {
                                    if (current.mode !== "range") return current
                                    return { ...current, start: event.target.value }
                                  })
                                }
                              />
                            </div>
                            <div className="space-y-1">
                              <Label>Jam Selesai</Label>
                              <Input
                                placeholder="HH:mm"
                                className={cn(isDirtyPath(`lines.${activeLine.id}.issues.${activeIssue.id}.ovenStops.${stop.id}.end`) && DIRTY_FIELD_CLASS)}
                                value={stop.end}
                                onChange={(event) =>
                                  handleUpdateOvenStop(stop.id, (current) => {
                                    if (current.mode !== "range") return current
                                    return { ...current, end: event.target.value }
                                  })
                                }
                              />
                            </div>
                          </div>
                        )}
                        <div className="grid gap-2 sm:grid-cols-2">
                          <div className="space-y-1">
                            <Label>Target / jam (ctn)</Label>
                            <Input
                              type="number"
                              className={cn(isDirtyPath(`lines.${activeLine.id}.issues.${activeIssue.id}.ovenStops.${stop.id}.targetPerHourCtn`) && DIRTY_FIELD_CLASS)}
                              value={stop.targetPerHourCtn ?? ""}
                              onChange={(event) =>
                                handleUpdateOvenStop(stop.id, (current) => ({
                                  ...current,
                                  targetPerHourCtn: event.target.value === "" ? null : parseNumber(event.target.value),
                                }))
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>Alasan</Label>
                            <Input
                              className={cn(isDirtyPath(`lines.${activeLine.id}.issues.${activeIssue.id}.ovenStops.${stop.id}.reason`) && DIRTY_FIELD_CLASS)}
                              value={stop.reason}
                              onChange={(event) =>
                                handleUpdateOvenStop(stop.id, (current) => ({
                                  ...current,
                                  reason: event.target.value,
                                }))
                              }
                            />
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <Badge variant="secondary">{minutes} menit</Badge>
                          <Badge variant="secondary">loss output {formatFixedTwoDecimals(loss)} ctn</Badge>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          ) : null}

          {activeIssue.category !== "MP" && activeIssue.category !== "Oven" ? (
            <div className="space-y-1">
              <Label>Deskripsi</Label>
              <Textarea
                className={cn(isDirtyPath(`lines.${activeLine.id}.issues.${activeIssue.id}.text`) && DIRTY_FIELD_CLASS)}
                rows={3}
                value={activeIssue.text}
                onChange={(event) => updateActiveIssue((issue) => ({ ...issue, text: event.target.value }))}
              />
            </div>
          ) : null}

          <div className="flex justify-end">
            <Button type="button" onClick={() => setIssueEditorOpen(false)}>
              Selesai
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
