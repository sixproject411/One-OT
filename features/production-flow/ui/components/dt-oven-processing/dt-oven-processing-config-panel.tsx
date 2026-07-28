import { useState } from "react"
import { Check, ChevronsUpDown } from "lucide-react"

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Command, CommandGroup, CommandItem, CommandList } from "@/components/ui/command"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { DtOvenColumnLayout, DtOvenFixedColumnVisibility, DtOvenProcessingDisplayMode } from "@/features/production-flow/ui/lib/dt-oven-processing/dt-oven-processing"
import type { Density, HeaderMode } from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import { DATE_DISPLAY_MODE_OPTIONS, type DateDisplayMode } from "@/features/production-flow/ui/lib/shared/date-display"
import type { BsColumnVisibility } from "@/features/production-flow/ui/lib/shared/monthly-cutoff"
import { cn } from "@/lib/utils"

interface DtOvenProcessingConfigPanelProps {
  configSummaryItems: string[]
  density: Density
  setDensity: (value: Density) => void
  headerMode: HeaderMode
  setHeaderMode: (value: HeaderMode) => void
  dateDisplayMode: DateDisplayMode
  setDateDisplayMode: (value: DateDisplayMode) => void
  jumpRowInput: string
  setJumpRowInput: (value: string) => void
  jumpColInput: string
  setJumpColInput: (value: string) => void
  selectedLine: string
  setSelectedLine: (value: string) => void
  lineOptions: number[]
  cutoffDayInput: string
  setCutoffDayInput: (value: string) => void
  cutoffDay: number | null
  visibleCutoffDayCount: number
  columnVisibility: BsColumnVisibility
  activeColumnVisibilityCount: number
  handleColumnVisibilityChange: (key: keyof BsColumnVisibility, checked: boolean) => void
  fixedVisibility: DtOvenFixedColumnVisibility
  handleFixedVisibilityChange: (key: keyof DtOvenFixedColumnVisibility, checked: boolean) => void
  displayMode: DtOvenProcessingDisplayMode
  setDisplayMode: (value: DtOvenProcessingDisplayMode) => void
  columnLayout: DtOvenColumnLayout
  setColumnLayout: (value: DtOvenColumnLayout) => void
  availablePeriods: number[]
  selectedPeriods: number[]
  setSelectedPeriods: (value: number[]) => void
  onResetFilter: () => void
}

