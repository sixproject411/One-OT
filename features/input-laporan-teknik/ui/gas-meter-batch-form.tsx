"use client"

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  BookmarkCheck,
  Camera,
  Droplets,
  Gauge,
  Info,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
  Zap,
} from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useAuth } from "@/lib/firebase/auth-context"
import { cn } from "@/lib/utils"
import {
  createCaptureRecord,
  getLatestMeterReadingsBefore,
  getNextMeterNumber,
  uploadReportAttachments,
} from "../data/reports-firestore"
import { getJamKerjaFromTime, JAM_KERJA_OPTIONS } from "../lib/jam-kerja"
import { requestSheetSync } from "../lib/sheet-sync-client"
import { captureSchemas } from "../model/capture-schema"
import type { MeterRecordType } from "../model/types"
import { DateTime24Input } from "./datetime-24-input"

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

export const ELECTRICITY_LOCATION_OPTIONS = [
  "Meteran gardu pln LWBP 1",
  "Meteran gardu pln LWBP 2",
  "Meteran gardu pln WBP",
  "Meteran mdp LWBP",
  "Meteran mdp WBP",
  "SDP L 9 tarif 1",
  "SDP L 9 tarif 2",
  "SDP L 18 tarif 1",
  "SDP L 18 tarif 2",
  "SDP L 19 tarif 1",
  "SDP L 20 tarif 1",
  "SDP L 20 tarif 2",
  "SDP L 21–22 tarif 1",
  "SDP L 21–22 tarif 2",
  "SDP L 23–24 tarif 1",
  "SDP L 23–24 tarif 2",
  "SDP Utility tarif 1",
  "SDP Utility tarif 2",
  "SDP BM-ATM L 19–24 tarif 1",
  "SDP BM-ATM L 19–24 tarif 2",
  "Panel AHU 2 tarif 1",
  "Panel AHU 2 tarif 2",
  "Panel AHU 3 tarif 1",
  "Panel AHU 3 tarif 2",
  "SDP Gudang baru",
] as const

export const WATER_LOCATION_OPTIONS = [
  "Flow Meter Air Umum",
  "Flow Meter Air Sumur 1",
  "Flow Meter Air Sumur 2",
  "Flow Meter Air Tandon",
  "Flow Meter Influent",
  "Flow Meter Efluent",
  "Flow Meter STP Inlet",
  "Flow Meter STP Outlet",
] as const

const METER_BATCH_CONFIG: Record<
  MeterRecordType,
  {
    title: string
    label: string
    unit: string
    draftKey: string
    locations: readonly string[]
    icon: typeof Gauge
    bar: string
    iconWrap: string
    progressBar: string
  }
> = {
  "gas-meter": {
    title: "Input Meteran Gas (Batch / Ronde)",
    label: "meteran gas",
    unit: "M3",
    draftKey: "laporan-teknik-gas-batch-draft:v1",
    locations: GAS_LOCATION_OPTIONS,
    icon: Gauge,
    bar: "from-orange-500 to-amber-500",
    iconWrap: "border-orange-200 bg-orange-50 text-orange-700",
    progressBar: "bg-orange-500",
  },
  "electricity-meter": {
    title: "Input Meteran Listrik (Batch / Ronde)",
    label: "meteran listrik",
    unit: "kWh",
    draftKey: "laporan-teknik-electricity-batch-draft:v1",
    locations: ELECTRICITY_LOCATION_OPTIONS,
    icon: Zap,
    bar: "from-amber-500 to-yellow-500",
    iconWrap: "border-amber-200 bg-amber-50 text-amber-800",
    progressBar: "bg-amber-500",
  },
  "water-meter": {
    title: "Input Meteran Air (Batch / Ronde)",
    label: "meteran air",
    unit: "M3",
    draftKey: "laporan-teknik-water-batch-draft:v1",
    locations: WATER_LOCATION_OPTIONS,
    icon: Droplets,
    bar: "from-cyan-500 to-sky-500",
    iconWrap: "border-cyan-200 bg-cyan-50 text-cyan-700",
    progressBar: "bg-cyan-500",
  },
}

