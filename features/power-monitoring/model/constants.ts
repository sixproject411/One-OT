export const POWER_METER_FAMILIES = ["pzem-004t", "pzem-016", "sdm120", "custom"] as const

export const POWER_CAPABILITIES = [
  "voltage",
  "current",
  "power",
  "energy",
  "frequency",
  "powerFactor",
] as const

export const ONLINE_THRESHOLD_MS = 60_000
export const DEFAULT_TARIFF_RP_PER_KWH = 1114.74
