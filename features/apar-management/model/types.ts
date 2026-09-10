import type {
  APAR_ASSET_STATUSES,
  APAR_CHECKLIST_KEYS,
  APAR_COMPLIANCE_STATUSES,
  APAR_EVENT_TYPES,
  APAR_FINDING_CATEGORIES,
  APAR_FINDING_STATUSES,
  APAR_RESULTS,
} from "@/features/apar-management/model/constants"
import type { Timestamp } from "firebase/firestore"

export type AparArea = string
export type AparChecklistKey = (typeof APAR_CHECKLIST_KEYS)[number]
export type AparFindingCategory = (typeof APAR_FINDING_CATEGORIES)[number]
export type AparResult = (typeof APAR_RESULTS)[number]
export type AparAssetStatus = (typeof APAR_ASSET_STATUSES)[number]
export type AparComplianceStatus = (typeof APAR_COMPLIANCE_STATUSES)[number]
export type AparEventType = (typeof APAR_EVENT_TYPES)[number]
export type AparFindingStatus = (typeof APAR_FINDING_STATUSES)[number]

export type AparChecklist = Record<AparChecklistKey, AparResult>

export type AparActor = {
  uid: string
  name: string
  email: string
}

export type AparAsset = {
  serialNumber: string
  locationId: string
  assetStatus: AparAssetStatus
  type: string
  capacity: number
  brand: string
  legacyId: string
  currentArea: AparArea
  currentLocation: string
  emptyWeightKg: number | null
  expiryDate: Timestamp | null
  lastActivityAt: Timestamp | null
  lastInspectionAt: Timestamp | null
  lastResult: AparResult | null
  nextDueAt: Timestamp | null
  complianceStatus: AparComplianceStatus
  openFindingCount: number
  notes: string
  createdAt: Timestamp
  createdBy: string
  updatedAt: Timestamp
  updatedBy: string
}

export type AparEvent = {
  id: string
  serialNumber: string
  type: AparEventType
  actor: AparActor
  area: AparArea
  location: string
  locationId: string
  checklist?: AparChecklist
  result?: AparResult
  categories?: AparFindingCategory[]
  description?: string
  temporaryAction?: string
  netWeightKg?: number | null
  grossWeightKg?: number | null
  emptyWeightKg?: number | null
  pressurePsi?: number | null
  relocation?: {
    previousArea: AparArea
    previousLocation: string
    reason: string
  }
  correctiveAction?: string
  closureNotes?: string
  findingId?: string
  assetSnapshot?: Pick<
    AparAsset,
    | "assetStatus"
    | "type"
    | "capacity"
    | "brand"
    | "serialNumber"
    | "currentArea"
    | "currentLocation"
    | "emptyWeightKg"
    | "expiryDate"
    | "lastInspectionAt"
    | "lastResult"
    | "nextDueAt"
    | "complianceStatus"
    | "openFindingCount"
  >
  createdAt: Timestamp
}

export type AparFinding = {
  id: string
  findingNumber: string
  serialNumber: string
  sourceEventId: string
  sourceType: "inspection" | "report"
  openedAt: Timestamp
  openedBy: string
  area: AparArea
  location: string
  locationId: string
  categories: AparFindingCategory[]
  description: string
  temporaryAction: string
  status: AparFindingStatus
  correctiveAction: string
  closedAt: Timestamp | null
  closedBy: string | null
  closureNotes: string
  createdAt: Timestamp
  updatedAt: Timestamp
}

export type AparAreaConfig = {
  area: AparArea
  intervalDays: number
  effectiveFrom: Timestamp
  active: boolean
  notes: string
  createdAt: Timestamp
  updatedAt: Timestamp
}

export type AparInspectionResult = {
  checklist: AparChecklist
  result: AparResult
  failedCategories: AparChecklistKey[]
}
