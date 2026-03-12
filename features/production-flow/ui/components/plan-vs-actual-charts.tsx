"use client"

import { useMemo, useState } from "react"
import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts"

import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { type CellValue } from "@/features/production-flow/ui/lib/dashboard-utils"

type ColumnGroupKind = "daily" | "period"
type ProductSource = "awal" | "update" | "lhp"
type AllLinesSort = "actual-desc" | "update-desc" | "awal-desc" | "line-asc"

interface ColumnGroup {
  label: string
  kind: ColumnGroupKind
  awalCol: number
  updateCol: number
  actualCol: number
  pctAwalCol?: number
  pctUpdateCol?: number
}

interface ChartPoint {
  label: string
  awal: number
  update: number
  actual: number
  pctAwal?: number
  pctUpdate?: number
}

interface ProductOption {
  key: string
  label: string
}

interface LineAggregatePoint {
  line: string
  awal: number
  update: number
  actual: number
  pctAwal?: number
  pctUpdate?: number
}

interface PlanVsActualChartsProps {
  displayAoa: CellValue[][]
  mergedAoa: CellValue[][]
  hideAwalMeta: boolean
  hideUpdateMeta: boolean
  hideLhpMeta: boolean
  availableLines: string[]
  selectedLine: string
  onSelectedLineChange: (line: string) => void
}

const chartConfig = {
  awal: { label: "Plan Awal", color: "var(--chart-1)" },
  update: { label: "Plan Update", color: "var(--chart-3)" },
  actual: { label: "Actual", color: "var(--chart-2)" },
} satisfies ChartConfig

function toNumeric(value: CellValue): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (!trimmed || trimmed === "—") return null
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : null
}

function isSummaryLine(line: string): boolean {
  return line === "TOTAL" || line.startsWith("TOTAL LINE")
}

function extractColumnGroups(aoa: CellValue[][]): ColumnGroup[] {
  const row0 = aoa[0] ?? []
  const row2 = aoa[2] ?? []
  const maxCol = Math.min(row0.length, row2.length)
  const groups: ColumnGroup[] = []

  for (let c = 0; c < maxCol - 2; c++) {
    const c0 = String(row2[c] ?? "").trim().toLowerCase()
    const c1 = String(row2[c + 1] ?? "").trim().toLowerCase()
    const c2 = String(row2[c + 2] ?? "").trim().toLowerCase()
    if (c0 !== "awal" || c1 !== "update" || c2 !== "actual") continue

    const label = String(row0[c] ?? "").trim()
    if (!label) continue

    const c3 = String(row2[c + 3] ?? "").trim().toLowerCase()
    const c4 = String(row2[c + 4] ?? "").trim().toLowerCase()
    const isPeriod = c3 === "% awal" && c4 === "% update"

    groups.push({
      label,
      kind: isPeriod ? "period" : "daily",
      awalCol: c,
      updateCol: c + 1,
      actualCol: c + 2,
      pctAwalCol: isPeriod ? c + 3 : undefined,
      pctUpdateCol: isPeriod ? c + 4 : undefined,
    })

    c += isPeriod ? 4 : 2
  }

  return groups
}

function sortByLabel(data: ChartPoint[]): ChartPoint[] {
  return [...data].sort((a, b) => {
    const aNum = Number(a.label)
    const bNum = Number(b.label)
    if (!Number.isNaN(aNum) && !Number.isNaN(bNum)) return aNum - bNum
    return a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: "base" })
  })
}

function buildSeries(groups: ColumnGroup[], rows: CellValue[][]) {
  const periodSeries = groups
    .filter((group) => group.kind === "period")
    .map((group) => {
      let awal = 0
      let update = 0
      let actual = 0
      for (const row of rows) {
        const a = toNumeric(row[group.awalCol])
        const u = toNumeric(row[group.updateCol])
        const l = toNumeric(row[group.actualCol])
        if (a !== null) awal += a
        if (u !== null) update += u
        if (l !== null) actual += l
      }
      return {
        label: group.label,
        awal,
        update,
        actual,
        pctAwal: awal > 0 ? (actual / awal) * 100 : undefined,
        pctUpdate: update > 0 ? (actual / update) * 100 : undefined,
      } satisfies ChartPoint
    })

  const dailySeries = sortByLabel(
    groups
      .filter((group) => group.kind === "daily")
      .map((group) => {
        let awal = 0
        let update = 0
        let actual = 0
        for (const row of rows) {
          const a = toNumeric(row[group.awalCol])
          const u = toNumeric(row[group.updateCol])
          const l = toNumeric(row[group.actualCol])
          if (a !== null) awal += a
          if (u !== null) update += u
          if (l !== null) actual += l
        }
        return { label: group.label, awal, update, actual } satisfies ChartPoint
      }),
  )

  return { periodSeries, dailySeries }
}

