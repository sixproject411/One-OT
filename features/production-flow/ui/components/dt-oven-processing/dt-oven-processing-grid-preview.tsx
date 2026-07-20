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
}: DtOvenProcessingGridPreviewProps) {
  if (!preview || !tableModel) return null

  return <div style={styleCssVars}><VirtualizedGrid preview={preview} tableModel={tableModel} density={density} jumpRowInput={jumpRowInput} jumpColInput={jumpColInput} headerMode={headerMode} dateDisplayMode={dateDisplayMode} columnWidths={columnWidths} decimalPlaces={2} getRowClassName={getRowClassName} getCellClassName={getCellClassName} /></div>
})