interface MeterBatchRow {
  id: string
  location: string
  custom: boolean
  reading: string
  ph: string
  debit: string
  photo: File | null
}

interface MeterBatchDraft {
  dateTime: string
  technician: string
  timKerja: string
  jamKerja: string
  rows: Array<Omit<MeterBatchRow, "photo">>
  savedAt: string
}

function readMeterBatchDraft(key: string): MeterBatchDraft | null {
  if (typeof window === "undefined") return null
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<MeterBatchDraft>
    if (!parsed || !Array.isArray(parsed.rows)) return null
    return parsed as MeterBatchDraft
  } catch {
    return null
  }
}

function writeMeterBatchDraft(key: string, draft: MeterBatchDraft): boolean {
  if (typeof window === "undefined") return false
  try {
    window.localStorage.setItem(key, JSON.stringify(draft))
    return true
  } catch {
    return false
  }
}

function clearMeterBatchDraft(key: string): void {
  if (typeof window === "undefined") return
  try {
    window.localStorage.removeItem(key)
  } catch {
    // ignore storage errors
  }
}

function currentDateTime() {
  const now = new Date()
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset())
  return now.toISOString().slice(0, 16)
}

function initialRows(type: MeterRecordType): MeterBatchRow[] {
  return METER_BATCH_CONFIG[type].locations.map((location, index) => ({
    id: `${type}-default-${index}`,
    location,
    custom: false,
    reading: "",
    ph: "",
    debit: "",
    photo: null,
  }))
}

