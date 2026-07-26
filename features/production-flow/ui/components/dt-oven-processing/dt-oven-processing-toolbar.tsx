import type { Dispatch, SetStateAction } from "react"

import { FileSpreadsheet, Loader2, Palette } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { DT_OVEN_EXCEL_FONT_OPTIONS, type DtOvenExcelFont } from "@/features/production-flow/data/config/dt-oven-excel-font"
import { DEFAULT_DT_OVEN_STYLE_CONFIG, type DtOvenStyleConfig } from "@/features/production-flow/data/config/dt-oven-style-firestore"
import { cloneDtOvenStyle, DT_OVEN_CELL_STYLE_ITEMS, DT_OVEN_ROW_STYLE_ITEMS, toColorInputHex } from "./dt-oven-processing-style-utils"

interface DtOvenProcessingToolbarProps {
  handleAutoFit: () => void | Promise<void>
  isAutoFitting: boolean
  resetColumnWidths: () => void
  isStyleOpen: boolean
  setIsStyleOpen: Dispatch<SetStateAction<boolean>>
  styleDraft: DtOvenStyleConfig
  activeStyle: DtOvenStyleConfig
  updateStyleDraft: (section: "row" | "cell", key: string, field: "bg" | "text", value: string) => void
  setStyleDraft: Dispatch<SetStateAction<DtOvenStyleConfig>>
  handleSaveStyle: () => void | Promise<void>
  isSavingStyle: boolean
  handleExportCsv: () => void | Promise<void>
  isExportingCsv: boolean
  handleExportAllExcel: () => void | Promise<void>
  isExportingAllExcel: boolean
  handleExportExcel: () => void | Promise<void>
  isExportingExcel: boolean
  hasData: boolean
  hasMonthKeys: boolean
}

export function DtOvenProcessingToolbar({
  handleAutoFit,
  isAutoFitting,
  resetColumnWidths,
  isStyleOpen,
  setIsStyleOpen,
  styleDraft,
  activeStyle,
  updateStyleDraft,
  setStyleDraft,
  handleSaveStyle,
  isSavingStyle,
  handleExportCsv,
  isExportingCsv,
  handleExportAllExcel,
  isExportingAllExcel,
  handleExportExcel,
  isExportingExcel,
  hasData,
  hasMonthKeys,
}: DtOvenProcessingToolbarProps) {
  return (
    <div className="flex flex-wrap gap-1.5 sm:gap-2">
      <Button variant="outline" size="sm" className="h-8 gap-1.5 px-2 sm:px-3" onClick={handleAutoFit} disabled={isAutoFitting}>{isAutoFitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}<span className="text-xs">Auto-fit</span></Button>
      <Button variant="outline" size="sm" className="h-8 gap-1.5 px-2 sm:px-3" onClick={resetColumnWidths}><span className="text-xs">Reset</span></Button>
      <Popover open={isStyleOpen} onOpenChange={setIsStyleOpen}>
        <PopoverTrigger asChild><Button variant="outline" size="sm" className="h-8 gap-1.5 px-2 sm:px-3"><Palette className="h-3.5 w-3.5" /><span className="hidden text-xs sm:inline">Style</span></Button></PopoverTrigger>
        <PopoverContent align="start" className="w-[min(96vw,760px)] max-h-[82vh] space-y-3 overflow-y-auto p-3">
           <div className="space-y-1">
             <p className="text-sm font-semibold">Style Downtime Oven</p>
             <p className="text-xs text-muted-foreground">Gunakan HEX (#RRGGBB) atau RGB (rgb(r,g,b)).</p>
           </div>
           <div className="space-y-1">
             <Label className="text-xs">Font Export Excel</Label>
             <Select value={styleDraft.font} onValueChange={(value) => setStyleDraft((current) => ({ ...current, font: value as DtOvenExcelFont }))}>
               <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
               <SelectContent>{DT_OVEN_EXCEL_FONT_OPTIONS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
             </Select>
           </div>
          <div className="space-y-2">
            <p className="text-xs font-semibold tracking-wide text-muted-foreground">Header Baris</p>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {DT_OVEN_ROW_STYLE_ITEMS.map((item) => (
                <div key={item.key} className="space-y-2 rounded-md border p-2.5">
                  <p className="text-xs font-medium">{item.label}</p>
                  {(["bg", "text"] as const).map((field) => (
                    <div key={field} className="space-y-1">
                      <Label className="text-[11px] text-muted-foreground">{field === "bg" ? "Background" : "Font"}</Label>
                      <div className="flex items-center gap-2">
                        <Input type="color" className="h-8 w-10 shrink-0 p-1" value={toColorInputHex(styleDraft.row[item.key][field], activeStyle.row[item.key][field])} onChange={(event) => updateStyleDraft("row", item.key, field, event.target.value)} />
                        <Input className="h-8 text-xs" value={styleDraft.row[item.key][field]} onChange={(event) => updateStyleDraft("row", item.key, field, event.target.value)} />
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-xs font-semibold tracking-wide text-muted-foreground">Period, YTD, GRAND, Persentase</p>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {DT_OVEN_CELL_STYLE_ITEMS.map((item) => (
                <div key={item.key} className="space-y-2 rounded-md border p-2.5">
                  <p className="text-xs font-medium">{item.label}</p>
                  {(["bg", "text"] as const).map((field) => (
                    <div key={field} className="space-y-1">
                      <Label className="text-[11px] text-muted-foreground">{field === "bg" ? "Background" : "Font"}</Label>
                      <div className="flex items-center gap-2">
                        <Input type="color" className="h-8 w-10 shrink-0 p-1" value={toColorInputHex(styleDraft[item.key][field], activeStyle[item.key][field])} onChange={(event) => updateStyleDraft("cell", item.key, field, event.target.value)} />
                        <Input className="h-8 text-xs" value={styleDraft[item.key][field]} onChange={(event) => updateStyleDraft("cell", item.key, field, event.target.value)} />
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setStyleDraft(cloneDtOvenStyle(DEFAULT_DT_OVEN_STYLE_CONFIG))}>Default</Button>
            <Button size="sm" onClick={handleSaveStyle} disabled={isSavingStyle}>{isSavingStyle ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}Simpan</Button>
          </div>
        </PopoverContent>
      </Popover>
      <Button variant="outline" size="sm" className="h-8 gap-1.5 px-2 sm:px-3" onClick={handleExportCsv} disabled={isExportingCsv || !hasData}>{isExportingCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}<span className="hidden text-xs sm:inline">Export</span><span className="text-xs">CSV</span></Button>
      <Button variant="outline" size="sm" className="h-8 gap-1.5 px-2 sm:px-3" onClick={handleExportAllExcel} disabled={isExportingAllExcel || !hasMonthKeys}>{isExportingAllExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}<span className="hidden text-xs sm:inline">Download</span><span className="text-xs">All</span></Button>
      <Button variant="outline" size="sm" className="h-8 gap-1.5 px-2 sm:px-3" onClick={handleExportExcel} disabled={isExportingExcel || !hasData}>{isExportingExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}<span className="hidden text-xs sm:inline">Export</span><span className="text-xs">Excel</span></Button>
    </div>
  )
}
