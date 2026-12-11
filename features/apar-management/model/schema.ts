import { z } from "zod"

import {
  APAR_ASSET_STATUSES,
  APAR_FINDING_CATEGORIES,
  APAR_RESULTS,
} from "@/features/apar-management/model/constants"

const requiredText = z.string().trim().min(1)
export const areaNameSchema = requiredText.max(80).refine((value) => !value.includes("/"), "Nama area tidak boleh berisi /")

export const serialNumberSchema = z.string().regex(/^WFPDN-(CO|PW|FB)-(?!000$)\d{3}$/, "Gunakan format WFPDN-CO-001")
export const locationIdSchema = z.string().regex(/^\d{2,4}\.\d{2,4}\.\d{2,4}$/, "Gunakan format 01.01.01")

const weightKg = (max: number) =>
  z.coerce
    .number({ invalid_type_error: "Berat wajib angka" })
    .min(0.01, "Minimal 0.01 kg")
    .max(max, `Maksimal ${max} kg`)
    .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, "Maksimal 2 desimal")
    .transform((v) => Math.round(v * 100) / 100)

const pressurePsi = z.coerce
  .number({ invalid_type_error: "Tekanan wajib angka" })
  .min(1, "Minimal 1 PSI")
  .max(1000, "Maksimal 1000 PSI")
  .int("PSI bulat")
  .optional()

export const assetFormSchema = z.object({
  locationId: locationIdSchema,
  type: requiredText.max(80),
  capacity: weightKg(100),
  brand: requiredText.max(80),
  serialNumber: serialNumberSchema,
  currentArea: areaNameSchema,
  currentLocation: requiredText.max(160),
  assetStatus: z.enum(APAR_ASSET_STATUSES),
  emptyWeightKg: weightKg(100),
  expiryDate: z.coerce.date({ required_error: "Tgl Exp wajib diisi", invalid_type_error: "Tgl Exp tidak valid" }).refine((d) => !Number.isNaN(d.getTime()), "Tgl tidak valid"),
  notes: z.string().trim().max(1000),
})

const checklistSchema = z.object({
  cylinder: z.enum(APAR_RESULTS),
  lever: z.enum(APAR_RESULTS),
  hose: z.enum(APAR_RESULTS),
  safetyLock: z.enum(APAR_RESULTS),
  nozzle: z.enum(APAR_RESULTS),
})

export const inspectionFormSchema = z
  .object({
    area: areaNameSchema,
    location: requiredText.max(160),
    checklist: checklistSchema,
    description: z.string().trim().max(1000).optional(),
    temporaryAction: z.string().trim().max(1000),
    grossWeightKg: weightKg(150).optional(),
    pressurePsi,
  })
  .superRefine(({ checklist, description }, context) => {
    if (Object.values(checklist).some((value) => value === "N.OK") && !description) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Deskripsi wajib diisi untuk hasil N.OK",
        path: ["description"],
      })
    }
  })

export const reportFormSchema = z.object({
  area: areaNameSchema,
  location: requiredText.max(160),
  categories: z.array(z.enum(APAR_FINDING_CATEGORIES)).min(1),
  description: requiredText.max(1000),
  temporaryAction: z.string().trim().max(1000),
})

export const relocationFormSchema = z.object({
  locationId: locationIdSchema,
  area: areaNameSchema,
  location: requiredText.max(160),
  reason: requiredText.max(1000),
})

export const findingClosureSchema = z.object({
  correctiveAction: requiredText.max(1000),
  closureNotes: requiredText.max(1000),
})

export const areaConfigSchema = z.object({
  area: areaNameSchema,
  intervalDays: z.number().int().min(1).max(365),
  effectiveFrom: z.date(),
  active: z.boolean(),
  notes: z.string().trim().max(1000),
})
