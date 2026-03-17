"use client"

import { useEffect, useMemo, useState } from "react"
import { CalendarIcon, Database, Layers3, Loader2 } from "lucide-react"

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  subscribeBpRekapBsByMonth,
  type BpRekapBsSavedDocument,
} from "@/features/production-flow/data/bp-rekap-bs-firestore"
import { subscribeDowntimeByMonth, type DowntimeSavedDocument } from "@/features/production-flow/data/downtime-firestore"
import {
  subscribeEepeManualMonthlyByMonth,
  type EepeManualSavedDocument,
} from "@/features/production-flow/data/eepe-manual-monthly-firestore"
import { subscribeLhpInputFgByMonth, type LhpInputFgSavedDocument } from "@/features/production-flow/data/lhp-input-fg-firestore"
import { subscribeOeeEntryByMonth, type OeeEntrySavedDocument } from "@/features/production-flow/data/oee-entry-firestore"
import { subscribeRpWaferAwalByMonth, type RpWaferAwalSavedDocument } from "@/features/production-flow/data/rp-wafer-awal-firestore"
import { subscribeRpWaferByMonth, type RpWaferSavedDocument } from "@/features/production-flow/data/rp-wafer-firestore"
import {
  buildDailyAnalysisSnapshot,
  type DailyAnalysisMetricCard,
  type DailyAnalysisSection,
  getMonthDateKeys,
  type DailyAnalysisLineSummary,
} from "@/features/production-flow/ui/lib/daily-analysis"
import type { CellValue } from "@/features/production-flow/ui/lib/dashboard-utils"
import { cn } from "@/lib/utils"

interface AnalisaProcessingTabProps {
  projectId: string
  reportMonthKey: string
  activeLineNumbers: Set<number>
}

function parseDateKey(dateKey: string): Date | undefined {
  const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return undefined
  const year = Number(match[1])
  const monthIndex = Number(match[2]) - 1
  const day = Number(match[3])
  const date = new Date(year, monthIndex, day)
  if (date.getFullYear() !== year || date.getMonth() !== monthIndex || date.getDate() !== day) return undefined
  return date
}

function formatDateLabel(dateKey: string): string {
  const date = parseDateKey(dateKey)
  if (!date) return dateKey
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date)
}

function formatMetricValue(value: number | null, unit: string): string {
  if (value === null || !Number.isFinite(value)) return "-"
  const formatted = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value)
  return unit === "%" ? `${formatted}%` : `${formatted} ${unit}`
}

function formatPercentNumber(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "-"
  return `${new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)}%`
}

function formatCellValue(value: CellValue): string {
  if (value === null || value === "") return "-"
  if (typeof value === "number") {
    return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value)
  }
  if (typeof value === "string") {
    const trimmed = value.trim()
    if (trimmed.endsWith("%")) {
      const numericPart = trimmed.slice(0, -1).trim()
      const parsed = Number(numericPart)
      if (Number.isFinite(parsed)) {
        return `${new Intl.NumberFormat("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }).format(parsed)}%`
      }
    }
  }
  return String(value)
}

function formatLineLabel(line: string): string {
  const match = line.match(/(\d{1,2})$/)
  if (!match) return line
  return `Line ${match[1].padStart(2, "0")}`
}

function buildLineOptions(lines: DailyAnalysisLineSummary[], activeLineNumbers: Set<number>) {
  const seen = new Set<string>()
  const options: Array<{ value: string; label: string }> = [{ value: "all", label: "Semua line" }]

  for (const line of Array.from(activeLineNumbers).sort((left, right) => left - right)) {
    const value = String(line)
    seen.add(value)
    options.push({ value, label: `Line ${value.padStart(2, "0")}` })
  }

  for (const line of lines) {
    const value = String(line.lineNumber)
    if (seen.has(value)) continue
    seen.add(value)
    options.push({ value, label: line.lineLabel })
  }

  return options
}

