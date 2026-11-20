"use client"

import { useMemo, useState } from "react"
import { format } from "date-fns"
import { Search } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { PRIORITY_LABELS, STATUS_LABELS } from "../model/constants"
import type { LaporanStatus, LaporanTeknik } from "../model/types"

const STATUS_STYLES: Record<LaporanStatus, string> = {
  reported: "bg-sky-100 text-sky-800",
  in_progress: "bg-amber-100 text-amber-800",
  waiting_part: "bg-orange-100 text-orange-800",
  resolved: "bg-emerald-100 text-emerald-800",
  closed: "bg-slate-200 text-slate-700",
  cancelled: "bg-rose-100 text-rose-800",
}

export function ReportTable({ reports, loading, onSelectReport }: {
  reports: LaporanTeknik[]
  loading: boolean
  onSelectReport: (report: LaporanTeknik) => void
}) {
  const [search, setSearch] = useState("")
  const [status, setStatus] = useState("all")
  const [priority, setPriority] = useState("all")
  const [line, setLine] = useState("all")

  const lines = useMemo(() => Array.from(new Set(reports.map((item) => item.line))).sort(), [reports])
  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase()
    return reports.filter((item) =>
      (!keyword ||
        item.nomorLaporan.toLowerCase().includes(keyword) ||
        item.machineName.toLowerCase().includes(keyword) ||
        item.deskripsi.toLowerCase().includes(keyword)) &&
      (status === "all" || item.status === status) &&
      (priority === "all" || item.prioritas === priority) &&
      (line === "all" || item.line === line)
    )
  }, [reports, search, status, priority, line])

  if (loading) return <div className="rounded-xl border p-6 text-sm text-muted-foreground">Memuat laporan...</div>

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari nomor, mesin, deskripsi..." className="pl-9" />
        </div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent><SelectItem value="all">Semua Status</SelectItem>{Object.entries(STATUS_LABELS).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={priority} onValueChange={setPriority}>
          <SelectTrigger><SelectValue placeholder="Prioritas" /></SelectTrigger>
          <SelectContent><SelectItem value="all">Semua Prioritas</SelectItem>{Object.entries(PRIORITY_LABELS).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={line} onValueChange={setLine}>
          <SelectTrigger><SelectValue placeholder="Line" /></SelectTrigger>
          <SelectContent><SelectItem value="all">Semua Line</SelectItem>{lines.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent>
        </Select>
      </div>

      <div className="overflow-x-auto rounded-xl border">
        <Table>
          <TableHeader><TableRow><TableHead>Nomor</TableHead><TableHead>Tanggal</TableHead><TableHead>Mesin</TableHead><TableHead>Prioritas</TableHead><TableHead>Status</TableHead><TableHead>Downtime</TableHead><TableHead className="text-right">Aksi</TableHead></TableRow></TableHeader>
          <TableBody>
            {filtered.map((report) => (
              <TableRow key={report.id}>
                <TableCell className="font-medium">{report.nomorLaporan}</TableCell>
                <TableCell>{report.tanggalKejadian ? format(report.tanggalKejadian.toDate(), "dd MMM yyyy HH:mm") : "-"}</TableCell>
                <TableCell>{report.machineName}</TableCell>
                <TableCell>{PRIORITY_LABELS[report.prioritas]}</TableCell>
                <TableCell><Badge className={STATUS_STYLES[report.status]}>{STATUS_LABELS[report.status]}</Badge></TableCell>
                <TableCell>{report.downtimeMenit} menit</TableCell>
                <TableCell className="text-right"><Button variant="outline" size="sm" onClick={() => onSelectReport(report)}>Detail</Button></TableCell>
              </TableRow>
            ))}
            {filtered.length === 0 && <TableRow><TableCell colSpan={7} className="py-8 text-center text-sm text-muted-foreground">Belum ada laporan yang cocok.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </div>
      <p className="text-xs text-muted-foreground">Menampilkan {filtered.length} dari {reports.length} laporan terbaru.</p>
    </div>
  )
}
