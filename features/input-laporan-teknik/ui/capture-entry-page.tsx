"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, Loader2, Plus, Save, Trash2 } from "lucide-react"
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
  buildRecordNumberPrefix,
  createCaptureRecord,
  deleteReportAttachment,
  getLastMeterRecord,
  getLatestMeterIdentity,
  getNextLkmNumber,
  getNextMeterNumber,
  getNextPmNumber,
  getReportById,
  updateCaptureRecord,
  uploadReportAttachments,
  type CaptureRecordInput,
} from "../data/reports-firestore"
import { subscribeMachines } from "../data/machines-firestore"
import { CATEGORY_LABELS, TECHNICAL_RECORD_TYPE_LABELS } from "../model/constants"
import {
  captureSchemas,
} from "../model/capture-schema"
import type { KerusakanCategory, LaporanTeknik, MeterRecordType, ReportAttachment, ReportAttachmentCategory, SparePartUsage, TechnicalRecordType } from "../model/types"
import type { Machine } from "../model/types"
import {
  getJamKerjaFromTime,
  JAM_KERJA_OPTIONS,
  normalizeJamKerja,
  resolveReportJamKerja,
} from "../lib/jam-kerja"
import { clearFormDraft, formDraftKey, readFormDraft, writeFormDraft } from "../lib/form-draft"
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

function normalizeDowntimeCodePart(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/^(line|shift)\s*/i, "")
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .replace(/[^a-z0-9 ]/g, "")
}

function buildRecordCode(type: "lkm" | "pm", input: {
  dateTime: string
  timKerja: string
  line: string
  machineCode: string
  nomorMesin: string
  kategori: KerusakanCategory | ""
}) {
  const date = new Date(input.dateTime)
  if (Number.isNaN(date.getTime())) return ""

  const yy = String(date.getFullYear()).slice(-2)
  const mm = String(date.getMonth() + 1).padStart(2, "0")
  const dd = String(date.getDate()).padStart(2, "0")
  const teamMatch = input.timKerja.match(/\d{2}/)
  const lineMatch = input.line.match(/\d{2}/)
  const teamCode = teamMatch?.[0] ?? lineMatch?.[0] ?? "00"
  const machineCode = normalizeDowntimeCodePart(input.machineCode) || "00"
  const nomorMesin = normalizeDowntimeCodePart(input.nomorMesin) || "00"
  const kategori = input.kategori ? normalizeDowntimeCodePart(input.kategori.replace(/^kerusakan-/i, "")) : ""

  return `${type}-${dd}${mm}${yy}-${teamCode}-${machineCode}-${nomorMesin}-${kategori}`
}

function isWorkOrderType(type: TechnicalRecordType) {
  return type === "lkm" || type === "pm"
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
    meterName: "",
    reading: "",
    unit: "",
  }
}

const TEAM_OPTIONS = ["Shift 1", "Shift 2", "Shift 3", "Repair", "Packing", "Utility", "WWTP"]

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
      : record?.nomorMeter
  const kodeDokumen = type === "lkm"
    ? record?.kodeDowntime
    : type === "pm"
      ? record?.kodePm
      : undefined

  return {
    ...base,
    dateTime: isWorkOrder ? timestampToDateOnly(report.tanggalKejadian) : fallbackDateTime,
    line: report.line,
    area: report.area ?? "",
    machineId: report.machineId,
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
    meterName: record?.meterName ?? report.machineName,
    reading: record?.reading !== undefined ? String(record.reading) : "",
    unit: record?.unit ?? "",
  }
}

