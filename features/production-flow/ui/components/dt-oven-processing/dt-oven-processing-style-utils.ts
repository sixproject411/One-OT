import type { DtOvenStyleConfig } from "@/features/production-flow/data/config/dt-oven-style-firestore"

export const DT_OVEN_ROW_STYLE_ITEMS = [
  { key: "headerLight" as const, label: "Header Light" },
  { key: "headerMedium" as const, label: "Header Medium" },
  { key: "subtotal" as const, label: "Subtotal" },
  { key: "total" as const, label: "Total" },
]

export const DT_OVEN_CELL_STYLE_ITEMS = [
  { key: "pctGood" as const, label: "% DT sesuai estimasi" },
  { key: "pctBad" as const, label: "% DT melebihi estimasi" },
]

export function normalizeColorInputToHex(input: string): string | null {
  const value = input.trim()
  if (/^#[0-9a-fA-F]{6}$/.test(value)) return value.toUpperCase()
  if (/^#[0-9a-fA-F]{3}$/.test(value)) {
    const short = value.slice(1)
    return `#${short[0]}${short[0]}${short[1]}${short[1]}${short[2]}${short[2]}`.toUpperCase()
  }
  return null
}

export function toColorInputHex(value: string, fallback: string): string {
  return normalizeColorInputToHex(value) ?? normalizeColorInputToHex(fallback) ?? "#000000"
}

export function hexToRgba(hex: string, alpha: number): string {
  const normalized = normalizeColorInputToHex(hex)
  if (!normalized) return `rgba(0, 0, 0, ${alpha})`
  const red = Number.parseInt(normalized.slice(1, 3), 16)
  const green = Number.parseInt(normalized.slice(3, 5), 16)
  const blue = Number.parseInt(normalized.slice(5, 7), 16)
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`
}

export function cloneDtOvenStyle(config: DtOvenStyleConfig): DtOvenStyleConfig {
  return {
    row: {
      headerLight: { ...config.row.headerLight },
      headerMedium: { ...config.row.headerMedium },
      subtotal: { ...config.row.subtotal },
      total: { ...config.row.total },
    },
    pctGood: { ...config.pctGood },
    pctBad: { ...config.pctBad },
  }
}

export function normalizeDtOvenStyle(config: DtOvenStyleConfig): DtOvenStyleConfig | null {
  for (const { key } of DT_OVEN_ROW_STYLE_ITEMS) {
    const bg = normalizeColorInputToHex(config.row[key].bg)
    const text = normalizeColorInputToHex(config.row[key].text)
    if (!bg || !text) return null
  }
  const pctGoodBg = normalizeColorInputToHex(config.pctGood.bg)
  const pctGoodText = normalizeColorInputToHex(config.pctGood.text)
  const pctBadBg = normalizeColorInputToHex(config.pctBad.bg)
  const pctBadText = normalizeColorInputToHex(config.pctBad.text)
  if (!pctGoodBg || !pctGoodText || !pctBadBg || !pctBadText) return null
  return {
    row: {
      headerLight: { bg: normalizeColorInputToHex(config.row.headerLight.bg)!, text: normalizeColorInputToHex(config.row.headerLight.text)! },
      headerMedium: { bg: normalizeColorInputToHex(config.row.headerMedium.bg)!, text: normalizeColorInputToHex(config.row.headerMedium.text)! },
      subtotal: { bg: normalizeColorInputToHex(config.row.subtotal.bg)!, text: normalizeColorInputToHex(config.row.subtotal.text)! },
      total: { bg: normalizeColorInputToHex(config.row.total.bg)!, text: normalizeColorInputToHex(config.row.total.text)! },
    },
    pctGood: { bg: pctGoodBg, text: pctGoodText },
    pctBad: { bg: pctBadBg, text: pctBadText },
  }
}
