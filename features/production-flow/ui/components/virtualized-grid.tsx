"use client"

import { useEffect, useRef } from "react"
import { useVirtualizer } from "@tanstack/react-virtual"
import { Copy, Rows3 } from "lucide-react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { type SanitizedSheetPreview } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import {
  DIM,
  formatColumnHeader,
  formatRowHeader,
  getDisplayValue,
  toSafeNumber,
  type Density,
  type HeaderMode,
  type PreviewTableModel,
} from "@/features/production-flow/ui/lib/dashboard-utils"
import { type DateDisplayMode } from "@/features/production-flow/ui/lib/date-display"
import { cn } from "@/lib/utils"

export function VirtualizedGrid({
  preview,
  density,
  jumpRowInput,
  jumpColInput,
  headerMode,
  dateDisplayMode = "full",
  columnWidths,
  tableModel,
  getRowClassName,
  getCellClassName,
  onCopyCell,
  onCopyRow,
}: {
  preview: SanitizedSheetPreview
  density: Density
  jumpRowInput: string
  jumpColInput: string
  headerMode: HeaderMode
  dateDisplayMode?: DateDisplayMode
  columnWidths?: number[]
  tableModel: PreviewTableModel | null
  getRowClassName?: (rowIndex: number) => string
  getCellClassName?: (rowIndex: number, colIndex: number) => string
  onCopyCell?: (rowIndex: number, colIndex: number) => void
  onCopyRow?: (rowIndex: number) => void
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const dims = DIM[density]

  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: preview.visibleRows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => dims.row,
    overscan: 8,
  })
  const colVirtualizer = useVirtualizer({
    horizontal: true,
    count: preview.visibleCols.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (index) => columnWidths?.[index] ?? dims.col,
    overscan: 6,
  })

  const virtualRows = rowVirtualizer.getVirtualItems()
  const virtualCols = colVirtualizer.getVirtualItems()

  const totalHeight = rowVirtualizer.getTotalSize() + dims.header
  const totalWidth = colVirtualizer.getTotalSize() + dims.rowHeader

  useEffect(() => {
    rowVirtualizer.measure()
    colVirtualizer.measure()
  }, [density, rowVirtualizer, colVirtualizer, columnWidths])

  useEffect(() => {
    const target = Math.max(0, toSafeNumber(jumpRowInput, 1) - 1)
    rowVirtualizer.scrollToIndex(Math.min(target, Math.max(0, preview.visibleRows.length - 1)), { align: "start" })
  }, [jumpRowInput, preview.visibleRows.length, rowVirtualizer])

  useEffect(() => {
    const target = Math.max(0, toSafeNumber(jumpColInput, 1) - 1)
    colVirtualizer.scrollToIndex(Math.min(target, Math.max(0, preview.visibleCols.length - 1)), { align: "start" })
  }, [jumpColInput, preview.visibleCols.length, colVirtualizer])

  return (
    <div className="overflow-hidden rounded-lg border">
      <div ref={scrollRef} className="relative h-[58vh] overflow-auto sm:h-[60vh] lg:h-[58vh]">
        <div style={{ height: totalHeight, width: totalWidth, position: "relative" }}>
          <div className="sticky left-0 top-0 z-30 border-b bg-background" style={{ height: dims.header }}>
            <div className="absolute left-0 top-0 z-40 border-r border-b bg-muted/70 px-2 text-xs font-medium text-muted-foreground" style={{ width: dims.rowHeader, height: dims.header, lineHeight: `${dims.header}px` }}>#</div>
            {virtualCols.map((col) => {
              const actualCol = preview.visibleCols[col.index]
              return (
                <div key={`h-${col.key}`} className="absolute top-0 border-b border-r bg-background px-2 text-xs font-medium text-muted-foreground" style={{ left: dims.rowHeader + col.start, width: col.size, height: dims.header, lineHeight: `${dims.header}px` }}>
                  {formatColumnHeader(col.index, actualCol, headerMode)}
                </div>
              )
            })}
          </div>

          <div className="sticky left-0 z-20" style={{ width: dims.rowHeader }}>
            {virtualRows.map((row) => {
              const actualRow = preview.visibleRows[row.index]
              return (
                <DropdownMenu key={`r-${row.key}`}>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className={cn(
                        "absolute left-0 border-b border-r bg-muted/50 px-2 text-left text-xs font-medium text-muted-foreground",
                        onCopyRow ? "cursor-pointer transition-colors hover:bg-accent/60 active:bg-accent" : "",
                        getRowClassName?.(actualRow),
                      )}
                      style={{ top: row.start, width: dims.rowHeader, height: row.size, lineHeight: `${row.size}px` }}
                      disabled={!onCopyRow}
                    >
                      {formatRowHeader(row.index, actualRow, headerMode)}
                    </button>
                  </DropdownMenuTrigger>
                  {onCopyRow ? (
                    <DropdownMenuContent align="start" className="w-48">
                      <DropdownMenuLabel className="text-xs">Aksi Baris</DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => onCopyRow(actualRow)}>
                        <Rows3 className="h-4 w-4" />
                        Copy seluruh row
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  ) : null}
                </DropdownMenu>
              )
            })}
          </div>

          <div style={{ position: "absolute", left: dims.rowHeader, top: dims.header }}>
            {virtualRows.map((row) => {
                const actualRow = preview.visibleRows[row.index]
                return virtualCols.map((col) => {
                  const actualCol = preview.visibleCols[col.index]
                  const value = getDisplayValue(preview, tableModel, actualRow, actualCol, dateDisplayMode)
                  return (
                  <DropdownMenu key={`c-${row.key}-${col.key}`}>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        className={cn(
                          "absolute border-b border-r px-2 text-left text-xs sm:text-sm",
                          onCopyCell || onCopyRow ? "cursor-pointer transition-colors hover:bg-accent/50 active:bg-accent" : "",
                          getRowClassName?.(actualRow),
                          getCellClassName?.(actualRow, actualCol),
                        )}
                        style={{ transform: `translate(${col.start}px, ${row.start}px)`, width: col.size, height: row.size, lineHeight: `${row.size}px` }}
                        disabled={!onCopyCell && !onCopyRow}
                      >
                        <span className="block truncate">{value}</span>
                      </button>
                    </DropdownMenuTrigger>
                    {onCopyCell || onCopyRow ? (
                      <DropdownMenuContent align="start" className="w-52 max-w-[calc(100vw-2rem)]">
                        <DropdownMenuLabel className="text-xs">Aksi Copy</DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        {onCopyCell ? (
                          <DropdownMenuItem onClick={() => onCopyCell(actualRow, actualCol)}>
                            <Copy className="h-4 w-4" />
                            Copy isi cell
                          </DropdownMenuItem>
                        ) : null}
                        {onCopyRow ? (
                          <DropdownMenuItem onClick={() => onCopyRow(actualRow)}>
                            <Rows3 className="h-4 w-4" />
                            Copy seluruh row
                          </DropdownMenuItem>
                        ) : null}
                      </DropdownMenuContent>
                    ) : null}
                  </DropdownMenu>
                )
              })
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
