"use client"

import * as React from "react"
import { toast } from "sonner"

import { deleteAparFinding, subscribeAparFindings } from "@/features/apar-management/data/findings-firestore"
import { APAR_PAGE_SIZE, APAR_PAGE_STEP } from "@/features/apar-management/model/constants"
import { APAR_FINDING_CATEGORY_LABELS } from "@/features/apar-management/model/constants"
import type { AparActor, AparFinding } from "@/features/apar-management/model/types"
import { FindingClosureDialog } from "@/features/apar-management/ui/finding-closure-dialog"
import { FindingEditDialog } from "@/features/apar-management/ui/finding-edit-dialog"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { useRole } from "@/lib/hooks/use-role"
import { AdminButton } from "@/features/apar-management/ui/admin-button"

type FindingsTabProps = { projectId: string; actor: AparActor | null }
type FindingFilter = "open" | "closed" | "all"
const dateFormatter = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" })
function formatDate(finding: AparFinding): string { return finding.openedAt ? dateFormatter.format(finding.openedAt.toDate()) : "-" }
function errorMessage(error: unknown): string { return error instanceof Error ? error.message : "Gagal menghapus temuan" }

function FindingsSkeleton() {
  return <div className="space-y-3">{Array.from({ length: 3 }, (_, index) => <div key={index} className="rounded-lg border p-4"><div className="flex justify-between gap-3"><div><Skeleton className="h-5 w-32 motion-reduce:animate-none" /><Skeleton className="mt-2 h-4 w-48 motion-reduce:animate-none" /></div><Skeleton className="h-8 w-24 motion-reduce:animate-none" /></div><div className="mt-4 grid gap-2 sm:grid-cols-2"><Skeleton className="h-4 w-full motion-reduce:animate-none" /><Skeleton className="h-4 w-full motion-reduce:animate-none" /></div><Skeleton className="mt-3 h-4 w-full motion-reduce:animate-none" /><Skeleton className="mt-2 h-4 w-3/4 motion-reduce:animate-none" /></div>)}</div>
}

