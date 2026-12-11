"use client"

import * as React from "react"
import type { QueryDocumentSnapshot } from "firebase/firestore"
import { ClipboardList, Plus, RefreshCw, Search } from "lucide-react"
import { toast } from "sonner"

import { ProjectDashboardHeader } from "@/components/dashboard/shared/project-dashboard-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useAuth } from "@/lib/firebase/auth-context"
import { useRole } from "@/lib/hooks/use-role"
import {
  fetchMoreDkmReports,
  subscribeDkmMachineNames,
  subscribeDkmReports,
} from "../data/dkm-firestore"
import { requestDkmSync } from "../lib/dkm-sync-client"
import {
  DKM_DIVISI_OPTIONS,
  DKM_LINE_OPTIONS,
  DKM_STAGE_META,
} from "../model/constants"
import { DKM_STAGES, type DkmActor, type DkmReport, type DkmStage } from "../model/types"
import { DkmDetailSheet } from "./dkm-detail-sheet"
import { DkmFormDialog } from "./dkm-form-dialog"

type DashboardProps = {
  projectId: string
  projectName: string
  projectDescription: string
  iconName: string
  accentColor: string
}

const dateFormat = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
})

export function Dashboard({
  projectName,
  projectDescription,
}: DashboardProps) {
  const { user, userProfile } = useAuth()
  const { isAdmin } = useRole()

  const [reports, setReports] = React.useState<DkmReport[]>([])
  const [olderReports, setOlderReports] = React.useState<DkmReport[]>([])
  const [lastDoc, setLastDoc] = React.useState<QueryDocumentSnapshot | null>(null)
  const [hasMore, setHasMore] = React.useState(false)
  const [loading, setLoading] = React.useState(true)
  const [loadingMore, setLoadingMore] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const [stageFilter, setStageFilter] = React.useState<DkmStage | "all">("all")
  const [divisiFilter, setDivisiFilter] = React.useState<string>("all")
  const [lineFilter, setLineFilter] = React.useState<string>("all")
  const [search, setSearch] = React.useState("")

  const [formOpen, setFormOpen] = React.useState(false)
  const [selectedReportId, setSelectedReportId] = React.useState<string | null>(null)
  const [syncing, setSyncing] = React.useState(false)
  const [machineNames, setMachineNames] = React.useState<string[]>([])

  const actor: DkmActor | null = React.useMemo(() => {
    if (!user) return null
    return {
      uid: user.uid,
      name: userProfile?.fullName || user.displayName || user.email || "Pengguna",
      role: userProfile?.role ?? null,
      position: userProfile?.position ?? null,
    }
  }, [user, userProfile])

  React.useEffect(() => {
    return subscribeDkmMachineNames(setMachineNames)
  }, [])

  React.useEffect(() => {
    setLoading(true)
    setOlderReports([])
    setError(null)
    return subscribeDkmReports(
      (items, cursor) => {
        setReports(items)
        setLastDoc(cursor)
        setHasMore(items.length >= 50)
        setLoading(false)
      },
      (err) => {
        setError(err.message)
        setLoading(false)
      },
      { stage: stageFilter, divisi: divisiFilter, line: lineFilter }
    )
  }, [stageFilter, divisiFilter, lineFilter])

  const allReports = React.useMemo(() => {
    const seen = new Set<string>()
    const merged: DkmReport[] = []
    for (const item of [...reports, ...olderReports]) {
      if (!seen.has(item.id)) {
        seen.add(item.id)
        merged.push(item)
      }
    }
    return merged
  }, [reports, olderReports])

  const filteredReports = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return allReports
    return allReports.filter((r) =>
      [r.nomorDkm, r.kodeDkm, r.divisi, r.line, r.namaMesin, r.nomorMesin, r.uraianKendala, r.createdByName]
        .join(" ")
        .toLowerCase()
        .includes(q)
    )
  }, [allReports, search])

  const selectedReport = React.useMemo(
    () => (selectedReportId ? allReports.find((r) => r.id === selectedReportId) ?? null : null),
    [allReports, selectedReportId]
  )

  const counts = React.useMemo(() => {
    const map: Record<DkmStage, number> = {
      input_laporan: 0,
      pengecekan_teknik: 0,
      persiapan_alat_bahan: 0,
      selesai_pengerjaan: 0,
      verifikasi_sm_admin: 0,
    }
    for (const r of allReports) {
      if (r.stage in map) map[r.stage]++
    }
    return map
  }, [allReports])

  async function handleLoadMore() {
    if (!lastDoc || loadingMore) return
    setLoadingMore(true)
    try {
      const next = await fetchMoreDkmReports(lastDoc, {
        stage: stageFilter,
        divisi: divisiFilter,
        line: lineFilter,
      })
      setOlderReports((prev) => [...prev, ...next.reports])
      setLastDoc(next.lastDoc)
      setHasMore(next.hasMore)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memuat riwayat lama.")
    } finally {
      setLoadingMore(false)
    }
  }

  async function handleManualSync() {
    setSyncing(true)
    try {
      const res = await requestDkmSync(user, { auto: false })
      if (!res.ok) {
        toast.error(res.error || "Gagal sinkron ke Google Sheet.")
      } else if (res.skipped) {
        toast.info("Semua laporan DKM sudah tersinkron.")
      } else {
        toast.success(
          `Sinkron selesai: ${res.syncedCount ?? 0} berhasil${res.failedCount ? `, ${res.failedCount} gagal` : ""}.`
        )
      }
    } finally {
      setSyncing(false)
    }
  }

  return (
    <div className="space-y-6">
      <ProjectDashboardHeader
        projectName={projectName}
        projectDescription={projectDescription}
        eyebrow="Daftar Kerusakan Mesin"
        iconElement={<ClipboardList className="h-6 w-6" />}
        iconContainerClassName="bg-rose-500/10 text-rose-600 dark:text-rose-400"
      />

      {/* Ringkasan 5 Tahap */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Card>
          <CardHeader className="pb-1">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Total Laporan
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold tabular-nums">{allReports.length}</p>
          </CardContent>
        </Card>
        {DKM_STAGES.map((stage) => (
          <Card
            key={stage}
            className={`cursor-pointer transition-colors hover:border-primary/40 ${
              stageFilter === stage ? "border-primary" : ""
            }`}
            onClick={() => setStageFilter((prev) => (prev === stage ? "all" : stage))}
          >
            <CardHeader className="pb-1">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                {DKM_STAGE_META[stage].shortLabel}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold tabular-nums">{counts[stage]}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Toolbar Aksi & Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          <Button className="min-h-11" onClick={() => setFormOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Buat Laporan DKM
          </Button>
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => void handleManualSync()}
            disabled={syncing}
          >
            <RefreshCw className={`mr-2 h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Menyinkronkan..." : "Sinkron Google Sheet"}
          </Button>
        </div>

        <div className="grid gap-2 sm:flex sm:flex-wrap sm:items-center">
          <div className="relative sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nomor, mesin, kendala..."
              className="pl-9"
            />
          </div>

          <Select
            value={stageFilter}
            onValueChange={(v) => setStageFilter(v as DkmStage | "all")}
          >
            <SelectTrigger className="sm:w-44">
              <SelectValue placeholder="Semua tahap" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua tahap</SelectItem>
              {DKM_STAGES.map((s) => (
                <SelectItem key={s} value={s}>
                  {DKM_STAGE_META[s].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={divisiFilter} onValueChange={setDivisiFilter}>
            <SelectTrigger className="sm:w-40">
              <SelectValue placeholder="Semua divisi" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua divisi</SelectItem>
              {DKM_DIVISI_OPTIONS.map((div) => (
                <SelectItem key={div} value={div}>
                  {div}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={lineFilter} onValueChange={setLineFilter}>
            <SelectTrigger className="sm:w-36">
              <SelectValue placeholder="Semua line" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua line</SelectItem>
              {DKM_LINE_OPTIONS.map((line) => (
                <SelectItem key={line} value={line}>
                  {line}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Tabel Laporan */}
      {loading ? (
        <div className="rounded-lg border p-8 text-center text-sm text-muted-foreground">
          Memuat daftar kerusakan mesin...
        </div>
      ) : error ? (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
          Gagal memuat laporan DKM: {error}
        </div>
      ) : filteredReports.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          Belum ada laporan kerusakan mesin yang sesuai filter.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nomor &amp; Kode DKM</TableHead>
                <TableHead>Tanggal</TableHead>
                <TableHead>Divisi / Line</TableHead>
                <TableHead>Mesin</TableHead>
                <TableHead>Uraian Kendala</TableHead>
                <TableHead>Tahap</TableHead>
                <TableHead>Sync</TableHead>
                <TableHead className="text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredReports.map((report) => {
                const meta = DKM_STAGE_META[report.stage]
                return (
                  <TableRow
                    key={report.id}
                    className="cursor-pointer"
                    onClick={() => setSelectedReportId(report.id)}
                  >
                    <TableCell className="whitespace-nowrap">
                      <p className="font-mono text-sm font-medium">{report.nomorDkm}</p>
                      <p className="max-w-[200px] truncate font-mono text-[11px] text-muted-foreground">
                        {report.kodeDkm}
                      </p>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-xs">
                      {report.tanggalKejadian?.toDate
                        ? dateFormat.format(report.tanggalKejadian.toDate())
                        : "-"}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm">
                      <p className="font-medium">{report.divisi}</p>
                      <p className="text-xs text-muted-foreground">{report.line}</p>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm">
                      <p className="font-medium">{report.namaMesin}</p>
                      <p className="text-xs text-muted-foreground">No. {report.nomorMesin}</p>
                    </TableCell>
                    <TableCell className="max-w-xs truncate text-sm">
                      {report.uraianKendala}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <Badge variant="outline" className={meta.badgeClass}>
                        {meta.shortLabel}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <Badge
                        variant="outline"
                        className={
                          report.syncStatus === "synced"
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600"
                            : report.syncStatus === "failed"
                              ? "border-destructive/40 bg-destructive/10 text-destructive"
                              : "border-amber-500/30 bg-amber-500/10 text-amber-700"
                        }
                      >
                        {report.syncStatus === "synced"
                          ? "Synced"
                          : report.syncStatus === "failed"
                            ? "Gagal"
                            : "Pending"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation()
                          setSelectedReportId(report.id)
                        }}
                      >
                        Detail
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {hasMore ? (
        <div className="flex justify-center">
          <Button
            type="button"
            variant="outline"
            onClick={() => void handleLoadMore()}
            disabled={loadingMore}
          >
            {loadingMore ? "Memuat..." : "Muat riwayat lama"}
          </Button>
        </div>
      ) : null}

      <DkmFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        actor={actor}
        machineNames={machineNames}
      />

      <DkmDetailSheet
        report={selectedReport}
        open={Boolean(selectedReport)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setSelectedReportId(null)
        }}
        actor={actor}
        isAdmin={isAdmin}
      />
    </div>
  )
}
