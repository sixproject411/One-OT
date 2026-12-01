"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, Camera, ChevronDown, Clock3, FileText, Info, Loader2, Package, Plus, Save, Trash2 } from "lucide-react"
import { toast } from "sonner"
import type { Timestamp } from "firebase/firestore"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useAuth } from "@/lib/firebase/auth-context"
import {
  createCaptureRecord,
  deleteReportAttachment,
  getLastMeterRecord,
  getLatestMeterIdentity,
  getNextLkmNumber,
  getNextLktNumber,
  getNextMeterNumber,
  getNextPmNumber,
  getReportById,
  peekNextLkmNumber,
  peekNextLktNumber,
  peekNextMeterNumber,
  peekNextPmNumber,
  updateCaptureRecord,
  uploadReportAttachments,
  type CaptureRecordInput,
} from "../data/reports-firestore"
import { subscribeMachines } from "../data/machines-firestore"
import { CATEGORY_LABELS, TECHNICAL_RECORD_TYPE_LABELS } from "../model/constants"
import {
  captureSchemas,
} from "../model/capture-schema"
import type { KerusakanCategory, LaporanTeknik, LineStopInterval, MeterRecordType, ReportAttachment, ReportAttachmentCategory, SparePartUsage, TechnicalRecordType } from "../model/types"
import type { Machine } from "../model/types"
import {
  getJamKerjaFromTime,
  JAM_KERJA_OPTIONS,
  normalizeJamKerja,
  resolveReportJamKerja,
} from "../lib/jam-kerja"
import {
  calculateLineStopIntervalMinutes,
  calculateTotalLineStopMinutes,
  normalizeLineStops,
  validateLineStopEntry,
} from "../lib/line-stop"
import { clearFormDraft, formDraftKey, readFormDraft, writeFormDraft } from "../lib/form-draft"
import { buildRecordCode } from "../lib/record-code"
import { requestSheetSync } from "../lib/sheet-sync-client"
import { AttachmentThumbnail } from "./attachment-thumbnail"
import { MeterBatchForm } from "./gas-meter-batch-form"
import { PhotoInput } from "./photo-input"

interface CaptureEntryPageProps {
  type: TechnicalRecordType
  editReportId?: string
}

interface CaptureFormState {
  dateTime: string
  line: string
  area: string
  machineId: string
  nomorLkm: string
  kodeDowntime: string
  timKerja: string
  jamKerja: string
  nomorMesin: string
  kategori: KerusakanCategory | ""
  description: string
  action: string
  technician: string
  waktuDiterima: string
  waktuDikerjakan: string
  waktuSelesai: string
  waktuDiserahkan: string
  lineStop: string
  lineStart: string
  meterName: string
  reading: string
  unit: string
}

function currentDateTime() {
  const now = new Date()
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset())
  return now.toISOString().slice(0, 16)
}

function currentDate() {
  return currentDateTime().slice(0, 10)
}

function calculateDowntimeMinutes(waktuDiterima: string, waktuDiserahkan: string) {
  const received = new Date(waktuDiterima)
  const handedOver = new Date(waktuDiserahkan)
  if (Number.isNaN(received.getTime()) || Number.isNaN(handedOver.getTime())) return 0
  return Math.max(0, Math.floor((handedOver.getTime() - received.getTime()) / 60000))
}

function isValidDowntimeSequence(waktuDiterima: string, waktuDikerjakan: string, waktuSelesai: string, waktuDiserahkan: string) {
  const times = [waktuDiterima, waktuDikerjakan, waktuSelesai, waktuDiserahkan].map((value) => new Date(value).getTime())
  return times.every((value) => Number.isFinite(value)) && times.every((value, index) => index === 0 || value >= times[index - 1])
}

function isWorkOrderType(type: TechnicalRecordType) {
  return type === "lkm" || type === "pm" || type === "lkt"
}

function initialValues(dateOnly = false): CaptureFormState {
  return {
    dateTime: dateOnly ? currentDate() : currentDateTime(),
    line: "",
    area: "",
    machineId: "",
    nomorLkm: "",
    kodeDowntime: "",
    timKerja: "",
    jamKerja: getJamKerjaFromTime(currentDateTime()),
    nomorMesin: "00",
    kategori: "",
    description: "",
    action: "",
    technician: "",
    waktuDiterima: currentDateTime(),
    waktuDikerjakan: currentDateTime(),
    waktuSelesai: currentDateTime(),
    waktuDiserahkan: currentDateTime(),
    lineStop: "",
    lineStart: "",
    meterName: "",
    reading: "",
    unit: "",
  }
}

const TEAM_OPTIONS = ["Shift Pak Rudi", "Shift Pak Imam", "Shift Pak Alvin", "Repair", "Packing", "Utility", "WWTP"]

const MACHINE_NAME_OPTIONS = [
  "giling gula",
  "atm",
  "caotech",
  "ballmill",
  "storage",
  "oven",
  "tbk",
  "spreading",
  "cooler",
  "cutting",
  "packing primer",
  "packing sekunder",
  "mesin coding",
  "AHU",
  "hot water sistem",
  "chiller",
  "karton sealer",
] as const

const MACHINE_NAME_DATALIST_ID = "machine-name-options"

function normalizeMachineValue(value: string) {
  return value.trim().toLowerCase()
}

function findMachineByInput(machines: Machine[], input: string) {
  const normalized = normalizeMachineValue(input)
  return machines.find((machine) =>
    machine.id === input
    || normalizeMachineValue(machine.name) === normalized
    || normalizeMachineValue(machine.code) === normalized
  )
}

interface MachineNameFieldProps {
  value: string
  onChange: (value: string) => void
  machines: Machine[]
  machinesLoading: boolean
  machinesError: string | null
}

function MachineNameField({ value, onChange, machines, machinesLoading, machinesError }: MachineNameFieldProps) {
  const options = Array.from(
    new Map(
      [...MACHINE_NAME_OPTIONS, ...machines.map((machine) => machine.name), value.trim()]
        .filter(Boolean)
        .map((name) => [normalizeMachineValue(name), name] as const)
    ).values()
  )

  return (
    <div>
      <div className="relative">
        <Input
          id="machineId"
          list={MACHINE_NAME_DATALIST_ID}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={machinesLoading ? "Memuat daftar mesin..." : "Pilih dari daftar atau ketik manual"}
          className="pr-9"
          autoComplete="off"
        />
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <datalist id={MACHINE_NAME_DATALIST_ID}>
          {options.map((name) => <option key={name} value={name} />)}
        </datalist>
      </div>
      {machinesError && (
        <p className="mt-1 text-xs text-muted-foreground">
          Daftar master belum tersedia. Anda tetap bisa mengetik nama mesin manual.
        </p>
      )}
    </div>
  )
}

