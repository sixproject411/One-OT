export type QrPrintSettings = {
  qrSizeMm: number
  aparIdSizePt: number
  serialSizePt: number
  hintSizePt: number
}

export const DEFAULT_QR_PRINT_SETTINGS: QrPrintSettings = {
  qrSizeMm: 85,
  aparIdSizePt: 20,
  serialSizePt: 12,
  hintSizePt: 10,
}

export const QR_PRINT_SETTINGS_PRESETS = {
  kecil: { qrSizeMm: 70, aparIdSizePt: 18, serialSizePt: 11, hintSizePt: 9 },
  sedang: DEFAULT_QR_PRINT_SETTINGS,
  besar: { qrSizeMm: 110, aparIdSizePt: 26, serialSizePt: 16, hintSizePt: 12 },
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
