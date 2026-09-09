import { format, isValid } from "date-fns"
import { id } from "date-fns/locale"

export function formatTanggalId(date: Date): string {
  return format(date, "d MMM yyyy", { locale: id })
}

export function toDateInputValue(date: Date): string {
  return format(date, "yyyy-MM-dd")
}

export function parseDateInputValue(value: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
  if (!match) return undefined
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  if (!isValid(date)) return undefined
  return toDateInputValue(date) === match[0] ? date : undefined
}

export function formatMonthKeyId(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey.trim())
  if (!match) return ""
  const date = new Date(Number(match[1]), Number(match[2]) - 1, 1)
  if (!isValid(date) || toDateInputValue(date).slice(0, 7) !== match[0]) return ""
  return format(date, "MMMM yyyy", { locale: id })
}