const GAS_LOCATION_OPTIONS = [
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

const ELECTRICITY_LOCATION_OPTIONS = [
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

const WATER_LOCATION_OPTIONS = [
  "Flow Meter Air Umum",
  "Flow Meter Air Sumur 1",
  "Flow Meter Air Sumur 2",
  "Flow Meter Air Tandon",
  "Flow Meter Influent",
  "Flow Meter Efluent",
  "Flow Meter STP Inlet",
  "Flow Meter STP Outlet",
] as const

const METER_LOCATION_DATALIST_ID = "meter-location-options"

function meterLocationOptions(type: MeterRecordType) {
  if (type === "gas-meter") return GAS_LOCATION_OPTIONS
  if (type === "electricity-meter") return ELECTRICITY_LOCATION_OPTIONS
  return WATER_LOCATION_OPTIONS
}

interface MeterLocationFieldProps {
  type: MeterRecordType
  value: string
  onChange: (value: string) => void
}

function MeterLocationField({ type, value, onChange }: MeterLocationFieldProps) {
  const options = Array.from(
    new Map(
      [...meterLocationOptions(type), value.trim()]
        .filter(Boolean)
        .map((name) => [name.toLowerCase(), name] as const)
    ).values()
  )

  return (
    <div className="relative">
      <Input
        id="line"
        list={METER_LOCATION_DATALIST_ID}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Pilih lokasi meter"
        className="pr-9"
        autoComplete="off"
      />
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <datalist id={METER_LOCATION_DATALIST_ID}>
        {options.map((name) => <option key={name} value={name} />)}
      </datalist>
    </div>
  )
}

const WORK_ORDER_CATEGORY_OPTIONS: KerusakanCategory[] = [
  "kerusakan-elektrik",
  "kerusakan-mekanik",
  "kerusakan-spare-part",
  "kerusakan-belt-transfer",
  "kerusakan-sistem-angin",
]

const LEGACY_CATEGORY_MAP: Partial<Record<KerusakanCategory, KerusakanCategory>> = {
  mekanik: "kerusakan-mekanik",
  elektrik: "kerusakan-elektrik",
  pneumatik: "kerusakan-sistem-angin",
  hidrolik: "kerusakan-mekanik",
  software: "kerusakan-elektrik",
  lainnya: "kerusakan-mekanik",
}

function normalizeWorkOrderCategory(value?: KerusakanCategory): KerusakanCategory {
  if (value && WORK_ORDER_CATEGORY_OPTIONS.includes(value)) return value
  return (value && LEGACY_CATEGORY_MAP[value]) || "kerusakan-mekanik"
}

function timestampToDateTimeLocal(timestamp: Timestamp | null | undefined): string {
  if (!timestamp) return currentDateTime()
  const date = timestamp.toDate()
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function timestampToDateOnly(timestamp: Timestamp | null | undefined): string {
  return timestampToDateTimeLocal(timestamp).slice(0, 10)
}

function reportToFormValues(report: LaporanTeknik, type: TechnicalRecordType): CaptureFormState {
  const isWorkOrder = isWorkOrderType(type)
  const base = initialValues(isWorkOrder)
  const record = report.recordData
  const fallbackDateTime = timestampToDateTimeLocal(report.tanggalKejadian)

  const nomorDokumen = type === "lkm"
    ? record?.nomorLkm
    : type === "pm"
      ? record?.nomorPm
      : type === "lkt"
        ? record?.nomorLkt
        : record?.nomorMeter
  const kodeDokumen = type === "lkm"
    ? record?.kodeDowntime
    : type === "pm"
      ? record?.kodePm
      : type === "lkt"
        ? record?.kodeLkt
        : undefined

  return {
    ...base,
    dateTime: isWorkOrder ? timestampToDateOnly(report.tanggalKejadian) : fallbackDateTime,
    line: report.line,
    area: report.area ?? "",
    machineId: report.machineName || report.machineId,
    nomorLkm: nomorDokumen ?? report.nomorLaporan,
    kodeDowntime: kodeDokumen ?? "",
    timKerja: record?.timKerja ?? "",
    jamKerja: resolveReportJamKerja(report),
    nomorMesin: record?.nomorMesin ?? base.nomorMesin,
    kategori: isWorkOrder ? normalizeWorkOrderCategory(record?.kategoriKerusakan ?? report.kategori) : "",
    description: report.deskripsi,
    action: report.tindakanSementara,
    technician: report.teknisiNama,
    waktuDiterima: record?.waktuDiterima || fallbackDateTime,
    waktuDikerjakan: record?.waktuDikerjakan || fallbackDateTime,
    waktuSelesai: record?.waktuSelesai || fallbackDateTime,
    waktuDiserahkan: record?.waktuDiserahkan || fallbackDateTime,
    lineStop: record?.lineStop ?? "",
    lineStart: record?.lineStart ?? "",
    meterName: record?.meterName ?? report.machineName,
    reading: record?.reading !== undefined ? String(record.reading) : "",
    unit: record?.unit ?? "",
  }
}

export function CaptureEntryPage({ type, editReportId }: CaptureEntryPageProps) {
  if ((type === "gas-meter" || type === "electricity-meter" || type === "water-meter") && !editReportId) {
    return <MeterBatchForm type={type} />
  }
  return <StandardCaptureEntryPage type={type} editReportId={editReportId} />
}

function StandardCaptureEntryPage({ type, editReportId }: CaptureEntryPageProps) {
  const isEditing = Boolean(editReportId)
  const draftKey = formDraftKey(type, editReportId)
  const router = useRouter()
  const { user, userProfile } = useAuth()
  const [values, setValues] = useState(() => initialValues(isWorkOrderType(type)))
  const [draftRestored, setDraftRestored] = useState(false)
  const draftLoadedRef = useRef(false)
  const [machines, setMachines] = useState<Machine[]>([])
  const [machinesLoading, setMachinesLoading] = useState(true)
  const [machinesError, setMachinesError] = useState<string | null>(null)
  const [files, setFiles] = useState<File[]>([])
  const [lkmFiles, setLkmFiles] = useState<File[]>([])
  const [beforeFiles, setBeforeFiles] = useState<File[]>([])
  const [afterFiles, setAfterFiles] = useState<File[]>([])
  const [spareParts, setSpareParts] = useState<SparePartUsage[]>([{ name: "", quantity: 1 }])
  const [lineStops, setLineStops] = useState<LineStopInterval[]>([{ lineStop: "", lineStart: "" }])
  const [saving, setSaving] = useState(false)
  const [nomorLkmLoading, setNomorLkmLoading] = useState(false)
  const [lastMeterReading, setLastMeterReading] = useState<number | null>(null)
  const [loadingReport, setLoadingReport] = useState(isEditing)
  const [existingAttachments, setExistingAttachments] = useState<ReportAttachment[]>([])
  const [removedAttachmentPaths, setRemovedAttachmentPaths] = useState<string[]>([])

  // Draft hanya dipakai untuk input baru. Edit memuat data dari Firestore.
  useEffect(() => {
    if (isEditing || draftLoadedRef.current) return
    draftLoadedRef.current = true
    const draft = readFormDraft<Partial<CaptureFormState> & { shift?: string }>(draftKey)
    if (!draft) return
    const saved = draft.values
    // Draft lama masih menyimpan `shift`; pindahkan ke `jamKerja` saat dipulihkan.
    setValues({
      ...initialValues(isWorkOrderType(type)),
      ...saved,
      jamKerja: normalizeJamKerja(saved.jamKerja || saved.shift)
        || getJamKerjaFromTime(saved.dateTime || currentDateTime()),
    } as CaptureFormState)
    setSpareParts(draft.spareParts.length ? draft.spareParts : [{ name: "", quantity: 1 }])
    const restoredLineStops = Array.isArray(draft.lineStops) && draft.lineStops.length > 0
      ? draft.lineStops
      : saved.lineStop || saved.lineStart
        ? [{ lineStop: saved.lineStop ?? "", lineStart: saved.lineStart ?? "" }]
        : [{ lineStop: "", lineStart: "" }]
    setLineStops(restoredLineStops)
    setDraftRestored(true)
  }, [draftKey, isEditing, type])

  useEffect(() => {
    if (isEditing || !draftLoadedRef.current) return
    writeFormDraft(draftKey, values, spareParts, lineStops)
  }, [draftKey, isEditing, values, spareParts, lineStops])

  const isMeter = type.endsWith("-meter")
  const isGasMeter = type === "gas-meter"
  const isLkm = type === "lkm"
  const isWorkOrder = isWorkOrderType(type)
  const effectiveMeterName = isGasMeter ? values.line.trim() : values.meterName.trim()
  const effectiveMeterUnit = isGasMeter ? "M3" : values.unit.trim()
  const selectedMachine = findMachineByInput(machines, values.machineId)
  const machineInputValue = selectedMachine && values.machineId === selectedMachine.id
    ? selectedMachine.name
    : values.machineId
  const machineDisplayName = selectedMachine?.name ?? machineInputValue.trim()
  const parsedReading = values.reading === "" ? Number.NaN : Number(values.reading)
  const meterUsage = lastMeterReading === null || !Number.isFinite(parsedReading)
    ? null
    : parsedReading - lastMeterReading

  useEffect(() => subscribeMachines(
    (data) => {
      setMachines(data)
      setMachinesLoading(false)
    },
    (error) => {
      setMachinesError(error.message)
      setMachinesLoading(false)
    }
  ), [])

  useEffect(() => {
    if (!editReportId) return

    let active = true
    setLoadingReport(true)
    getReportById(editReportId)
      .then((report) => {
        if (!active) return
        if (!report) {
          toast.error("Catatan tidak ditemukan.")
          router.replace("/projects/input-laporan-teknik")
          return
        }
        const reportType = report.recordType ?? "lkm"
        if (reportType !== type) {
          toast.error("Jenis catatan tidak sesuai.")
          router.replace(`/projects/input-laporan-teknik/catat/${reportType}?edit=${report.id}`)
          return
        }
        setExistingAttachments(report.attachments ?? [])
        setValues(reportToFormValues(report, type))
        setSpareParts(
          report.recordData?.sparePartsUsed?.length
            ? report.recordData.sparePartsUsed
            : [{ name: "", quantity: 1 }]
        )
        const loadedLineStops = normalizeLineStops(report.recordData as Record<string, unknown> | undefined)
        setLineStops(loadedLineStops.length > 0 ? loadedLineStops : [{ lineStop: "", lineStart: "" }])
      })
      .catch((error) => {
        console.error(error)
        if (active) toast.error("Gagal memuat catatan.")
      })
      .finally(() => {
        if (active) setLoadingReport(false)
      })

    return () => {
      active = false
    }
  }, [editReportId, type, router])

  useEffect(() => {
    const technicianName = userProfile?.fullName ?? user?.email ?? ""
    if (technicianName) {
      setValues((current) => current.technician ? current : { ...current, technician: technicianName })
    }
  }, [user, userProfile])

  useEffect(() => {
    if (isEditing || !isWorkOrder || !values.dateTime) return

    let active = true
    const previewNumber = type === "lkm"
      ? peekNextLkmNumber
      : type === "pm" ? peekNextPmNumber : peekNextLktNumber
    const label = type === "lkm" ? "LKM" : type === "pm" ? "PM" : "LKT"
    setNomorLkmLoading(true)
    previewNumber(values.dateTime)
      .then((nomor) => {
        if (active) setValues((current) => ({ ...current, nomorLkm: nomor }))
      })
      .catch((error) => {
        if (active) {
          console.error(error)
          toast.error(`Nomor ${label} otomatis gagal dibuat.`)
        }
      })
      .finally(() => {
        if (active) setNomorLkmLoading(false)
      })

    return () => {
      active = false
    }
  }, [isEditing, isLkm, isWorkOrder, type, values.dateTime])

  useEffect(() => {
    if (!isWorkOrder) return

    const kodeDokumen = buildRecordCode(type === "lkm" ? "lkm" : type === "pm" ? "pm" : "lkt", {
      dateTime: values.dateTime,
      jamKerja: values.jamKerja,
      timKerja: values.timKerja,
      line: values.line,
      machineCode: machineDisplayName,
      nomorMesin: values.nomorMesin,
      kategori: values.kategori,
    })
    setValues((current) => current.kodeDowntime === kodeDokumen
      ? current
      : { ...current, kodeDowntime: kodeDokumen })
  }, [
    isWorkOrder,
    type,
    values.dateTime,
    values.jamKerja,
    values.timKerja,
    values.line,
    values.nomorMesin,
    values.kategori,
    machineDisplayName,
  ])

  useEffect(() => {
    if (!isMeter || !values.dateTime) return

    let active = true
    const meterType = type as MeterRecordType
    const numberRequest: Promise<string | null> = isEditing
      ? Promise.resolve(null)
      : peekNextMeterNumber(values.dateTime, meterType)

    setNomorLkmLoading(true)
    Promise.all([numberRequest, isGasMeter ? Promise.resolve(null) : getLatestMeterIdentity(meterType, editReportId)])
      .then(([nomor, identity]) => {
        if (!active) return
        setValues((current) => ({
          ...current,
          nomorLkm: nomor ?? current.nomorLkm,
          meterName: isGasMeter ? "" : (current.meterName || identity?.meterName || ""),
          unit: isGasMeter ? "M3" : (current.unit || identity?.unit || ""),
        }))
      })
      .catch((error) => {
        if (active) {
          console.error(error)
          toast.error("Nomor atau identitas meter gagal dimuat.")
        }
      })
      .finally(() => {
        if (active) setNomorLkmLoading(false)
      })

    return () => {
      active = false
    }
  }, [editReportId, isEditing, isGasMeter, isMeter, type, values.dateTime])

  useEffect(() => {
    if (!isMeter || !values.dateTime || !effectiveMeterName) {
      setLastMeterReading(null)
      return
    }

    let active = true
    getLastMeterRecord(
      type as MeterRecordType,
      effectiveMeterName,
      values.dateTime,
      editReportId
    )
      .then((last) => {
        if (!active) return
        setLastMeterReading(last?.reading ?? null)
      })
      .catch((error) => {
        if (!active) return
        console.error(error)
        setLastMeterReading(null)
        toast.error("Pembacaan meter terakhir gagal dimuat.")
      })

    return () => {
      active = false
    }
  }, [editReportId, isMeter, type, values.dateTime, effectiveMeterName])

  const actor = {
    uid: user?.uid ?? "",
    name: userProfile?.fullName ?? user?.email ?? "User",
  }
  function setField<K extends keyof CaptureFormState>(key: K, value: CaptureFormState[K]) {
    setValues((current) => ({ ...current, [key]: value }))
  }

  function selectMachine(machineInput: string) {
    const machine = findMachineByInput(machines, machineInput)
    setValues((current) => ({
      ...current,
      machineId: machineInput,
      line: isWorkOrder ? current.line : machine?.line ?? current.line,
      area: isWorkOrder ? current.area : machine?.area ?? current.area,
    }))
  }

  function updateSparePart(index: number, field: keyof SparePartUsage, value: string) {
    setSpareParts((current) => current.map((item, itemIndex) => (
      itemIndex === index
        ? { ...item, [field]: field === "quantity" ? Math.max(1, Number(value) || 1) : value }
        : item
    )))
  }

  function addSparePart() {
    setSpareParts((current) => [...current, { name: "", quantity: 1 }])
  }

  function removeSparePart(index: number) {
    setSpareParts((current) => current.length === 1 ? [{ name: "", quantity: 1 }] : current.filter((_, itemIndex) => itemIndex !== index))
  }

  function updateLineStop(index: number, field: keyof LineStopInterval, value: string) {
    setLineStops((current) => current.map((item, itemIndex) => (
      itemIndex === index ? { ...item, [field]: value } : item
    )))
  }

  function addLineStop() {
    setLineStops((current) => [...current, { lineStop: "", lineStart: "" }])
  }

  function removeLineStop(index: number) {
    setLineStops((current) =>
      current.length === 1
        ? [{ lineStop: "", lineStart: "" }]
        : current.filter((_, itemIndex) => itemIndex !== index)
    )
  }

  const totalLineStopMinutes = calculateTotalLineStopMinutes(lineStops)
  const completedLineStopCount = lineStops.filter(
    (item) => item.lineStop.trim() && item.lineStart.trim()
  ).length

  const visibleExistingAttachments = existingAttachments.filter(
    (attachment) => !removedAttachmentPaths.includes(attachment.path)
  )

  function removeExistingAttachment(path: string) {
    setRemovedAttachmentPaths((current) =>
      current.includes(path) ? current : [...current, path]
    )
  }

  async function saveRecord(
    input: CaptureRecordInput,
    categorizedFiles?: Array<{ category: ReportAttachmentCategory; files: File[] }>,
    options?: {
      reportId?: string
      keptAttachments?: ReportAttachment[]
      removedAttachments?: ReportAttachment[]
    }
  ) {
    const reportId = options?.reportId
    const uploads = categorizedFiles ?? [{ category: "support" as const, files }]
    const newFileCount = uploads.reduce((total, upload) => total + upload.files.length, 0)
    const keptAttachments = options?.keptAttachments ?? []
    const removedAttachments = options?.removedAttachments ?? []
    const uploaded: ReportAttachment[] = []

    // Unggah dulu. Kalau gagal, exception diteruskan ke submit() sehingga
    // formulir tetap terbuka dan tidak ada laporan tanpa foto yang tersimpan.
    if (newFileCount > 0) {
      const uploadId = reportId ?? (
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`
      )
      for (const upload of uploads) {
        if (upload.files.length === 0) continue
        uploaded.push(...await uploadReportAttachments(uploadId, upload.files, upload.category))
      }
    }

    const allAttachments = [...keptAttachments, ...uploaded]
    if (reportId) {
      await updateCaptureRecord(reportId, input, allAttachments)
    } else {
      await createCaptureRecord(input, allAttachments)
    }

    // Hapus foto lama setelah Firestore berhasil, supaya referensi yang gagal
    // dihapus tidak meninggalkan thumbnail rusak di daftar laporan.
    const deletions = await Promise.allSettled(
      removedAttachments.map((attachment) => deleteReportAttachment(attachment))
    )
    for (const result of deletions) {
      if (result.status === "rejected") console.error("Gagal menghapus foto lama:", result.reason)
    }

    // Kirim laporan ke Sheet di latar belakang agar barisnya langsung muncul
    // di urutan paling atas tanpa perlu menekan tombol Sync.
    void requestSheetSync(user)

    toast.success(isEditing ? "Perubahan berhasil disimpan." : `${TECHNICAL_RECORD_TYPE_LABELS[type]} berhasil disimpan.`)
    if (!isEditing) clearFormDraft(draftKey)
    router.push("/projects/input-laporan-teknik")
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const common = {
      type,
      dateTime: values.dateTime,
      line: values.line,
      area: isMeter ? "" : values.area,
      technician: values.technician,
      jamKerja: values.jamKerja,
      timKerja: values.timKerja,
    }

    const editOptions = isEditing && editReportId
      ? {
          reportId: editReportId,
          keptAttachments: existingAttachments.filter(
            (attachment) => !removedAttachmentPaths.includes(attachment.path)
          ),
          removedAttachments: existingAttachments.filter(
            (attachment) => removedAttachmentPaths.includes(attachment.path)
          ),
        }
      : undefined

    switch (type) {
      case "lkm":
      case "pm":
      case "lkt": {
        const machineName = machineDisplayName
        const machineId = selectedMachine?.id ?? machineName
        if (!machineName) {
          toast.error("Nama mesin wajib diisi.")
          return
        }
        if (isLkm && !isValidDowntimeSequence(values.waktuDiterima, values.waktuDikerjakan, values.waktuSelesai, values.waktuDiserahkan)) {
          toast.error("Urutan waktu downtime harus A, B, C, lalu D dan tidak boleh mundur.")
          return
        }
        if (isLkm) {
          for (let index = 0; index < lineStops.length; index += 1) {
            const check = validateLineStopEntry(lineStops[index]!)
            if (!check.valid) {
              const prefix = lineStops.length > 1 ? `Line Stop #${index + 1}: ` : ""
              toast.error(`${prefix}${check.message}`)
              return
            }
          }
        }
        const filledLineStops = isLkm
          ? lineStops
              .map((item) => ({ lineStop: item.lineStop.trim(), lineStart: item.lineStart.trim() }))
              .filter((item) => item.lineStop && item.lineStart)
          : []
        const totalLineStopMenit = calculateTotalLineStopMinutes(filledLineStops)
        setSaving(true)
        try {
          const generateNumber = type === "lkm"
            ? getNextLkmNumber
            : type === "pm" ? getNextPmNumber : getNextLktNumber
          const nomorDokumen = isEditing
            ? values.nomorLkm
            : await generateNumber(values.dateTime)
          const kodeDokumen = buildRecordCode(type === "lkm" ? "lkm" : type === "pm" ? "pm" : "lkt", {
            dateTime: values.dateTime,
            jamKerja: values.jamKerja,
            timKerja: values.timKerja,
            line: values.line,
            machineCode: machineDisplayName,
            nomorMesin: values.nomorMesin,
            kategori: values.kategori,
          })
          const sparePartsUsed = spareParts
            .filter((item) => item.name.trim())
            .map((item) => ({ name: item.name.trim(), quantity: item.quantity }))
          const sharedFields = {
            ...common,
            machineId,
            timKerja: values.timKerja,
            nomorMesin: values.nomorMesin,
            kategori: values.kategori,
            description: values.description,
            action: values.action,
            sparePartsUsed,
          }
          const parsed = type === "lkm"
            ? captureSchemas.lkm.safeParse({
                ...sharedFields,
                nomorLkm: nomorDokumen,
                kodeDowntime: kodeDokumen,
                waktuDiterima: values.waktuDiterima,
                waktuDikerjakan: values.waktuDikerjakan,
                waktuSelesai: values.waktuSelesai,
                waktuDiserahkan: values.waktuDiserahkan,
                lineStop: filledLineStops[0]?.lineStop ?? "",
                lineStart: filledLineStops[0]?.lineStart ?? "",
                lineStops: filledLineStops,
                totalLineStopMenit,
                downtime: calculateDowntimeMinutes(values.waktuDiterima, values.waktuDiserahkan),
              })
            : type === "pm"
              ? captureSchemas.pm.safeParse({
                  ...sharedFields,
                  nomorPm: nomorDokumen,
                  kodePm: kodeDokumen,
                })
              : captureSchemas.lkt.safeParse({
                  ...sharedFields,
                  nomorLkt: nomorDokumen,
                  kodeLkt: kodeDokumen,
                })
          if (!parsed.success) {
            toast.error(parsed.error.issues[0]?.message ?? `Data ${type.toUpperCase()} belum valid.`)
            return
          }
          const data = parsed.data
          await saveRecord({
            type,
            dateTime: data.dateTime,
            line: data.line,
            area: data.area,
            machineId,
            machineName,
            description: data.description,
            action: data.action,
            technician: data.technician,
            downtime: "downtime" in data ? data.downtime : 0,
            kategori: data.kategori,
            recordData: {
              timKerja: data.timKerja,
              jamKerja: data.jamKerja,
              nomorMesin: data.nomorMesin,
              kategoriKerusakan: data.kategori,
              sparePartsUsed: data.sparePartsUsed,
              ...("nomorLkm" in data
                ? {
                    nomorLkm: data.nomorLkm,
                    kodeDowntime: data.kodeDowntime,
                    waktuDiterima: data.waktuDiterima,
                    waktuDikerjakan: data.waktuDikerjakan,
                    waktuSelesai: data.waktuSelesai,
                    waktuDiserahkan: data.waktuDiserahkan,
                    lineStop: data.lineStop,
                    lineStart: data.lineStart,
                    lineStops: data.lineStops ?? [],
                    totalLineStopMenit: data.totalLineStopMenit ?? 0,
                  }
                : "nomorPm" in data
                  ? {
                      nomorPm: data.nomorPm,
                      kodePm: data.kodePm,
                    }
                  : {
                      nomorLkt: data.nomorLkt,
                      kodeLkt: data.kodeLkt,
                    }),
            },
            actor,
          }, [
            { category: type === "lkt" ? "lkt" : "lkm", files: lkmFiles },
            { category: "before", files: beforeFiles },
            { category: "after", files: afterFiles },
          ], editOptions)
        } catch (error) {
          console.error(error)
          toast.error(error instanceof Error ? error.message : `Gagal menyimpan laporan ${type.toUpperCase()}.`)
        } finally {
          setSaving(false)
        }
        return
      }
      case "gas-meter":
      case "electricity-meter":
      case "water-meter": {
        setSaving(true)
        try {
          const nomorMeter = isEditing
            ? values.nomorLkm
            : await getNextMeterNumber(values.dateTime, type)
          const reading = values.reading === "" ? Number.NaN : Number(values.reading)
          // Ambil ulang pembacaan terakhir saat submit supaya selisih tidak
          // memakai state yang sudah usang saat form dibuka lama.
          const meterIdentity = type === "gas-meter" ? values.line.trim() : values.meterName.trim()
          const meterUnit = type === "gas-meter" ? "M3" : values.unit
          const last = await getLastMeterRecord(type, meterIdentity, values.dateTime, editReportId)
          setLastMeterReading(last?.reading ?? null)
          const usage = last ? reading - last.reading : 0
          const parsed = captureSchemas[type].safeParse({
            ...common,
            nomorMeter,
            meterName: meterIdentity,
            reading,
            usage,
            unit: meterUnit,
          })
          if (!parsed.success) {
            toast.error(parsed.error.issues[0]?.message ?? "Data meteran belum valid.")
            return
          }
          await saveRecord({
            type,
            dateTime: parsed.data.dateTime,
            line: parsed.data.line,
            area: parsed.data.area,
            machineId: parsed.data.meterName,
            machineName: parsed.data.meterName,
            description: `Pembacaan meter: ${parsed.data.reading} ${parsed.data.unit} (pemakaian ${parsed.data.usage} ${parsed.data.unit})`,
            technician: parsed.data.technician,
            recordData: {
              nomorMeter: parsed.data.nomorMeter,
              meterName: parsed.data.meterName,
              reading: parsed.data.reading,
              usage: parsed.data.usage,
              unit: parsed.data.unit,
              timKerja: parsed.data.timKerja,
              jamKerja: parsed.data.jamKerja,
            },
            actor,
          }, [{ category: "meter", files }], editOptions)
        } catch (error) {
          console.error(error)
          toast.error(error instanceof Error ? error.message : "Gagal menyimpan pembacaan meter.")
        } finally {
          setSaving(false)
        }
      }
    }
  }

  if (loadingReport) {
    return (
      <div className="mx-auto w-full max-w-7xl space-y-6 px-4 pb-10 sm:px-6 lg:px-8">
        <Button variant="outline" asChild>
          <Link href="/projects/input-laporan-teknik"><ArrowLeft className="mr-2 h-4 w-4" />Kembali</Link>
        </Button>
        <Card>
          <CardContent className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Memuat catatan...
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 pb-10 sm:px-6 lg:px-8">
      <Button variant="outline" asChild className="transition-colors hover:bg-muted">
        <Link href="/projects/input-laporan-teknik"><ArrowLeft className="mr-2 h-4 w-4" />Kembali</Link>
      </Button>

      <Card className="overflow-hidden shadow-sm">
        <CardHeader className="border-b bg-gradient-to-r from-muted/60 to-transparent">
          <div className="flex items-start gap-3">
            <div className="rounded-lg border bg-card p-2.5 shadow-sm">
              <FileText className="h-5 w-5 text-muted-foreground" />
            </div>
            <div className="space-y-1">
              <CardTitle>{isEditing ? `Edit ${TECHNICAL_RECORD_TYPE_LABELS[type]}` : TECHNICAL_RECORD_TYPE_LABELS[type]}</CardTitle>
              <CardDescription>
                {isEditing
                  ? "Perbarui data catatan teknik, lalu simpan perubahan."
                  : "Isi data pencatatan teknik. Catatan disimpan setelah formulir berhasil dikirim."}
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {draftRestored && !isEditing && (
            <div className="mb-6 flex items-start gap-3 rounded-lg border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              <p>Draft sebelumnya dipulihkan. Foto yang sudah diambil perlu diambil kembali.</p>
            </div>
          )}
          <form onSubmit={submit} className="space-y-6">
            <section className="space-y-4 rounded-xl border bg-muted/10 p-4">
              <div className="flex items-center gap-2">
                <Info className="h-4 w-4 text-muted-foreground" />
                <h3 className="text-sm font-semibold">Informasi umum</h3>
              </div>
            <div className="grid gap-4 md:grid-cols-2">
              {isWorkOrder ? (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="nomorLkm">Nomor {type.toUpperCase()}</Label>
                    <Input
                      id="nomorLkm"
                      value={nomorLkmLoading ? "Membuat nomor otomatis..." : values.nomorLkm}
                      readOnly
                      placeholder={`Nomor ${type.toUpperCase()} otomatis`}
                      className="border-primary/20 bg-primary/5 font-mono text-sm"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="kodeDowntime">Kode {type === "lkm" ? "Downtime" : type.toUpperCase()}</Label>
                    <Input
                      id="kodeDowntime"
                      value={values.kodeDowntime}
                      readOnly
                      placeholder={`Kode ${type === "lkm" ? "downtime" : type.toUpperCase()} otomatis`}
                      className="border-primary/20 bg-primary/5 font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="dateTime">Tanggal</Label>
                    <Input id="dateTime" type="date" value={values.dateTime} onChange={(event) => setField("dateTime", event.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="timKerja">Tim kerja</Label>
                    <Select value={values.timKerja} onValueChange={(value) => setField("timKerja", value)}>
                      <SelectTrigger id="timKerja" className="w-full"><SelectValue placeholder="Pilih tim kerja" /></SelectTrigger>
                      <SelectContent>
                        {Array.from(new Set([...TEAM_OPTIONS, values.timKerja].filter(Boolean))).map((value) => (
                          <SelectItem key={value} value={value}>{value}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="jamKerja">Jam Kerja</Label>
                    <Select value={values.jamKerja} onValueChange={(value) => setField("jamKerja", value)}>
                      <SelectTrigger id="jamKerja" className="w-full"><SelectValue placeholder="Pilih jam kerja" /></SelectTrigger>
                      <SelectContent>
                        {JAM_KERJA_OPTIONS.map((value) => (
                          <SelectItem key={value} value={value}>{value}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="line">Line</Label>
                    <Select value={values.line} onValueChange={(value) => setField("line", value)}>
                      <SelectTrigger id="line" className="w-full"><SelectValue placeholder="Pilih line" /></SelectTrigger>
                      <SelectContent>
                        {["Line 09", "Line 18", "Line 19", "Line 20", "Line 21", "Line 22", "Line 23", "Line 24"].map((value) => (
                          <SelectItem key={value} value={value}>{value}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="machineId">Nama Mesin</Label>
                    <MachineNameField
                      value={machineInputValue}
                      onChange={selectMachine}
                      machines={machines}
                      machinesLoading={machinesLoading}
                      machinesError={machinesError}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="nomorMesin">Nomor Mesin</Label>
                    <Input
                      id="nomorMesin"
                      value={values.nomorMesin}
                      onChange={(event) => setField("nomorMesin", event.target.value)}
                      placeholder="Masukkan nomor mesin"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="kategori">Kategori Kerusakan</Label>
                    <Select value={values.kategori} onValueChange={(value) => setField("kategori", value as KerusakanCategory)}>
                      <SelectTrigger id="kategori" className="w-full"><SelectValue placeholder="Pilih kategori kerusakan" /></SelectTrigger>
                      <SelectContent>
                        {WORK_ORDER_CATEGORY_OPTIONS.map((value) => (
                          <SelectItem key={value} value={value}>{CATEGORY_LABELS[value]}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="technician">Nama teknisi</Label>
                    <Input id="technician" value={values.technician} onChange={(event) => setField("technician", event.target.value)} />
                  </div>
                </>
              ) : isMeter ? (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="nomorMeter">Nomor Laporan</Label>
                    <Input
                      id="nomorMeter"
                      value={nomorLkmLoading ? "Membuat nomor otomatis..." : values.nomorLkm}
                      readOnly
                      placeholder="Nomor otomatis"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="dateTime">Tanggal dan jam</Label>
                    <Input id="dateTime" type="datetime-local" value={values.dateTime} onChange={(event) => setField("dateTime", event.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="technician">Petugas pencatat</Label>
                    <Input id="technician" value={values.technician} onChange={(event) => setField("technician", event.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="line">Lokasi / line</Label>
                    <MeterLocationField
                      type={type as MeterRecordType}
                      value={values.line}
                      onChange={(value) => setField("line", value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="timKerja">Tim kerja</Label>
                    <Select value={values.timKerja} onValueChange={(value) => setField("timKerja", value)}>
                      <SelectTrigger id="timKerja" className="w-full"><SelectValue placeholder="Pilih tim kerja" /></SelectTrigger>
                      <SelectContent>
                        {Array.from(new Set([...TEAM_OPTIONS, values.timKerja].filter(Boolean))).map((value) => (
                          <SelectItem key={value} value={value}>{value}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="jamKerja">Jam Kerja</Label>
                    <Select value={values.jamKerja} onValueChange={(value) => setField("jamKerja", value)}>
                      <SelectTrigger id="jamKerja" className="w-full"><SelectValue placeholder="Pilih jam kerja" /></SelectTrigger>
                      <SelectContent>
                        {JAM_KERJA_OPTIONS.map((value) => (
                          <SelectItem key={value} value={value}>{value}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {!isGasMeter && (
                    <div className="space-y-2">
                      <Label htmlFor="meterName">Identitas meter</Label>
                      <Input id="meterName" value={values.meterName} onChange={(event) => setField("meterName", event.target.value)} placeholder="Diisi otomatis dari pencatatan terakhir" />
                    </div>
                  )}
                  <div className="space-y-2">
                    <Label htmlFor="reading">Angka pembacaan{isGasMeter ? " (M3)" : ""}</Label>
                    <Input id="reading" type="number" min="0" step="any" value={values.reading} onChange={(event) => setField("reading", event.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="meterUsage">Pemakaian / Selisih</Label>
                    <Input
                      id="meterUsage"
                      value={meterUsage === null ? "-" : `${meterUsage} ${effectiveMeterUnit}`.trim()}
                      readOnly
                      placeholder="Otomatis dari pencatatan terakhir"
                    />
                  </div>
                  {!isGasMeter && (
                    <div className="space-y-2">
                      <Label htmlFor="unit">Satuan</Label>
                      <Input id="unit" value={values.unit} onChange={(event) => setField("unit", event.target.value)} placeholder="Isi sesuai satuan pada meter" />
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="dateTime">Tanggal dan jam</Label>
                    <Input id="dateTime" type="datetime-local" value={values.dateTime} onChange={(event) => setField("dateTime", event.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="technician">Teknisi</Label>
                    <Input id="technician" value={values.technician} onChange={(event) => setField("technician", event.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="machineId">Nama Mesin</Label>
                    <MachineNameField
                      value={machineInputValue}
                      onChange={selectMachine}
                      machines={machines}
                      machinesLoading={machinesLoading}
                      machinesError={machinesError}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="line">Line</Label>
                    <Input id="line" value={values.line} onChange={(event) => setField("line", event.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="area">Area</Label>
                    <Input id="area" value={values.area} onChange={(event) => setField("area", event.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="timKerja">Tim kerja</Label>
                    <Select value={values.timKerja} onValueChange={(value) => setField("timKerja", value)}>
                      <SelectTrigger id="timKerja" className="w-full"><SelectValue placeholder="Pilih tim kerja" /></SelectTrigger>
                      <SelectContent>
                        {Array.from(new Set([...TEAM_OPTIONS, values.timKerja].filter(Boolean))).map((value) => (
                          <SelectItem key={value} value={value}>{value}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="jamKerja">Jam Kerja</Label>
                    <Select value={values.jamKerja} onValueChange={(value) => setField("jamKerja", value)}>
                      <SelectTrigger id="jamKerja" className="w-full"><SelectValue placeholder="Pilih jam kerja" /></SelectTrigger>
                      <SelectContent>
                        {JAM_KERJA_OPTIONS.map((value) => (
                          <SelectItem key={value} value={value}>{value}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </>
              )}
            </div>
            </section>

            {isWorkOrder && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="description">Uraian pekerjaan / kendala</Label>
                  <Textarea id="description" rows={4} value={values.description} onChange={(event) => setField("description", event.target.value)} />
                </div>
                {isLkm ? (
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="action">Tindakan / perbaikan</Label>
                      <Textarea id="action" rows={3} value={values.action} onChange={(event) => setField("action", event.target.value)} />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="waktuA">Waktu Dilaporkan</Label>
                        <Input id="waktuA" type="datetime-local" value={values.waktuDiterima} onChange={(event) => setField("waktuDiterima", event.target.value)} />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="waktuB">Waktu Dikerjakan</Label>
                        <Input id="waktuB" type="datetime-local" value={values.waktuDikerjakan} onChange={(event) => setField("waktuDikerjakan", event.target.value)} />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="waktuC">Waktu Diserahkan</Label>
                        <Input id="waktuC" type="datetime-local" value={values.waktuSelesai} onChange={(event) => setField("waktuSelesai", event.target.value)} />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="waktuD">Waktu Diterima</Label>
                        <Input id="waktuD" type="datetime-local" value={values.waktuDiserahkan} onChange={(event) => setField("waktuDiserahkan", event.target.value)} />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Label htmlFor="action">Tindakan / perbaikan</Label>
                    <Textarea id="action" rows={3} value={values.action} onChange={(event) => setField("action", event.target.value)} />
                  </div>
                )}
                {isLkm && (
                  <div className="space-y-3 rounded-xl border bg-muted/10 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Clock3 className="h-4 w-4 text-muted-foreground" />
                        <Label>Line Stop &amp; Line Start (opsional)</Label>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={addLineStop}
                        className="gap-2 transition-all hover:border-primary/50 hover:bg-primary/5"
                      >
                        <Plus className="h-4 w-4" />
                        Tambah line stop
                      </Button>
                    </div>
                    {lineStops.map((item, index) => {
                      const entryMinutes = calculateLineStopIntervalMinutes(item.lineStop, item.lineStart)
                      const hasEntryTimes = Boolean(item.lineStop.trim() && item.lineStart.trim())
                      return (
                        <div key={index} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
                          <div className="space-y-2">
                            <Label htmlFor={`lineStop-${index}`}>
                              {lineStops.length > 1 ? `Line Stop #${index + 1}` : "Line Stop (opsional)"}
                              {lineStops.length > 1 && hasEntryTimes && (
                                <span className="ml-2 text-xs font-normal text-muted-foreground">
                                  ({entryMinutes} menit)
                                </span>
                              )}
                            </Label>
                            <Input
                              id={`lineStop-${index}`}
                              type="datetime-local"
                              value={item.lineStop}
                              onChange={(event) => updateLineStop(index, "lineStop", event.target.value)}
                            />
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor={`lineStart-${index}`}>
                              {lineStops.length > 1 ? `Line Start #${index + 1}` : "Line Start (opsional)"}
                            </Label>
                            <Input
                              id={`lineStart-${index}`}
                              type="datetime-local"
                              value={item.lineStart}
                              onChange={(event) => updateLineStop(index, "lineStart", event.target.value)}
                            />
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="sm:mt-6"
                            onClick={() => removeLineStop(index)}
                            aria-label={`Hapus line stop ${index + 1}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      )
                    })}
                  </div>
                )}
                {isLkm && (
                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-gradient-to-r from-amber-50 to-white p-4 transition-shadow hover:shadow-sm">
                      <div className="flex items-center gap-3">
                        <div className="rounded-md bg-amber-100 p-2">
                          <Clock3 className="h-4 w-4 text-amber-700" />
                        </div>
                        <div>
                          <p className="text-xs font-medium uppercase tracking-wide text-amber-800/80">Repair Time</p>
                          <p className="text-sm text-muted-foreground">Dihitung dari Waktu A sampai Waktu D</p>
                        </div>
                      </div>
                      <p className="shrink-0 whitespace-nowrap text-xl font-semibold tabular-nums text-amber-900">
                        {calculateDowntimeMinutes(values.waktuDiterima, values.waktuDiserahkan)} menit
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-3 rounded-lg border border-rose-200 bg-gradient-to-r from-rose-50 to-white p-4 transition-shadow hover:shadow-sm">
                      <div className="flex items-center gap-3">
                        <div className="rounded-md bg-rose-100 p-2">
                          <Clock3 className="h-4 w-4 text-rose-700" />
                        </div>
                        <div>
                          <p className="text-xs font-medium uppercase tracking-wide text-rose-800/80">Downtime Line Stop</p>
                          <p className="text-sm text-muted-foreground">
                            {completedLineStopCount > 1
                              ? `Dihitung dari ${completedLineStopCount} kejadian Line Stop`
                              : "Dihitung dari Line Stop sampai Line Start"}
                          </p>
                        </div>
                      </div>
                      <p className="shrink-0 whitespace-nowrap text-xl font-semibold tabular-nums text-rose-900">
                        {totalLineStopMinutes} menit
                      </p>
                    </div>
                  </div>
                )}
                <div className="space-y-3 rounded-xl border bg-muted/10 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Package className="h-4 w-4 text-muted-foreground" />
                      <Label>Penggunaan Spare Part</Label>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={addSparePart}
                      className="gap-2 transition-all hover:border-primary/50 hover:bg-primary/5"
                    >
                      <Plus className="h-4 w-4" />
                      Tambah spare part
                    </Button>
                  </div>
                  {spareParts.map((item, index) => (
                    <div key={index} className="grid gap-3 sm:grid-cols-[1fr_140px_auto]">
                      <div className="space-y-2">
                        {index === 0 && <Label htmlFor={`sparePartName-${index}`}>Nama part</Label>}
                        <Input
                          id={`sparePartName-${index}`}
                          value={item.name}
                          onChange={(event) => updateSparePart(index, "name", event.target.value)}
                          placeholder="Nama spare part"
                        />
                      </div>
                      <div className="space-y-2">
                        {index === 0 && <Label htmlFor={`sparePartQty-${index}`}>Jumlah part</Label>}
                        <Input
                          id={`sparePartQty-${index}`}
                          type="number"
                          min="1"
                          step="1"
                          value={item.quantity}
                          onChange={(event) => updateSparePart(index, "quantity", event.target.value)}
                        />
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className={index === 0 ? "mt-6" : "mt-0"}
                        onClick={() => removeSparePart(index)}
                        aria-label={`Hapus spare part ${index + 1}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </>
            )}

            {isEditing && visibleExistingAttachments.length > 0 && (
              <div className="space-y-2">
                <Label>Foto tersimpan</Label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                  {visibleExistingAttachments.map((attachment, index) => (
                    <div key={`${attachment.path ?? attachment.name}-${index}`} className="relative overflow-hidden rounded-md border">
                      <AttachmentThumbnail
                        attachment={attachment}
                        size="full"
                        linked
                        className="h-28 w-full object-cover"
                      />
                      <Button
                        type="button"
                        variant="destructive"
                        size="icon"
                        className="absolute right-2 top-2 h-7 w-7"
                        onClick={() => removeExistingAttachment(attachment.path)}
                        aria-label={`Hapus ${attachment.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <section className="space-y-3 rounded-xl border bg-muted/10 p-4">
              <div className="flex items-center gap-2">
                <Camera className="h-4 w-4 text-muted-foreground" />
                <h3 className="text-sm font-semibold">Dokumentasi foto</h3>
              </div>
              {isWorkOrder && (
                <div className="grid gap-4 md:grid-cols-3">
                  <PhotoInput id="photosLkm" label={`Foto ${type.toUpperCase()}`} files={lkmFiles} onChange={setLkmFiles} />
                  <PhotoInput id="photosBefore" label="Foto Sebelum" files={beforeFiles} onChange={setBeforeFiles} />
                  <PhotoInput id="photosAfter" label="Foto Sesudah" files={afterFiles} onChange={setAfterFiles} />
                </div>
              )}
              {!isMeter && !isWorkOrder && (
                <PhotoInput id="photos" label="Foto pendukung (opsional)" files={files} onChange={setFiles} />
              )}
              {isMeter && (
                <PhotoInput id="photos" label="Foto meter (opsional)" files={files} onChange={setFiles} />
              )}
            </section>

            <div className="sticky bottom-0 -mx-6 mt-2 flex justify-end gap-2 border-t bg-card/95 px-6 py-4 backdrop-blur supports-[backdrop-filter]:bg-card/80">
              <Button type="button" variant="outline" asChild className="transition-colors hover:bg-muted">
                <Link href="/projects/input-laporan-teknik" onClick={() => { if (!isEditing) clearFormDraft(draftKey) }}>Batal</Link>
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="min-w-40 gap-2 shadow-sm transition-all hover:shadow-md"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {isEditing ? "Simpan Perubahan" : "Simpan Catatan"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
