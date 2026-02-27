"use client"

import { useEffect, useMemo, useState } from "react"
import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts"

import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { type CellValue } from "@/features/production-flow/ui/lib/dashboard-utils"

type ColumnGroupKind = "daily" | "period"

interface ColumnGroup {
  label: string
  planCol: number
  actualCol: number
  kind: ColumnGroupKind
}

interface ChartPoint {
  label: string
  plan: number
  actual: number
  pct?: number
}

interface ProductOption {
  key: string
  label: string
}

type ProductSource = "rp" | "lhp"

interface PlanVsActualChartsProps {
  displayAoa: CellValue[][]
  mergedAoa: CellValue[][]
  hideRpMeta: boolean
  hideLhpMeta: boolean
  availableLines: string[]
  selectedLine: string
  onSelectedLineChange: (line: string) => void
}

const chartConfig = {
  plan: {
    label: "Plan",
    color: "var(--chart-1)",
  },
  actual: {
    label: "Actual",
    color: "var(--chart-2)",
  },
} satisfies ChartConfig

function toNumeric(value: CellValue): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (!trimmed || trimmed === "—") return null
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : null
}

function isSummaryLine(line: string) {
  return line === "TOTAL" || line.startsWith("TOTAL LINE")
}

function extractColumnGroups(aoa: CellValue[][]): ColumnGroup[] {
  const row0 = aoa[0] ?? []
  const row2 = aoa[2] ?? []
  const maxCol = Math.min(row0.length, row2.length)
  const groups: ColumnGroup[] = []

  for (let c = 0; c < maxCol - 1; c++) {
    const current = String(row2[c] ?? "").trim().toLowerCase()
    const next = String(row2[c + 1] ?? "").trim().toLowerCase()
    if (current !== "plan" || next !== "actual") continue

    const label = String(row0[c] ?? "").trim()
    if (!label) continue

    const third = String(row2[c + 2] ?? "").trim()
    const kind: ColumnGroupKind = third === "%" ? "period" : "daily"

    groups.push({ label, planCol: c, actualCol: c + 1, kind })
    c += kind === "period" ? 2 : 1
  }

  return groups
}

function sortByLabel(data: ChartPoint[]) {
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
      let plan = 0
      let actual = 0
      for (const row of rows) {
        const p = toNumeric(row[group.planCol])
        const a = toNumeric(row[group.actualCol])
        if (p !== null) plan += p
        if (a !== null) actual += a
      }
      return {
        label: group.label,
        plan,
        actual,
        pct: plan > 0 ? (actual / plan) * 100 : undefined,
      } satisfies ChartPoint
    })

  const dailySeries = sortByLabel(
    groups
      .filter((group) => group.kind === "daily")
      .map((group) => {
        let plan = 0
        let actual = 0
        for (const row of rows) {
          const p = toNumeric(row[group.planCol])
          const a = toNumeric(row[group.actualCol])
          if (p !== null) plan += p
          if (a !== null) actual += a
        }
        return { label: group.label, plan, actual } satisfies ChartPoint
      })
  )

  return { periodSeries, dailySeries }
}

function rowPassesMetaFilter(row: CellValue[], hideRpMeta: boolean, hideLhpMeta: boolean) {
  if (hideRpMeta && String(row[3] ?? "") === "—") return false
  if (hideLhpMeta && String(row[1] ?? "") === "—") return false
  return true
}

function getProductFields(row: CellValue[], source: ProductSource) {
  if (source === "rp") {
    return {
      itemNo: String(row[1] ?? "").trim(),
      itemName: String(row[2] ?? "").trim(),
    }
  }

  return {
    itemNo: String(row[3] ?? "").trim(),
    itemName: String(row[4] ?? "").trim(),
  }
}

function buildProductLabel(row: CellValue[], source: ProductSource) {
  const { itemNo, itemName } = getProductFields(row, source)
  if (!itemNo || itemNo === "—") return "Produk tidak diketahui"
  return `${itemNo} - ${itemName || "(Tanpa nama)"}`
}

function formatSeriesValue(value: unknown) {
  const numberValue = typeof value === "number" ? value : Number(value)
  return Number.isFinite(numberValue) ? numberValue.toLocaleString("id-ID") : "0"
}

