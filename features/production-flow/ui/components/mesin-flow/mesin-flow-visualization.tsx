"use client"

import { useCallback, useMemo, useState } from "react"
import { ReactFlowProvider } from "@xyflow/react"
import "@xyflow/react/dist/style.css"
import { Plus, Settings2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { MesinGraphGridSettings } from "@/features/production-flow/data/master/mesin-graph-firestore"
import {
  DEFAULT_GRID_SETTINGS,
  formatLineNumber,
  GridSettingControl,
  type MesinFlowVisualizationProps,
} from "@/features/production-flow/ui/components/mesin-flow/mesin-flow-helpers"
import { LineFlowInner } from "@/features/production-flow/ui/components/mesin-flow/mesin-flow-inner"

export function MesinFlowVisualization({
  projectId,
  groupedMesins,
  lineMap: _lineMap,
  allActiveLines,
  onEdit,
  onAddToLine,
}: MesinFlowVisualizationProps) {
  const sortedLines = useMemo(
    () => [...allActiveLines].sort((a, b) => a.lineNumber - b.lineNumber),
    [allActiveLines],
  )

  const [selectedLine, setSelectedLine] = useState<number>(
    sortedLines[0]?.lineNumber ?? 0,
  )
  const [gridSettings, setGridSettings] =
    useState<MesinGraphGridSettings>(DEFAULT_GRID_SETTINGS)

  const setVisualGridGap = useCallback(
    (next: number) =>
      setGridSettings((prev) => ({
        ...prev,
        visualGridGap: next,
      })),
    [],
  )

  const setSnapNodeGridSize = useCallback(
    (next: number) =>
      setGridSettings((prev) => ({
        ...prev,
        snapNodeGridSize: next,
      })),
    [],
  )

  const setSnapWaypointGridSize = useCallback(
    (next: number) =>
      setGridSettings((prev) => ({
        ...prev,
        snapWaypointGridSize: next,
      })),
    [],
  )

  const effectiveSelectedLine =
    sortedLines.length > 0 && sortedLines.some((line) => line.lineNumber === selectedLine)
      ? selectedLine
      : (sortedLines[0]?.lineNumber ?? 0)

  const currentMesins = groupedMesins.get(effectiveSelectedLine) ?? []

  if (sortedLines.length === 0) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <p className="text-sm text-muted-foreground">
            Belum ada LINE aktif. Tambahkan LINE di tab Master Data &gt; LINE.
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardContent className="p-3 sm:p-4">
        {/* Header: LINE selector + count + Add button */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Select
              value={String(effectiveSelectedLine)}
              onValueChange={(v) => setSelectedLine(Number(v))}
            >
              <SelectTrigger className="w-[180px] sm:w-[250px] text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {sortedLines.map((line) => {
                  const count = groupedMesins.get(line.lineNumber)?.length ?? 0
                  return (
                    <SelectItem key={line.lineNumber} value={String(line.lineNumber)}>
                      LINE {formatLineNumber(line.lineNumber)} — {line.lineName}
                      {count > 0 && ` (${count})`}
                    </SelectItem>
                  )
                })}
              </SelectContent>
            </Select>
            {currentMesins.length > 0 && (
              <span className="hidden shrink-0 text-xs text-muted-foreground/60 sm:inline">
                {currentMesins.length} mesin
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="h-7 shrink-0 gap-1 px-2 text-xs">
                  <Settings2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Grid</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-[min(92vw,360px)] p-3">
                <div className="space-y-3">
                  <div>
                    <h4 className="text-sm font-medium">Pengaturan Grid</h4>
                    <p className="text-xs text-muted-foreground">
                      Preset 2-64, atau masukkan angka manual sesuai kebutuhan.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <GridSettingControl
                      label="Grid Visual"
                      value={gridSettings.visualGridGap}
                      onValueChange={setVisualGridGap}
                    />
                    <GridSettingControl
                      label="Snap Node"
                      value={gridSettings.snapNodeGridSize}
                      onValueChange={setSnapNodeGridSize}
                    />
                    <GridSettingControl
                      label="Snap Jalur"
                      value={gridSettings.snapWaypointGridSize}
                      onValueChange={setSnapWaypointGridSize}
                    />
                  </div>
                </div>
              </PopoverContent>
            </Popover>
            <Button
              variant="outline"
              size="sm"
              className="h-7 shrink-0 gap-1 px-2 text-xs"
              onClick={() => onAddToLine(effectiveSelectedLine)}
            >
              <Plus className="h-3 w-3" />
              <span className="hidden sm:inline">Tambah</span>
            </Button>
          </div>
        </div>

        <p className="mb-2 text-[11px] text-muted-foreground">
          Double click garis untuk tambah waypoint. Pilih garis untuk menampilkan titik,
          lalu drag titik untuk geser jalur atau klik ikon x untuk hapus.
        </p>

        {/* Single canvas */}
        {currentMesins.length === 0 ? (
          <div className="flex items-center justify-center rounded-lg border border-dashed h-[280px] sm:h-[340px] lg:h-[420px]">
            <p className="text-xs text-muted-foreground">
              Belum ada mesin di LINE ini
            </p>
          </div>
        ) : (
          <ReactFlowProvider key={effectiveSelectedLine}>
            <LineFlowInner
              projectId={projectId}
              lineNumber={effectiveSelectedLine}
              mesins={currentMesins}
              onEdit={onEdit}
              gridSettings={gridSettings}
              onGridSettingsLoaded={setGridSettings}
            />
          </ReactFlowProvider>
        )}
      </CardContent>
    </Card>
  )
}
