export const APAR_CHECKLIST_KEYS = [
  "cylinder",
  "lever",
  "hose",
  "safetyLock",
  "nozzle",
] as const

export const APAR_CHECKLIST_LABELS = {
  cylinder: "Tabung",
  lever: "Tuas",
  hose: "Selang",
  safetyLock: "Kunci Pengaman",
  nozzle: "Corong",
} as const

export const APAR_FINDING_CATEGORIES = [...APAR_CHECKLIST_KEYS, "other"] as const

export const APAR_FINDING_CATEGORY_LABELS: Record<(typeof APAR_FINDING_CATEGORIES)[number], string> = {
  ...APAR_CHECKLIST_LABELS,
  other: "Lain-lain",
}

export const APAR_RESULTS = ["OK", "N.OK"] as const
export const APAR_ASSET_STATUSES = ["active", "inactive", "retired"] as const
export const APAR_COMPLIANCE_STATUSES = ["unknown", "on_time", "due_soon", "overdue"] as const
export const APAR_EVENT_TYPES = [
  "asset_created",
  "asset_updated",
  "asset_status_changed",
  "asset_deleted",
  "inspection",
  "report",
  "relocation",
  "finding_closure",
] as const
export const APAR_FINDING_STATUSES = ["open", "closed"] as const
export const APAR_DEFAULT_INTERVAL_DAYS = 30
export const APAR_PAGE_SIZE = 30
export const APAR_PAGE_STEP = 50
export const APAR_DUE_SOON_DAYS = 7
export const APAR_EXPIRY_WARNING_DAYS = 30
export const APAR_TUTORIAL_VIDEO_ID = "JC5p2rNqx9c"
export const APAR_TUTORIAL_VIDEO_TITLE = "Tutorial Penggunaan Alat Pemadam Api Ringan (APAR)"
export const APAR_TUTORIAL_VIDEO_SOURCE = "Pemadam Jakarta"

export function getAparTutorialWatchUrl(): string {
  return `https://www.youtube.com/watch?v=${APAR_TUTORIAL_VIDEO_ID}`
}

export function getAparTutorialThumbnailUrl(): string {
  return `https://i.ytimg.com/vi/${APAR_TUTORIAL_VIDEO_ID}/hqdefault.jpg`
}

export function getAparTutorialEmbedUrl(): string {
  return `https://www.youtube-nocookie.com/embed/${APAR_TUTORIAL_VIDEO_ID}?autoplay=1&rel=0`
}
