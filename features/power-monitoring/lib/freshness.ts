export function describeFreshness(timestamp: number | undefined, now: number = Date.now()): string {
  if (!timestamp) return "Belum ada data"
  const seconds = Math.max(0, Math.floor((now - timestamp) / 1000))
  if (seconds === 0) return "Diperbarui sekarang"
  if (seconds >= 20) return `Mungkin tertunda · ${seconds} dtk lalu`
  return `Diperbarui ${seconds} dtk lalu`
}
