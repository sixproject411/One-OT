const indonesiaDateFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
})

const indonesiaMonthFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  month: "long",
  year: "numeric",
})

const indonesiaDayFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "2-digit",
})

const indonesiaTimeFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
})

export type DateDisplayMode = "full" | "month" | "day"

export const DATE_DISPLAY_MODE_OPTIONS: Array<{ value: DateDisplayMode; label: string }> = [
  { value: "full", label: "Lengkap (dd/MM/yyyy)" },
  { value: "month", label: "Bulan (MMMM yyyy)" },
  { value: "day", label: "Tanggal (dd)" },
]

export function formatDateByMode(value: Date, mode: DateDisplayMode): string {
  if (mode === "month") {
    return indonesiaMonthFormatter.format(value)
  }

  if (mode === "day") {
    return indonesiaDayFormatter.format(value)
  }

  return indonesiaDateFormatter.format(value)
}

export function formatDateIndonesia(value: Date): string {
  return formatDateByMode(value, "full")
}

export function formatDateTimeIndonesia(value: Date): string {
  const time = indonesiaTimeFormatter.format(value).replace(".", ":")
  return `${formatDateIndonesia(value)} ${time} WIB`
}
