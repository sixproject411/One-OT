const indonesiaDateFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
})

const indonesiaTimeFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
})

export function formatDateIndonesia(value: Date): string {
  return indonesiaDateFormatter.format(value)
}

export function formatDateTimeIndonesia(value: Date): string {
  const time = indonesiaTimeFormatter.format(value).replace(".", ":")
  return `${formatDateIndonesia(value)} ${time} WIB`
}
