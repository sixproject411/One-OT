import { APAR_EXPIRY_WARNING_DAYS } from "@/features/apar-management/model/constants"

export type ExpiryStatus = "expired" | "expiring_soon" | "on_time" | "unknown"

export function getDaysUntilExpiry(expiryDate: Date | null, now: Date = new Date()): number | null {
  if (!expiryDate) return null
  const ms = expiryDate.getTime() - now.getTime()
  return Math.ceil(ms / 86_400_000)
}

export function getExpiryRemaining(expiryDate: Date | null, now: Date = new Date()): { status: ExpiryStatus; days: number | null; label: string } {
  if (!expiryDate) return { status: "unknown", days: null, label: "—" }
  const days = getDaysUntilExpiry(expiryDate, now)
  if (days == null) return { status: "unknown", days: null, label: "—" }
  if (days < 0) {
    const dur = intervalToYMD(expiryDate, now)
    return { status: "expired", days, label: formatExpired(dur) }
  }
  const dur = intervalToYMD(now, expiryDate)
  if (days === 0) {
    const hours = Math.max(1, Math.floor((now.getTime() - expiryDate.getTime()) / 3_600_000))
    return { status: "expired", days, label: `Kadaluarsa ${hours} jam lalu` }
  }
  if (days <= APAR_EXPIRY_WARNING_DAYS) return { status: "expiring_soon", days, label: `Kurang ${formatYMD(dur)}` }
  return { status: "on_time", days, label: `Kurang ${formatYMD(dur)}` }
}



export function intervalToYMD(start: Date, end: Date): { years: number; months: number; days: number } {
  let years = end.getFullYear() - start.getFullYear()
  let months = end.getMonth() - start.getMonth()
  let days = end.getDate() - start.getDate()
  if (days < 0) {
    months--
    days += new Date(end.getFullYear(), end.getMonth(), 0).getDate()
  }
  if (months < 0) {
    years--
    months += 12
  }
  return { years: Math.max(0, years), months: Math.max(0, months), days: Math.max(0, days) }
}

function formatYMD(dur: { years: number; months: number; days: number }): string {
  const parts: string[] = []
  if (dur.years) parts.push(`${dur.years} tahun`)
  if (dur.months) parts.push(`${dur.months} bulan`)
  if (dur.days || parts.length === 0) parts.push(`${dur.days} hari`)
  return parts.join(" ")
}

function formatExpired(dur: { years: number; months: number; days: number }): string {
  return `Expired ${formatYMD(dur)} lalu`
}
