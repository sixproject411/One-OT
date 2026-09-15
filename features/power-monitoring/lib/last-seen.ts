const SECOND_MS = 1_000
const MINUTE_MS = 60 * SECOND_MS
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS
const ABSOLUTE_THRESHOLD_MS = 7 * DAY_MS

const absoluteDateFormat = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
})

function withAgo(value: number, unit: string): string {
  return `${value} ${unit} lalu`
}

export function formatLastSeen(timestamp: number | undefined, now: number = Date.now()): string {
  if (!timestamp) return "Belum ada data"

  const elapsed = now - timestamp
  if (elapsed <= 0) return "Baru saja"
  if (elapsed >= ABSOLUTE_THRESHOLD_MS) return absoluteDateFormat.format(new Date(timestamp))

  const seconds = Math.floor(elapsed / SECOND_MS)
  if (seconds < 60) return withAgo(seconds, "detik")

  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = seconds % 60
  if (minutes < 60) return `${minutes} menit${remainingSeconds ? ` ${remainingSeconds} detik` : ""} lalu`

  const hours = Math.floor(minutes / 60)
  const remainingMinutes = minutes % 60
  if (hours < 24) return `${hours} jam${remainingMinutes ? ` ${remainingMinutes} menit` : ""} lalu`

  const days = Math.floor(hours / 24)
  const remainingHours = hours % 24
  return `${days} hari${remainingHours ? ` ${remainingHours} jam` : ""} lalu`
}
