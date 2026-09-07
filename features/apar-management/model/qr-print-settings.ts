export type QrPrintSettings = {
  qrSizeMm: number
  aparIdSizePt: number
  serialSizePt: number
  hintSizePt: number
}

export const DEFAULT_QR_PRINT_SETTINGS: QrPrintSettings = {
  qrSizeMm: 130,
  aparIdSizePt: 32,
  serialSizePt: 18,
  hintSizePt: 14,
}

export const QR_PRINT_SETTINGS_PRESETS = {
  kecil: { qrSizeMm: 90, aparIdSizePt: 22, serialSizePt: 13, hintSizePt: 10 },
  sedang: { qrSizeMm: 110, aparIdSizePt: 27, serialSizePt: 16, hintSizePt: 12 },
  besar: DEFAULT_QR_PRINT_SETTINGS,
} as const satisfies Record<string, QrPrintSettings>

function clamp(value: number | undefined, minimum: number, maximum: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback
  return Math.min(Math.max(value as number, minimum), maximum)
}

export function normalizeQrPrintSettings(settings?: Partial<QrPrintSettings>): QrPrintSettings {
  return {
    qrSizeMm: clamp(settings?.qrSizeMm, 60, 150, DEFAULT_QR_PRINT_SETTINGS.qrSizeMm),
    aparIdSizePt: clamp(settings?.aparIdSizePt, 16, 40, DEFAULT_QR_PRINT_SETTINGS.aparIdSizePt),
    serialSizePt: clamp(settings?.serialSizePt, 10, 24, DEFAULT_QR_PRINT_SETTINGS.serialSizePt),
    hintSizePt: clamp(settings?.hintSizePt, 8, 18, DEFAULT_QR_PRINT_SETTINGS.hintSizePt),
  }
}
