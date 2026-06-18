import { Timestamp } from "firebase/firestore"

export function parseFirestoreDate(value: unknown): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value
  }

  if (value instanceof Timestamp) {
    return value.toDate()
  }

  if (value && typeof value === "object" && "toDate" in value && typeof value.toDate === "function") {
    const parsed = value.toDate()
    if (parsed instanceof Date && !Number.isNaN(parsed.getTime())) {
      return parsed
    }
    return null
  }

  if (typeof value === "string") {
    const trimmed = value.trim()
    if (!trimmed) return null
    const parsed = new Date(trimmed)
    return Number.isNaN(parsed.getTime()) ? null : parsed
  }

  return null
}
