"use client"

import { useMemo } from "react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { MppItemsDocument } from "@/features/production-flow/data/mpp/mpp-items-firestore"
import { formatDateTimeIndonesia } from "@/features/production-flow/ui/lib/shared/date-display"

import { normalizeLineCode } from "./shared"

export function MppItemCard({
  label,
  data,
}: {
  label: string
  data: MppItemsDocument
}) {
  const meta = data.metadata
  const savedAtLabel = data.savedAt ? formatDateTimeIndonesia(data.savedAt) : "-"

  const expandedRows = useMemo(() => {
    const rows: Array<{ lineCode: string; item: string }> = []

    data.items.forEach((item) => {
      const normalizedLines = Array.from(new Set(item.lines.map((line) => normalizeLineCode(line)).filter(Boolean)))
      if (normalizedLines.length === 0) {
        rows.push({ lineCode: "-", item: item.item })
        return
      }

      normalizedLines.forEach((lineCode) => {
        rows.push({ lineCode, item: item.item })
      })
    })

    return rows.sort((left, right) => {
      if (left.lineCode === "-" && right.lineCode !== "-") return 1
      if (left.lineCode !== "-" && right.lineCode === "-") return -1
      const lineCmp = left.lineCode.localeCompare(right.lineCode, undefined, { numeric: true })
      if (lineCmp !== 0) return lineCmp
      return left.item.localeCompare(right.item)
    })
  }, [data.items])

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
          <Badge variant="outline" className="text-[10px] sm:text-xs border-blue-500/40 bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-400">
            {meta.sourceLabel}
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="whitespace-nowrap text-xs">#</TableHead>
                <TableHead className="whitespace-nowrap text-xs">LINE</TableHead>
                <TableHead className="text-xs">NAMA PRODUK</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {expandedRows.map((row, idx) => {
                return (
                  <TableRow key={`${row.lineCode}-${idx}`}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{idx + 1}</TableCell>
                    <TableCell className="whitespace-nowrap text-[11px]">
                      {row.lineCode !== "-"
                        ? <Badge variant="secondary" className="mr-0.5 px-1 py-0 text-[10px]">{row.lineCode}</Badge>
                        : <span className="text-muted-foreground/40">—</span>}
                    </TableCell>
                    <TableCell className="text-xs leading-snug">{row.item}</TableCell>
                  </TableRow>
                )
              })}
              {expandedRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={3} className="py-8 text-center text-xs text-muted-foreground">
                    Tidak ada data item {meta.sourceLabel} tersimpan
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
