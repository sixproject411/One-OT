"use client"

import * as React from "react"
import { ArrowLeft, CalendarCheck, ExternalLink, LogIn, MapPin, Play, ScanLine, TriangleAlert } from "lucide-react"
import { notFound, useRouter } from "next/navigation"

import { getAparAsset } from "@/features/apar-management/data/assets-firestore"
import { getAparPublicPath } from "@/features/apar-management/data/qr"
import { getExpiryRemaining } from "@/features/apar-management/model/expiry"
import { APAR_TUTORIAL_VIDEO_SOURCE, APAR_TUTORIAL_VIDEO_TITLE, getAparTutorialEmbedUrl, getAparTutorialThumbnailUrl, getAparTutorialWatchUrl } from "@/features/apar-management/model/constants"
import { InspectionForm } from "@/features/apar-management/ui/inspection-form"
import { RelocationForm } from "@/features/apar-management/ui/relocation-form"
import { ReportForm } from "@/features/apar-management/ui/report-form"
import { AparScannerDialog } from "@/features/apar-management/ui/apar-scanner-dialog"
import type { AparAsset, AparActor } from "@/features/apar-management/model/types"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useAuth } from "@/lib/firebase/auth-context"

type AparPublicClientProps = { projectId: string; serialNumber: string }

function formatTimestamp(value: AparAsset["lastInspectionAt"]) {
  return value ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(value.toDate()) : "Belum ada"
}

function complianceLabel(value: AparAsset["complianceStatus"]) {
  return { unknown: "Belum dijadwalkan", on_time: "Tepat waktu", due_soon: "Segera jatuh tempo", overdue: "Terlambat" }[value]
}

