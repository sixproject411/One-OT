import type {
  APAR_AREAS,
  APAR_ASSET_STATUSES,
  APAR_CHECKLIST_KEYS,
  APAR_COMPLIANCE_STATUSES,
  APAR_EVENT_TYPES,
  APAR_FINDING_STATUSES,
  APAR_RESULTS,
} from "@/features/apar-management/model/constants"

export type AparArea = (typeof APAR_AREAS)[number]
export type AparChecklistKey = (typeof APAR_CHECKLIST_KEYS)[number]
export type AparResult = (typeof APAR_RESULTS)[number]
export type AparAssetStatus = (typeof APAR_ASSET_STATUSES)[number]
export type AparComplianceStatus = (typeof APAR_COMPLIANCE_STATUSES)[number]
export type AparEventType = (typeof APAR_EVENT_TYPES)[number]
export type AparFindingStatus = (typeof APAR_FINDING_STATUSES)[number]

export type AparChecklist = Record<AparChecklistKey, AparResult>

export type AparActor = {
  uid: string
  anonymous: boolean
  name: string
  email: string
}

export type AparAsset = {
  aparId: string
  assetStatus: AparAssetStatus
  type: string
  capacity: string
  brand: string
  serialNumber: string
  legacyId: string
  currentArea: AparArea
  currentLocation: string
  lastActivityAt: Date | null
  lastInspectionAt: Date | null
  lastResult: AparResult | null
  nextDueAt: Date | null
  complianceStatus: AparComplianceStatus
  openFindingCount: number
  notes: string
  createdAt: Date
  createdBy: string
  updatedAt: Date
  updatedBy: string
}

export type AparEvent = {
  aparId: string
  type: AparEventType
  actor: AparActor
  area: AparArea
  location: string
  checklist?: AparChecklist
  result?: AparResult
  categories?: AparChecklistKey[]
  description?: string
  temporaryAction?: string
  reason?: string
  correctiveAction?: string
  closureNotes?: string
  photoUrls: string[]
  findingId?: string
  createdAt: Date
}

export type AparFinding = {
  findingNumber: string
  aparId: string
  sourceEventId: string
  sourceType: "inspection" | "report"
  openedAt: Date
  openedBy: string
  area: AparArea
  location: string
  categories: AparChecklistKey[]
  description: string
  photoBeforeUrls: string[]
  status: AparFindingStatus
  correctiveAction: string
  photoAfterUrls: string[]
  closedAt: Date | null
  closedBy: string | null
  closureNotes: string
  createdAt: Date
  updatedAt: Date
}

export type AparAreaConfig = {
  area: AparArea
  intervalDays: number
  effectiveFrom: Date
  active: boolean
  notes: string
  createdAt: Date
  updatedAt: Date
}

export type AparInspectionResult = {
  checklist: AparChecklist
  result: AparResult
  failedCategories: AparChecklistKey[]
}
