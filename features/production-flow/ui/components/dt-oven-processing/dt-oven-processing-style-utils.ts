import type { DtOvenStyleConfig } from "@/features/production-flow/data/config/dt-oven-style-firestore"
import { isDtOvenExcelFont } from "@/features/production-flow/data/config/dt-oven-excel-font"

export const DT_OVEN_ROW_STYLE_ITEMS = [
  { key: "headerLight" as const, label: "Header Light" },
  { key: "headerMedium" as const, label: "Header Medium" },
  { key: "subtotal" as const, label: "Subtotal" },
  { key: "total" as const, label: "Total" },
]

export const DT_OVEN_CELL_STYLE_ITEMS = [
  { key: "period" as const, label: "Period (P1/P2/...)" },
  { key: "ytd" as const, label: "YTD" },
  { key: "grand" as const, label: "GRAND" },
  { key: "pctZero" as const, label: "% DT 0.00%" },
  { key: "pctGood" as const, label: "% DT sesuai estimasi" },
  { key: "pctEqual" as const, label: "% DT sama estimasi" },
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
    font: config.font,
    row: {
      headerLight: { ...config.row.headerLight },
      headerMedium: { ...config.row.headerMedium },
      subtotal: { ...config.row.subtotal },
      total: { ...config.row.total },
    },
    period: { ...config.period },
    ytd: { ...config.ytd },
    grand: { ...config.grand },
    pctZero: { ...config.pctZero },
    pctGood: { ...config.pctGood },
    pctEqual: { ...config.pctEqual },
    pctBad: { ...config.pctBad },
  }
}

export function normalizeDtOvenStyle(config: DtOvenStyleConfig): DtOvenStyleConfig | null {
  if (!isDtOvenExcelFont(config.font)) return null
  for (const { key } of DT_OVEN_ROW_STYLE_ITEMS) {
    const bg = normalizeColorInputToHex(config.row[key].bg)
    const text = normalizeColorInputToHex(config.row[key].text)
    if (!bg || !text) return null
  }
  const normalizedCells = Object.fromEntries(DT_OVEN_CELL_STYLE_ITEMS.map(({ key }) => {
    const bg = normalizeColorInputToHex(config[key].bg)
    const text = normalizeColorInputToHex(config[key].text)
    return [key, bg && text ? { bg, text } : null]
  })) as Record<(typeof DT_OVEN_CELL_STYLE_ITEMS)[number]["key"], { bg: string; text: string } | null>
  if (Object.values(normalizedCells).some((style) => style === null)) return null
  return {
    font: config.font,
    row: {
      headerLight: { bg: normalizeColorInputToHex(config.row.headerLight.bg)!, text: normalizeColorInputToHex(config.row.headerLight.text)! },
      headerMedium: { bg: normalizeColorInputToHex(config.row.headerMedium.bg)!, text: normalizeColorInputToHex(config.row.headerMedium.text)! },
      subtotal: { bg: normalizeColorInputToHex(config.row.subtotal.bg)!, text: normalizeColorInputToHex(config.row.subtotal.text)! },
      total: { bg: normalizeColorInputToHex(config.row.total.bg)!, text: normalizeColorInputToHex(config.row.total.text)! },
    },
    period: normalizedCells.period!,
    ytd: normalizedCells.ytd!,
    grand: normalizedCells.grand!,
    pctZero: normalizedCells.pctZero!,
    pctGood: normalizedCells.pctGood!,
    pctEqual: normalizedCells.pctEqual!,
    pctBad: normalizedCells.pctBad!,
  }
}
