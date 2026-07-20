import type { Dispatch, SetStateAction } from "react"

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Columns3 } from "lucide-react"

import type { DateDisplayMode } from "@/features/production-flow/ui/lib/shared/date-display"
import type { Density, HeaderMode } from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import { DT_OVEN_DATA_START_COL } from "@/features/production-flow/ui/lib/dt-oven-processing/dt-oven-processing"

interface DtOvenProcessingConfigPanelProps {
  configSummaryItems: string[]
  density: Density
  setDensity: Dispatch<SetStateAction<Density>>
  headerMode: HeaderMode
  setHeaderMode: Dispatch<SetStateAction<HeaderMode>>
  dateDisplayMode: DateDisplayMode
  setDateDisplayMode: Dispatch<SetStateAction<DateDisplayMode>>
  jumpRowInput: string
  setJumpRowInput: Dispatch<SetStateAction<string>>
  jumpColInput: string
  setJumpColInput: Dispatch<SetStateAction<string>>
  selectedLine: string
  setSelectedLine: Dispatch<SetStateAction<string>>
  lineOptions: number[]
  cutoffDayInput: string
  setCutoffDayInput: Dispatch<SetStateAction<string>>
  cutoffDay: number | null
  headers: string[]
  visibleIndexes: number[]
  estimasiSourceColumnIndex: number
  setVisibleColumnIndexes: Dispatch<SetStateAction<number[]>>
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
  headers,
  visibleIndexes,
  estimasiSourceColumnIndex,
  setVisibleColumnIndexes,
  onResetFilter,
}: DtOvenProcessingConfigPanelProps) {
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
            <div className="space-y-1"><Label className="text-xs">Density</Label><Select value={density} onValueChange={(value) => setDensity(value as Density)}><SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="compact">Compact</SelectItem><SelectItem value="comfortable">Comfortable</SelectItem></SelectContent></Select></div>
            <div className="space-y-1"><Label className="text-xs">Header</Label><Select value={headerMode} onValueChange={(value) => setHeaderMode(value as HeaderMode)}><SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="excel">Excel</SelectItem><SelectItem value="sequential">Sequential</SelectItem></SelectContent></Select></div>
            <div className="space-y-1"><Label className="text-xs">Format Tanggal</Label><Select value={dateDisplayMode} onValueChange={(value) => setDateDisplayMode(value as DateDisplayMode)}><SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="full">Tanggal penuh</SelectItem><SelectItem value="day">Hari</SelectItem><SelectItem value="month">Bulan</SelectItem></SelectContent></Select></div>
            <div className="space-y-1"><Label className="text-xs">Jump Row</Label><Input className="h-8 text-xs" value={jumpRowInput} onChange={(event) => setJumpRowInput(event.target.value)} placeholder="Contoh: 10" /></div>
            <div className="space-y-1"><Label className="text-xs">Jump Col</Label><Input className="h-8 text-xs" value={jumpColInput} onChange={(event) => setJumpColInput(event.target.value)} placeholder="Contoh: 5" /></div>
            <div className="space-y-1"><Label className="text-xs">Line</Label><Select value={selectedLine} onValueChange={setSelectedLine}><SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Semua line</SelectItem>{lineOptions.map((line) => <SelectItem key={line} value={String(line)}>LINE{String(line).padStart(2, "0")}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-1"><Label className="text-xs" htmlFor="dt-oven-cutoff">Cut-Off s/d Tgl</Label><Input id="dt-oven-cutoff" className="h-8 text-xs" type="number" min={1} max={31} value={cutoffDayInput} placeholder="Semua" onChange={(event) => setCutoffDayInput(event.target.value)} /><p className="text-[10px] text-muted-foreground">{cutoffDay ? `Hingga tanggal ${cutoffDay}.` : "Tampilkan seluruh hari."}</p></div>
            <div className="flex items-end"><Button variant="outline" size="sm" className="h-8 w-full text-xs" onClick={onResetFilter}>Reset Filter</Button></div>
            <div className="space-y-2 sm:col-span-2 lg:col-span-4 xl:col-span-2"><Label className="text-xs">Kolom Tanggal</Label><div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setVisibleColumnIndexes(headers.map((_, index) => index))}>Tampil semua</Button><Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setVisibleColumnIndexes([0, 1, 2, estimasiSourceColumnIndex])}>Sembunyikan tanggal</Button><Popover><PopoverTrigger asChild><Button variant="outline" size="sm" className="h-8 text-xs"><Columns3 className="mr-1 h-3.5 w-3.5" />Pilih</Button></PopoverTrigger><PopoverContent className="w-64 space-y-2"><div className="max-h-64 space-y-2 overflow-y-auto">{headers.map((header, index) => { const fixed = index < DT_OVEN_DATA_START_COL || index === estimasiSourceColumnIndex; return <Label key={`${header}-${index}`} className="flex items-center gap-2 text-xs"><Checkbox checked={visibleIndexes.includes(index)} disabled={fixed} onCheckedChange={(checked) => setVisibleColumnIndexes((current) => checked ? [...new Set([...current, index])] : current.filter((currentIndex) => currentIndex !== index))} />{header || `Kolom ${index + 1}`}</Label> })}</div></PopoverContent></Popover></div></div>
          </div>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  )
}
