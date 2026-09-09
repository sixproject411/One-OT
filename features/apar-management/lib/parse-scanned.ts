import { isValidAparId, normalizeAparId } from "@/features/apar-management/lib/ids"

export function parseScannedAparId(text: string): string | null {
  const t = text.trim()
  try {
    const u = new URL(t)
    const m = u.pathname.match(/\/apar\/(\d{2,4}\.\d{2,4}\.\d{2,4})(?:\/|$)/)
    if (m) {
      const n = normalizeAparId(m[1])
      if (isValidAparId(n)) return n
    }
  } catch {}
  const n = normalizeAparId(t)
  return isValidAparId(n) ? n : null
}
