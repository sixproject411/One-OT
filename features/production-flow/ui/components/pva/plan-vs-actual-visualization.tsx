"use client"

import { useMemo, useState } from "react"
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"
import { BarChart3, ChevronDown } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  type ChartConfig,
} from "@/components/ui/chart"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { type CellValue } from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import {
  extractColumnGroups,
  extractLineName,
  getPreferredPeriodLabel,
  isSummaryLine,
  toNumeric,
} from "@/features/production-flow/ui/lib/pva/plan-vs-actual-analytics"
import { cn } from "@/lib/utils"

type PlanComparisonMode = "awal" | "update" | "both"

interface VisualizationPoint {
  label: string
  fullLabel: string
  line: string
  awal: number
  update: number
  actual: number
  gapAwal: number
  gapUpdate: number
  achievementAwal: number | null
  achievementUpdate: number | null
}

interface PlanVsActualVisualizationProps {
  title: string
  description: string
  displayAoa: CellValue[][]
  metaCount: number
}

const ALL_LINES_VALUE = "__all__"

const chartConfig = {
  awal: { label: "Plan Awal", color: "var(--chart-1)" },
  update: { label: "Plan Update", color: "var(--chart-3)" },
  actual: { label: "Actual", color: "var(--chart-2)" },
} satisfies ChartConfig