export function CaptureEntryPage({ type, editReportId }: CaptureEntryPageProps) {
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
  const [saving, setSaving] = useState(false)
  const [nomorLkmLoading, setNomorLkmLoading] = useState(false)
  const [lastMeterReading, setLastMeterReading] = useState<number | null>(null)
  const reservedMeterNumberRef = useRef<{ prefix: string; number: string } | null>(null)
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
    setDraftRestored(true)
  }, [draftKey, isEditing, type])

  useEffect(() => {
    if (isEditing || !draftLoadedRef.current) return
    writeFormDraft(draftKey, values, spareParts)
  }, [draftKey, isEditing, values, spareParts])

  const isMeter = type.endsWith("-meter")
  const isLkm = type === "lkm"
  const isWorkOrder = isWorkOrderType(type)
  const selectedMachine = machines.find((machine) => machine.id === values.machineId)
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
    if (isEditing || !isWorkOrder || !values.dateTime || !values.timKerja) return

    let active = true
    const generateNumber = isLkm ? getNextLkmNumber : getNextPmNumber
    const label = isLkm ? "LKM" : "PM"
    setNomorLkmLoading(true)
    generateNumber(values.dateTime, values.timKerja)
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
  }, [isEditing, isLkm, isWorkOrder, values.dateTime, values.timKerja])

  useEffect(() => {
    if (!isWorkOrder) return

    const kodeDokumen = buildRecordCode(type === "pm" ? "pm" : "lkm", {
      dateTime: values.dateTime,
      timKerja: values.timKerja,
      line: values.line,
      machineCode: selectedMachine?.name ?? selectedMachine?.code ?? "",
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
    values.timKerja,
    values.line,
    values.nomorMesin,
    values.kategori,
    selectedMachine?.code,
    selectedMachine?.name,
  ])

  useEffect(() => {
    if (!isMeter || !values.dateTime) return

    let active = true
    const meterType = type as MeterRecordType
    const timKerjaForNumber = values.timKerja || values.jamKerja
    const prefix = buildRecordNumberPrefix(values.dateTime, timKerjaForNumber, meterType)
    const cached = reservedMeterNumberRef.current
    const numberRequest: Promise<string | null> = isEditing
      ? Promise.resolve(null)
      : cached?.prefix === prefix
        ? Promise.resolve(cached.number)
        : getNextMeterNumber(values.dateTime, timKerjaForNumber, meterType).then((nomor) => {
            reservedMeterNumberRef.current = { prefix, number: nomor }
            return nomor
          })

    setNomorLkmLoading(true)
    Promise.all([numberRequest, getLatestMeterIdentity(meterType, editReportId)])
      .then(([nomor, identity]) => {
        if (!active) return
        setValues((current) => ({
          ...current,
          nomorLkm: nomor ?? current.nomorLkm,
          meterName: current.meterName || identity?.meterName || "",
          unit: current.unit || identity?.unit || "",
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
  }, [editReportId, isEditing, isMeter, type, values.dateTime, values.jamKerja, values.timKerja])

  useEffect(() => {
    if (!isMeter || !values.dateTime || !values.meterName.trim()) {
      setLastMeterReading(null)
      return
    }

    let active = true
    getLastMeterRecord(
      type as MeterRecordType,
      values.meterName,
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
  }, [editReportId, isMeter, type, values.dateTime, values.meterName])

  const actor = {
    uid: user?.uid ?? "",
    name: userProfile?.fullName ?? user?.email ?? "User",
  }
  function setField<K extends keyof CaptureFormState>(key: K, value: CaptureFormState[K]) {
    setValues((current) => ({ ...current, [key]: value }))
  }

  function selectMachine(machineId: string) {
    const machine = machines.find((item) => item.id === machineId)
    setValues((current) => ({
      ...current,
      machineId,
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
      case "pm": {
        const machine = machines.find((item) => item.id === values.machineId)
        if (!machine) {
          toast.error("Mesin yang dipilih tidak ditemukan.")
          return
        }
        if (isLkm && !isValidDowntimeSequence(values.waktuDiterima, values.waktuDikerjakan, values.waktuSelesai, values.waktuDiserahkan)) {
          toast.error("Urutan waktu downtime harus A, B, C, lalu D dan tidak boleh mundur.")
          return
        }
        setSaving(true)
        try {
          const generateNumber = isLkm ? getNextLkmNumber : getNextPmNumber
          const nomorDokumen = isEditing
            ? values.nomorLkm
            : await generateNumber(values.dateTime, values.timKerja)
          const kodeDokumen = buildRecordCode(isLkm ? "lkm" : "pm", {
            dateTime: values.dateTime,
            timKerja: values.timKerja,
            line: values.line,
            machineCode: selectedMachine?.name ?? selectedMachine?.code ?? "",
            nomorMesin: values.nomorMesin,
            kategori: values.kategori,
          })
          const sparePartsUsed = spareParts
            .filter((item) => item.name.trim())
            .map((item) => ({ name: item.name.trim(), quantity: item.quantity }))
          const sharedFields = {
            ...common,
            machineId: values.machineId,
            timKerja: values.timKerja,
            nomorMesin: values.nomorMesin,
            kategori: values.kategori,
            description: values.description,
            action: values.action,
            sparePartsUsed,
          }
          const parsed = isLkm
            ? captureSchemas.lkm.safeParse({
                ...sharedFields,
                nomorLkm: nomorDokumen,
                kodeDowntime: kodeDokumen,
                waktuDiterima: values.waktuDiterima,
                waktuDikerjakan: values.waktuDikerjakan,
                waktuSelesai: values.waktuSelesai,
                waktuDiserahkan: values.waktuDiserahkan,
                downtime: calculateDowntimeMinutes(values.waktuDiterima, values.waktuDiserahkan),
              })
            : captureSchemas.pm.safeParse({
                ...sharedFields,
                nomorPm: nomorDokumen,
                kodePm: kodeDokumen,
              })
          if (!parsed.success) {
            toast.error(parsed.error.issues[0]?.message ?? `Data ${isLkm ? "LKM" : "PM"} belum valid.`)
            return
          }
          const data = parsed.data
          await saveRecord({
            type,
            dateTime: data.dateTime,
            line: data.line,
            area: data.area,
            machineId: machine.id,
            machineName: machine.name,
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
                  }
                : {
                    nomorPm: data.nomorPm,
                    kodePm: data.kodePm,
                  }),
            },
            actor,
          }, [
            { category: "lkm", files: lkmFiles },
            { category: "before", files: beforeFiles },
            { category: "after", files: afterFiles },
          ], editOptions)
        } catch (error) {
          console.error(error)
          toast.error(error instanceof Error ? error.message : `Gagal menyimpan laporan ${isLkm ? "LKM" : "PM"}.`)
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
          const timKerjaForNumber = values.timKerja || values.jamKerja
          const prefix = buildRecordNumberPrefix(values.dateTime, timKerjaForNumber, type)
          const cached = reservedMeterNumberRef.current
          const nomorMeter = isEditing
            ? values.nomorLkm
            : cached?.prefix === prefix
              ? cached.number
              : await getNextMeterNumber(values.dateTime, timKerjaForNumber, type)
          const reading = values.reading === "" ? Number.NaN : Number(values.reading)
          // Ambil ulang pembacaan terakhir saat submit supaya selisih tidak
          // memakai state yang sudah usang saat form dibuka lama.
          const last = await getLastMeterRecord(type, values.meterName, values.dateTime, editReportId)
          setLastMeterReading(last?.reading ?? null)
          const usage = last ? reading - last.reading : 0
          const parsed = captureSchemas[type].safeParse({
            ...common,
            nomorMeter,
            meterName: values.meterName,
            reading,
            usage,
            unit: values.unit,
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
      <Button variant="outline" asChild>
        <Link href="/projects/input-laporan-teknik"><ArrowLeft className="mr-2 h-4 w-4" />Kembali</Link>
      </Button>

      <Card>
        <CardHeader>
          <CardTitle>{isEditing ? `Edit ${TECHNICAL_RECORD_TYPE_LABELS[type]}` : TECHNICAL_RECORD_TYPE_LABELS[type]}</CardTitle>
          <CardDescription>
            {isEditing
              ? "Perbarui data catatan teknik, lalu simpan perubahan."
              : "Isi data pencatatan teknik. Catatan disimpan setelah formulir berhasil dikirim."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {draftRestored && !isEditing && (
            <p className="mb-4 rounded-md bg-muted p-3 text-sm text-muted-foreground">
              Draft sebelumnya dipulihkan. Foto yang sudah diambil perlu diambil kembali.
            </p>
          )}
          <form onSubmit={submit} className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2">
              {isWorkOrder ? (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="nomorLkm">Nomor {isLkm ? "LKM" : "PM"}</Label>
                    <Input
                      id="nomorLkm"
                      value={nomorLkmLoading ? "Membuat nomor otomatis..." : values.nomorLkm}
                      readOnly
                      placeholder={`Nomor ${isLkm ? "LKM" : "PM"} otomatis`}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="kodeDowntime">Kode {isLkm ? "Downtime" : "PM"}</Label>
                    <Input
                      id="kodeDowntime"
                      value={values.kodeDowntime}
                      readOnly
                      placeholder={`Kode ${isLkm ? "downtime" : "PM"} otomatis`}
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
                    <Select value={values.machineId} onValueChange={selectMachine} disabled={machinesLoading}>
                      <SelectTrigger id="machineId" className="w-full"><SelectValue placeholder={machinesLoading ? "Memuat mesin..." : "Pilih mesin"} /></SelectTrigger>
                      <SelectContent>{machines.filter((machine) => machine.active || machine.id === values.machineId).map((machine) => (
                        <SelectItem key={machine.id} value={machine.id}>{machine.code} - {machine.name}</SelectItem>
                      ))}</SelectContent>
                    </Select>
                    {machinesError && <p className="text-sm text-destructive">Gagal memuat mesin: {machinesError}</p>}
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
                    <Input id="technician" value={values.technician} readOnly />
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
                    <Input id="line" value={values.line} onChange={(event) => setField("line", event.target.value)} />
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
                    <Label htmlFor="meterName">Identitas meter</Label>
                    <Input id="meterName" value={values.meterName} onChange={(event) => setField("meterName", event.target.value)} placeholder="Diisi otomatis dari pencatatan terakhir" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="reading">Angka pembacaan</Label>
                    <Input id="reading" type="number" min="0" step="any" value={values.reading} onChange={(event) => setField("reading", event.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="meterUsage">Pemakaian / Selisih</Label>
                    <Input
                      id="meterUsage"
                      value={meterUsage === null ? "-" : `${meterUsage} ${values.unit}`.trim()}
                      readOnly
                      placeholder="Otomatis dari pencatatan terakhir"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="unit">Satuan</Label>
                    <Input id="unit" value={values.unit} onChange={(event) => setField("unit", event.target.value)} placeholder="Isi sesuai satuan pada meter" />
                  </div>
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
                    <Select value={values.machineId} onValueChange={selectMachine} disabled={machinesLoading}>
                      <SelectTrigger id="machineId" className="w-full"><SelectValue placeholder={machinesLoading ? "Memuat mesin..." : "Pilih mesin"} /></SelectTrigger>
                      <SelectContent>{machines.filter((machine) => machine.active || machine.id === values.machineId).map((machine) => (
                        <SelectItem key={machine.id} value={machine.id}>{machine.code} - {machine.name}</SelectItem>
                      ))}</SelectContent>
                    </Select>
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
                        <Label htmlFor="waktuA">Waktu A - diterima</Label>
                        <Input id="waktuA" type="datetime-local" value={values.waktuDiterima} onChange={(event) => setField("waktuDiterima", event.target.value)} />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="waktuB">Waktu B - dikerjakan</Label>
                        <Input id="waktuB" type="datetime-local" value={values.waktuDikerjakan} onChange={(event) => setField("waktuDikerjakan", event.target.value)} />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="waktuC">Waktu C - selesai</Label>
                        <Input id="waktuC" type="datetime-local" value={values.waktuSelesai} onChange={(event) => setField("waktuSelesai", event.target.value)} />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="waktuD">Waktu D - diserahkan</Label>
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
                  <div className="rounded-md border bg-muted/20 p-4">
                    <p className="text-sm font-medium">
                      Total downtime: {calculateDowntimeMinutes(values.waktuDiterima, values.waktuDiserahkan)} menit
                    </p>
                  </div>
                )}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label>Penggunaan Spare Part</Label>
                    <Button type="button" variant="outline" size="sm" onClick={addSparePart}>
                      <Plus className="mr-2 h-4 w-4" />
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
                  {visibleExistingAttachments.map((attachment) => (
                    <div key={attachment.path} className="relative overflow-hidden rounded-md border">
                      <a href={attachment.downloadUrl} target="_blank" rel="noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={attachment.downloadUrl} alt={attachment.name} className="h-28 w-full object-cover" />
                      </a>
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

            {isWorkOrder && (
              <div className="grid gap-4 md:grid-cols-3">
                <PhotoInput id="photosLkm" label={`Foto ${isLkm ? "LKM" : "PM"}`} files={lkmFiles} onChange={setLkmFiles} />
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

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" asChild>
                <Link href="/projects/input-laporan-teknik" onClick={() => { if (!isEditing) clearFormDraft(draftKey) }}>Batal</Link>
              </Button>
              <Button type="submit" disabled={saving || (!isMeter && (machinesLoading || Boolean(machinesError)))}>
                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                {isEditing ? "Simpan Perubahan" : "Simpan Catatan"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