function buildSummaryCardsFromLines(lines: DailyAnalysisLineSummary[], sourceCount: number): DailyAnalysisMetricCard[] {
  const sumField = (selector: (line: DailyAnalysisLineSummary) => number | null): number | null => {
    let found = false
    let total = 0
    for (const line of lines) {
      const value = selector(line)
      if (value === null) continue
      found = true
      total += value
    }
    return found ? total : null
  }

  const averageField = (selector: (line: DailyAnalysisLineSummary) => number | null): number | null => {
    let total = 0
    let count = 0
    for (const line of lines) {
      const value = selector(line)
      if (value === null) continue
      total += value
      count += 1
    }
    return count > 0 ? total / count : null
  }

  return [
    { key: "sources", label: "Sumber Tersedia", value: sourceCount, unit: "/ 7" },
    { key: "rp-awal", label: "Total RP Awal", value: sumField((line) => line.rpAwalPlan), unit: "qty" },
    { key: "rp-update", label: "Total RP Update", value: sumField((line) => line.rpUpdatePlan), unit: "qty" },
    { key: "lhp", label: "Total LHP", value: sumField((line) => line.lhpActual), unit: "qty" },
    { key: "bp", label: "Total BS BP", value: sumField((line) => line.bpTotalBs), unit: "qty" },
    { key: "eepe", label: "Total BS EEPE", value: sumField((line) => line.eepeTotalBs), unit: "qty" },
    { key: "oee", label: "Total Reject OEE", value: sumField((line) => line.oeeRejects), unit: "qty" },
    { key: "oee-output", label: "Actual Output OEE", value: sumField((line) => line.oeeActualOutput), unit: "qty" },
    { key: "oee-avg", label: "Rata-rata OEE", value: averageField((line) => line.oeeAverage), unit: "%" },
    { key: "downtime", label: "Total Downtime", value: sumField((line) => line.downtimeMinutes), unit: "menit" },
  ]
}

function getSectionLineColumnIndex(sectionKey: DailyAnalysisSection["key"]): number | null {
  switch (sectionKey) {
    case "downtime":
      return 1
    case "rp-awal":
    case "rp-update":
    case "lhp":
    case "bp":
    case "eepe-manual":
    case "oee-entry":
      return 0
    default:
      return null
  }
}

function filterSectionRowsByLine(section: DailyAnalysisSection, selectedLineLabel: string | null): DailyAnalysisSection {
  if (!selectedLineLabel) {
    return section
  }

  const lineColumnIndex = getSectionLineColumnIndex(section.key)
  if (lineColumnIndex === null) {
    return section
  }

  const rows = section.rows.filter((row) => String(row[lineColumnIndex] ?? "").trim() === selectedLineLabel)
  const stats = [
    ...section.stats.filter((stat) => stat.label !== "Filter Line"),
    { label: "Filter Line", value: selectedLineLabel },
  ]

  return {
    ...section,
    rowCount: rows.length,
    rows,
    stats,
  }
}

