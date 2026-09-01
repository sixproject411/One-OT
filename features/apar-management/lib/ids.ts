import { aparIdSchema } from "@/features/apar-management/model/schema"

export function normalizeAparId(value: string): string {
  return value.trim().toUpperCase()
}

export function isValidAparId(value: string): boolean {
  return aparIdSchema.safeParse(value).success
}