function formatNumber(value: number): string {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function formatPercentage(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—"
  return `${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`
}

function truncateLabel(value: string, maxLength = 28): string {
  return value.length > maxLength ? `${value.slice(0, maxLength - 1)}...` : value
}

function buildRowLabel(row: CellValue[], metaCount: number, fallback: string): string {
  const parts = row
    .slice(1, metaCount)
    .map((cell) => String(cell ?? "").trim())
    .filter((value) => value && value !== "—")

  if (parts.length === 0) return fallback
  if (parts.length === 1) return parts[0]
  return `${parts[0]} - ${parts[1]}`
}

function buildTooltipContent(
  active: boolean | undefined,
  payload: Array<{ payload?: VisualizationPoint }> | undefined,
  comparisonMode: PlanComparisonMode,
) {
  if (!active || !payload?.length) return null

  const point = payload[0]?.payload
  if (!point) return null

  return (
    <div className="grid min-w-[14rem] gap-2 rounded-lg border border-border/50 bg-background px-3 py-2 text-xs shadow-xl">
      <div>
        <div className="font-medium">{point.fullLabel}</div>
        <div className="text-muted-foreground">{point.line}</div>
      </div>

      <div className="grid gap-1.5">
        {(comparisonMode === "awal" || comparisonMode === "both") ? (
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">Plan Awal</span>
            <span className="font-mono font-medium tabular-nums">{formatNumber(point.awal)}</span>
          </div>
        ) : null}
        {(comparisonMode === "update" || comparisonMode === "both") ? (
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">Plan Update</span>
            <span className="font-mono font-medium tabular-nums">{formatNumber(point.update)}</span>
          </div>
        ) : null}
        <div className="flex items-center justify-between gap-3">
          <span className="text-muted-foreground">Actual</span>
          <span className="font-mono font-medium tabular-nums">{formatNumber(point.actual)}</span>
        </div>
      </div>

      <div className="grid gap-1 border-t border-border/50 pt-2">
        {(comparisonMode === "awal" || comparisonMode === "both") ? (
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">Gap vs Awal</span>
            <span className="font-mono font-medium tabular-nums">{formatNumber(point.gapAwal)}</span>
          </div>
        ) : null}
        {(comparisonMode === "update" || comparisonMode === "both") ? (
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">Gap vs Update</span>
            <span className="font-mono font-medium tabular-nums">{formatNumber(point.gapUpdate)}</span>
          </div>
        ) : null}
        {(comparisonMode === "awal" || comparisonMode === "both") ? (
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">Achievement Awal</span>
            <span className="font-mono font-medium tabular-nums">{formatPercentage(point.achievementAwal)}</span>
          </div>
        ) : null}
        {(comparisonMode === "update" || comparisonMode === "both") ? (
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">Achievement Update</span>
            <span className="font-mono font-medium tabular-nums">{formatPercentage(point.achievementUpdate)}</span>
          </div>
        ) : null}
      </div>
    </div>
  )
}

export function PlanVsActualVisualization({
  title,
  description,
  displayAoa,
  metaCount,
}: PlanVsActualVisualizationProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [comparisonMode, setComparisonMode] = useState<PlanComparisonMode>("update")
  const [selectedLine, setSelectedLine] = useState(ALL_LINES_VALUE)
  const [selectedGroupLabel, setSelectedGroupLabel] = useState("")

  const groups = useMemo(() => extractColumnGroups(displayAoa), [displayAoa])

  const detailRows = useMemo(
    () =>
      displayAoa.slice(3).filter((row) => {
        const line = String(row[0] ?? "").trim()
        return Boolean(line) && !isSummaryLine(line)
      }),
    [displayAoa],
  )

  const subtotalRows = useMemo(
    () =>
      displayAoa.slice(3).filter((row) => {
        const line = String(row[0] ?? "").trim()
        return line.startsWith("TOTAL LINE")
      }),
    [displayAoa],
  )

  const lineOptions = useMemo(() => {
    const values = Array.from(
      new Set(detailRows.map((row) => String(row[0] ?? "").trim()).filter(Boolean)),
    ).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }))

    return subtotalRows.length > 0 ? [ALL_LINES_VALUE, ...values] : values
  }, [detailRows, subtotalRows.length])

  const preferredGroupLabel = useMemo(() => {
    const periodGroups = groups.filter((group) => group.kind === "period")
    return periodGroups.length > 0 ? getPreferredPeriodLabel(periodGroups) : (groups[0]?.label ?? "")
  }, [groups])

  const effectiveSelectedLine = useMemo(() => {
    if (lineOptions.length === 0) return ""
    return lineOptions.includes(selectedLine) ? selectedLine : lineOptions[0]
  }, [lineOptions, selectedLine])

  const effectiveSelectedGroupLabel = useMemo(() => {
    const labels = groups.map((group) => group.label)
    if (labels.length === 0) return ""
    return labels.includes(selectedGroupLabel) ? selectedGroupLabel : preferredGroupLabel
  }, [groups, preferredGroupLabel, selectedGroupLabel])

  const selectedGroup = useMemo(
    () => groups.find((group) => group.label === effectiveSelectedGroupLabel) ?? null,
    [effectiveSelectedGroupLabel, groups],
  )

  const chartData = useMemo<VisualizationPoint[]>(() => {
    if (!selectedGroup) return []

    const sourceRows =
      effectiveSelectedLine === ALL_LINES_VALUE
        ? subtotalRows
        : detailRows.filter((row) => String(row[0] ?? "").trim() === effectiveSelectedLine)

    const data = sourceRows.map((row, index) => {
      const lineLabel = String(row[0] ?? "").trim()
      const effectiveLine = effectiveSelectedLine === ALL_LINES_VALUE ? extractLineName(lineLabel) : lineLabel
      const fallbackLabel = effectiveSelectedLine === ALL_LINES_VALUE ? effectiveLine : `${effectiveLine} #${index + 1}`
      const fullLabel = buildRowLabel(row, metaCount, fallbackLabel)
      const awal = toNumeric(row[selectedGroup.awalCol]) ?? 0
      const update = toNumeric(row[selectedGroup.updateCol]) ?? 0
      const actual = toNumeric(row[selectedGroup.actualCol]) ?? 0

      return {
        label: truncateLabel(fullLabel),
        fullLabel,
        line: effectiveLine,
        awal,
        update,
        actual,
        gapAwal: actual - awal,
        gapUpdate: actual - update,
        achievementAwal: awal > 0 ? (actual / awal) * 100 : null,
        achievementUpdate: update > 0 ? (actual / update) * 100 : null,
      }
    })

    return data.sort((a, b) => {
      if (comparisonMode === "awal") return b.actual - a.actual || a.fullLabel.localeCompare(b.fullLabel)
      if (comparisonMode === "update") return b.actual - a.actual || a.fullLabel.localeCompare(b.fullLabel)
      return b.actual - a.actual || a.fullLabel.localeCompare(b.fullLabel)
    })
  }, [comparisonMode, detailRows, effectiveSelectedLine, metaCount, selectedGroup, subtotalRows])

  const chartHeight = useMemo(() => {
    const minHeight = 280
    const maxHeight = 920
    const computed = chartData.length * 42 + 40
    return Math.max(minHeight, Math.min(maxHeight, computed))
  }, [chartData.length])

  const summary = useMemo(() => {
    return chartData.reduce(
      (acc, item) => {
        acc.awal += item.awal
        acc.update += item.update
        acc.actual += item.actual
        return acc
      },
      { awal: 0, update: 0, actual: 0 },
    )
  }, [chartData])

  return (
    <div className="space-y-3 rounded-lg border border-border/60 bg-muted/10 p-3 sm:space-y-4 sm:p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <p className="text-sm font-semibold">{title}</p>
          <p className="text-[11px] text-muted-foreground sm:text-xs">{description}</p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setIsOpen((current) => !current)}
          className="h-8 gap-1.5 self-start text-xs"
        >
          <BarChart3 className="h-3.5 w-3.5" />
          {isOpen ? "Sembunyikan" : "Visualisasi"}
          <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", isOpen ? "rotate-180" : "rotate-0")} />
        </Button>
      </div>

      {isOpen ? (
        groups.length > 0 ? (
          <div className="space-y-4">
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <div className="space-y-2 rounded-md border border-border/50 bg-background/70 p-3">
                <Label className="text-xs font-medium">Perbandingan Plan</Label>
                <RadioGroup
                  value={comparisonMode}
                  onValueChange={(value) => setComparisonMode(value as PlanComparisonMode)}
                  className="grid gap-2 sm:grid-cols-3"
                >
                  <Label className="flex cursor-pointer items-center gap-2 rounded-md border border-border/50 px-3 py-2 text-xs">
                    <RadioGroupItem value="awal" />
                    <span>Awal vs Actual</span>
                  </Label>
                  <Label className="flex cursor-pointer items-center gap-2 rounded-md border border-border/50 px-3 py-2 text-xs">
                    <RadioGroupItem value="update" />
                    <span>Update vs Actual</span>
                  </Label>
                  <Label className="flex cursor-pointer items-center gap-2 rounded-md border border-border/50 px-3 py-2 text-xs">
                    <RadioGroupItem value="both" />
                    <span>Awal, Update, Actual</span>
                  </Label>
                </RadioGroup>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2 rounded-md border border-border/50 bg-background/70 p-3">
                  <Label className="text-xs font-medium">Cakupan</Label>
                  <Select value={effectiveSelectedLine} onValueChange={setSelectedLine}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Pilih cakupan" />
                    </SelectTrigger>
                    <SelectContent>
                      {lineOptions.map((line) => (
                        <SelectItem key={line} value={line}>
                          {line === ALL_LINES_VALUE ? "Semua LINE" : line}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2 rounded-md border border-border/50 bg-background/70 p-3">
                  <Label className="text-xs font-medium">Basis Kolom</Label>
                  <Select value={effectiveSelectedGroupLabel} onValueChange={setSelectedGroupLabel}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder="Pilih kolom" />
                    </SelectTrigger>
                    <SelectContent>
                      {groups.map((group) => (
                        <SelectItem key={`${group.kind}-${group.label}`} value={group.label}>
                          {group.kind === "period" ? `Periode: ${group.label}` : `Harian: ${group.label}`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              <div className="rounded-md border border-border/50 bg-background/70 p-3">
                <div className="text-[11px] text-muted-foreground">Total Plan Awal</div>
                <div className="font-mono text-sm font-semibold tabular-nums">{formatNumber(summary.awal)}</div>
              </div>
              <div className="rounded-md border border-border/50 bg-background/70 p-3">
                <div className="text-[11px] text-muted-foreground">Total Plan Update</div>
                <div className="font-mono text-sm font-semibold tabular-nums">{formatNumber(summary.update)}</div>
              </div>
              <div className="rounded-md border border-border/50 bg-background/70 p-3">
                <div className="text-[11px] text-muted-foreground">Total Actual</div>
                <div className="font-mono text-sm font-semibold tabular-nums">{formatNumber(summary.actual)}</div>
              </div>
            </div>

            {chartData.length > 0 ? (
              <div className="max-h-[620px] overflow-auto rounded-md border border-border/50 p-2">
                <ChartContainer config={chartConfig} className="w-full" style={{ height: chartHeight }}>
                  <BarChart data={chartData} layout="vertical" margin={{ top: 8, right: 20, left: 20, bottom: 8 }} barCategoryGap={10}>
                    <CartesianGrid horizontal={false} />
                    <XAxis
                      type="number"
                      tickLine={false}
                      axisLine={false}
                      tickMargin={8}
                      tickFormatter={(value: number) => formatNumber(value)}
                    />
                    <YAxis
                      type="category"
                      dataKey="label"
                      tickLine={false}
                      axisLine={false}
                      width={200}
                      tickMargin={8}
                    />
                    <ChartTooltip
                      cursor={false}
                      content={({ active, payload }) => buildTooltipContent(active, payload as Array<{ payload?: VisualizationPoint }> | undefined, comparisonMode)}
                    />
                    <ChartLegend content={<ChartLegendContent />} />
                    {(comparisonMode === "awal" || comparisonMode === "both") ? (
                      <Bar dataKey="awal" fill="var(--color-awal)" radius={[0, 4, 4, 0]} />
                    ) : null}
                    {(comparisonMode === "update" || comparisonMode === "both") ? (
                      <Bar dataKey="update" fill="var(--color-update)" radius={[0, 4, 4, 0]} />
                    ) : null}
                    <Bar dataKey="actual" fill="var(--color-actual)" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ChartContainer>
              </div>
            ) : (
              <div className="flex h-[180px] items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground sm:h-[220px]">
                Belum ada data untuk divisualisasikan pada pilihan ini.
              </div>
            )}
          </div>
        ) : (
          <div className="flex h-[160px] items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground sm:h-[180px]">
            Tidak ada kolom numerik yang bisa divisualisasikan.
          </div>
        )
      ) : null}
    </div>
  )
}