export function AnalisaProcessingTab({ projectId, reportMonthKey, activeLineNumbers }: AnalisaProcessingTabProps) {
  const snapshotKey = reportMonthKey ? `${projectId}:${reportMonthKey}` : ""
  const [selectedDateKey, setSelectedDateKey] = useState("")
  const [selectedLine, setSelectedLine] = useState("all")
  const [selectedLineDetail, setSelectedLineDetail] = useState<DailyAnalysisLineSummary | null>(null)

  const [rpAwalData, setRpAwalData] = useState<RpWaferAwalSavedDocument | null>(null)
  const [rpAwalSnapshotKey, setRpAwalSnapshotKey] = useState("")
  const [rpUpdateData, setRpUpdateData] = useState<RpWaferSavedDocument | null>(null)
  const [rpUpdateSnapshotKey, setRpUpdateSnapshotKey] = useState("")
  const [lhpData, setLhpData] = useState<LhpInputFgSavedDocument | null>(null)
  const [lhpSnapshotKey, setLhpSnapshotKey] = useState("")
  const [bpData, setBpData] = useState<BpRekapBsSavedDocument | null>(null)
  const [bpSnapshotKey, setBpSnapshotKey] = useState("")
  const [eepeData, setEepeData] = useState<EepeManualSavedDocument | null>(null)
  const [eepeSnapshotKey, setEepeSnapshotKey] = useState("")
  const [oeeData, setOeeData] = useState<OeeEntrySavedDocument | null>(null)
  const [oeeSnapshotKey, setOeeSnapshotKey] = useState("")
  const [downtimeDocuments, setDowntimeDocuments] = useState<DowntimeSavedDocument[]>([])
  const [downtimeSnapshotKey, setDowntimeSnapshotKey] = useState("")

  useEffect(() => {
    if (!reportMonthKey) {
      setRpAwalData(null)
      setRpAwalSnapshotKey("")
      return () => {}
    }
    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    return subscribeRpWaferAwalByMonth(projectId, reportMonthKey, (data) => {
      setRpAwalData(data)
      setRpAwalSnapshotKey(currentSnapshotKey)
    })
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) {
      setRpUpdateData(null)
      setRpUpdateSnapshotKey("")
      return () => {}
    }
    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    return subscribeRpWaferByMonth(projectId, reportMonthKey, (data) => {
      setRpUpdateData(data)
      setRpUpdateSnapshotKey(currentSnapshotKey)
    })
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) {
      setLhpData(null)
      setLhpSnapshotKey("")
      return () => {}
    }
    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    return subscribeLhpInputFgByMonth(projectId, reportMonthKey, (data) => {
      setLhpData(data)
      setLhpSnapshotKey(currentSnapshotKey)
    })
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) {
      setBpData(null)
      setBpSnapshotKey("")
      return () => {}
    }
    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    return subscribeBpRekapBsByMonth(projectId, reportMonthKey, (data) => {
      setBpData(data)
      setBpSnapshotKey(currentSnapshotKey)
    })
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) {
      setEepeData(null)
      setEepeSnapshotKey("")
      return () => {}
    }
    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    return subscribeEepeManualMonthlyByMonth(projectId, reportMonthKey, (data) => {
      setEepeData(data)
      setEepeSnapshotKey(currentSnapshotKey)
    })
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) {
      setOeeData(null)
      setOeeSnapshotKey("")
      return () => {}
    }
    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    return subscribeOeeEntryByMonth(projectId, reportMonthKey, (data) => {
      setOeeData(data)
      setOeeSnapshotKey(currentSnapshotKey)
    })
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) {
      setDowntimeDocuments([])
      setDowntimeSnapshotKey("")
      return () => {}
    }
    const currentSnapshotKey = `${projectId}:${reportMonthKey}`
    return subscribeDowntimeByMonth(
      projectId,
      reportMonthKey,
      (data) => {
        setDowntimeDocuments(data)
        setDowntimeSnapshotKey(currentSnapshotKey)
      },
      () => {
        setDowntimeDocuments([])
        setDowntimeSnapshotKey(currentSnapshotKey)
      },
    )
  }, [projectId, reportMonthKey])

  const loading =
    Boolean(snapshotKey) &&
    [
      rpAwalSnapshotKey,
      rpUpdateSnapshotKey,
      lhpSnapshotKey,
      bpSnapshotKey,
      eepeSnapshotKey,
      oeeSnapshotKey,
      downtimeSnapshotKey,
    ].some((key) => key !== snapshotKey)

  const monthDateKeys = useMemo(() => getMonthDateKeys(reportMonthKey), [reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) {
      setSelectedDateKey("")
      setSelectedLine("all")
      return
    }
    const firstDate = monthDateKeys[0] ?? ""
    setSelectedDateKey((current) => (current && monthDateKeys.includes(current) ? current : firstDate))
    setSelectedLine("all")
  }, [monthDateKeys, reportMonthKey])

  const scopedRpAwal = rpAwalSnapshotKey === snapshotKey ? rpAwalData : null
  const scopedRpUpdate = rpUpdateSnapshotKey === snapshotKey ? rpUpdateData : null
  const scopedLhp = lhpSnapshotKey === snapshotKey ? lhpData : null
  const scopedBp = bpSnapshotKey === snapshotKey ? bpData : null
  const scopedEepe = eepeSnapshotKey === snapshotKey ? eepeData : null
  const scopedOee = oeeSnapshotKey === snapshotKey ? oeeData : null
  const scopedDowntime = downtimeSnapshotKey === snapshotKey ? downtimeDocuments : []

  const analysis = useMemo(() => {
    if (!reportMonthKey || !selectedDateKey) return null
    return buildDailyAnalysisSnapshot({
      monthKey: reportMonthKey,
      dateKey: selectedDateKey,
      activeLineNumbers,
      rpAwalData: scopedRpAwal,
      rpUpdateData: scopedRpUpdate,
      lhpData: scopedLhp,
      bpData: scopedBp,
      eepeManualData: scopedEepe,
      oeeEntryData: scopedOee,
      downtimeDocuments: scopedDowntime,
    })
  }, [activeLineNumbers, reportMonthKey, scopedBp, scopedDowntime, scopedEepe, scopedLhp, scopedOee, scopedRpAwal, scopedRpUpdate, selectedDateKey])

  const lineOptions = useMemo(() => buildLineOptions(analysis?.lines ?? [], activeLineNumbers), [activeLineNumbers, analysis?.lines])
  const filteredLines = useMemo(() => {
    if (!analysis) return []
    if (selectedLine === "all") return analysis.lines
    return analysis.lines.filter((line) => String(line.lineNumber) === selectedLine)
  }, [analysis, selectedLine])
  const filteredSections = useMemo(() => {
    if (!analysis) return []
    const selectedLineLabel = selectedLine === "all" ? null : `Line ${selectedLine.padStart(2, "0")}`
    return analysis.sections.map((section) => filterSectionRowsByLine(section, selectedLineLabel))
  }, [analysis, selectedLine])
  const filteredSummaryCards = useMemo(() => {
    if (!analysis) return []
    return buildSummaryCardsFromLines(filteredLines, analysis.availableSourceCount)
  }, [analysis, filteredLines])

  const selectedDate = useMemo(() => parseDateKey(selectedDateKey), [selectedDateKey])
  const availableDateSet = useMemo(() => new Set(analysis?.availableDates ?? []), [analysis?.availableDates])

  if (!reportMonthKey) {
    return (
      <Card>
        <CardContent className="pt-6 text-sm text-muted-foreground">
          Pilih bulan laporan terlebih dahulu untuk membuka tab Analisa.
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
            <Layers3 className="h-4 w-4" />
            Analisa Harian
          </CardTitle>
          <CardDescription>
            Gabungkan RP Awal, RP Update, LHP, BP Rekap BS, EEPE Manual, OEE Entry, dan Downtime untuk satu tanggal.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 lg:grid-cols-[minmax(0,260px)_minmax(0,220px)_1fr]">
            <div className="space-y-1.5">
              <Label>Tanggal</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-full justify-start text-left font-normal">
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {selectedDateKey ? formatDateLabel(selectedDateKey) : "Pilih tanggal"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={selectedDate}
                    defaultMonth={selectedDate ?? parseDateKey(monthDateKeys[0] ?? "")}
                    onSelect={(date) => {
                      if (!date) return
                      const nextKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
                      if (monthDateKeys.includes(nextKey)) {
                        setSelectedDateKey(nextKey)
                      }
                    }}
                    disabled={(date) => {
                      const nextKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
                      return !monthDateKeys.includes(nextKey)
                    }}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>

            <div className="space-y-1.5">
              <Label>Filter Line</Label>
              <Select value={selectedLine} onValueChange={setSelectedLine}>
                <SelectTrigger>
                  <SelectValue placeholder="Pilih line" />
                </SelectTrigger>
                <SelectContent>
                  {lineOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-wrap items-end gap-2">
              {(analysis?.sections ?? []).map((section) => (
                <Badge key={section.key} variant={section.available ? "secondary" : "outline"} className="h-8 rounded-full px-3">
                  {section.label}: {section.available ? "Ada" : "Kosong"}
                </Badge>
              ))}
            </div>
          </div>

          {analysis && availableDateSet.size > 0 ? (
            <p className="text-xs text-muted-foreground">
              Tanggal dengan data tersimpan bulan ini: {Array.from(availableDateSet).map(formatDateLabel).join(", ")}
            </p>
          ) : null}
        </CardContent>
      </Card>

      {loading ? (
        <Card>
          <CardContent className="flex items-center gap-2 pt-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Memuat semua sumber analisa...
          </CardContent>
        </Card>
      ) : null}

      {!loading && analysis ? (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5 2xl:grid-cols-10">
            {filteredSummaryCards.map((card) => (
              <Card key={card.key}>
                <CardContent className="space-y-1 p-4">
                  <p className="text-xs text-muted-foreground">{card.label}</p>
                  <p className="text-sm font-semibold sm:text-base">{formatMetricValue(card.value, card.unit)}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Ringkasan Per Line</CardTitle>
              <CardDescription>{formatDateLabel(analysis.dateKey)}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="min-w-[100px]">Line</TableHead>
                      <TableHead className="min-w-[120px]">RP Awal</TableHead>
                      <TableHead className="min-w-[120px]">RP Update</TableHead>
                      <TableHead className="min-w-[120px]">LHP</TableHead>
                      <TableHead className="min-w-[120px]">BP BS</TableHead>
                      <TableHead className="min-w-[120px]">EEPE BS</TableHead>
                      <TableHead className="min-w-[120px]">OEE Reject</TableHead>
                      <TableHead className="min-w-[140px]">OEE Output</TableHead>
                      <TableHead className="min-w-[120px]">Avg OEE</TableHead>
                      <TableHead className="min-w-[120px]">Downtime</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredLines.length > 0 ? (
                      filteredLines.map((line) => (
                        <TableRow
                          key={line.lineNumber}
                          className="cursor-pointer"
                          onClick={() => setSelectedLineDetail(line)}
                        >
                          <TableCell className="font-medium">{line.lineLabel}</TableCell>
                          <TableCell>{formatCellValue(line.rpAwalPlan)}</TableCell>
                          <TableCell>{formatCellValue(line.rpUpdatePlan)}</TableCell>
                          <TableCell>{formatCellValue(line.lhpActual)}</TableCell>
                          <TableCell>{formatCellValue(line.bpTotalBs)}</TableCell>
                          <TableCell>{formatCellValue(line.eepeTotalBs)}</TableCell>
                          <TableCell>{formatCellValue(line.oeeRejects)}</TableCell>
                          <TableCell>{formatCellValue(line.oeeActualOutput)}</TableCell>
                          <TableCell>{formatPercentNumber(line.oeeAverage)}</TableCell>
                          <TableCell>{formatCellValue(line.downtimeMinutes)}</TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell colSpan={10} className="h-24 text-center text-muted-foreground">
                          Tidak ada data line untuk filter ini.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">Ketuk atau klik baris untuk melihat detail line dalam tampilan ringkas.</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Database className="h-4 w-4" />
                Detail per Sumber
              </CardTitle>
              <CardDescription>Setiap section menunjukkan data mentah yang relevan untuk tanggal terpilih.</CardDescription>
            </CardHeader>
            <CardContent>
              <Accordion type="multiple" className="w-full space-y-3">
                {filteredSections.map((section) => (
                  <AccordionItem key={section.key} value={section.key} className="rounded-lg border px-4">
                    <AccordionTrigger className="gap-4 py-4 text-left hover:no-underline">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{section.label}</span>
                          <Badge variant={section.available ? "secondary" : "outline"}>{section.available ? "Tersedia" : "Belum ada data"}</Badge>
                          <Badge variant="outline">{section.rowCount} baris</Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">{section.description}</p>
                      </div>
                    </AccordionTrigger>
                    <AccordionContent className="space-y-3 pb-4">
                      {section.stats.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {section.stats.map((stat) => (
                            <Badge key={`${section.key}-${stat.label}`} variant="outline" className="rounded-full px-3 py-1">
                              {stat.label}: {stat.value}
                            </Badge>
                          ))}
                        </div>
                      ) : null}

                      <div className="overflow-x-auto rounded-md border">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              {section.columns.map((column) => (
                                <TableHead key={`${section.key}-${column}`} className="whitespace-nowrap">
                                  {column}
                                </TableHead>
                              ))}
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {section.rows.length > 0 ? (
                              section.rows.map((row, rowIndex) => (
                                <TableRow key={`${section.key}-${rowIndex}`}>
                                  {row.map((cell, cellIndex) => (
                                    <TableCell key={`${section.key}-${rowIndex}-${cellIndex}`} className={cn(cellIndex === 0 ? "font-medium" : "") }>
                                      {formatCellValue(cell)}
                                    </TableCell>
                                  ))}
                                </TableRow>
                              ))
                            ) : (
                              <TableRow>
                                <TableCell colSpan={section.columns.length} className="h-24 text-center text-muted-foreground">
                                  Tidak ada data untuk tanggal ini.
                                </TableCell>
                              </TableRow>
                            )}
                          </TableBody>
                        </Table>
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </CardContent>
          </Card>
        </>
      ) : null}

      <Sheet open={selectedLineDetail !== null} onOpenChange={(open) => !open && setSelectedLineDetail(null)}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader className="px-6 pt-6 sm:px-7">
            <SheetTitle>{selectedLineDetail?.lineLabel ?? "Detail Line"}</SheetTitle>
            <SheetDescription>{selectedDateKey ? formatDateLabel(selectedDateKey) : "Tanggal belum dipilih"}</SheetDescription>
          </SheetHeader>

          {selectedLineDetail ? (
            <div className="mt-6 grid gap-3 px-6 pb-6 sm:grid-cols-2 sm:px-7">
              {[
                ["RP Awal", selectedLineDetail.rpAwalPlan],
                ["RP Update", selectedLineDetail.rpUpdatePlan],
                ["LHP", selectedLineDetail.lhpActual],
                ["BP BS", selectedLineDetail.bpTotalBs],
                ["EEPE BS", selectedLineDetail.eepeTotalBs],
                ["OEE Reject", selectedLineDetail.oeeRejects],
                ["OEE Actual Output", selectedLineDetail.oeeActualOutput],
                ["OEE Rata-rata", selectedLineDetail.oeeAverage],
                ["Downtime", selectedLineDetail.downtimeMinutes],
              ].map(([label, value]) => (
                <Card key={String(label)}>
                  <CardContent className="space-y-1 p-4">
                    <p className="text-xs text-muted-foreground">{label}</p>
                    <p className="text-sm font-semibold">
                      {label === "OEE Rata-rata"
                        ? formatPercentNumber(value as number | null)
                        : formatCellValue(value as number | null)}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  )
}