function rowPassesCrossPairingFilter(
  row: CellValue[],
  hideAwalMeta: boolean,
  hideUpdateMeta: boolean,
  hideLhpMeta: boolean,
): boolean {
  const hasAwal = String(row[1] ?? "") !== "—"
  const hasUpdate = String(row[3] ?? "") !== "—"
  const hasLhp = String(row[5] ?? "") !== "—"

  const showAwal = !hideAwalMeta
  const showUpdate = !hideUpdateMeta
  const showLhp = !hideLhpMeta

  return (showAwal && hasAwal) || (showUpdate && hasUpdate) || (showLhp && hasLhp)
}

function getProductFields(row: CellValue[], source: ProductSource) {
  if (source === "awal") {
    return { itemNo: String(row[1] ?? "").trim(), itemName: String(row[2] ?? "").trim() }
  }
  if (source === "update") {
    return { itemNo: String(row[3] ?? "").trim(), itemName: String(row[4] ?? "").trim() }
  }
  return { itemNo: String(row[5] ?? "").trim(), itemName: String(row[6] ?? "").trim() }
}

function buildProductLabel(row: CellValue[], source: ProductSource): string {
  const { itemNo, itemName } = getProductFields(row, source)
  if (!itemNo || itemNo === "—") return "Produk tidak diketahui"
  return `${itemNo} - ${itemName || "(Tanpa nama)"}`
}

function formatSeriesValue(value: unknown): string {
  const numberValue = typeof value === "number" ? value : Number(value)
  return Number.isFinite(numberValue)
    ? numberValue.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : "0.00"
}

function extractLineName(summaryLabel: string): string {
  return summaryLabel.replace(/^TOTAL\s+LINE\s+/i, "").trim() || "(Tanpa LINE)"
}

function getPreferredPeriodLabel(periodGroups: ColumnGroup[]): string {
  const labels = periodGroups.map((group) => group.label)
  if (labels.includes("GRAND")) return "GRAND"
  const ytdLabel = labels.find((label) => label.startsWith("YTD"))
  if (ytdLabel) return ytdLabel
  const latestPeriod = labels
    .map((label) => {
      const match = label.trim().match(/^P(\d+)$/i)
      return match ? { label, number: Number(match[1]) } : null
    })
    .filter((value): value is { label: string; number: number } => value !== null)
    .sort((a, b) => b.number - a.number)[0]
  if (latestPeriod) return latestPeriod.label
  return labels[0] ?? ""
}

