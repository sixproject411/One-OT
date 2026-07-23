import { memo, type CSSProperties } from "react"

import type { SanitizedSheetPreview } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { VirtualizedGrid } from "@/features/production-flow/ui/components/shared/virtualized-grid"
import type { DateDisplayMode } from "@/features/production-flow/ui/lib/shared/date-display"
import type { Density, HeaderMode, PreviewTableModel } from "@/features/production-flow/ui/lib/shared/dashboard-utils"

interface DtOvenProcessingGridPreviewProps {
  preview: SanitizedSheetPreview | null
  tableModel: PreviewTableModel | null
  styleCssVars: CSSProperties
  density: Density
  jumpRowInput: string
  jumpColInput: string
  headerMode: HeaderMode
  dateDisplayMode: DateDisplayMode
  columnWidths: number[]
  getRowClassName?: (rowIndex: number) => string
  getCellClassName: (rowIndex: number, colIndex: number) => string
  wrapCellContent?: boolean
  rowHeightMultiplier?: number
}

export const DtOvenProcessingGridPreview = memo(function DtOvenProcessingGridPreview({
  preview,
  tableModel,
  styleCssVars,
  density,
  jumpRowInput,
  jumpColInput,
  headerMode,
  dateDisplayMode,
  columnWidths,
  getRowClassName,
  getCellClassName,
  wrapCellContent = false,
  rowHeightMultiplier = 1,
}: DtOvenProcessingGridPreviewProps) {
  if (!preview || !tableModel) {
    return <div className="rounded-lg border border-dashed px-4 py-12 text-center text-sm text-muted-foreground">Tidak ada data yang bisa ditampilkan untuk filter saat ini.</div>
  }

  return <div style={styleCssVars}><VirtualizedGrid preview={preview} tableModel={tableModel} density={density} jumpRowInput={jumpRowInput} jumpColInput={jumpColInput} headerMode={headerMode} columnWidths={columnWidths} dateDisplayMode={dateDisplayMode} decimalPlaces={2} percentValuesAreAlreadyScaled getRowClassName={getRowClassName} getCellClassName={getCellClassName} wrapCellContent={wrapCellContent} rowHeightMultiplier={rowHeightMultiplier} /></div>
})
