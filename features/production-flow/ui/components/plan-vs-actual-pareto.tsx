"use client"

import { useMemo, useState } from "react"

import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  getPreferredPeriodLabel,
  getProductFields,
  type PvaAnalyticsIndex,
  toNumeric,
} from "@/features/production-flow/ui/lib/plan-vs-actual-analytics"

type ParetoBaseline = "update" | "awal"
type ParetoMode = "absolute" | "under" | "over"

interface ParetoRow {
  rank: number
  line: string
  itemNo: string
  itemName: string
  plan: number
  actual: number
  gap: number
  absGap: number
  achievementPct: number | null
  drift: number | null
  contributionPct: number
}

interface PlanVsActualParetoProps {
  analyticsIndex: PvaAnalyticsIndex
  selectedLine: string
  hideAwalMeta: boolean
  hideUpdateMeta: boolean
  hideLhpMeta: boolean
}

function formatNum(value: number): string {
  return value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function formatPct(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "-"
  return `${value.toFixed(2)}%`
}

function getPlanMeta(row: Array<string | number | boolean | Date | null>, baseline: ParetoBaseline): { itemNo: string; itemName: string } {
  return getProductFields(row, baseline)
}

export function PlanVsActualPareto({
  analyticsIndex,
  selectedLine,
  hideAwalMeta,
  hideUpdateMeta,
}: PlanVsActualParetoProps) {
  const [baseline, setBaseline] = useState<ParetoBaseline>("update")
  const [mode, setMode] = useState<ParetoMode>("absolute")
  const [topN, setTopN] = useState<number>(10)
  const [selectedPeriodLabel, setSelectedPeriodLabel] = useState("")

  const { periodGroups, visibleMergedRowsByLine } = analyticsIndex

  const effectiveSelectedPeriodLabel = useMemo(() => {
    if (periodGroups.length === 0) return ""
    if (periodGroups.some((group) => group.label === selectedPeriodLabel)) return selectedPeriodLabel
    return getPreferredPeriodLabel(periodGroups)
  }, [periodGroups, selectedPeriodLabel])

  const effectiveBaseline = useMemo<ParetoBaseline>(() => {
    if (baseline === "awal" && hideAwalMeta && !hideUpdateMeta) return "update"
    if (baseline === "update" && hideUpdateMeta && !hideAwalMeta) return "awal"
    return baseline
  }, [baseline, hideAwalMeta, hideUpdateMeta])

  const summary = useMemo(() => {
    const selectedGroup = periodGroups.find((group) => group.label === effectiveSelectedPeriodLabel) ?? null
    if (!selectedGroup) {
      return {
        rows: [] as ParetoRow[],
        totalAbsGap: 0,
        totalGap: 0,
        excludedRows: 0,
        scannedRows: 0,
      }
    }

    const sourceRows = visibleMergedRowsByLine.get(selectedLine) ?? []
    const rankedRows: Omit<ParetoRow, "rank" | "contributionPct">[] = []
    let excludedRows = 0

    for (const row of sourceRows) {
      const plan = toNumeric(row[effectiveBaseline === "update" ? selectedGroup.updateCol : selectedGroup.awalCol])
      const actual = toNumeric(row[selectedGroup.actualCol])
      const driftAwal = toNumeric(row[selectedGroup.awalCol])
      const driftUpdate = toNumeric(row[selectedGroup.updateCol])

      if (plan === null || actual === null) {
        excludedRows += 1
        continue
      }

      const gap = actual - plan
      if (mode === "under" && gap >= 0) continue
      if (mode === "over" && gap <= 0) continue

      const meta = getPlanMeta(row, effectiveBaseline)
      rankedRows.push({
        line: String(row[0] ?? "").trim(),
        itemNo: meta.itemNo || "(Tanpa kode)",
        itemName: meta.itemName || "(Tanpa nama)",
        plan,
        actual,
        gap,
        absGap: Math.abs(gap),
        achievementPct: plan === 0 ? null : (actual / plan) * 100,
        drift: driftAwal !== null && driftUpdate !== null ? driftUpdate - driftAwal : null,
      })
    }

    rankedRows.sort((a, b) => b.absGap - a.absGap)
    const totalAbsGap = rankedRows.reduce((sum, row) => sum + row.absGap, 0)
    const totalGap = rankedRows.reduce((sum, row) => sum + row.gap, 0)

    return {
      rows: rankedRows.slice(0, topN).map((row, index) => ({
        ...row,
        rank: index + 1,
        contributionPct: totalAbsGap > 0 ? (row.absGap / totalAbsGap) * 100 : 0,
      })),
      totalAbsGap,
      totalGap,
      excludedRows,
      scannedRows: sourceRows.length,
    }
  }, [effectiveBaseline, effectiveSelectedPeriodLabel, mode, periodGroups, selectedLine, topN, visibleMergedRowsByLine])

  return (
    <Card className="mt-3 sm:mt-4">
      <CardHeader className="space-y-2 pb-3 sm:pb-4">
        <div className="space-y-1">
          <CardTitle className="text-sm sm:text-base">Top Gap (Pareto)</CardTitle>
          <CardDescription className="text-[11px] leading-relaxed sm:text-xs">
            Ranking item penyumbang deviasi terbesar untuk LINE {selectedLine || "-"} pada periode terpilih.
          </CardDescription>
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <div className="text-[11px] font-medium text-muted-foreground">Baseline</div>
            <Select value={baseline} onValueChange={(value) => setBaseline(value as ParetoBaseline)}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="update">RP Update (Operasional)</SelectItem>
                <SelectItem value="awal">RP Awal (Komitmen)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <div className="text-[11px] font-medium text-muted-foreground">Periode</div>
            <Select value={effectiveSelectedPeriodLabel} onValueChange={setSelectedPeriodLabel}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="Pilih periode" />
              </SelectTrigger>
              <SelectContent>
                {periodGroups.map((group) => (
                  <SelectItem key={group.label} value={group.label}>
                    {group.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <div className="text-[11px] font-medium text-muted-foreground">Mode</div>
            <Select value={mode} onValueChange={(value) => setMode(value as ParetoMode)}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="absolute">Absolute impact</SelectItem>
                <SelectItem value="under">Under (gap negatif)</SelectItem>
                <SelectItem value="over">Over (gap positif)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <div className="text-[11px] font-medium text-muted-foreground">Top N</div>
            <Select value={String(topN)} onValueChange={(value) => setTopN(Number(value))}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="5">Top 5</SelectItem>
                <SelectItem value="10">Top 10</SelectItem>
                <SelectItem value="15">Top 15</SelectItem>
                <SelectItem value="20">Top 20</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 sm:gap-2">
          <Badge variant="secondary" className="text-[10px] sm:text-xs">
            Baseline efektif: {effectiveBaseline === "update" ? "RP Update" : "RP Awal"}
          </Badge>
          <Badge variant="secondary" className="text-[10px] sm:text-xs">
            Total gap: {formatNum(summary.totalGap)}
          </Badge>
          <Badge variant="secondary" className="text-[10px] sm:text-xs">
            Total abs gap: {formatNum(summary.totalAbsGap)}
          </Badge>
          <Badge variant="outline" className="text-[10px] sm:text-xs">
            Excluded: {summary.excludedRows}/{summary.scannedRows}
          </Badge>
        </div>
      </CardHeader>

      <CardContent>
        {summary.rows.length === 0 ? (
          <div className="rounded-md border border-dashed p-6 text-center text-xs text-muted-foreground sm:text-sm">
            Tidak ada data yang memenuhi kriteria Pareto untuk pilihan saat ini.
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto rounded-md border md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[52px]">#</TableHead>
                    <TableHead>Item</TableHead>
                    <TableHead className="text-right">Plan</TableHead>
                    <TableHead className="text-right">Actual</TableHead>
                    <TableHead className="text-right">Gap</TableHead>
                    <TableHead className="text-right">% Ach</TableHead>
                    <TableHead className="text-right">Drift</TableHead>
                    <TableHead className="text-right">Kontribusi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {summary.rows.map((row) => (
                    <TableRow key={`${row.rank}-${row.itemNo}`}>
                      <TableCell>{row.rank}</TableCell>
                      <TableCell>
                        <div className="min-w-0">
                          <p className="truncate font-medium">{row.itemNo}</p>
                          <p className="truncate text-xs text-muted-foreground">{row.itemName}</p>
                        </div>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatNum(row.plan)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatNum(row.actual)}</TableCell>
                      <TableCell className={`text-right tabular-nums ${row.gap < 0 ? "text-red-600" : "text-emerald-600"}`}>
                        {formatNum(row.gap)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatPct(row.achievementPct)}</TableCell>
                      <TableCell className="text-right tabular-nums">{row.drift === null ? "-" : formatNum(row.drift)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatPct(row.contributionPct)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="grid gap-2 md:hidden">
              {summary.rows.map((row) => (
                <div key={`${row.rank}-${row.itemNo}`} className="rounded-md border p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold">#{row.rank} • {row.itemNo}</p>
                      <p className="truncate text-[11px] text-muted-foreground">{row.itemName}</p>
                    </div>
                    <Badge variant="outline" className="text-[10px]">{formatPct(row.contributionPct)}</Badge>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px]">
                    <div>Plan: <span className="font-medium tabular-nums">{formatNum(row.plan)}</span></div>
                    <div>Actual: <span className="font-medium tabular-nums">{formatNum(row.actual)}</span></div>
                    <div>
                      Gap: <span className={`font-medium tabular-nums ${row.gap < 0 ? "text-red-600" : "text-emerald-600"}`}>{formatNum(row.gap)}</span>
                    </div>
                    <div>% Ach: <span className="font-medium tabular-nums">{formatPct(row.achievementPct)}</span></div>
                    <div className="col-span-2">Drift: <span className="font-medium tabular-nums">{row.drift === null ? "-" : formatNum(row.drift)}</span></div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