export function PlanVsActualCharts({
  displayAoa,
  mergedAoa,
  hideAwalMeta,
  hideUpdateMeta,
  hideLhpMeta,
  availableLines,
  selectedLine,
  onSelectedLineChange,
}: PlanVsActualChartsProps) {
  const [activeTab, setActiveTab] = useState("period")
  const [selectedProductSource, setSelectedProductSource] = useState<ProductSource>("lhp")
  const [selectedProductKey, setSelectedProductKey] = useState("")
  const [allLinesKind, setAllLinesKind] = useState<ColumnGroupKind>("period")
  const [allLinesLabel, setAllLinesLabel] = useState("")
  const [allLinesSort, setAllLinesSort] = useState<AllLinesSort>("actual-desc")

  const productSourceOptions = useMemo<{ value: ProductSource; label: string }[]>(() => {
    const options: { value: ProductSource; label: string }[] = []
    if (!hideLhpMeta) options.push({ value: "lhp", label: "LHP (Actual)" })
    if (!hideUpdateMeta) options.push({ value: "update", label: "RP Update" })
    if (!hideAwalMeta) options.push({ value: "awal", label: "RP Awal" })
    if (options.length > 0) return options
    return [
      { value: "lhp", label: "LHP (Actual)" },
      { value: "update", label: "RP Update" },
      { value: "awal", label: "RP Awal" },
    ]
  }, [hideAwalMeta, hideLhpMeta, hideUpdateMeta])

  const effectiveProductSource = useMemo<ProductSource>(() => {
    if (productSourceOptions.some((option) => option.value === selectedProductSource)) return selectedProductSource
    return productSourceOptions[0]?.value ?? "lhp"
  }, [productSourceOptions, selectedProductSource])

  const showAwalSeries = !hideAwalMeta
  const showUpdateSeries = !hideUpdateMeta
  const showActualSeries = !hideLhpMeta
  const hasVisibleSeries = showAwalSeries || showUpdateSeries || showActualSeries

  const displayGroups = useMemo(() => extractColumnGroups(displayAoa), [displayAoa])
  const mergedGroups = useMemo(() => extractColumnGroups(mergedAoa), [mergedAoa])

  const lineRowsForSummary = useMemo(() => {
    if (!selectedLine || displayAoa.length <= 3) return []
    return displayAoa.slice(3).filter((row) => {
      const line = String(row[0] ?? "").trim()
      if (!line || isSummaryLine(line)) return false
      return line === selectedLine
    })
  }, [displayAoa, selectedLine])

  const summarySeries = useMemo(() => buildSeries(displayGroups, lineRowsForSummary), [displayGroups, lineRowsForSummary])

  const sourceRowsForProduct = useMemo(() => {
    if (!selectedLine || mergedAoa.length <= 3) return []
    return mergedAoa
      .slice(3)
      .filter((row) => String(row[0] ?? "").trim() === selectedLine)
      .filter((row) => rowPassesCrossPairingFilter(row, hideAwalMeta, hideUpdateMeta, hideLhpMeta))
  }, [mergedAoa, selectedLine, hideAwalMeta, hideUpdateMeta, hideLhpMeta])

  const productOptions = useMemo<ProductOption[]>(() => {
    const map = new Map<string, ProductOption>()
    for (const row of sourceRowsForProduct) {
      const { itemNo } = getProductFields(row, effectiveProductSource)
      const key = itemNo
      if (!key || key === "—") continue
      if (!map.has(key)) map.set(key, { key, label: buildProductLabel(row, effectiveProductSource) })
    }
    return Array.from(map.values()).sort((a, b) =>
      a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: "base" }),
    )
  }, [sourceRowsForProduct, effectiveProductSource])

  const effectiveProductKey = useMemo(() => {
    if (productOptions.length === 0) return ""
    if (selectedProductKey && productOptions.some((option) => option.key === selectedProductKey)) {
      return selectedProductKey
    }
    return productOptions[0].key
  }, [productOptions, selectedProductKey])

  const rowsForSelectedProduct = useMemo(() => {
    if (!effectiveProductKey) return []
    return sourceRowsForProduct.filter((row) => {
      const { itemNo } = getProductFields(row, effectiveProductSource)
      return itemNo === effectiveProductKey
    })
  }, [sourceRowsForProduct, effectiveProductKey, effectiveProductSource])

  const productSeries = useMemo(() => buildSeries(mergedGroups, rowsForSelectedProduct), [mergedGroups, rowsForSelectedProduct])

  const subtotalRowsForAllLines = useMemo(() => {
    if (displayAoa.length <= 3) return []
    return displayAoa.slice(3).filter((row) => String(row[0] ?? "").trim().startsWith("TOTAL LINE"))
  }, [displayAoa])

  const allLinesGroupOptions = useMemo(() => {
    const map = new Map<string, ColumnGroup>()
    for (const group of displayGroups.filter((item) => item.kind === allLinesKind)) {
      if (!map.has(group.label)) map.set(group.label, group)
    }
    return Array.from(map.values())
  }, [displayGroups, allLinesKind])

  const effectiveAllLinesLabel = useMemo(() => {
    if (allLinesGroupOptions.length === 0) return ""
    const hasCurrent = allLinesGroupOptions.some((group) => group.label === allLinesLabel)
    if (hasCurrent) return allLinesLabel
    if (allLinesKind === "period") return getPreferredPeriodLabel(allLinesGroupOptions)
    return allLinesGroupOptions[0].label
  }, [allLinesGroupOptions, allLinesKind, allLinesLabel])

  const allLinesSeries = useMemo<LineAggregatePoint[]>(() => {
    if (!effectiveAllLinesLabel) return []
    const targetGroup = allLinesGroupOptions.find((group) => group.label === effectiveAllLinesLabel)
    if (!targetGroup) return []

    const data = subtotalRowsForAllLines.map((row) => {
      const lineLabel = extractLineName(String(row[0] ?? "").trim())
      const awal = toNumeric(row[targetGroup.awalCol]) ?? 0
      const update = toNumeric(row[targetGroup.updateCol]) ?? 0
      const actual = toNumeric(row[targetGroup.actualCol]) ?? 0
      return {
        line: lineLabel,
        awal,
        update,
        actual,
        pctAwal: awal > 0 ? (actual / awal) * 100 : undefined,
        pctUpdate: update > 0 ? (actual / update) * 100 : undefined,
      }
    })

    return data.sort((a, b) => {
      if (allLinesSort === "actual-desc") return b.actual - a.actual
      if (allLinesSort === "update-desc") return b.update - a.update
      if (allLinesSort === "awal-desc") return b.awal - a.awal
      return a.line.localeCompare(b.line, undefined, { numeric: true, sensitivity: "base" })
    })
  }, [allLinesGroupOptions, effectiveAllLinesLabel, allLinesSort, subtotalRowsForAllLines])

  const allLinesChartHeight = useMemo(() => {
    const minHeight = 220
    const maxHeight = 560
    const computed = allLinesSeries.length * 34 + 72
    return Math.max(minHeight, Math.min(maxHeight, computed))
  }, [allLinesSeries])

  const hasPeriodData = summarySeries.periodSeries.length > 0
  const hasDailyData = summarySeries.dailySeries.length > 0
  const hasProductPeriodData = productSeries.periodSeries.length > 0
  const hasProductDailyData = productSeries.dailySeries.length > 0

  return (
    <div className="space-y-3 rounded-lg border border-border/60 bg-muted/20 p-3 sm:p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold">Grafik Plan vs Actual</p>
          <p className="text-xs text-muted-foreground">Visual per LINE, per produk, dan rekap semua LINE.</p>
        </div>

        {activeTab === "all-lines" ? (
          <div className="text-[11px] text-muted-foreground sm:text-right">Menampilkan total semua LINE secara langsung.</div>
        ) : (
          <div className="flex w-full flex-col gap-1.5 sm:w-[240px]">
            <span className="text-[11px] font-medium text-muted-foreground">LINE</span>
            <Select value={selectedLine} onValueChange={onSelectedLineChange}>
              <SelectTrigger className="h-8 w-full text-xs">
                <SelectValue placeholder="Pilih LINE" />
              </SelectTrigger>
              <SelectContent>
                {availableLines.map((line) => (
                  <SelectItem key={line} value={line}>
                    {line}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-4 sm:w-[500px]">
          <TabsTrigger value="period" className="text-xs">Periode</TabsTrigger>
          <TabsTrigger value="daily" className="text-xs">Harian</TabsTrigger>
          <TabsTrigger value="product" className="text-xs">Produk</TabsTrigger>
          <TabsTrigger value="all-lines" className="text-xs">Semua LINE</TabsTrigger>
        </TabsList>

        <TabsContent value="period" className="mt-3">
          {hasPeriodData && hasVisibleSeries ? (
            <ChartContainer config={chartConfig} className="h-[180px] w-full sm:h-[220px] lg:h-[250px]">
              <BarChart data={summarySeries.periodSeries} margin={{ top: 8, right: 12, left: 12, bottom: 0 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={16} />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  width={72}
                  tickFormatter={(value: number) =>
                    value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                  }
                />
                <ChartTooltip
                  cursor={false}
                  content={<ChartTooltipContent formatter={(value) => <span className="font-mono font-medium tabular-nums">{formatSeriesValue(value)}</span>} />}
                />
                <ChartLegend content={<ChartLegendContent />} />
                {showAwalSeries ? <Bar dataKey="awal" fill="var(--color-awal)" radius={[4, 4, 0, 0]} /> : null}
                {showUpdateSeries ? <Bar dataKey="update" fill="var(--color-update)" radius={[4, 4, 0, 0]} /> : null}
                {showActualSeries ? <Bar dataKey="actual" fill="var(--color-actual)" radius={[4, 4, 0, 0]} /> : null}
              </BarChart>
            </ChartContainer>
          ) : (
            <div className="flex h-[160px] items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground sm:h-[200px]">
              {hasVisibleSeries ? "Belum ada data periode untuk LINE ini." : "Semua seri grafik disembunyikan oleh toggle."}
            </div>
          )}
        </TabsContent>

        <TabsContent value="daily" className="mt-3">
          {hasDailyData && hasVisibleSeries ? (
            <ChartContainer config={chartConfig} className="h-[180px] w-full sm:h-[220px] lg:h-[250px]">
              <LineChart data={summarySeries.dailySeries} margin={{ top: 8, right: 12, left: 12, bottom: 0 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={16} interval="preserveStartEnd" />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  width={72}
                  tickFormatter={(value: number) =>
                    value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                  }
                />
                <ChartTooltip
                  cursor={false}
                  content={<ChartTooltipContent formatter={(value) => <span className="font-mono font-medium tabular-nums">{formatSeriesValue(value)}</span>} />}
                />
                <ChartLegend content={<ChartLegendContent />} />
                {showAwalSeries ? <Line dataKey="awal" type="monotone" stroke="var(--color-awal)" strokeWidth={2} dot={false} activeDot={{ r: 4 }} /> : null}
                {showUpdateSeries ? <Line dataKey="update" type="monotone" stroke="var(--color-update)" strokeWidth={2} dot={false} activeDot={{ r: 4 }} /> : null}
                {showActualSeries ? <Line dataKey="actual" type="monotone" stroke="var(--color-actual)" strokeWidth={2} dot={false} activeDot={{ r: 4 }} /> : null}
              </LineChart>
            </ChartContainer>
          ) : (
            <div className="flex h-[160px] items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground sm:h-[200px]">
              {hasVisibleSeries ? "Belum ada data harian untuk LINE ini." : "Semua seri grafik disembunyikan oleh toggle."}
            </div>
          )}
        </TabsContent>

        <TabsContent value="product" className="mt-3 space-y-3">
          <div className="grid gap-2 sm:grid-cols-2 sm:items-end">
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-medium text-muted-foreground">Sumber Produk</span>
              <Select value={effectiveProductSource} onValueChange={(value) => setSelectedProductSource(value as ProductSource)}>
                <SelectTrigger className="h-8 w-full text-xs">
                  <SelectValue placeholder="Pilih sumber" />
                </SelectTrigger>
                <SelectContent>
                  {productSourceOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-medium text-muted-foreground">Produk</span>
              <Select value={effectiveProductKey} onValueChange={setSelectedProductKey}>
                <SelectTrigger className="h-8 w-full text-xs">
                  <SelectValue placeholder="Pilih produk" />
                </SelectTrigger>
                <SelectContent>
                  {productOptions.map((option) => (
                    <SelectItem key={option.key} value={option.key}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <Tabs defaultValue="period" className="w-full">
            <TabsList className="grid w-full grid-cols-2 sm:w-[240px]">
              <TabsTrigger value="period" className="text-xs">Periode</TabsTrigger>
              <TabsTrigger value="daily" className="text-xs">Harian</TabsTrigger>
            </TabsList>

            <TabsContent value="period" className="mt-3">
              {hasProductPeriodData && hasVisibleSeries ? (
                <ChartContainer config={chartConfig} className="h-[180px] w-full sm:h-[220px] lg:h-[250px]">
                  <BarChart data={productSeries.periodSeries} margin={{ top: 8, right: 12, left: 12, bottom: 0 }}>
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={16} />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      tickMargin={8}
                      width={72}
                      tickFormatter={(value: number) =>
                        value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                      }
                    />
                    <ChartTooltip
                      cursor={false}
                      content={<ChartTooltipContent formatter={(value) => <span className="font-mono font-medium tabular-nums">{formatSeriesValue(value)}</span>} />}
                    />
                    <ChartLegend content={<ChartLegendContent />} />
                    {showAwalSeries ? <Bar dataKey="awal" fill="var(--color-awal)" radius={[4, 4, 0, 0]} /> : null}
                    {showUpdateSeries ? <Bar dataKey="update" fill="var(--color-update)" radius={[4, 4, 0, 0]} /> : null}
                    {showActualSeries ? <Bar dataKey="actual" fill="var(--color-actual)" radius={[4, 4, 0, 0]} /> : null}
                  </BarChart>
                </ChartContainer>
              ) : (
                <div className="flex h-[160px] items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground sm:h-[200px]">
                  {hasVisibleSeries ? "Belum ada data periode untuk produk ini." : "Semua seri grafik disembunyikan oleh toggle."}
                </div>
              )}
            </TabsContent>

            <TabsContent value="daily" className="mt-3">
              {hasProductDailyData && hasVisibleSeries ? (
                <ChartContainer config={chartConfig} className="h-[180px] w-full sm:h-[220px] lg:h-[250px]">
                  <LineChart data={productSeries.dailySeries} margin={{ top: 8, right: 12, left: 12, bottom: 0 }}>
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={16} interval="preserveStartEnd" />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      tickMargin={8}
                      width={72}
                      tickFormatter={(value: number) =>
                        value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                      }
                    />
                    <ChartTooltip
                      cursor={false}
                      content={<ChartTooltipContent formatter={(value) => <span className="font-mono font-medium tabular-nums">{formatSeriesValue(value)}</span>} />}
                    />
                    <ChartLegend content={<ChartLegendContent />} />
                    {showAwalSeries ? <Line dataKey="awal" type="monotone" stroke="var(--color-awal)" strokeWidth={2} dot={false} activeDot={{ r: 4 }} /> : null}
                    {showUpdateSeries ? <Line dataKey="update" type="monotone" stroke="var(--color-update)" strokeWidth={2} dot={false} activeDot={{ r: 4 }} /> : null}
                    {showActualSeries ? <Line dataKey="actual" type="monotone" stroke="var(--color-actual)" strokeWidth={2} dot={false} activeDot={{ r: 4 }} /> : null}
                  </LineChart>
                </ChartContainer>
              ) : (
                <div className="flex h-[160px] items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground sm:h-[200px]">
                  {hasVisibleSeries ? "Belum ada data harian untuk produk ini." : "Semua seri grafik disembunyikan oleh toggle."}
                </div>
              )}
            </TabsContent>
          </Tabs>
        </TabsContent>

        <TabsContent value="all-lines" className="mt-3 space-y-3">
          <div className="grid gap-2 sm:grid-cols-3 sm:items-end">
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-medium text-muted-foreground">Jenis</span>
              <Select value={allLinesKind} onValueChange={(value) => setAllLinesKind(value as ColumnGroupKind)}>
                <SelectTrigger className="h-8 w-full text-xs">
                  <SelectValue placeholder="Pilih jenis" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="period">Periode</SelectItem>
                  <SelectItem value="daily">Harian</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-medium text-muted-foreground">Kolom</span>
              <Select value={effectiveAllLinesLabel} onValueChange={setAllLinesLabel}>
                <SelectTrigger className="h-8 w-full text-xs">
                  <SelectValue placeholder="Pilih kolom" />
                </SelectTrigger>
                <SelectContent>
                  {allLinesGroupOptions.map((group) => (
                    <SelectItem key={`${group.kind}-${group.label}`} value={group.label}>
                      {group.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-medium text-muted-foreground">Urutkan</span>
              <Select value={allLinesSort} onValueChange={(value) => setAllLinesSort(value as AllLinesSort)}>
                <SelectTrigger className="h-8 w-full text-xs">
                  <SelectValue placeholder="Pilih urutan" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="actual-desc">Actual terbesar</SelectItem>
                  <SelectItem value="update-desc">Update terbesar</SelectItem>
                  <SelectItem value="awal-desc">Awal terbesar</SelectItem>
                  <SelectItem value="line-asc">Nama LINE</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {allLinesSeries.length > 0 && hasVisibleSeries ? (
            <div className="max-h-[440px] overflow-auto rounded-md border border-border/50 p-2 sm:max-h-[520px]">
              <ChartContainer config={chartConfig} className="w-full" style={{ height: allLinesChartHeight }}>
                <BarChart data={allLinesSeries} layout="vertical" margin={{ top: 8, right: 12, left: 12, bottom: 0 }}>
                  <CartesianGrid horizontal={false} />
                  <XAxis
                    type="number"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                    tickFormatter={(value: number) =>
                      value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                    }
                  />
                  <YAxis type="category" dataKey="line" tickLine={false} axisLine={false} width={120} tickMargin={8} />
                  <ChartTooltip
                    cursor={false}
                    content={<ChartTooltipContent formatter={(value) => <span className="font-mono font-medium tabular-nums">{formatSeriesValue(value)}</span>} />}
                  />
                  <ChartLegend content={<ChartLegendContent />} />
                  {showAwalSeries ? <Bar dataKey="awal" fill="var(--color-awal)" radius={[0, 4, 4, 0]} /> : null}
                  {showUpdateSeries ? <Bar dataKey="update" fill="var(--color-update)" radius={[0, 4, 4, 0]} /> : null}
                  {showActualSeries ? <Bar dataKey="actual" fill="var(--color-actual)" radius={[0, 4, 4, 0]} /> : null}
                </BarChart>
              </ChartContainer>
            </div>
          ) : (
            <div className="flex h-[160px] items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground sm:h-[200px]">
              {hasVisibleSeries ? "Belum ada data total per LINE untuk pilihan ini." : "Semua seri grafik disembunyikan oleh toggle."}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
