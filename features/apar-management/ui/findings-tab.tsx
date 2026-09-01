"use client"

import * as React from "react"

import { subscribeAparFindings } from "@/features/apar-management/data/findings-firestore"
import { APAR_CHECKLIST_LABELS } from "@/features/apar-management/model/constants"
import type { AparActor, AparFinding } from "@/features/apar-management/model/types"
import { FindingClosureDialog } from "@/features/apar-management/ui/finding-closure-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

type FindingsTabProps = { projectId: string; actor: AparActor | null }
type FindingFilter = "open" | "closed" | "all"
const dateFormatter = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" })

function formatDate(finding: AparFinding): string { return finding.openedAt ? dateFormatter.format(finding.openedAt.toDate()) : "-" }

export function FindingsTab({ projectId, actor }: FindingsTabProps) {
  const [filter, setFilter] = React.useState<FindingFilter>("open")
  const [findings, setFindings] = React.useState<AparFinding[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [selectedFinding, setSelectedFinding] = React.useState<AparFinding | null>(null)
  const [closureOpen, setClosureOpen] = React.useState(false)

  React.useEffect(() => subscribeAparFindings(projectId, filter, (nextFindings) => { setFindings(nextFindings); setError(null); setLoading(false) }, (nextError) => { setError(nextError.message); setLoading(false) }), [filter, projectId])
  function openClosure(finding: AparFinding) { setSelectedFinding(finding); setClosureOpen(true) }

  return <><Card><CardHeader className="gap-4 sm:flex-row sm:items-start sm:justify-between"><div><CardTitle>Temuan APAR</CardTitle><CardDescription>Temuan inspeksi dan laporan lapangan beserta tindak lanjutnya.</CardDescription></div><Select value={filter} onValueChange={(value) => setFilter(value as FindingFilter)}><SelectTrigger className="w-full sm:w-36"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="open">Open</SelectItem><SelectItem value="closed">Closed</SelectItem><SelectItem value="all">All</SelectItem></SelectContent></Select></CardHeader><CardContent className="space-y-3">{error ? <p className="text-sm text-destructive">{error}</p> : null}{loading ? <p className="py-10 text-center text-sm text-muted-foreground">Memuat temuan...</p> : null}{!loading && findings.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">{filter === "open" ? "Tidak ada temuan terbuka" : "Tidak ada temuan sesuai filter"}</p> : null}{findings.map((finding) => <div key={finding.sourceEventId} className="rounded-lg border p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex items-center gap-2"><p className="font-medium">{finding.findingNumber}</p><Badge variant="outline" className={finding.status === "open" ? "border-rose-200 bg-rose-500/10 text-rose-700" : "border-emerald-200 bg-emerald-500/10 text-emerald-700"}>{finding.status}</Badge></div><p className="mt-1 text-sm text-muted-foreground">{finding.aparId} · {finding.sourceType === "inspection" ? "Inspeksi" : "Laporan"} · {formatDate(finding)}</p></div>{finding.status === "open" ? <Button size="sm" onClick={() => openClosure(finding)} disabled={!actor}>Tutup temuan</Button> : null}</div><div className="mt-3 grid gap-2 text-sm sm:grid-cols-2"><p><span className="text-muted-foreground">Lokasi: </span>{finding.area} - {finding.location}</p><p><span className="text-muted-foreground">Kategori: </span>{finding.categories.map((key) => APAR_CHECKLIST_LABELS[key]).join(", ")}</p></div><p className="mt-3 text-sm">{finding.description}</p>{finding.temporaryAction ? <p className="mt-2 text-sm text-muted-foreground">Tindakan sementara: {finding.temporaryAction}</p> : null}{finding.status === "closed" ? <div className="mt-3 border-t pt-3 text-sm"><p><span className="text-muted-foreground">Tindakan perbaikan: </span>{finding.correctiveAction}</p><p className="mt-1"><span className="text-muted-foreground">Catatan penutupan: </span>{finding.closureNotes}</p></div> : null}</div>)}</CardContent></Card><FindingClosureDialog projectId={projectId} actor={actor} finding={selectedFinding} open={closureOpen} onOpenChange={setClosureOpen} /></>
}
