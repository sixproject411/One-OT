import {
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
  type Unsubscribe,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"
import {
  DEFAULT_PRODUCTION_FLOW_BUNDLE_SLOT_CONFIGS,
  type ProductionFlowBundleSlotId,
} from "@/features/production-flow/input/config"

const COLLECTION_NAME = "productionFlowBundleSlotGroupingConfig"
const DOC_ID = "default"
const DEFAULT_GROUP_ID = "default-ungrouped"
const DEFAULT_GROUP_NAME = "Ungrouped"
const MAX_GROUP_NAME_LENGTH = 50

const ALL_BUNDLE_SLOT_IDS = DEFAULT_PRODUCTION_FLOW_BUNDLE_SLOT_CONFIGS.map(
  (slot) => slot.id,
)

export interface BundleSlotGroupingConfigUser {
  uid: string
  fullName?: string
}

export interface BundleSlotGroup {
  id: string
  name: string
  slotIds: ProductionFlowBundleSlotId[]
}

export interface BundleSlotGroupingConfig {
  groups: BundleSlotGroup[]
  updatedAt: Date | null
  updatedBy: BundleSlotGroupingConfigUser | null
}

export interface SaveBundleSlotGroupingConfigInput {
  groups: BundleSlotGroup[]
  updatedBy?: BundleSlotGroupingConfigUser | null
}

function buildDefaultGroup(): BundleSlotGroup {
  return {
    id: DEFAULT_GROUP_ID,
    name: DEFAULT_GROUP_NAME,
    slotIds: [...ALL_BUNDLE_SLOT_IDS],
  }
}

export const DEFAULT_BUNDLE_SLOT_GROUPING_CONFIG: BundleSlotGroupingConfig = {
  groups: [buildDefaultGroup()],
  updatedAt: null,
  updatedBy: null,
}

function docRef(projectId: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, DOC_ID)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isBundleSlotId(value: unknown): value is ProductionFlowBundleSlotId {
  return typeof value === "string" && ALL_BUNDLE_SLOT_IDS.includes(value as ProductionFlowBundleSlotId)
}

function sanitizeGroupName(raw: unknown): string {
  if (typeof raw !== "string") {
    return DEFAULT_GROUP_NAME
  }

  const trimmed = raw.trim().slice(0, MAX_GROUP_NAME_LENGTH)
  return trimmed.length > 0 ? trimmed : DEFAULT_GROUP_NAME
}

function sanitizeGroupId(raw: unknown, index: number): string {
  if (typeof raw !== "string") {
    return `group-${index + 1}`
  }

  const trimmed = raw.trim()
  return trimmed.length > 0 ? trimmed : `group-${index + 1}`
}

function parseUpdatedBy(raw: unknown): BundleSlotGroupingConfigUser | null {
  if (!isRecord(raw)) {
    return null
  }

  if (typeof raw.uid !== "string" || raw.uid.trim().length === 0) {
    return null
  }

  return {
    uid: raw.uid,
    fullName:
      typeof raw.fullName === "string" && raw.fullName.trim().length > 0
        ? raw.fullName
        : undefined,
  }
}

export function sanitizeBundleSlotGroupingGroups(raw: unknown): BundleSlotGroup[] {
  if (!Array.isArray(raw)) {
    return [buildDefaultGroup()]
  }

  const seenGroupIds = new Set<string>()
  const seenSlotIds = new Set<ProductionFlowBundleSlotId>()
  const sanitizedGroups: BundleSlotGroup[] = []

  for (const [index, entry] of raw.entries()) {
    if (!isRecord(entry)) {
      continue
    }

    const groupId = sanitizeGroupId(entry.id, index)
    if (seenGroupIds.has(groupId)) {
      continue
    }

    seenGroupIds.add(groupId)
    const slotIds = Array.isArray(entry.slotIds)
      ? entry.slotIds.filter(
          (slotId): slotId is ProductionFlowBundleSlotId =>
            isBundleSlotId(slotId) && !seenSlotIds.has(slotId),
        )
      : []

    slotIds.forEach((slotId) => seenSlotIds.add(slotId))

    sanitizedGroups.push({
      id: groupId,
      name: groupId === DEFAULT_GROUP_ID ? DEFAULT_GROUP_NAME : sanitizeGroupName(entry.name),
      slotIds,
    })
  }

  const fallbackGroupIndex = sanitizedGroups.findIndex((group) => group.id === DEFAULT_GROUP_ID)
  const fallbackGroup =
    fallbackGroupIndex >= 0
      ? sanitizedGroups[fallbackGroupIndex]
      : buildDefaultGroup()

  const assignedSlotIds = new Set(
    sanitizedGroups.flatMap((group) => group.slotIds),
  )
  const unassignedSlotIds = ALL_BUNDLE_SLOT_IDS.filter((slotId) => !assignedSlotIds.has(slotId))

  fallbackGroup.slotIds = Array.from(
    new Set([...fallbackGroup.slotIds, ...unassignedSlotIds]),
  )

  const groups = sanitizedGroups
    .filter((group) => group.id === DEFAULT_GROUP_ID || group.slotIds.length > 0)
    .map((group) =>
      group.id === DEFAULT_GROUP_ID
        ? { ...group, name: DEFAULT_GROUP_NAME }
        : group,
    )

  if (!groups.some((group) => group.id === DEFAULT_GROUP_ID)) {
    groups.unshift(fallbackGroup)
  }

  return groups.length > 0 ? groups : [buildDefaultGroup()]
}

function parseConfig(raw: unknown): BundleSlotGroupingConfig {
  if (!isRecord(raw)) {
    return DEFAULT_BUNDLE_SLOT_GROUPING_CONFIG
  }

  return {
    groups: sanitizeBundleSlotGroupingGroups(raw.groups),
    updatedAt: raw.updatedAt instanceof Timestamp ? raw.updatedAt.toDate() : null,
    updatedBy: parseUpdatedBy(raw.updatedBy),
  }
}

export async function saveBundleSlotGroupingConfig(
  projectId: string,
  input: SaveBundleSlotGroupingConfigInput,
): Promise<{ error: string | null }> {
  try {
    const groups = sanitizeBundleSlotGroupingGroups(input.groups)
    await setDoc(
      docRef(projectId),
      {
        groups,
        updatedAt: serverTimestamp(),
        updatedBy: input.updatedBy ?? null,
      },
      { merge: true },
    )
    return { error: null }
  } catch (error) {
    console.error("saveBundleSlotGroupingConfig error:", error)
    return { error: "Gagal menyimpan konfigurasi grouping bundle slot." }
  }
}

export function subscribeBundleSlotGroupingConfig(
  projectId: string,
  callback: (config: BundleSlotGroupingConfig) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(docRef(projectId), {
    next: (snapshot) => {
      if (!snapshot.exists()) {
        callback(DEFAULT_BUNDLE_SLOT_GROUPING_CONFIG)
        return
      }

      callback(parseConfig(snapshot.data()))
    },
    error: (error) => {
      console.error("subscribeBundleSlotGroupingConfig error:", error)
      callback(DEFAULT_BUNDLE_SLOT_GROUPING_CONFIG)
      onError?.(error)
    },
  })
}

export {
  ALL_BUNDLE_SLOT_IDS,
  DEFAULT_GROUP_ID,
  DEFAULT_GROUP_NAME,
  MAX_GROUP_NAME_LENGTH,
}
