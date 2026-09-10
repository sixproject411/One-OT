import { serialNumberSchema } from "@/features/apar-management/model/schema"

const SERIAL_CATEGORIES = {
  CO2: "CO",
  Powder: "PW",
  Fireball: "FB",
} as const

export function normalizeAparId(value: string): string {
  return value.trim()
}

export function getSerialCategory(type: string): string | null {
  return SERIAL_CATEGORIES[type as keyof typeof SERIAL_CATEGORIES] ?? null
}

export function buildAparSerialNumber(type: string, number: number): string {
  const category = getSerialCategory(type)
  if (!category || !Number.isInteger(number) || number < 1 || number > 999) {
    throw new Error("Invalid APAR serial number")
  }

  return `WFPDN-${category}-${String(number).padStart(3, "0")}`
}

export function parseAparSerialNumber(value: string): { category: string; number: number } | null {
  if (!serialNumberSchema.safeParse(value).success) return null

  const [, category, number] = value.split("-")
  return { category, number: Number(number) }
}
