import { z } from "zod"

import { DKM_STAGES } from "./types"

const requiredText = z.string().trim().min(1, "Wajib diisi")

export const createDkmFormSchema = z.object({
  tanggalKejadian: z.string().trim().min(1, "Tanggal kejadian wajib diisi"),
  divisi: requiredText.max(80, "Maksimal 80 karakter"),
  line: requiredText.max(80, "Maksimal 80 karakter"),
  namaMesin: requiredText.max(120, "Maksimal 120 karakter"),
  nomorMesin: requiredText.max(40, "Maksimal 40 karakter"),
  uraianKendala: requiredText.max(2000, "Maksimal 2000 karakter"),
})

export type CreateDkmFormValues = z.infer<typeof createDkmFormSchema>

export const advanceDkmStageSchema = z.object({
  nextStage: z.enum(DKM_STAGES),
  note: z.string().trim().max(1500, "Maksimal 1500 karakter"),
  alatDanBahan: z.string().trim().max(1500, "Maksimal 1500 karakter").optional(),
})

export type AdvanceDkmStageValues = z.infer<typeof advanceDkmStageSchema>
