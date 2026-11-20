import { z } from "zod"

import {
  KERUSAKAN_CATEGORIES,
  LAPORAN_PRIORITIES,
} from "./types"

export const laporanTeknikFormSchema = z.object({
  tanggalKejadian: z
    .string()
    .min(1, "Tanggal dan jam kejadian wajib diisi"),
  line: z
    .string()
    .trim()
    .min(1, "Line wajib diisi")
    .max(80, "Line maksimal 80 karakter"),
  area: z
    .string()
    .trim()
    .max(80, "Area maksimal 80 karakter")
    .optional(),
  machineId: z.string().min(1, "Pilih mesin yang rusak"),
  kategori: z.enum(KERUSAKAN_CATEGORIES),
  prioritas: z.enum(LAPORAN_PRIORITIES),
  deskripsi: z
    .string()
    .trim()
    .min(10, "Deskripsi minimal 10 karakter")
    .max(2000, "Deskripsi maksimal 2000 karakter"),
  tindakanSementara: z
    .string()
    .trim()
    .max(1000, "Tindakan sementara maksimal 1000 karakter")
    .optional(),
  teknisiNama: z
    .string()
    .trim()
    .max(120, "Nama teknisi maksimal 120 karakter")
    .optional(),
  downtimeMenit: z
    .number({ invalid_type_error: "Downtime wajib diisi" })
    .int("Downtime harus bilangan bulat")
    .min(0, "Downtime tidak boleh negatif")
    .max(10080, "Downtime maksimal 7 hari"),
})

export type LaporanTeknikFormValues = z.infer<typeof laporanTeknikFormSchema>
