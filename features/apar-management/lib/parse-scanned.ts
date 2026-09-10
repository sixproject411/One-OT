import { serialNumberSchema } from "@/features/apar-management/model/schema"

const SERIAL_PATH_PATTERN = /\/apar\/([^/]+)\/?$/

function normalizeSerial(value: string): string {
  return value.trim().toUpperCase()
}

function toSerialNumber(value: string): string | null {
  const normalized = normalizeSerial(value)
  return serialNumberSchema.safeParse(normalized).success ? normalized : null
}

export function parseScannedSerialNumber(text: string): string | null {
  const trimmed = text.trim()
  try {
    const url = new URL(trimmed)
    const match = url.pathname.match(SERIAL_PATH_PATTERN)
    if (match) return toSerialNumber(decodeURIComponent(match[1]))
  } catch {}
  return toSerialNumber(trimmed)
}

/** @deprecated Use parseScannedSerialNumber. Serial WFPDN-XX-000 is the APAR identity. */
export const parseScannedAparId = parseScannedSerialNumber
