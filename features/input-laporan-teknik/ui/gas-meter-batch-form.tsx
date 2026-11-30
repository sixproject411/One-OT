"use client"

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, BookmarkCheck, Camera, Gauge, Info, Loader2, Plus, RotateCcw, Save, Trash2, X } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useAuth } from "@/lib/firebase/auth-context"
import {
  createCaptureRecord,
  getLatestGasReadingsBefore,
  getNextMeterNumber,
  uploadReportAttachments,
} from "../data/reports-firestore"
import { getJamKerjaFromTime, JAM_KERJA_OPTIONS } from "../lib/jam-kerja"
import { requestSheetSync } from "../lib/sheet-sync-client"
import { captureSchemas } from "../model/capture-schema"

const TEAM_OPTIONS = ["Shift Pak Rudi", "Shift Pak Imam", "Shift Pak Alvin", "Repair", "Packing", "Utility", "WWTP"]

export const GAS_LOCATION_OPTIONS = [
  "Main Line Gas PGN",
  "Main Line Gas CNG",
  "Gas A Line 09",
  "Gas A Line 18",
  "Gas B Line 18",
  "Gas A Line 19",
  "Gas B Line 19",
  "Gas A Line 20",
  "Gas B Line 20",
  "Gas A Line 21",
  "Gas A Line 22",
  "Gas A Line 23",
  "Gas A Line 24",
  "Gas B Line 24",
] as const

interface GasBatchRow {
  id: string
  location: string
  custom: boolean
  reading: string
  photo: File | null
}

const GAS_BATCH_DRAFT_KEY = "laporan-teknik-gas-batch-draft:v1"

interface GasBatchDraft {
  dateTime: string
  technician: string
  timKerja: string
  jamKerja: string
  rows: Array<Omit<GasBatchRow, "photo">>
  savedAt: string
}

function readGasBatchDraft(): GasBatchDraft | null {
  if (typeof window === "undefined") return null
  try {
    const raw = window.localStorage.getItem(GAS_BATCH_DRAFT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<GasBatchDraft>
    if (!parsed || !Array.isArray(parsed.rows)) return null
    return parsed as GasBatchDraft
  } catch {
    return null
  }
}

function writeGasBatchDraft(draft: GasBatchDraft): boolean {
  if (typeof window === "undefined") return false
  try {
    window.localStorage.setItem(GAS_BATCH_DRAFT_KEY, JSON.stringify(draft))
    return true
  } catch {
    return false
  }
}

function clearGasBatchDraft(): void {
  if (typeof window === "undefined") return
  try {
    window.localStorage.removeItem(GAS_BATCH_DRAFT_KEY)
  } catch {
    // ignore storage errors
  }
}

function currentDateTime() {
  const now = new Date()
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset())
  return now.toISOString().slice(0, 16)
}

function initialRows(): GasBatchRow[] {
  return GAS_LOCATION_OPTIONS.map((location, index) => ({
    id: `gas-default-${index}`,
    location,
    custom: false,
    reading: "",
    photo: null,
  }))
}