export function FindingsTab({ projectId, actor }: FindingsTabProps) {
  const { isAdmin } = useRole()
  const [filter, setFilter] = React.useState<FindingFilter>("open")
  const [findings, setFindings] = React.useState<AparFinding[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [retry, setRetry] = React.useState(0)
  const [selectedFinding, setSelectedFinding] = React.useState<AparFinding | null>(null)
  const [closureOpen, setClosureOpen] = React.useState(false)
  const [editingFinding, setEditingFinding] = React.useState<AparFinding | null>(null)
  const [deletingFinding, setDeletingFinding] = React.useState<AparFinding | null>(null)
  const [deletingId, setDeletingId] = React.useState<string | null>(null)
  const [limitCount, setLimitCount] = React.useState(APAR_PAGE_SIZE)

  React.useEffect(() => {
    setLoading(true)
    setError(null)
    return subscribeAparFindings(projectId, filter, (nextFindings) => { setFindings(nextFindings); setLoading(false) }, (nextError) => {
      console.error("APAR findings subscription error:", nextError)
      setError("Data temuan tidak dapat dimuat. Periksa koneksi lalu coba lagi.")
      setLoading(false)
    }, limitCount)
  }, [filter, limitCount, projectId, retry])

  function openClosure(finding: AparFinding) { setSelectedFinding(finding); setClosureOpen(true) }
  async function handleDelete() {
    if (!actor || !deletingFinding) return toast.error("Sesi pengguna belum siap")
    if (!isAdmin) return toast.error("Khusus admin")
    setDeletingId(deletingFinding.id)
    try { await deleteAparFinding({ projectId, findingId: deletingFinding.id, actor }); toast.success("Temuan dihapus"); setDeletingFinding(null) } catch (deleteError) { toast.error(errorMessage(deleteError)) } finally { setDeletingId(null) }
  }

  return <><Card><CardHeader className="gap-4 sm:flex-row sm:items-start sm:justify-between"><div><CardTitle>Temuan APAR</CardTitle><CardDescription>Temuan inspeksi dan laporan lapangan beserta tindak lanjutnya.</CardDescription></div><Select value={filter} onValueChange={(value) => setFilter(value as FindingFilter)}><SelectTrigger className="w-full sm:w-36"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="open">Open</SelectItem><SelectItem value="closed">Closed</SelectItem><SelectItem value="all">All</SelectItem></SelectContent></Select></CardHeader><CardContent className="space-y-3">{error ? <div className="rounded-lg border border-destructive/30 p-4"><p className="text-sm text-destructive">{error}</p><Button className="mt-3 min-h-11" size="sm" onClick={() => setRetry((value) => value + 1)}>Coba lagi</Button></div> : null}{loading ? <FindingsSkeleton /> : null}{!loading && !error && findings.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">{filter === "open" ? "Tidak ada temuan terbuka" : "Tidak ada temuan sesuai filter"}</p> : null}{!loading && !error && findings.length > 0 ? <div className="flex flex-col items-center gap-2 py-2"><p className="text-sm text-muted-foreground">{findings.length} temuan ditampilkan</p>{findings.length >= limitCount ? <Button className="min-h-11" variant="outline" size="sm" onClick={() => setLimitCount((value) => value + APAR_PAGE_STEP)}>Muat lagi</Button> : null}</div> : null}{!loading && !error ? findings.map((finding) => <div key={finding.id} className="min-w-0 rounded-lg border p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="font-medium break-words">{finding.findingNumber}</p><Badge variant="outline" className={finding.status === "open" ? "border-rose-200 bg-rose-500/10 text-rose-700" : "border-emerald-200 bg-emerald-500/10 text-emerald-700"}>{finding.status}</Badge></div><p className="mt-1 text-sm text-muted-foreground break-words">{finding.serialNumber} · {finding.locationId} · {finding.sourceType === "inspection" ? "Inspeksi" : "Laporan"} · {formatDate(finding)}</p></div><div className="flex flex-wrap gap-2">{finding.status === "open" ? <><Button className="min-h-11" size="sm" variant="outline" onClick={() => setEditingFinding(finding)} disabled={!actor || deletingId === finding.id || (!isAdmin && finding.openedBy !== actor?.uid)} title={!isAdmin && finding.openedBy !== actor?.uid ? "Hanya pemilik atau admin" : undefined}>Edit</Button><AdminButton isAdmin={isAdmin} className="min-h-11" size="sm" onClick={() => openClosure(finding)} disabled={!actor || deletingId === finding.id}>Tutup temuan</AdminButton></> : null}<AdminButton isAdmin={isAdmin} className="min-h-11" size="sm" variant="destructive" onClick={() => setDeletingFinding(finding)} disabled={!actor || deletingId === finding.id}>Hapus</AdminButton></div></div><div className="mt-3 grid gap-2 text-sm sm:grid-cols-2"><p><span className="text-muted-foreground">Area:</span> {finding.area}</p><p><span className="text-muted-foreground">Lokasi:</span> {finding.location}</p><p><span className="text-muted-foreground">ID Lokasi:</span> {finding.locationId}</p><p className="sm:col-span-2"><span className="text-muted-foreground">Kategori:</span> {finding.categories.map((category) => APAR_FINDING_CATEGORY_LABELS[category]).join(", ")}</p></div><p className="mt-3 text-sm break-words">{finding.description}</p>{finding.temporaryAction ? <p className="mt-2 text-sm text-muted-foreground break-words">Tindakan sementara: {finding.temporaryAction}</p> : null}{finding.status === "closed" ? <p className="mt-2 text-sm text-muted-foreground break-words">Tindakan perbaikan: {finding.correctiveAction}</p> : null}</div>) : null}</CardContent></Card><FindingClosureDialog projectId={projectId} actor={actor} finding={selectedFinding} open={closureOpen} onOpenChange={setClosureOpen} /><FindingEditDialog projectId={projectId} actor={actor} finding={editingFinding} open={Boolean(editingFinding)} onOpenChange={(open) => { if (!open) setEditingFinding(null) }} /><AlertDialog open={Boolean(deletingFinding)} onOpenChange={(open) => { if (!open && !deletingId) setDeletingFinding(null) }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Hapus temuan?</AlertDialogTitle><AlertDialogDescription>Temuan {deletingFinding?.findingNumber} akan dihapus permanen dari riwayat APAR.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel className="min-h-11" disabled={Boolean(deletingId)}>Tidak</AlertDialogCancel><AlertDialogAction className="min-h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={!actor || Boolean(deletingId)} onClick={() => void handleDelete()}>{deletingId ? "Menghapus..." : "Ya"}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></>
}