export function MeterBatchForm({ type }: { type: MeterRecordType }) {
  const config = METER_BATCH_CONFIG[type]
  const isWater = type === "water-meter"
  const Icon = config.icon

  const router = useRouter()
  const { user, userProfile } = useAuth()
  const [dateTime, setDateTime] = useState(currentDateTime)
  const [technician, setTechnician] = useState("")
  const [timKerja, setTimKerja] = useState("")
  const [jamKerja, setJamKerja] = useState<string>(() => getJamKerjaFromTime(currentDateTime()))
  const [rows, setRows] = useState<MeterBatchRow[]>(() => initialRows(type))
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
    const draft = readMeterBatchDraft(config.draftKey)
    if (!draft) return
    if (draft.dateTime) setDateTime(draft.dateTime)
    if (draft.technician) setTechnician(draft.technician)
    if (draft.timKerja) setTimKerja(draft.timKerja)
    if (draft.jamKerja) setJamKerja(draft.jamKerja)
    if (draft.rows.length > 0) {
      setRows(draft.rows.map((row) => ({
        ...row,
        ph: row.ph ?? "",
        debit: row.debit ?? "",
        photo: null,
      })))
    }
    setDraftSavedAt(draft.savedAt || new Date().toISOString())
  }, [config.draftKey])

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
    getLatestMeterReadingsBefore(type, dateTime)
      .then((map) => {
        if (active) setLastReadings(map)
      })
      .catch((error) => {
        console.error(`Gagal memuat pembacaan ${config.label} terakhir:`, error)
      })
      .finally(() => {
        if (active) setLoadingLast(false)
      })
    return () => {
      active = false
    }
  }, [config.label, dateTime, type])

  function updateRow(id: string, patch: Partial<MeterBatchRow>) {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)))
  }

  function addCustomRow() {
    setRows((current) => [
      ...current,
      {
        id: `${type}-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        location: "",
        custom: true,
        reading: "",
        ph: "",
        debit: "",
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

  function handleSaveTemporary() {
    const savedAt = new Date().toISOString()
    const ok = writeMeterBatchDraft(config.draftKey, {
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
    clearMeterBatchDraft(config.draftKey)
    setDraftSavedAt(null)
    const now = currentDateTime()
    setDateTime(now)
    setJamKerja(getJamKerjaFromTime(now))
    setRows(initialRows(type))
    toast.success("Draft sementara dihapus.")
  }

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
      toast.error(`Isi minimal 1 angka pembacaan ${config.label} sebelum menyimpan.`)
      return
    }

    for (const row of filledRows) {
      const loc = row.location.trim()
      if (!loc) {
        toast.error(`Nama lokasi/titik ${config.label} wajib diisi untuk baris yang ada angkanya.`)
        return
      }
      const reading = Number(row.reading)
      if (!Number.isFinite(reading) || reading < 0) {
        toast.error(`Angka pembacaan tidak valid untuk ${loc}.`)
        return
      }
      const prev = lastReadings[loc.toLowerCase()]
      if (typeof prev === "number" && reading < prev) {
        toast.error(`${loc}: angka pembacaan (${reading}) lebih kecil dari pencatatan terakhir (${prev} ${config.unit}).`)
        return
      }
      if (isWater && row.ph.trim() !== "") {
        const phVal = Number(row.ph)
        if (!Number.isFinite(phVal) || phVal < 0 || phVal > 14) {
          toast.error(`${loc}: nilai pH harus antara 0 sampai 14.`)
          return
        }
      }
      if (isWater && row.debit.trim() !== "") {
        const debitVal = Number(row.debit)
        if (!Number.isFinite(debitVal) || debitVal < 0) {
          toast.error(`${loc}: nilai debit tidak boleh negatif.`)
          return
        }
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
      const latestMap = await getLatestMeterReadingsBefore(type, dateTime)

      for (const row of filledRows) {
        const location = row.location.trim()
        const reading = Number(row.reading)
        const prev = latestMap[location.toLowerCase()]
        const usage = typeof prev === "number" ? Math.round((reading - prev) * 1000) / 1000 : 0
        const nomorMeter = await getNextMeterNumber(dateTime, type)
        const ph = isWater && row.ph.trim() !== "" ? Number(row.ph) : undefined
        const debit = isWater && row.debit.trim() !== "" ? Number(row.debit) : undefined

        const parsed = captureSchemas[type].safeParse({
          type,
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
          unit: config.unit,
          ...(isWater ? { ph, debit } : {}),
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

        const waterExtras = [
          ph !== undefined ? `pH ${ph}` : "",
          debit !== undefined ? `Debit ${debit}` : "",
        ].filter(Boolean)
        const description = `Pembacaan meter: ${parsed.data.reading} ${config.unit} (pemakaian ${parsed.data.usage} ${config.unit})${
          waterExtras.length > 0 ? ` | ${waterExtras.join(" | ")}` : ""
        }`

        await createCaptureRecord(
          {
            type,
            dateTime: parsed.data.dateTime,
            line: parsed.data.line,
            area: "",
            machineId: location,
            machineName: location,
            description,
            technician: parsed.data.technician,
            recordData: {
              nomorMeter: parsed.data.nomorMeter,
              meterName: location,
              reading: parsed.data.reading,
              usage: parsed.data.usage,
              unit: config.unit,
              ...(ph !== undefined ? { ph } : {}),
              ...(debit !== undefined ? { debit } : {}),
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

      clearMeterBatchDraft(config.draftKey)
      setDraftSavedAt(null)
      void requestSheetSync(user)
      toast.success(`${savedCount} pencatatan ${config.label} berhasil disimpan permanen & disinkronkan.`)
      router.push("/projects/input-laporan-teknik")
    } catch (error) {
      console.error(error)
      toast.error(
        error instanceof Error
          ? error.message
          : `Gagal menyimpan pencatatan ${config.label} (${savedCount}/${filledRows.length} tersimpan).`
      )
    } finally {
      setSaving(false)
      setSaveProgress(null)
    }
  }

  const completionPct = rows.length > 0 ? Math.round((filledRows.length / rows.length) * 100) : 0

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="outline" size="sm" asChild className="gap-2 rounded-xl">
          <Link href="/projects/input-laporan-teknik">
            <ArrowLeft className="h-4 w-4" />
            Kembali ke daftar laporan
          </Link>
        </Button>
        <Badge variant="outline" className="gap-1.5 rounded-lg text-xs font-medium">
          <Icon className="h-3.5 w-3.5" />
          Mode Ronde / Batch · Satuan {config.unit}
        </Badge>
      </div>

      <Card className="overflow-hidden rounded-2xl shadow-sm">
        <div className={cn("h-1.5 w-full bg-gradient-to-r", config.bar)} />
        <CardHeader className="border-b bg-gradient-to-r from-muted/40 to-transparent py-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3.5">
              <div className={cn("rounded-xl border p-2.5 shadow-2xs", config.iconWrap)}>
                <Icon className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <CardTitle className="text-xl">{config.title}</CardTitle>
                <CardDescription>
                  Isi informasi ronde sekali di atas, lalu masukkan angka pembacaan pada titik meteran yang dicek. Titik yang dikosongkan tidak ikut disimpan; foto bersifat opsional.
                </CardDescription>
              </div>
            </div>
            <div className="shrink-0 rounded-xl border bg-card px-3.5 py-2.5 shadow-2xs sm:min-w-48">
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="text-muted-foreground">Progres ronde</span>
                <span className="font-semibold text-foreground">{filledRows.length}/{rows.length} titik</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={cn("h-full transition-all duration-300", config.progressBar)}
                  style={{ width: `${completionPct}%` }}
                />
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-6">
          {draftSavedAt && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
              <div className="flex items-start gap-2.5">
                <BookmarkCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
                <div>
                  <p className="font-medium">
                    Draft tersimpan sementara ({new Date(draftSavedAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false })})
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
                className="gap-1.5 rounded-lg border-sky-300 bg-white text-xs text-sky-900 hover:bg-sky-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Hapus draft
              </Button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            <section className="space-y-4 rounded-2xl border bg-muted/10 p-4 sm:p-5">
              <div className="flex items-center gap-2">
                <Info className="h-4 w-4 text-muted-foreground" />
                <h3 className="text-sm font-semibold">Informasi ronde pencatatan</h3>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-2">
                  <Label htmlFor="batch-dateTime">Tanggal dan jam</Label>
                  <DateTime24Input
                    id="batch-dateTime"
                    value={dateTime}
                    onChange={(nextValue) => {
                      setDateTime(nextValue)
                      if (nextValue) setJamKerja(getJamKerjaFromTime(nextValue))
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
                  <h3 className="text-sm font-semibold">Daftar Titik {config.label}</h3>
                  <p className="text-xs text-muted-foreground">
                    {loadingLast
                      ? "Memuat pembacaan terakhir..."
                      : `Pemakaian (${config.unit}) dihitung otomatis dari pencatatan terakhir tiap titik.`}
                  </p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={addCustomRow} className="gap-1.5 rounded-lg">
                  <Plus className="h-3.5 w-3.5" />
                  Tambah titik lain
                </Button>
              </div>

              <div
                className={cn(
                  "hidden rounded-xl border bg-muted/40 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground sm:grid sm:items-center sm:gap-3",
                  isWater
                    ? "sm:grid-cols-[minmax(160px,1.2fr)_100px_125px_90px_90px_100px_auto]"
                    : "sm:grid-cols-[minmax(180px,1.4fr)_110px_140px_110px_auto]"
                )}
              >
                <span>Titik Lokasi</span>
                <span>Terakhir</span>
                <span>Pembacaan</span>
                {isWater && (
                  <>
                    <span>pH</span>
                    <span>Debit</span>
                  </>
                )}
                <span>Pemakaian</span>
                <span className="text-right">Foto</span>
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
                      className={cn(
                        "grid items-center gap-3 rounded-xl border border-l-4 p-3 shadow-2xs transition-colors",
                        isWater
                          ? "sm:grid-cols-[minmax(160px,1.2fr)_100px_125px_90px_90px_100px_auto]"
                          : "sm:grid-cols-[minmax(180px,1.4fr)_110px_140px_110px_auto]",
                        isLower
                          ? "border-destructive/40 border-l-destructive bg-destructive/5"
                          : row.reading.trim()
                            ? "border-emerald-200/80 border-l-emerald-500 bg-emerald-50/30"
                            : "border-l-transparent bg-card"
                      )}
                    >
                      <div className="min-w-0">
                        {row.custom ? (
                          <Input
                            value={row.location}
                            onChange={(event) => updateRow(row.id, { location: event.target.value })}
                            placeholder={`Nama titik ${config.label}`}
                            className="h-9"
                          />
                        ) : (
                          <p className="truncate text-sm font-medium">{row.location}</p>
                        )}
                      </div>

                      <div className="text-xs text-muted-foreground">
                        <span className="sm:hidden">Terakhir: </span>
                        <span className="font-mono font-medium text-foreground">
                          {hasPrev ? `${prev} ${config.unit}` : "-"}
                        </span>
                      </div>

                      <div>
                        <Input
                          type="number"
                          min="0"
                          step="any"
                          value={row.reading}
                          onChange={(event) => updateRow(row.id, { reading: event.target.value })}
                          placeholder={`Angka (${config.unit})`}
                          aria-label={`Pembacaan ${row.location || "titik baru"}`}
                          className="h-9 font-mono"
                        />
                      </div>

                      {isWater && (
                        <>
                          <div>
                            <Input
                              type="number"
                              min="0"
                              max="14"
                              step="0.1"
                              value={row.ph}
                              onChange={(event) => updateRow(row.id, { ph: event.target.value })}
                              placeholder="pH"
                              aria-label={`pH ${row.location || "titik baru"}`}
                              className="h-9 font-mono"
                            />
                          </div>
                          <div>
                            <Input
                              type="number"
                              min="0"
                              step="any"
                              value={row.debit}
                              onChange={(event) => updateRow(row.id, { debit: event.target.value })}
                              placeholder="Debit"
                              aria-label={`Debit ${row.location || "titik baru"}`}
                              className="h-9 font-mono"
                            />
                          </div>
                        </>
                      )}

                      <div className="text-xs">
                        <span className="sm:hidden text-muted-foreground">Pemakaian: </span>
                        {usage === null ? (
                          <span className="text-muted-foreground">-</span>
                        ) : isLower ? (
                          <span className="font-semibold text-destructive">{usage} {config.unit}</span>
                        ) : (
                          <span className="font-semibold text-emerald-700">+{usage} {config.unit}</span>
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

            <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card/95 p-4 shadow-lg backdrop-blur supports-[backdrop-filter]:bg-card/85">
              <div className="text-sm">
                <span className="text-muted-foreground">Terisi: </span>
                <span className="font-semibold text-foreground">{filledRows.length}</span>
                <span className="text-muted-foreground"> dari {rows.length} titik</span>
                {filledRows.length > 0 && (
                  <>
                    <span className="mx-2 text-muted-foreground">·</span>
                    <span className="text-muted-foreground">Total pemakaian: </span>
                    <span className="font-semibold text-emerald-700">{totalUsage} {config.unit}</span>
                  </>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" variant="outline" asChild disabled={saving} className="rounded-xl">
                  <Link href="/projects/input-laporan-teknik">Batal</Link>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleSaveTemporary}
                  disabled={saving}
                  className="gap-2 rounded-xl"
                >
                  <BookmarkCheck className="h-4 w-4" />
                  Simpan Sementara
                </Button>
                <Button type="submit" disabled={saving || filledRows.length === 0} className="gap-2 rounded-xl shadow-sm">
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

export function GasMeterBatchForm() {
  return <MeterBatchForm type="gas-meter" />
}
