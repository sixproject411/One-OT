import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  where,
  type Unsubscribe,
} from "firebase/firestore"
import type { z } from "zod"

import { APAR_PAGE_SIZE } from "@/features/apar-management/model/constants"
import { assetFormSchema } from "@/features/apar-management/model/schema"
import type { AparActor, AparAsset, AparAssetStatus } from "@/features/apar-management/model/types"
import { db } from "@/lib/firebase/config"

export type AparAssetFormValues = z.infer<typeof assetFormSchema>
export type AparAssetUpdateValues = Omit<AparAssetFormValues, "assetStatus">

function assetRef(projectId: string, aparId: string) {
  return doc(db, "projects", projectId, "assets", aparId)
}

function eventRef(projectId: string) {
  return doc(collection(db, "projects", projectId, "events"))
}

function areaConfigRef(projectId: string, area: string) {
  return doc(db, "projects", projectId, "areaConfigs", area)
}

function assertActiveAreaConfig(snapshot: { exists(): boolean; data(): unknown }) {
  if (!snapshot.exists() || !(snapshot.data() as { active?: boolean }).active) throw new Error("Area aktif tidak ditemukan")
}

async function assertSerialNumberUnique(projectId: string, serialNumber: string, exceptAparId?: string): Promise<void> {
  const snapshot = await getDocs(query(collection(db, "projects", projectId, "assets"), where("serialNumber", "==", serialNumber), limit(2)))
  if (snapshot.docs.some((item) => item.id !== exceptAparId)) throw new Error("Serial number sudah dipakai")
}

function mapAparAsset(raw: Record<string, unknown>): AparAsset {
  return {
    ...(raw as AparAsset),
    emptyWeightKg: (raw.emptyWeightKg as number | null | undefined) ?? null,
    expiryDate: (raw.expiryDate as unknown as Timestamp | null | undefined) ?? null,
  }
}

export function subscribeAparAssets(
  projectId: string,
  onData: (assets: AparAsset[]) => void,
  onError: (error: Error) => void,
  limitCount: number = APAR_PAGE_SIZE
): Unsubscribe {
  return onSnapshot(
    query(collection(db, "projects", projectId, "assets"), orderBy("aparId"), limit(limitCount)),
    (snapshot) => onData(snapshot.docs.map((asset) => mapAparAsset(asset.data() as Record<string, unknown>))),
    onError
  )
}

export async function fetchAllAparAssets(projectId: string): Promise<AparAsset[]> {
  const snapshot = await getDocs(query(collection(db, "projects", projectId, "assets"), orderBy("aparId")))
  return snapshot.docs.map((asset) => mapAparAsset(asset.data() as Record<string, unknown>))
}

export async function getAparAsset(
  projectId: string,
  aparId: string
): Promise<{ data: AparAsset | null; error: Error | null }> {
  try {
    const snapshot = await getDoc(assetRef(projectId, aparId))
    if (!snapshot.exists()) return { data: null, error: null }
    return { data: mapAparAsset(snapshot.data() as Record<string, unknown>), error: null }
  } catch (error) {
    return { data: null, error: error instanceof Error ? error : new Error("Failed to fetch APAR") }
  }
}

export async function createAparAsset(
  projectId: string,
  values: AparAssetFormValues,
  actor: AparActor
): Promise<void> {
  const parsed = assetFormSchema.parse(values)
  const ref = assetRef(projectId, parsed.aparId)

  if ((await getDoc(ref)).exists()) {
    throw new Error("APAR already exists")
  }
  await assertSerialNumberUnique(projectId, parsed.serialNumber)

  await runTransaction(db, async (transaction) => {
    if ((await transaction.get(ref)).exists()) {
      throw new Error("APAR already exists")
    }
    assertActiveAreaConfig(await transaction.get(areaConfigRef(projectId, parsed.currentArea)))

    transaction.set(ref, {
      ...parsed,
      expiryDate: Timestamp.fromDate(parsed.expiryDate),
      legacyId: "",
      lastActivityAt: serverTimestamp(),
      lastInspectionAt: null,
      lastResult: null,
      nextDueAt: null,
      complianceStatus: "unknown",
      openFindingCount: 0,
      createdAt: serverTimestamp(),
      createdBy: actor.uid,
      updatedAt: serverTimestamp(),
      updatedBy: actor.uid,
    })
    transaction.set(eventRef(projectId), {
      aparId: parsed.aparId,
      type: "asset_created",
      actor,
      area: parsed.currentArea,
      location: parsed.currentLocation,
      createdAt: serverTimestamp(),
    })
  })
}

export async function updateAparAsset(
  projectId: string,
  aparId: string,
  values: AparAssetUpdateValues,
  actor: AparActor
): Promise<void> {
  const parsed = assetFormSchema.parse({ ...values, assetStatus: "active" })
  const { assetStatus: _, ...assetUpdates } = parsed
  if (parsed.aparId !== aparId) throw new Error("APAR ID cannot be changed")
  const ref = assetRef(projectId, aparId)
  await assertSerialNumberUnique(projectId, parsed.serialNumber, aparId)

  await runTransaction(db, async (transaction) => {
    const currentSnapshot = await transaction.get(ref)
    if (!currentSnapshot.exists()) throw new Error("APAR not found")
    const current = currentSnapshot.data() as AparAsset
    if (current.currentArea !== parsed.currentArea) assertActiveAreaConfig(await transaction.get(areaConfigRef(projectId, parsed.currentArea)))
    transaction.update(ref, {
      ...assetUpdates,
      expiryDate: Timestamp.fromDate((assetUpdates as unknown as { expiryDate: Date }).expiryDate),
      lastActivityAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      updatedBy: actor.uid,
    })
    transaction.set(eventRef(projectId), {
      aparId,
      type: "asset_updated",
      actor,
      area: parsed.currentArea,
      location: parsed.currentLocation,
      createdAt: serverTimestamp(),
    })
  })
}

export async function updateAparAssetStatus(
  projectId: string,
  aparId: string,
  assetStatus: AparAssetStatus,
  actor: AparActor
): Promise<void> {
  const ref = assetRef(projectId, aparId)

  await runTransaction(db, async (transaction) => {
    const asset = await transaction.get(ref)
    if (!asset.exists()) throw new Error("APAR not found")
    const current = asset.data() as AparAsset
    transaction.update(ref, {
      assetStatus,
      lastActivityAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      updatedBy: actor.uid,
    })
    transaction.set(eventRef(projectId), {
      aparId,
      type: "asset_status_changed",
      actor,
      area: current.currentArea,
      location: current.currentLocation,
      description: `Status changed to ${assetStatus}`,
      createdAt: serverTimestamp(),
    })
  })
}

export async function deleteAparAsset(
  projectId: string,
  aparId: string,
  actor: AparActor
): Promise<void> {
  const ref = assetRef(projectId, aparId)

  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref)
    if (!snapshot.exists()) throw new Error("APAR not found")
    const asset = snapshot.data() as AparAsset
    if ((asset.openFindingCount ?? 0) > 0) throw new Error("Tutup semua temuan APAR ini dulu sebelum menghapus")
    transaction.delete(ref)
    transaction.set(eventRef(projectId), {
      aparId,
      type: "asset_deleted",
      actor,
      area: asset.currentArea,
      location: asset.currentLocation,
      description: `APAR ${aparId} deleted`,
      createdAt: serverTimestamp(),
    })
  })
}
