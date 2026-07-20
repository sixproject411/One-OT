import type { DtOvenStyleConfig } from "@/features/production-flow/data/config/dt-oven-style-firestore"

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
    pctGood: { ...config.pctGood },
    pctBad: { ...config.pctBad },
  }
}

export function normalizeDtOvenStyle(config: DtOvenStyleConfig): DtOvenStyleConfig | null {
  const pctGoodBg = normalizeColorInputToHex(config.pctGood.bg)
  const pctGoodText = normalizeColorInputToHex(config.pctGood.text)
  const pctBadBg = normalizeColorInputToHex(config.pctBad.bg)
  const pctBadText = normalizeColorInputToHex(config.pctBad.text)
  if (!pctGoodBg || !pctGoodText || !pctBadBg || !pctBadText) return null
  return {
    pctGood: { bg: pctGoodBg, text: pctGoodText },
    pctBad: { bg: pctBadBg, text: pctBadText },
  }
}