export function DtOvenProcessingConfigPanel({
  configSummaryItems,
  density,
  setDensity,
  headerMode,
  setHeaderMode,
  dateDisplayMode,
  setDateDisplayMode,
  jumpRowInput,
  setJumpRowInput,
  jumpColInput,
  setJumpColInput,
  selectedLine,
  setSelectedLine,
  lineOptions,
  cutoffDayInput,
  setCutoffDayInput,
  cutoffDay,
  visibleCutoffDayCount,
  columnVisibility,
  activeColumnVisibilityCount,
  handleColumnVisibilityChange,
  fixedVisibility,
  handleFixedVisibilityChange,
  displayMode,
  setDisplayMode,
  columnLayout,
  setColumnLayout,
  availablePeriods,
  selectedPeriods,
  setSelectedPeriods,
  onResetFilter,
}: DtOvenProcessingConfigPanelProps) {
  const [periodPopoverOpen, setPeriodPopoverOpen] = useState(false)
  const periodOnly = columnVisibility.period && !columnVisibility.daily && !columnVisibility.ytd && !columnVisibility.grand
  const effectiveSelectedPeriods = selectedPeriods.length > 0 ? selectedPeriods : availablePeriods
  const periodSummary = selectedPeriods.length === 0 || selectedPeriods.length === availablePeriods.length
    ? "Semua P"
    : selectedPeriods.map((period) => `P${period}`).join(", ")

  const togglePeriod = (period: number) => {
    const nextPeriods = effectiveSelectedPeriods.includes(period)
      ? effectiveSelectedPeriods.filter((value) => value !== period)
      : [...effectiveSelectedPeriods, period].sort((left, right) => left - right)
    if (nextPeriods.length === 0) return
    setSelectedPeriods(nextPeriods.length === availablePeriods.length ? [] : nextPeriods)
  }

  return (
    <Accordion type="single" collapsible className="w-full">
      <AccordionItem value="config" className="rounded-lg border bg-muted/20 px-4">
        <AccordionTrigger className="py-3 hover:no-underline">
          <div className="min-w-0 space-y-1 text-left">
            <div className="text-sm font-medium">Konfigurasi Tampilan & Filter</div>
            <div className="flex flex-wrap gap-x-2 gap-y-1 text-xs text-muted-foreground">
              {configSummaryItems.map((item) => <span key={item}>{item}</span>)}
            </div>
          </div>
        </AccordionTrigger>
        <AccordionContent className="space-y-4 pt-1">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
            <div className="space-y-1">
              <Label className="text-xs">Density</Label>
              <Select value={density} onValueChange={(value) => setDensity(value as Density)}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="compact">Compact</SelectItem><SelectItem value="comfortable">Comfortable</SelectItem></SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Header</Label>
              <Select value={headerMode} onValueChange={(value) => setHeaderMode(value as HeaderMode)}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="excel">Excel</SelectItem><SelectItem value="sequential">Sequential</SelectItem></SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Format Tanggal</Label>
              <Select value={dateDisplayMode} onValueChange={(value) => setDateDisplayMode(value as DateDisplayMode)}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>{DATE_DISPLAY_MODE_OPTIONS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label className="text-xs">Jump Row</Label><Input className="h-8 min-w-0 text-xs" value={jumpRowInput} onChange={(event) => setJumpRowInput(event.target.value)} placeholder="e.g. 10" /></div>
            <div className="space-y-1"><Label className="text-xs">Jump Col</Label><Input className="h-8 min-w-0 text-xs" value={jumpColInput} onChange={(event) => setJumpColInput(event.target.value)} placeholder="e.g. 5" /></div>
            <div className="space-y-1">
              <Label className="text-xs">Line</Label>
              <Select value={selectedLine} onValueChange={setSelectedLine}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="all">Semua line</SelectItem>{lineOptions.map((line) => <SelectItem key={line} value={String(line)}>LINE{String(line).padStart(2, "0")}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs" htmlFor="dt-oven-cutoff">Cut-Off s/d tgl</Label>
              <Input id="dt-oven-cutoff" className="h-8 min-w-0 text-xs [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" type="number" min={1} max={31} value={cutoffDayInput} placeholder="Semua" onChange={(event) => setCutoffDayInput(event.target.value)} />
              <p className="text-[10px] text-muted-foreground">{cutoffDay ? `Menampilkan ${visibleCutoffDayCount} kolom harian hingga tanggal ${cutoffDay}.` : "Tampilkan seluruh hari pada bulan aktif."}</p>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Tampilan</Label>
              <Select value={displayMode} onValueChange={(value) => setDisplayMode(value as DtOvenProcessingDisplayMode)}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Nilai + Persentase</SelectItem>
                  <SelectItem value="values">Nilai saja</SelectItem>
                  <SelectItem value="percent">Persentase saja</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Urutan Kolom</Label>
              <Select value={columnLayout} onValueChange={(value) => setColumnLayout(value as DtOvenColumnLayout)}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="interleaved">Tanggal → P → YTD per period</SelectItem>
                  <SelectItem value="flat">Tanggal → semua P → semua YTD</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end"><Button variant="outline" size="sm" className="h-8 w-full text-xs" onClick={onResetFilter}>Reset Filter</Button></div>
            <div className="space-y-2 sm:col-span-2 lg:col-span-2 xl:col-span-2">
              <Label className="text-xs">Kolom Identitas</Label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { key: "metric", label: "METRIC" },
                  { key: "satuan", label: "SATUAN" },
                ].map((item) => {
                  const key = item.key as keyof DtOvenFixedColumnVisibility
                  return (
                    <label key={key} className="flex min-h-10 items-center gap-2 rounded-md border bg-background px-3 py-2 text-xs">
                      <Checkbox checked={fixedVisibility[key]} onCheckedChange={(value) => handleFixedVisibilityChange(key, value === true)} />
                      <span className="font-medium">{item.label}</span>
                    </label>
                  )
                })}
              </div>
            </div>
            <div className="space-y-2 sm:col-span-2 lg:col-span-4 xl:col-span-2">
              <div className="flex items-center justify-between gap-2"><Label className="text-xs">Kolom Data</Label><Badge variant="outline" className="text-[10px] sm:text-xs">{activeColumnVisibilityCount}/4 aktif</Badge></div>
              <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-2">
                {[
                  { key: "daily", label: "Tanggal" },
                  { key: "period", label: "P" },
                  { key: "ytd", label: "YTD" },
                  { key: "grand", label: "GRAND" },
                ].map((item) => {
                  const key = item.key as keyof BsColumnVisibility
                  const checked = columnVisibility[key]
                  return (
                    <label key={item.key} className="flex min-h-10 items-center gap-2 rounded-md border bg-background px-3 py-2 text-xs">
                      <Checkbox checked={checked} disabled={checked && activeColumnVisibilityCount <= 1} onCheckedChange={(value) => handleColumnVisibilityChange(key, value === true)} />
                      <span className="font-medium">{item.label}</span>
                    </label>
                  )
                })}
               </div>
               {periodOnly && availablePeriods.length > 0 && (
                 <div className="space-y-1">
                   <Label className="text-xs">Pilih Period</Label>
                   <Popover open={periodPopoverOpen} onOpenChange={setPeriodPopoverOpen}>
                     <PopoverTrigger asChild>
                       <Button variant="outline" role="combobox" aria-expanded={periodPopoverOpen} className="h-8 w-full justify-between text-xs font-normal">
                         <span className="truncate">{periodSummary}</span>
                         <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 opacity-50" />
                       </Button>
                     </PopoverTrigger>
                     <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
                       <Command>
                         <CommandList>
                           <CommandGroup>
                             {availablePeriods.map((period) => {
                               const selected = effectiveSelectedPeriods.includes(period)
                               return (
                                 <CommandItem key={period} value={`P${period}`} onSelect={() => togglePeriod(period)}>
                                   <div className={cn("mr-2 flex h-4 w-4 items-center justify-center rounded-sm border", selected ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/30 bg-transparent")}>
                                     {selected && <Check className="h-3 w-3" />}
                                   </div>
                                   P{period}
                                 </CommandItem>
                               )
                             })}
                           </CommandGroup>
                         </CommandList>
                       </Command>
                     </PopoverContent>
                   </Popover>
                 </div>
               )}
               <p className="text-[10px] text-muted-foreground sm:text-[11px]">Minimal 1 grup kolom tetap aktif. Cut-Off memengaruhi hari aktif dan agregat P/YTD/GRAND yang dihitung dari hari tersebut.</p>
            </div>
          </div>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  )
}
