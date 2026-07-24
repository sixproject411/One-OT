"use client"

import { useEffect, useRef } from "react"
import { useVirtualizer } from "@tanstack/react-virtual"
import { Copy, Filter, Rows3, X, ArrowUp, ArrowDown } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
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
} from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import { type DateDisplayMode } from "@/features/production-flow/ui/lib/shared/date-display"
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
  centerAlignAllContent = false,
  wrapCellContent = false,
  rowHeightMultiplier = 1,
  columnHeaderValues,
  columnFilters,
  columnUniqueValues,
  onColumnFilterChange,
  columnSorts,
  onColumnSortChange,
  decimalPlaces,
  percentDecimalPlaces,
  percentValuesAreAlreadyScaled = false,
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
  centerAlignAllContent?: boolean
  wrapCellContent?: boolean
  rowHeightMultiplier?: number
  columnHeaderValues?: string[]
  columnFilters?: Record<number, Set<string>>
  columnUniqueValues?: Record<number, string[]>
  onColumnFilterChange?: (columnIndex: number, filter: Set<string>) => void
  columnSorts?: { colIndex: number; sort: "asc" | "desc" }[]
  onColumnSortChange?: (columnIndex: number, sort: "asc" | "desc" | null) => void
  decimalPlaces?: number
  percentDecimalPlaces?: number
  percentValuesAreAlreadyScaled?: boolean
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const jumpRowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const jumpColTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const dims = DIM[density]
  const effectiveRowHeight = Math.max(dims.row, Math.round(dims.row * rowHeightMultiplier))
  const hasRowActions = Boolean(onCopyRow)
  const hasCellActions = Boolean(onCopyCell || onCopyRow)

  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: preview.visibleRows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => effectiveRowHeight,
    getItemKey: (index) => preview.visibleRows[index] ?? index,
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
    if (!jumpRowInput.trim()) return
    if (jumpRowTimerRef.current) {
      clearTimeout(jumpRowTimerRef.current)
    }
    jumpRowTimerRef.current = setTimeout(() => {
      const target = Math.max(0, toSafeNumber(jumpRowInput, 1) - 1)
      rowVirtualizer.scrollToIndex(Math.min(target, Math.max(0, preview.visibleRows.length - 1)), { align: "start" })
    }, 180)

    return () => {
      if (jumpRowTimerRef.current) {
        clearTimeout(jumpRowTimerRef.current)
        jumpRowTimerRef.current = null
      }
    }
  }, [jumpRowInput, preview.visibleRows.length, rowVirtualizer])

  useEffect(() => {
    if (!jumpColInput.trim()) return
    if (jumpColTimerRef.current) {
      clearTimeout(jumpColTimerRef.current)
    }
    jumpColTimerRef.current = setTimeout(() => {
      const target = Math.max(0, toSafeNumber(jumpColInput, 1) - 1)
      colVirtualizer.scrollToIndex(Math.min(target, Math.max(0, preview.visibleCols.length - 1)), { align: "start" })
    }, 180)

    return () => {
      if (jumpColTimerRef.current) {
        clearTimeout(jumpColTimerRef.current)
        jumpColTimerRef.current = null
      }
    }
  }, [jumpColInput, preview.visibleCols.length, colVirtualizer])

  return (
    <div className="overflow-hidden rounded-lg border">
      <div ref={scrollRef} className="relative h-[58vh] overflow-auto sm:h-[60vh] lg:h-[58vh]">
        <div style={{ height: totalHeight, width: totalWidth, position: "relative" }}>
          <div className="sticky left-0 top-0 z-30 border-b bg-background" style={{ height: dims.header }}>
            <div
              className={cn(
                "absolute left-0 top-0 z-40 border-r border-b bg-muted/70 px-2 text-xs font-medium text-muted-foreground",
                centerAlignAllContent ? "flex items-center justify-center text-center" : "",
              )}
              style={{ width: dims.rowHeader, height: dims.header, lineHeight: `${dims.header}px` }}
            >
              #
            </div>
            {virtualCols.map((col) => {
              const actualCol = preview.visibleCols[col.index]
              const hasFilterAndSort = columnFilters !== undefined && columnUniqueValues !== undefined && onColumnFilterChange && columnSorts !== undefined && onColumnSortChange
              const options = hasFilterAndSort ? (columnUniqueValues?.[col.index] ?? []) : []
              const activeFilter = hasFilterAndSort ? (columnFilters?.[col.index] ?? new Set<string>()) : new Set<string>()
              const currentSortEntry = hasFilterAndSort ? (columnSorts?.find((entry) => entry.colIndex === col.index) ?? null) : null
              const currentSort = currentSortEntry?.sort ?? null
              const isFilterActive = activeFilter.size > 0
              const isSortActive = currentSort !== null
              const allSelected = activeFilter.size === options.length && options.length > 0

              function toggleOption(value: string) {
                const next = new Set(activeFilter)
                if (next.has(value)) next.delete(value)
                else next.add(value)
                onColumnFilterChange?.(col.index, next)
              }

              function toggleAll() {
                if (allSelected) {
                  onColumnFilterChange?.(col.index, new Set())
                } else {
                  onColumnFilterChange?.(col.index, new Set(options))
                }
              }

              function clearFilter() {
                onColumnFilterChange?.(col.index, new Set())
              }

              function handleSortAsc() {
                onColumnSortChange?.(col.index, currentSort === "asc" ? null : "asc")
              }

              function handleSortDesc() {
                onColumnSortChange?.(col.index, currentSort === "desc" ? null : "desc")
              }

              function clearSort() {
                onColumnSortChange?.(col.index, null)
              }

              const headerLabel = columnHeaderValues?.[col.index] ?? formatColumnHeader(col.index, actualCol, headerMode)

              if (hasFilterAndSort && options.length > 0) {
                return (
                  <Popover key={`h-${col.key}`}>
                    <PopoverTrigger asChild>
                      <div
                        className={cn(
                          "absolute top-0 flex border-b border-r bg-background px-2 text-xs font-medium text-muted-foreground overflow-hidden cursor-pointer hover:bg-accent/50",
                          centerAlignAllContent ? "items-center justify-center text-center" : "items-center",
                          isSortActive && "text-primary bg-primary/5",
                          isFilterActive && !isSortActive && "text-primary/70",
                        )}
                        style={{ left: dims.rowHeader + col.start, width: col.size, height: dims.header }}
                      >
                        <span className="flex w-full items-center justify-between gap-1 truncate">
                          <span className="truncate">{headerLabel}</span>
                          {isSortActive ? (
                            currentSort === "asc" ? (
                              <ArrowUp className="h-3 w-3 shrink-0 text-primary" />
                            ) : (
                              <ArrowDown className="h-3 w-3 shrink-0 text-primary" />
                            )
                          ) : (
                            <Filter className={cn("h-3 w-3 shrink-0", isFilterActive && "text-primary/70")} />
                          )}
                        </span>
                      </div>
                    </PopoverTrigger>
                    <PopoverContent className="w-[min(90vw,240px)] p-0" align="start">
                      <div className="p-2.5">
                        <div className="text-xs font-medium mb-1.5">Sort</div>
                        <div className="flex flex-col gap-1">
                          <Button
                            variant={currentSort === "asc" ? "secondary" : "ghost"}
                            size="sm"
                            className={cn("h-7 w-full justify-start px-2 text-xs", currentSort === "asc" && "bg-primary/10 text-primary")}
                            onClick={handleSortAsc}
                          >
                            <ArrowUp className="mr-2 h-3 w-3" />
                            Sort A to Z
                          </Button>
                          <Button
                            variant={currentSort === "desc" ? "secondary" : "ghost"}
                            size="sm"
                            className={cn("h-7 w-full justify-start px-2 text-xs", currentSort === "desc" && "bg-primary/10 text-primary")}
                            onClick={handleSortDesc}
                          >
                            <ArrowDown className="mr-2 h-3 w-3" />
                            Sort Z to A
                          </Button>
                          {isSortActive && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 w-full justify-start px-2 text-xs text-muted-foreground"
                              onClick={clearSort}
                            >
                              <X className="mr-2 h-3 w-3" />
                              Clear Sort
                            </Button>
                          )}
                        </div>
                      </div>
                      <div className="border-t p-2.5">
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="text-xs font-medium">Filter</span>
                          {isFilterActive && (
                            <Button variant="ghost" size="sm" className="h-6 px-1.5 text-[10px]" onClick={clearFilter}>
                              <X className="mr-1 h-3 w-3" />
                              Clear
                            </Button>
                          )}
                        </div>
                        {options.length > 15 && (
                          <Input
                            placeholder="Cari..."
                            className="mb-2 h-7 text-xs"
                            onChange={(e) => {
                              const search = e.target.value.toLowerCase()
                              const filtered = options.filter((opt) => opt.toLowerCase().includes(search))
                              if (filtered.length === 0) {
                                e.target.setCustomValidity("Tidak ada hasil")
                              } else {
                                e.target.setCustomValidity("")
                              }
                            }}
                          />
                        )}
                        <div className="flex gap-1.5 mb-2">
                          <Button variant="outline" size="sm" className="h-6 flex-1 px-1.5 text-[10px]" onClick={toggleAll}>
                            {allSelected ? "Unselect All" : "Select All"}
                          </Button>
                        </div>
                        <div className="max-h-[160px] overflow-y-auto space-y-0.5">
                          {options.map((option) => (
                            <label
                              key={option}
                              className="flex cursor-pointer items-center gap-2 rounded-sm px-1.5 py-1 hover:bg-accent"
                            >
                              <Checkbox
                                checked={activeFilter.has(option)}
                                onCheckedChange={() => toggleOption(option)}
                                className="h-3.5 w-3.5"
                              />
                              <span className="truncate text-xs">{option || "(Kosong)"}</span>
                            </label>
                          ))}
                        </div>
                        {isFilterActive && (
                          <div className="mt-2 border-t pt-2 text-[10px] text-muted-foreground">
                            {activeFilter.size} / {options.length} selected
                          </div>
                        )}
                      </div>
                    </PopoverContent>
                  </Popover>
                )
              }

              return (
                <div
                  key={`h-${col.key}`}
                  className={cn(
                    "absolute top-0 flex border-b border-r bg-background px-2 text-xs font-medium text-muted-foreground overflow-hidden",
                    centerAlignAllContent ? "items-center justify-center text-center" : "items-center",
                  )}
                  style={{ left: dims.rowHeader + col.start, width: col.size, height: dims.header }}
                >
                  <span className="block truncate">
                    {headerLabel}
                  </span>
                </div>
              )
            })}
          </div>

          <div className="sticky left-0 z-20" style={{ width: dims.rowHeader }}>
            {virtualRows.map((row) => {
              const actualRow = preview.visibleRows[row.index]
              const rowClassName = cn(
                "absolute left-0 border-b border-r bg-muted/50 px-2 text-left text-xs font-medium text-muted-foreground",
                wrapCellContent
                  ? centerAlignAllContent
                    ? "flex items-start justify-center py-1.5 text-center"
                    : "flex items-start py-1.5"
                  : centerAlignAllContent
                    ? "flex items-center justify-center text-center"
                    : "",
                hasRowActions ? "cursor-pointer transition-colors hover:bg-accent/60 active:bg-accent" : "",
                getRowClassName?.(actualRow),
              )
              const rowStyle = {
                top: row.start,
                width: dims.rowHeader,
                height: row.size,
                lineHeight: wrapCellContent ? undefined : `${row.size}px`,
              }

              if (!hasRowActions) {
                return (
                  <div key={`r-${row.key}`} className={rowClassName} style={rowStyle}>
                    {formatRowHeader(row.index, actualRow, headerMode)}
                  </div>
                )
              }

              return (
                <DropdownMenu key={`r-${row.key}`}>
                  <DropdownMenuTrigger asChild>
                    <button type="button" className={rowClassName} style={rowStyle}>
                      {formatRowHeader(row.index, actualRow, headerMode)}
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-48">
                    <DropdownMenuLabel className="text-xs">Aksi Baris</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => onCopyRow?.(actualRow)}>
                      <Rows3 className="h-4 w-4" />
                      Copy seluruh row
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )
            })}
          </div>

          <div style={{ position: "absolute", left: dims.rowHeader, top: dims.header }}>
            {wrapCellContent
              ? virtualRows.map((row) => {
                  const actualRow = preview.visibleRows[row.index]
                  const rowClassName = cn(getRowClassName?.(actualRow))

                  return (
                    <div
                      key={`row-wrap-${row.key}`}
                      data-index={row.index}
                      ref={(node) => {
                        if (node) {
                          rowVirtualizer.measureElement(node)
                        }
                      }}
                      className={rowClassName}
                      style={{
                        position: "absolute",
                        left: 0,
                        top: row.start,
                        width: colVirtualizer.getTotalSize(),
                        minHeight: row.size,
                      }}
                    >
                      {virtualCols.map((col) => {
                        const actualCol = preview.visibleCols[col.index]
                        const value = getDisplayValue(
                          preview,
                          tableModel,
                          actualRow,
                          actualCol,
                          dateDisplayMode,
                          decimalPlaces,
                          percentDecimalPlaces,
                          percentValuesAreAlreadyScaled,
                        )
                        const cellClassName = cn(
                          "absolute border-b border-r px-2 py-1.5 text-left text-xs sm:text-sm",
                          centerAlignAllContent
                            ? "flex items-start justify-center text-center"
                            : "flex items-start",
                          hasCellActions
                            ? "cursor-pointer transition-colors hover:bg-accent/50 active:bg-accent"
                            : "",
                          rowClassName,
                          getCellClassName?.(actualRow, actualCol),
                        )
                        const cellStyle = {
                          left: col.start,
                          top: 0,
                          width: col.size,
                          minHeight: row.size,
                          height: "100%",
                        } as const

                        if (!hasCellActions) {
                          return (
                            <div key={`c-${row.key}-${col.key}`} className={cellClassName} style={cellStyle}>
                              <span
                                className={cn(
                                  "block w-full whitespace-normal break-words leading-snug",
                                  centerAlignAllContent ? "text-center" : "",
                                )}
                              >
                                {value}
                              </span>
                            </div>
                          )
                        }

                        return (
                          <DropdownMenu key={`c-${row.key}-${col.key}`}>
                            <DropdownMenuTrigger asChild>
                              <button type="button" className={cellClassName} style={cellStyle}>
                                <span
                                  className={cn(
                                    "block w-full whitespace-normal break-words leading-snug",
                                    centerAlignAllContent ? "text-center" : "",
                                  )}
                                >
                                  {value}
                                </span>
                              </button>
                            </DropdownMenuTrigger>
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
                          </DropdownMenu>
                        )
                      })}
                    </div>
                  )
                })
              : virtualRows.map((row) => {
                  const actualRow = preview.visibleRows[row.index]
                  return virtualCols.map((col) => {
                    const actualCol = preview.visibleCols[col.index]
                    const value = getDisplayValue(preview, tableModel, actualRow, actualCol, dateDisplayMode, decimalPlaces, percentDecimalPlaces, percentValuesAreAlreadyScaled)
                    const cellClassName = cn(
                      "absolute border-b border-r px-2 text-left text-xs sm:text-sm",
                      centerAlignAllContent ? "flex items-center justify-center text-center" : "",
                      hasCellActions ? "cursor-pointer transition-colors hover:bg-accent/50 active:bg-accent" : "",
                      getRowClassName?.(actualRow),
                      getCellClassName?.(actualRow, actualCol),
                    )
                    const cellStyle = {
                      transform: `translate(${col.start}px, ${row.start}px)`,
                      width: col.size,
                      height: row.size,
                      lineHeight: `${row.size}px`,
                    }

                    if (!hasCellActions) {
                      return (
                        <div key={`c-${row.key}-${col.key}`} className={cellClassName} style={cellStyle}>
                          <span className={cn("block truncate", centerAlignAllContent ? "w-full text-center" : "")}>{value}</span>
                        </div>
                      )
                    }

                    return (
                      <DropdownMenu key={`c-${row.key}-${col.key}`}>
                        <DropdownMenuTrigger asChild>
                          <button type="button" className={cellClassName} style={cellStyle}>
                            <span className={cn("block truncate", centerAlignAllContent ? "w-full text-center" : "")}>{value}</span>
                          </button>
                        </DropdownMenuTrigger>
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