export function GasMeterBatchForm() {
  const router = useRouter()
  const { user, userProfile } = useAuth()
  const [dateTime, setDateTime] = useState(currentDateTime)
  const [technician, setTechnician] = useState("")
  const [timKerja, setTimKerja] = useState("")
  const [jamKerja, setJamKerja] = useState<string>(() => getJamKerjaFromTime(currentDateTime()))
  const [rows, setRows] = useState<GasBatchRow[]>(initialRows)
  const [lastReadings, setLastReadings] = useState<Record<string, number>>({})
  const [loadingLast, setLoadingLast] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveProgress, setSaveProgress] = useState<{ done: number; total: number } | null>(null)
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null)
  const draftLoadedRef = useRef(false)
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({})

  useEffect(() => {
    if (draftLoadedRef.current) return
    draftLoadedRef.current = true
    const draft = readGasBatchDraft()
    if (!draft) return
    if (draft.dateTime) setDateTime(draft.dateTime)
    if (draft.technician) setTechnician(draft.technician)
    if (draft.timKerja) setTimKerja(draft.timKerja)
    if (draft.jamKerja) setJamKerja(draft.jamKerja)
    if (draft.rows.length > 0) {
      setRows(draft.rows.map((row) => ({ ...row, photo: null })))
    }
    setDraftSavedAt(draft.savedAt || new Date().toISOString())
  }, [])

  function handleSaveTemporary() {
    const savedAt = new Date().toISOString()
    const ok = writeGasBatchDraft({
      dateTime,
      technician,
      timKerja,
      jamKerja,
      rows: rows.map(({ photo: _photo, ...rest }) => rest),
      savedAt,
    })
    if (!ok) {
      toast.error("Gagal menyimpan draft sementara di browser.")
      return
    }
    setDraftSavedAt(savedAt)
    toast.success(
      `Tersimpan sementara (${filledRows.length} titik terisi). Data aman saat pindah antar meteran dan belum dikirim ke Google Sheet.`
    )
  }

  function handleResetDraft() {
    clearGasBatchDraft()
    setDraftSavedAt(null)
    const now = currentDateTime()
    setDateTime(now)
    setJamKerja(getJamKerjaFromTime(now))
    setRows(initialRows())
    toast.success("Draft sementara dihapus.")
  }

  useEffect(() => {
    const defaultName = userProfile?.fullName ?? user?.email ?? ""
    if (defaultName) {
      setTechnician((current) => current || defaultName)
    }
  }, [user, userProfile])

  useEffect(() => {
    if (!dateTime) return
    let active = true
    setLoadingLast(true)
    getLatestGasReadingsBefore(dateTime)
      .then((map) => {
        if (active) setLastReadings(map)
      })
      .catch((error) => {
        console.error("Gagal memuat pembacaan gas terakhir:", error)
      })
      .finally(() => {
        if (active) setLoadingLast(false)
      })
    return () => {
      active = false
    }
  }, [dateTime])

  function updateRow(id: string, patch: Partial<GasBatchRow>) {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)))
  }

  function addCustomRow() {
    setRows((current) => [
      ...current,
      {
        id: `gas-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        location: "",
        custom: true,
        reading: "",
        photo: null,
      },
    ])
  }

  function removeCustomRow(id: string) {
    setRows((current) => current.filter((row) => row.id !== id))
  }

  const filledRows = useMemo(
    () => rows.filter((row) => row.reading.trim() !== ""),
    [rows]
  )

  const totalUsage = useMemo(() => {
    let sum = 0
    for (const row of filledRows) {
      const value = Number(row.reading)
      if (!Number.isFinite(value)) continue
      const prev = lastReadings[row.location.trim().toLowerCase()]
      if (typeof prev === "number" && value >= prev) {
        sum += value - prev
      }
    }
    return Math.round(sum * 100) / 100
  }, [filledRows, lastReadings])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!dateTime) {
      toast.error("Tanggal dan jam wajib diisi.")
      return
    }
    if (!technician.trim()) {
      toast.error("Nama petugas pencatat wajib diisi.")
      return
    }
    if (filledRows.length === 0) {
      toast.error("Isi minimal 1 angka pembacaan meteran gas sebelum menyimpan.")
      return
    }

    for (const row of filledRows) {
      const loc = row.location.trim()
      if (!loc) {
        toast.error("Nama lokasi/titik meteran gas wajib diisi untuk baris yang ada angkanya.")
        return
      }
      const reading = Number(row.reading)
      if (!Number.isFinite(reading) || reading < 0) {
        toast.error(`Angka pembacaan tidak valid untuk ${loc}.`)
        return
      }
      const prev = lastReadings[loc.toLowerCase()]
      if (typeof prev === "number" && reading < prev) {
        toast.error(`${loc}: angka pembacaan (${reading}) lebih kecil dari pencatatan terakhir (${prev} M3).`)
        return
      }
    }

    const actor = {
      uid: user?.uid ?? "",
      name: userProfile?.fullName ?? user?.email ?? "User",
    }

    setSaving(true)
    setSaveProgress({ done: 0, total: filledRows.length })
    let savedCount = 0

    try {
      const latestMap = await getLatestGasReadingsBefore(dateTime)

      for (const row of filledRows) {
        const location = row.location.trim()
        const reading = Number(row.reading)
        const prev = latestMap[location.toLowerCase()]
        const usage = typeof prev === "number" ? Math.round((reading - prev) * 1000) / 1000 : 0
        const nomorMeter = await getNextMeterNumber(dateTime, "gas-meter")

        const parsed = captureSchemas["gas-meter"].safeParse({
          type: "gas-meter",
          dateTime,
          line: location,
          area: "",
          technician: technician.trim(),
          jamKerja,
          timKerja: timKerja.trim(),
          nomorMeter,
          meterName: location,
          reading,
          usage,
          unit: "M3",
        })

        if (!parsed.success) {
          throw new Error(`${location}: ${parsed.error.issues[0]?.message ?? "Data tidak valid."}`)
        }

        let attachments: Awaited<ReturnType<typeof uploadReportAttachments>> = []
        if (row.photo) {
          const uploadId =
            typeof crypto !== "undefined" && "randomUUID" in crypto
              ? crypto.randomUUID()
              : `${Date.now()}-${Math.random().toString(36).slice(2)}`
          attachments = await uploadReportAttachments(uploadId, [row.photo], "meter")
        }

        await createCaptureRecord(
          {
            type: "gas-meter",
            dateTime: parsed.data.dateTime,
            line: parsed.data.line,
            area: "",
            machineId: location,
            machineName: location,
            description: `Pembacaan meter: ${parsed.data.reading} M3 (pemakaian ${parsed.data.usage} M3)`,
            technician: parsed.data.technician,
            recordData: {
              nomorMeter: parsed.data.nomorMeter,
              meterName: location,
              reading: parsed.data.reading,
              usage: parsed.data.usage,
              unit: "M3",
              timKerja: parsed.data.timKerja,
              jamKerja: parsed.data.jamKerja,
            },
            actor,
          },
          attachments
        )

        savedCount += 1
        setSaveProgress({ done: savedCount, total: filledRows.length })
      }

      // Sinkron ke Google Sheet cukup sekali setelah seluruh titik tersimpan permanen.
      clearGasBatchDraft()
      setDraftSavedAt(null)
      void requestSheetSync(user)
      toast.success(`${savedCount} pencatatan meteran gas berhasil disimpan permanen & disinkronkan.`)
      router.push("/projects/input-laporan-teknik")
    } catch (error) {
      console.error(error)
      toast.error(
        error instanceof Error
          ? error.message
          : `Gagal menyimpan pencatatan gas (${savedCount}/${filledRows.length} tersimpan).`
      )
    } finally {
      setSaving(false)
      setSaveProgress(null)
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="outline" size="sm" asChild className="gap-2">
          <Link href="/projects/input-laporan-teknik">
            <ArrowLeft className="h-4 w-4" />
            Kembali ke daftar laporan
          </Link>
        </Button>
        <Badge variant="outline" className="gap-1.5 text-xs">
          <Gauge className="h-3.5 w-3.5" />
          Mode Ronde / Batch · Satuan M3
        </Badge>
      </div>

      <Card className="shadow-sm">
        <CardHeader className="border-b bg-muted/20">
          <CardTitle className="text-xl">Input Meteran Gas (Batch / Ronde)</CardTitle>
          <CardDescription>
            Isi informasi ronde sekali di atas, lalu masukkan angka pembacaan pada titik meteran yang dicek. Titik yang dikosongkan tidak ikut disimpan; foto bersifat opsional.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-6">
          {draftSavedAt && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
              <div className="flex items-start gap-2.5">
                <BookmarkCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
                <div>
                  <p className="font-medium">
                    Draft tersimpan sementara ({new Date(draftSavedAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })})
                  </p>
                  <p className="text-xs text-sky-800/80">
                    Belum tersimpan permanen &amp; belum disinkron ke Google Sheet. Lanjutkan pengisian titik berikutnya, lalu klik Simpan Permanen setelah selesai.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleResetDraft}
                disabled={saving}
                className="gap-1.5 border-sky-300 bg-white text-xs text-sky-900 hover:bg-sky-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Hapus draft
              </Button>
            </div>
          )}
          <form onSubmit={handleSubmit} className="space-y-6">
            <section className="space-y-4 rounded-xl border bg-muted/10 p-4">
              <div className="flex items-center gap-2">
                <Info className="h-4 w-4 text-muted-foreground" />
                <h3 className="text-sm font-semibold">Informasi ronde pencatatan</h3>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-2">
                  <Label htmlFor="batch-dateTime">Tanggal dan jam</Label>
                  <Input
                    id="batch-dateTime"
                    type="datetime-local"
                    value={dateTime}
                    onChange={(event) => {
                      setDateTime(event.target.value)
                      setJamKerja(getJamKerjaFromTime(event.target.value))
                    }}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="batch-technician">Petugas pencatat</Label>
                  <Input
                    id="batch-technician"
                    value={technician}
                    onChange={(event) => setTechnician(event.target.value)}
                    placeholder="Nama petugas"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="batch-timKerja">Tim kerja</Label>
                  <Select value={timKerja} onValueChange={setTimKerja}>
                    <SelectTrigger id="batch-timKerja" className="w-full">
                      <SelectValue placeholder="Pilih tim kerja" />
                    </SelectTrigger>
                    <SelectContent>
                      {Array.from(new Set([...TEAM_OPTIONS, timKerja].filter(Boolean))).map((value) => (
                        <SelectItem key={value} value={value}>{value}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="batch-jamKerja">Jam Kerja</Label>
                  <Select value={jamKerja} onValueChange={setJamKerja}>
                    <SelectTrigger id="batch-jamKerja" className="w-full">
                      <SelectValue placeholder="Pilih jam kerja" />
                    </SelectTrigger>
                    <SelectContent>
                      {JAM_KERJA_OPTIONS.map((value) => (
                        <SelectItem key={value} value={value}>{value}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </section>

            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">Daftar Titik Meteran Gas</h3>
                  <p className="text-xs text-muted-foreground">
                    {loadingLast
                      ? "Memuat pembacaan terakhir..."
                      : "Pemakaian (M3) dihitung otomatis dari pencatatan terakhir tiap titik."}
                  </p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={addCustomRow} className="gap-1.5">
                  <Plus className="h-3.5 w-3.5" />
                  Tambah titik lain
                </Button>
              </div>

              <div className="space-y-2">
                {rows.map((row) => {
                  const prev = lastReadings[row.location.trim().toLowerCase()]
                  const parsed = row.reading.trim() === "" ? Number.NaN : Number(row.reading)
                  const hasPrev = typeof prev === "number"
                  const usage = Number.isFinite(parsed) && hasPrev ? Math.round((parsed - prev) * 1000) / 1000 : null
                  const isLower = usage !== null && usage < 0

                  return (
                    <div
                      key={row.id}
                      className={`grid items-center gap-3 rounded-lg border p-3 transition-colors sm:grid-cols-[minmax(180px,1.4fr)_110px_140px_110px_auto] ${
                        isLower
                          ? "border-destructive/50 bg-destructive/5"
                          : row.reading.trim()
                            ? "border-primary/30 bg-primary/[0.03]"
                            : "bg-card"
                      }`}
                    >
                      <div className="min-w-0">
                        {row.custom ? (
                          <Input
                            value={row.location}
                            onChange={(event) => updateRow(row.id, { location: event.target.value })}
                            placeholder="Nama titik meteran gas"
                            className="h-9"
                          />
                        ) : (
                          <p className="truncate text-sm font-medium">{row.location}</p>
                        )}
                      </div>

                      <div className="text-xs text-muted-foreground">
                        <span className="sm:hidden">Terakhir: </span>
                        <span className="font-mono font-medium text-foreground">
                          {hasPrev ? `${prev} M3` : "-"}
                        </span>
                      </div>

                      <div>
                        <Input
                          type="number"
                          min="0"
                          step="any"
                          value={row.reading}
                          onChange={(event) => updateRow(row.id, { reading: event.target.value })}
                          placeholder="Angka (M3)"
                          aria-label={`Pembacaan ${row.location || "titik baru"}`}
                          className="h-9 font-mono"
                        />
                      </div>

                      <div className="text-xs">
                        <span className="sm:hidden text-muted-foreground">Pemakaian: </span>
                        {usage === null ? (
                          <span className="text-muted-foreground">-</span>
                        ) : isLower ? (
                          <span className="font-semibold text-destructive">{usage} M3</span>
                        ) : (
                          <span className="font-semibold text-emerald-700">+{usage} M3</span>
                        )}
                      </div>

                      <div className="flex items-center justify-end gap-1.5">
                        <input
                          ref={(el) => { fileInputRefs.current[row.id] = el }}
                          type="file"
                          accept="image/*"
                          capture="environment"
                          className="hidden"
                          onChange={(event) => {
                            const file = event.target.files?.[0] ?? null
                            updateRow(row.id, { photo: file })
                            event.target.value = ""
                          }}
                        />
                        {row.photo ? (
                          <Badge variant="secondary" className="gap-1 pr-1 text-[11px]">
                            <Camera className="h-3 w-3" />
                            <span className="max-w-[70px] truncate">{row.photo.name}</span>
                            <button
                              type="button"
                              onClick={() => updateRow(row.id, { photo: null })}
                              className="rounded-full p-0.5 hover:bg-muted"
                              aria-label="Hapus foto"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </Badge>
                        ) : (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => fileInputRefs.current[row.id]?.click()}
                            className="h-8 gap-1.5 px-2.5 text-xs"
                            title="Tambah foto (opsional)"
                          >
                            <Camera className="h-3.5 w-3.5" />
                            Foto
                          </Button>
                        )}
                        {row.custom && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => removeCustomRow(row.id)}
                            aria-label="Hapus baris"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/20 p-4">
              <div className="text-sm">
                <span className="text-muted-foreground">Terisi: </span>
                <span className="font-semibold text-foreground">{filledRows.length}</span>
                <span className="text-muted-foreground"> dari {rows.length} titik</span>
                {filledRows.length > 0 && (
                  <>
                    <span className="mx-2 text-muted-foreground">·</span>
                    <span className="text-muted-foreground">Total pemakaian: </span>
                    <span className="font-semibold text-emerald-700">{totalUsage} M3</span>
                  </>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="outline" asChild disabled={saving}>
                  <Link href="/projects/input-laporan-teknik">Batal</Link>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleSaveTemporary}
                  disabled={saving}
                  className="gap-2"
                >
                  <BookmarkCheck className="h-4 w-4" />
                  Simpan Sementara
                </Button>
                <Button type="submit" disabled={saving || filledRows.length === 0} className="gap-2">
                  {saving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {saveProgress ? `Menyimpan ${saveProgress.done}/${saveProgress.total}...` : "Menyimpan..."}
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" />
                      Simpan Permanen ({filledRows.length})
                    </>
                  )}
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
