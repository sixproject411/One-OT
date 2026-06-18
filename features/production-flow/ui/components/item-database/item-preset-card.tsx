"use client"

import { useMemo } from "react"
import { Check } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { ProductionItemsDocument } from "@/features/production-flow/data/master/production-items-firestore"
import { formatDateTimeIndonesia } from "@/features/production-flow/ui/lib/shared/date-display"

import { normalizeLineCode } from "./shared"

export function ItemPresetCard({
  label,
  data,
  matchedKeys,
  registeredKeys,
}: {
  label: string
  data: ProductionItemsDocument
  matchedKeys: Set<string>
  registeredKeys: Set<string>
}) {
  const meta = data.metadata
  const savedAtLabel = data.savedAt ? formatDateTimeIndonesia(data.savedAt) : "-"

  const expandedRows = useMemo(() => {
    const rows: Array<{ lineCode: string; itemNo: string; item: string }> = []

    data.items.forEach((item) => {
      const normalizedLines = Array.from(new Set(item.lines.map((line) => normalizeLineCode(line)).filter(Boolean)))
      if (normalizedLines.length === 0) {
        rows.push({ lineCode: "-", itemNo: item.itemNo, item: item.item })
        return
      }

      normalizedLines.forEach((lineCode) => {
        rows.push({ lineCode, itemNo: item.itemNo, item: item.item })
      })
    })

    return rows.sort((left, right) => {
      if (left.lineCode === "-" && right.lineCode !== "-") return 1
      if (left.lineCode !== "-" && right.lineCode === "-") return -1
      const lineCmp = left.lineCode.localeCompare(right.lineCode, undefined, { numeric: true })
      if (lineCmp !== 0) return lineCmp
      return left.itemNo.localeCompare(right.itemNo)
    })
  }, [data.items])

  const matchedCount = expandedRows.filter((row) => matchedKeys.has(`${row.lineCode}::${row.itemNo}`)).length
  const registeredCount = expandedRows.filter((row) => registeredKeys.has(`${row.lineCode}::${row.itemNo}`)).length
  const unmatchedCount = expandedRows.length - matchedCount - registeredCount

  return (
    <Card>
      <CardHeader className="space-y-2 pb-4">
        <div className="min-w-0 space-y-1">
          <CardTitle className="text-sm sm:text-base lg:text-lg">{label}</CardTitle>
          <CardDescription className="break-words text-[11px] leading-relaxed sm:text-xs">
            {meta.fileName ? <>{meta.fileName} &mdash; </> : null}{meta.itemCount} item &mdash; Disimpan {savedAtLabel}
          </CardDescription>
        </div>
        <div className="flex flex-wrap gap-1 sm:gap-1.5">
          {meta.monthKey ? <Badge variant="secondary" className="text-[10px] sm:text-xs">{meta.monthKey}</Badge> : null}
          <Badge variant="outline" className="text-[10px] sm:text-xs">{meta.itemCount} item</Badge>
          {matchedCount > 0 && (
            <Badge variant="outline" className="gap-1 border-emerald-500/40 bg-emerald-50 text-[10px] text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400 sm:text-xs">
              <Check className="h-2.5 w-2.5" />{matchedCount} matched
            </Badge>
          )}
          {registeredCount > 0 && (
            <Badge variant="outline" className="gap-1 border-amber-500/40 bg-amber-50 text-[10px] text-amber-700 dark:bg-amber-950/30 dark:text-amber-400 sm:text-xs">
              {registeredCount} terdaftar
            </Badge>
          )}
          {unmatchedCount > 0 && (
            <Badge variant="outline" className="text-[10px] text-muted-foreground sm:text-xs">
              {unmatchedCount} unmatched
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="whitespace-nowrap text-xs">#</TableHead>
                <TableHead className="whitespace-nowrap text-xs">LINE</TableHead>
                <TableHead className="whitespace-nowrap text-xs">ITEM NO</TableHead>
                <TableHead className="text-xs">ITEM</TableHead>
                <TableHead className="whitespace-nowrap text-xs">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {expandedRows.map((row, idx) => {
                const rowKey = `${row.lineCode}::${row.itemNo}`
                const isMatched = matchedKeys.has(rowKey)
                const isRegistered = registeredKeys.has(rowKey)
                return (
                  <TableRow key={`${row.lineCode}-${row.itemNo}-${idx}`}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{idx + 1}</TableCell>
                    <TableCell className="whitespace-nowrap text-[11px]">
                      {row.lineCode !== "-"
                        ? <Badge variant="secondary" className="mr-0.5 px-1 py-0 text-[10px]">{row.lineCode}</Badge>
                        : <span className="text-muted-foreground/40">—</span>}
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-mono text-xs">{row.itemNo}</TableCell>
                    <TableCell className="text-xs leading-snug">{row.item}</TableCell>
                    <TableCell>
                      {isMatched ? (
                        <Badge variant="outline" className="gap-1 border-emerald-500/40 bg-emerald-50 px-1.5 py-0 text-[10px] text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400">
                          <Check className="h-2.5 w-2.5" />Matched
                        </Badge>
                      ) : isRegistered ? (
                        <Badge variant="outline" className="px-1.5 py-0 text-[10px] text-amber-700 border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 dark:text-amber-400">
                          Terdaftar
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="px-1.5 py-0 text-[10px] text-muted-foreground">
                          Unmatched
                        </Badge>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })}
              {expandedRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-8 text-center text-xs text-muted-foreground">
                    Tidak ada item
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  )
}
