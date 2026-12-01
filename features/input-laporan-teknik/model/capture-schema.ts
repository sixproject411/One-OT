import { z } from "zod"

import { JAM_KERJA_OPTIONS, TECHNICAL_RECORD_TYPES } from "./types"

const commonFields = {
  type: z.enum(TECHNICAL_RECORD_TYPES),
  dateTime: z.string().min(1, "Tanggal dan jam wajib diisi"),
  line: z.string().trim().min(1, "Line atau lokasi wajib diisi").max(80),
  area: z.string().trim().max(80),
  technician: z.string().trim().min(1, "Nama petugas wajib diisi").max(120),
  jamKerja: z.enum(JAM_KERJA_OPTIONS),
  timKerja: z.string().trim().max(80),
}

const kerusakanSchema = z.enum([
  "kerusakan-elektrik",
  "kerusakan-mekanik",
  "kerusakan-spare-part",
  "kerusakan-belt-transfer",
  "kerusakan-sistem-angin",
])

const sparePartsUsedSchema = z.array(z.object({
  name: z.string().trim().min(1, "Nama spare part wajib diisi").max(120),
  quantity: z.number().int().min(1, "Jumlah spare part minimal 1").max(10000),
}))

const lineStopsSchema = z.array(z.object({
  lineStop: z.string().trim().min(1, "Waktu Line Stop wajib diisi"),
  lineStart: z.string().trim().min(1, "Waktu Line Start wajib diisi"),
}))

const workOrderFields = {
  machineId: z.string().min(1, "Pilih mesin"),
  timKerja: z.string().trim().min(1, "Tim kerja wajib diisi").max(80),
  nomorMesin: z.string().trim().min(1, "Nomor mesin wajib diisi").max(80),
  kategori: kerusakanSchema,
  description: z.string().trim().min(10, "Uraian minimal 10 karakter").max(2000),
  action: z.string().trim().max(1000),
  sparePartsUsed: sparePartsUsedSchema,
}

export const lkmCaptureSchema = z.object({
  ...commonFields,
  ...workOrderFields,
  type: z.literal("lkm"),
  nomorLkm: z.string().trim().min(1, "Nomor LKM wajib diisi").max(80),
  kodeDowntime: z.string().trim().max(80),
  waktuDiterima: z.string().min(1, "Waktu diterima wajib diisi"),
  waktuDikerjakan: z.string().min(1, "Waktu dikerjakan wajib diisi"),
  waktuSelesai: z.string().min(1, "Waktu selesai wajib diisi"),
  waktuDiserahkan: z.string().min(1, "Waktu diserahkan wajib diisi"),
  lineStop: z.string().optional(),
  lineStart: z.string().optional(),
  lineStops: lineStopsSchema.optional(),
  totalLineStopMenit: z.number().int().min(0).max(10080).optional(),
  downtime: z.number().int().min(0).max(10080),
})

export const pmCaptureSchema = z.object({
  ...commonFields,
  ...workOrderFields,
  type: z.literal("pm"),
  nomorPm: z.string().trim().min(1, "Nomor PM wajib diisi").max(80),
  kodePm: z.string().trim().max(80),
})

export const lktCaptureSchema = z.object({
  ...commonFields,
  ...workOrderFields,
  type: z.literal("lkt"),
  nomorLkt: z.string().trim().min(1, "Nomor LKT wajib diisi").max(80),
  kodeLkt: z.string().trim().max(80),
})

const meterFields = {
  ...commonFields,
  nomorMeter: z.string().trim().min(1, "Nomor catatan meter wajib diisi").max(80),
  meterName: z.string().trim().min(1, "Identitas meter wajib diisi").max(120),
  reading: z.number({ invalid_type_error: "Angka pembacaan wajib diisi" }).finite().min(0),
  usage: z.number().finite().min(0, "Angka pembacaan tidak boleh lebih kecil dari pencatatan terakhir"),
  unit: z.string().trim().min(1, "Satuan wajib diisi").max(30),
}

export const gasMeterCaptureSchema = z.object({
  ...meterFields,
  meterName: z.string().trim().max(120).optional().default(""),
  unit: z.string().trim().min(1).max(30).default("M3"),
  type: z.literal("gas-meter"),
})

export const electricityMeterCaptureSchema = z.object({
  ...meterFields,
  meterName: z.string().trim().max(120).optional().default(""),
  unit: z.string().trim().min(1).max(30).default("kWh"),
  type: z.literal("electricity-meter"),
})

export const waterMeterCaptureSchema = z.object({
  ...meterFields,
  meterName: z.string().trim().max(120).optional().default(""),
  unit: z.string().trim().min(1).max(30).default("M3"),
  ph: z.number().finite().min(0, "Nilai pH minimal 0").max(14, "Nilai pH maksimal 14").optional(),
  debit: z.number().finite().min(0, "Nilai debit minimal 0").optional(),
  type: z.literal("water-meter"),
})

export const captureSchemas = {
  lkm: lkmCaptureSchema,
  pm: pmCaptureSchema,
  lkt: lktCaptureSchema,
  "gas-meter": gasMeterCaptureSchema,
  "electricity-meter": electricityMeterCaptureSchema,
  "water-meter": waterMeterCaptureSchema,
}