export function AparPublicClient({ projectId, serialNumber }: AparPublicClientProps) {
  const { user, userProfile } = useAuth()
  const router = useRouter()
  const [scanOpen, setScanOpen] = React.useState(false)
  const [asset, setAsset] = React.useState<AparAsset | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<Error | null>(null)
  const [form, setForm] = React.useState<"inspection" | "report" | "relocation" | null>(null)
  const [tutorialPlaying, setTutorialPlaying] = React.useState(false)
  const [refresh, setRefresh] = React.useState(0)

  React.useEffect(() => {
    let cancelled = false

    void getAparAsset(projectId, serialNumber).then(({ data, error }) => {
      if (cancelled) return
      setAsset(data?.serialNumber === serialNumber ? data : null)
      setError(error)
      setLoading(false)
    })

    return () => { cancelled = true }
  }, [serialNumber, projectId, refresh])

  if (error) throw error
  if (!loading && !asset) notFound()
  if (!asset) return <main className="mx-auto min-h-screen w-full max-w-xl px-4 py-6 sm:px-6" />

  function closeForm() {
    setForm(null)
    setRefresh((value) => value + 1)
  }

  const actor: AparActor | null = user ? { uid: user.uid, name: userProfile?.fullName ?? user.displayName ?? user.email ?? "Pengguna", email: user.email ?? "" } : null
  const inactive = asset.assetStatus !== "active"

  return (
    <main className="mx-auto min-h-screen w-full max-w-xl px-4 py-6 sm:px-6">
      <div className="space-y-4">
        {user ? <Button variant="ghost" size="sm" className="w-fit" onClick={() => router.push("/projects/apar-management")}><ArrowLeft className="mr-2 h-4 w-4" />Kembali ke UPA APAR Management</Button> : null}
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">APAR Management</p>
        <Card className="overflow-hidden">
          <CardHeader className="gap-3 border-b bg-muted/30">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><p className="font-mono text-3xl font-bold tracking-tight">{asset.serialNumber}</p><p className="mt-1 text-sm text-muted-foreground">ID Lokasi: {asset.locationId}</p><CardTitle className="mt-1 text-base font-medium">{asset.type} · {asset.capacity} kg</CardTitle></div>
              <Badge variant={asset.assetStatus === "active" ? "default" : "secondary"}>{asset.assetStatus}</Badge>
            </div>
            <Badge variant="outline" className="w-fit">{complianceLabel(asset.complianceStatus)}</Badge>
          </CardHeader>
          <CardContent className="space-y-4 pt-5">
            <div className="flex gap-3"><MapPin className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" /><div><p className="text-sm text-muted-foreground">Lokasi saat ini</p><p className="font-medium break-words">{asset.currentArea} · {asset.currentLocation}</p></div></div>
            <div className="flex gap-3"><CalendarCheck className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" /><div><p className="text-sm text-muted-foreground">Inspeksi terakhir</p><p className="font-medium">{formatTimestamp(asset.lastInspectionAt)}</p></div></div>
            <div className="flex gap-3"><TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" /><div><p className="text-sm text-muted-foreground">Hasil saat ini</p><p className="font-medium">{asset.lastResult ?? "Belum ada"}</p></div></div>
            <div className="flex gap-3"><CalendarCheck className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" /><div><p className="text-sm text-muted-foreground">Tgl Exp</p><p className="font-medium">{asset.expiryDate ? `${new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" }).format(asset.expiryDate.toDate())} · ${getExpiryRemaining(asset.expiryDate.toDate()).label}` : "—"}</p></div></div>
            <div className="rounded-lg border p-3">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Berat</p>
              <div className="mt-2 grid grid-cols-3 gap-2 text-sm">
                <div><p className="text-muted-foreground">Kosong</p><p className="font-medium">{asset.emptyWeightKg != null ? `${asset.emptyWeightKg.toFixed(2)} kg` : "—"}</p></div>
                <div><p className="text-muted-foreground">Netto</p><p className="font-medium">isi saat inspeksi</p></div>
                <div><p className="text-muted-foreground">Brutto</p><p className="font-medium">auto kosong+netto</p></div>
              </div>
              {asset.emptyWeightKg == null ? <p className="mt-2 text-xs text-amber-800">Berat kosong belum diisi.</p> : null}
            </div>
          </CardContent>
        </Card>
        {inactive ? <p className="rounded-lg border border-amber-200 bg-amber-500/5 p-3 text-sm text-amber-800">APAR tidak aktif. Aksi lapangan tidak tersedia.</p> : null}
        {!asset.expiryDate ? <p className="rounded-lg border border-amber-200 bg-amber-500/5 p-3 text-sm text-amber-800">Tgl Exp belum diisi. Lengkapi di Detail APAR.</p> : null}
        <Card>
          <CardHeader>
            <CardTitle>Tata cara menggunakan APAR</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {tutorialPlaying ? (
              <div className="aspect-video overflow-hidden rounded-lg bg-black">
                <iframe
                  className="h-full w-full"
                  src={getAparTutorialEmbedUrl()}
                  title={APAR_TUTORIAL_VIDEO_TITLE}
                  loading="lazy"
                  allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            ) : (
              <button
                type="button"
                className="relative aspect-video w-full overflow-hidden rounded-lg bg-muted bg-cover bg-center text-white"
                style={{ backgroundImage: `url(${getAparTutorialThumbnailUrl()})` }}
                onClick={() => setTutorialPlaying(true)}
                aria-label={`Putar ${APAR_TUTORIAL_VIDEO_TITLE}`}
              >
                <span className="absolute inset-0 bg-black/45" />
                <span className="relative flex h-full flex-col items-center justify-center gap-2 p-4">
                  <span className="flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground"><Play className="ml-0.5 h-6 w-6 fill-current" /></span>
                  <span className="text-center text-sm font-medium">Putar tutorial penggunaan APAR</span>
                </span>
              </button>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
              <span>Sumber: {APAR_TUTORIAL_VIDEO_SOURCE}</span>
              <a className="inline-flex min-h-11 items-center gap-1 text-primary underline-offset-4 hover:underline" href={getAparTutorialWatchUrl()} target="_blank" rel="noreferrer">
                Tonton di YouTube <ExternalLink className="h-4 w-4" />
              </a>
            </div>
          </CardContent>
        </Card>
        <div className="grid gap-3">
          <Button className="min-h-11" variant="outline" onClick={() => setScanOpen(true)}><ScanLine className="mr-2 h-4 w-4" />Scan QR</Button>
          {user ? (
            <>
              <Button className="min-h-14 w-full" disabled={inactive || !asset.expiryDate} onClick={() => setForm("inspection")}>Inspection Berkala</Button>
              <Button className="min-h-14 w-full" variant="outline" disabled={inactive || !asset.expiryDate} onClick={() => setForm("report")}>Report Temuan</Button>
              <Button className="min-h-14 w-full" variant="outline" disabled={inactive} onClick={() => setForm("relocation")}>Update Lokasi</Button>
            </>
          ) : (
            <Button className="min-h-14 w-full" onClick={() => router.push(`/auth/login?from=${encodeURIComponent(getAparPublicPath(asset.serialNumber))}`)}>
              <LogIn className="mr-2 h-4 w-4" />Login untuk Inspeksi / Lapor
            </Button>
          )}
        </div>
      </div>
      {user ? (
        <>
          <InspectionForm projectId={projectId} actor={actor} asset={asset} open={form === "inspection"} onOpenChange={(open) => { if (open) setForm("inspection"); else closeForm() }} />
          <ReportForm projectId={projectId} actor={actor} asset={asset} open={form === "report"} onOpenChange={(open) => { if (open) setForm("report"); else closeForm() }} />
          <RelocationForm projectId={projectId} actor={actor} asset={asset} open={form === "relocation"} onOpenChange={(open) => { if (open) setForm("relocation"); else closeForm() }} />
        </>
      ) : null}
      <AparScannerDialog open={scanOpen} onOpenChange={setScanOpen} onScanned={(id) => { setScanOpen(false); router.push(getAparPublicPath(id)) }} />
    </main>
  )
}
