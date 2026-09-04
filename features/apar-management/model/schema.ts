import { z } from "zod"

import {
  APAR_AREAS,
  APAR_ASSET_STATUSES,
  APAR_CHECKLIST_KEYS,
  APAR_RESULTS,
} from "@/features/apar-management/model/constants"

const requiredText = z.string().trim().min(1)

export const aparIdSchema = z.string().regex(/^\d{2,4}\.\d{2,4}\.\d{2,4}$/, "Gunakan format 01.01.01")

const weightKg = (max: number) =>
  z.coerce
    .number({ invalid_type_error: "Berat wajib angka" })
    .min(0.01, "Minimal 0.01 kg")
    .max(max, `Maksimal ${max} kg`)
    .refine((v) => Math.round(v * 100) / 100 === v, "Maksimal 2 desimal")
    .transform((v) => Math.round(v * 100) / 100)

const emptyToUndefined = (v: unknown) => (v === "" || v == null ? undefined : v)

const pressurePsi = z.preprocess(
  emptyToUndefined,
  z.coerce
    .number({ invalid_type_error: "Tekanan wajib angka" })
    .min(1, "Minimal 1 PSI")
    .max(1000, "Maksimal 1000 PSI")
    .int("PSI bulat")
    .optional()
)

export const assetFormSchema = z.object({
  aparId: aparIdSchema,
  type: requiredText.max(80),
  capacity: weightKg(100),
  brand: requiredText.max(80),
  serialNumber: requiredText.max(100),
  currentArea: z.enum(APAR_AREAS),
  currentLocation: requiredText.max(160),
  assetStatus: z.enum(APAR_ASSET_STATUSES),
  emptyWeightKg: weightKg(100),
  expiryDate: z.coerce.date({ required_error: "Tgl Exp wajib diisi", invalid_type_error: "Tgl Exp tidak valid" }).refine((d) => !Number.isNaN(d.getTime()), "Tgl tidak valid"),
  notes: z.string().trim().max(1000),
})

const checklistSchema = z.object({
  pressureGauge: z.enum(APAR_RESULTS),
  safetyPin: z.enum(APAR_RESULTS),
  seal: z.enum(APAR_RESULTS),
  hose: z.enum(APAR_RESULTS),
  nozzle: z.enum(APAR_RESULTS),
  cylinderCondition: z.enum(APAR_RESULTS),
  bracketPlacement: z.enum(APAR_RESULTS),
  signage: z.enum(APAR_RESULTS),
  accessibility: z.enum(APAR_RESULTS),
  refillCondition: z.enum(APAR_RESULTS),
})

export const inspectionFormSchema = z
  .object({
    area: z.enum(APAR_AREAS),
    location: requiredText.max(160),
    checklist: checklistSchema,
    description: z.string().trim().max(1000).optional(),
    temporaryAction: z.string().trim().max(1000),
    grossWeightKg: weightKg(150),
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
  area: z.enum(APAR_AREAS),
  location: requiredText.max(160),
  categories: z.array(z.enum(APAR_CHECKLIST_KEYS)).min(1),
  description: requiredText.max(1000),
  temporaryAction: z.string().trim().max(1000),
})

export const relocationFormSchema = z.object({
  area: z.enum(APAR_AREAS),
  location: requiredText.max(160),
  reason: requiredText.max(1000),
})

export const findingClosureSchema = z.object({
  correctiveAction: requiredText.max(1000),
  closureNotes: requiredText.max(1000),
})

export const areaConfigSchema = z.object({
  area: z.enum(APAR_AREAS),
  intervalDays: z.number().int().min(1).max(365),
  effectiveFrom: z.date(),
  active: z.boolean(),
  notes: z.string().trim().max(1000),
})
