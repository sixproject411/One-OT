export const POWER_METER_FAMILIES = ["UNKNOWN", "PM51XX", "PM53XX", "PM55XX"] as const

export const POWER_CAPABILITIES = [
  "voltage",
  "current",
  "power",
  "energy",
  "frequency",
  "powerFactor",
  "ota",
] as const

export const ONLINE_THRESHOLD_MS = 60_000
export const DEFAULT_TARIFF_RP_PER_KWH = 1114.74