export function PlanVsActualCharts({
  displayAoa,
  mergedAoa,
  hideRpMeta,
  hideLhpMeta,
  availableLines,
  selectedLine,
  onSelectedLineChange,
}: PlanVsActualChartsProps) {
  const [selectedProductSource, setSelectedProductSource] = useState<ProductSource>("lhp")
  const [selectedProductKey, setSelectedProductKey] = useState("")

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

  const summarySeries = useMemo(
    () => buildSeries(displayGroups, lineRowsForSummary),
    [displayGroups, lineRowsForSummary]
  )

  const sourceRowsForProduct = useMemo(() => {
    if (!selectedLine || mergedAoa.length <= 3) return []
    return mergedAoa
      .slice(3)
      .filter((row) => String(row[0] ?? "").trim() === selectedLine)
      .filter((row) => rowPassesMetaFilter(row, hideRpMeta, hideLhpMeta))
  }, [mergedAoa, selectedLine, hideRpMeta, hideLhpMeta])

  const productOptions = useMemo<ProductOption[]>(() => {
    const map = new Map<string, ProductOption>()
    for (const row of sourceRowsForProduct) {
      const { itemNo } = getProductFields(row, selectedProductSource)
      const key = itemNo
      if (!key || key === "—") continue
      if (!key || map.has(key)) continue
      map.set(key, { key, label: buildProductLabel(row, selectedProductSource) })
    }
    return Array.from(map.values()).sort((a, b) =>
      a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: "base" })
    )
  }, [sourceRowsForProduct, selectedProductSource])

  useEffect(() => {
    if (hideRpMeta && !hideLhpMeta) {
      setSelectedProductSource("lhp")
      return
    }

    if (hideLhpMeta && !hideRpMeta) {
      setSelectedProductSource("rp")
    }
  }, [hideRpMeta, hideLhpMeta])

  useEffect(() => {
    if (productOptions.length === 0) {
      if (selectedProductKey !== "") setSelectedProductKey("")
      return
    }

    if (!selectedProductKey || !productOptions.some((option) => option.key === selectedProductKey)) {
      setSelectedProductKey(productOptions[0].key)
    }
  }, [productOptions, selectedProductKey])

  const rowsForSelectedProduct = useMemo(() => {
    if (!selectedProductKey) return []
    return sourceRowsForProduct.filter((row) => {
      const { itemNo } = getProductFields(row, selectedProductSource)
      return itemNo === selectedProductKey
    })
  }, [sourceRowsForProduct, selectedProductKey, selectedProductSource])

  const productSeries = useMemo(
    () => buildSeries(mergedGroups, rowsForSelectedProduct),
    [mergedGroups, rowsForSelectedProduct]
  )

  const hasPeriodData = summarySeries.periodSeries.length > 0
  const hasDailyData = summarySeries.dailySeries.length > 0
  const hasProductPeriodData = productSeries.periodSeries.length > 0
  const hasProductDailyData = productSeries.dailySeries.length > 0

  return (
    <div className="space-y-3 rounded-lg border border-border/60 bg-muted/20 p-3 sm:p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold">Grafik Plan vs Actual</p>
          <p className="text-xs text-muted-foreground">Visual per LINE, plus mode per produk.</p>
        </div>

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
      </div>

      <Tabs defaultValue="period" className="w-full">
        <TabsList className="grid w-full grid-cols-3 sm:w-[360px]">
          <TabsTrigger value="period" className="text-xs">Periode</TabsTrigger>
          <TabsTrigger value="daily" className="text-xs">Harian</TabsTrigger>
          <TabsTrigger value="product" className="text-xs">Produk</TabsTrigger>
        </TabsList>

        <TabsContent value="period" className="mt-3">
          {hasPeriodData ? (
            <ChartContainer config={chartConfig} className="h-[180px] w-full sm:h-[220px] lg:h-[250px]">
              <BarChart data={summarySeries.periodSeries} margin={{ top: 8, right: 12, left: 8, bottom: 0 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={16} />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  width={44}
                  tickFormatter={(value: number) => value.toLocaleString("id-ID")}
                />
                <ChartTooltip
                  cursor={false}
                  content={
                    <ChartTooltipContent
                      formatter={(value, name, item) => {
                        const point = item.payload as ChartPoint
                        const metric = name === "plan" ? "Plan" : "Actual"
                        return (
                          <div className="flex w-full min-w-[150px] items-center justify-between gap-3">
                            <span className="text-muted-foreground">{metric}</span>
                            <span className="font-mono font-medium tabular-nums">{formatSeriesValue(value)}</span>
                            {name === "actual" && point.pct !== undefined ? (
                              <span className="text-[11px] text-muted-foreground">{point.pct.toFixed(1)}%</span>
                            ) : null}
                          </div>
                        )
                      }}
                    />
                  }
                />
                <ChartLegend content={<ChartLegendContent />} />
                <Bar dataKey="plan" fill="var(--color-plan)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="actual" fill="var(--color-actual)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ChartContainer>
          ) : (
            <div className="flex h-[160px] items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground sm:h-[200px]">
              Belum ada data periode untuk LINE ini.
            </div>
          )}
        </TabsContent>

        <TabsContent value="daily" className="mt-3">
          {hasDailyData ? (
            <ChartContainer config={chartConfig} className="h-[180px] w-full sm:h-[220px] lg:h-[250px]">
              <LineChart data={summarySeries.dailySeries} margin={{ top: 8, right: 12, left: 8, bottom: 0 }}>
                <CartesianGrid vertical={false} />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  minTickGap={16}
                  interval="preserveStartEnd"
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  width={44}
                  tickFormatter={(value: number) => value.toLocaleString("id-ID")}
                />
                <ChartTooltip
                  cursor={false}
                  content={
                    <ChartTooltipContent
                      formatter={(value, name) => {
                        const metric = name === "plan" ? "Plan" : "Actual"
                        return (
                          <div className="flex w-full min-w-[150px] items-center justify-between gap-3">
                            <span className="text-muted-foreground">{metric}</span>
                            <span className="font-mono font-medium tabular-nums">{formatSeriesValue(value)}</span>
                          </div>
                        )
                      }}
                    />
                  }
                />
                <ChartLegend content={<ChartLegendContent />} />
                <Line dataKey="plan" type="monotone" stroke="var(--color-plan)" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                <Line dataKey="actual" type="monotone" stroke="var(--color-actual)" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
              </LineChart>
            </ChartContainer>
          ) : (
            <div className="flex h-[160px] items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground sm:h-[200px]">
              Belum ada data harian untuk LINE ini.
            </div>
          )}
        </TabsContent>

        <TabsContent value="product" className="mt-3 space-y-3">
          <div className="grid gap-2 sm:grid-cols-2 sm:items-end">
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-medium text-muted-foreground">Sumber Produk</span>
              <Select value={selectedProductSource} onValueChange={(value) => setSelectedProductSource(value as ProductSource)}>
                <SelectTrigger className="h-8 w-full text-xs">
                  <SelectValue placeholder="Pilih sumber" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="lhp">LHP (Actual)</SelectItem>
                  <SelectItem value="rp">RP (Plan)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-medium text-muted-foreground">Produk</span>
              <Select value={selectedProductKey} onValueChange={setSelectedProductKey}>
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
              {hasProductPeriodData ? (
                <ChartContainer config={chartConfig} className="h-[180px] w-full sm:h-[220px] lg:h-[250px]">
                  <BarChart data={productSeries.periodSeries} margin={{ top: 8, right: 12, left: 8, bottom: 0 }}>
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={16} />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      tickMargin={8}
                      width={44}
                      tickFormatter={(value: number) => value.toLocaleString("id-ID")}
                    />
                    <ChartTooltip
                      cursor={false}
                      content={
                        <ChartTooltipContent
                          formatter={(value, name, item) => {
                            const point = item.payload as ChartPoint
                            const metric = name === "plan" ? "Plan" : "Actual"
                            return (
                              <div className="flex w-full min-w-[150px] items-center justify-between gap-3">
                                <span className="text-muted-foreground">{metric}</span>
                                <span className="font-mono font-medium tabular-nums">{formatSeriesValue(value)}</span>
                                {name === "actual" && point.pct !== undefined ? (
                                  <span className="text-[11px] text-muted-foreground">{point.pct.toFixed(1)}%</span>
                                ) : null}
                              </div>
                            )
                          }}
                        />
                      }
                    />
                    <ChartLegend content={<ChartLegendContent />} />
                    <Bar dataKey="plan" fill="var(--color-plan)" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="actual" fill="var(--color-actual)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ChartContainer>
              ) : (
                <div className="flex h-[160px] items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground sm:h-[200px]">
                  Belum ada data periode untuk produk ini.
                </div>
              )}
            </TabsContent>

            <TabsContent value="daily" className="mt-3">
              {hasProductDailyData ? (
                <ChartContainer config={chartConfig} className="h-[180px] w-full sm:h-[220px] lg:h-[250px]">
                  <LineChart data={productSeries.dailySeries} margin={{ top: 8, right: 12, left: 8, bottom: 0 }}>
                    <CartesianGrid vertical={false} />
                    <XAxis
                      dataKey="label"
                      tickLine={false}
                      axisLine={false}
                      tickMargin={8}
                      minTickGap={16}
                      interval="preserveStartEnd"
                    />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      tickMargin={8}
                      width={44}
                      tickFormatter={(value: number) => value.toLocaleString("id-ID")}
                    />
                    <ChartTooltip
                      cursor={false}
                      content={
                        <ChartTooltipContent
                          formatter={(value, name) => {
                            const metric = name === "plan" ? "Plan" : "Actual"
                            return (
                              <div className="flex w-full min-w-[150px] items-center justify-between gap-3">
                                <span className="text-muted-foreground">{metric}</span>
                                <span className="font-mono font-medium tabular-nums">{formatSeriesValue(value)}</span>
                              </div>
                            )
                          }}
                        />
                      }
                    />
                    <ChartLegend content={<ChartLegendContent />} />
                    <Line dataKey="plan" type="monotone" stroke="var(--color-plan)" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                    <Line dataKey="actual" type="monotone" stroke="var(--color-actual)" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                  </LineChart>
                </ChartContainer>
              ) : (
                <div className="flex h-[160px] items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground sm:h-[200px]">
                  Belum ada data harian untuk produk ini.
                </div>
              )}
            </TabsContent>
          </Tabs>
        </TabsContent>
      </Tabs>
    </div>
  )
}
