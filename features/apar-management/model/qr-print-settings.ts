export type QrPrintSettings = {
  qrSizeMm: number
  aparIdSizePt: number
  serialSizePt: number
  hintSizePt: number
}

export const DEFAULT_QR_PRINT_SETTINGS: QrPrintSettings = {
  qrSizeMm: 30,
  aparIdSizePt: 14,
  serialSizePt: 8,
  hintSizePt: 7,
}

export const QR_PRINT_SETTINGS_PRESETS = {
  kecil: { qrSizeMm: 25, aparIdSizePt: 12, serialSizePt: 7, hintSizePt: 6 },
  "label 3x5": DEFAULT_QR_PRINT_SETTINGS,
  besar: { qrSizeMm: 34, aparIdSizePt: 16, serialSizePt: 9, hintSizePt: 8 },
} as const satisfies Record<string, QrPrintSettings>

function clamp(value: number | undefined, minimum: number, maximum: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback
  return Math.min(Math.max(value as number, minimum), maximum)
}

export function normalizeQrPrintSettings(settings?: Partial<QrPrintSettings>): QrPrintSettings {
  return {
    qrSizeMm: clamp(settings?.qrSizeMm, 25, 34, DEFAULT_QR_PRINT_SETTINGS.qrSizeMm),
    aparIdSizePt: clamp(settings?.aparIdSizePt, 12, 16, DEFAULT_QR_PRINT_SETTINGS.aparIdSizePt),
    serialSizePt: clamp(settings?.serialSizePt, 7, 9, DEFAULT_QR_PRINT_SETTINGS.serialSizePt),
    hintSizePt: clamp(settings?.hintSizePt, 6, 8, DEFAULT_QR_PRINT_SETTINGS.hintSizePt),
  }
}
