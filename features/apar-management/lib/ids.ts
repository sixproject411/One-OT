import { aparIdSchema } from "../model/schema"

export function normalizeAparId(value: string): string {
  return value.trim().toUpperCase()
}

export function isValidAparId(value: string): boolean {
  return aparIdSchema.safeParse(normalizeAparId(value)).success
}
