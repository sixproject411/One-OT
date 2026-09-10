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
  type Unsubscribe,
} from "firebase/firestore"
import type { z } from "zod"

import { APAR_PAGE_SIZE } from "@/features/apar-management/model/constants"
import { assetFormSchema } from "@/features/apar-management/model/schema"
import type { AparActor, AparAsset, AparAssetStatus } from "@/features/apar-management/model/types"
import { getSerialCategory, parseAparSerialNumber } from "@/features/apar-management/lib/ids"
import { db } from "@/lib/firebase/config"

export type AparAssetFormValues = z.infer<typeof assetFormSchema>
export type AparAssetUpdateValues = Omit<AparAssetFormValues, "assetStatus" | "serialNumber">

function assetRef(projectId: string, serialNumber: string) {
  return doc(db, "projects", projectId, "assets", serialNumber)
}

function eventRef(projectId: string) {
  return doc(collection(db, "projects", projectId, "events"))
}

function areaConfigRef(projectId: string, area: string) {
  return doc(db, "projects", projectId, "areaConfigs", area)
}

function serialMaximumRef(projectId: string, category: string) {
  return doc(db, "projects", projectId, "serialMaximums", category)
}

function assertActiveAreaConfig(snapshot: { exists(): boolean; data(): unknown }) {
  if (!snapshot.exists() || !(snapshot.data() as { active?: boolean }).active) throw new Error("Area aktif tidak ditemukan")
}

function getCategoryMaximum(assetIds: Iterable<string>, category: string): number {
  return Array.from(assetIds).reduce((maximum, assetId) => {
    const parsed = parseAparSerialNumber(assetId)
    return parsed?.category === category ? Math.max(maximum, parsed.number) : maximum
  }, 0)
}

export async function getNextAparSerialNumber(projectId: string, type: string): Promise<string> {
  const category = getSerialCategory(type)
  if (!category) throw new Error("Jenis APAR tidak memiliki kategori nomor seri")
  const [assetSnapshot, maximumSnapshot] = await Promise.all([
    getDocs(collection(db, "projects", projectId, "assets")),
    getDoc(serialMaximumRef(projectId, category)),
  ])
  const assetMaximum = getCategoryMaximum(assetSnapshot.docs.map((asset) => asset.id), category)
  const counterMaximum = maximumSnapshot.data()?.maximum
  const next = Math.max(assetMaximum, typeof counterMaximum === "number" ? counterMaximum : 0) + 1
  if (next > 999) throw new Error("Nomor seri kategori sudah mencapai batas")
  return `WFPDN-${category}-${String(next).padStart(3, "0")}`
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
    query(collection(db, "projects", projectId, "assets"), orderBy("locationId"), limit(limitCount)),
    (snapshot) => onData(snapshot.docs.map((asset) => mapAparAsset(asset.data() as Record<string, unknown>))),
    onError
  )
}

export async function fetchAllAparAssets(projectId: string): Promise<AparAsset[]> {
  const snapshot = await getDocs(query(collection(db, "projects", projectId, "assets"), orderBy("locationId")))
  return snapshot.docs.map((asset) => mapAparAsset(asset.data() as Record<string, unknown>))
}

export async function getAparAsset(
  projectId: string,
  serialNumber: string
): Promise<{ data: AparAsset | null; error: Error | null }> {
  try {
    const snapshot = await getDoc(assetRef(projectId, serialNumber))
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
  const category = getSerialCategory(parsed.type)
  const serial = parseAparSerialNumber(parsed.serialNumber)
  if (!category || serial?.category !== category) {
    throw new Error("Kategori nomor seri harus sesuai jenis APAR")
  }
  const ref = assetRef(projectId, parsed.serialNumber)
  const assetSnapshot = await getDocs(collection(db, "projects", projectId, "assets"))
  const observedMaximum = getCategoryMaximum(assetSnapshot.docs.map((asset) => asset.id), category)
  const maximumRef = serialMaximumRef(projectId, category)

  await runTransaction(db, async (transaction) => {
    const [existingAsset, maximumSnapshot, areaConfigSnapshot] = await Promise.all([
      transaction.get(ref),
      transaction.get(maximumRef),
      transaction.get(areaConfigRef(projectId, parsed.currentArea)),
    ])
    if (existingAsset.exists()) {
      throw new Error("APAR already exists")
    }
    const counterMaximum = maximumSnapshot.data()?.maximum
    const currentMaximum = Math.max(observedMaximum, typeof counterMaximum === "number" ? counterMaximum : 0)
    if (serial.number <= currentMaximum) throw new Error("Nomor seri harus lebih besar dari nomor terakhir kategori")
    assertActiveAreaConfig(areaConfigSnapshot)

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
    transaction.set(maximumRef, { maximum: serial.number })
    transaction.set(eventRef(projectId), {
      serialNumber: parsed.serialNumber,
      type: "asset_created",
      actor,
      area: parsed.currentArea,
      location: parsed.currentLocation,
      locationId: parsed.locationId,
      createdAt: serverTimestamp(),
    })
  })
}

export async function updateAparAsset(
  projectId: string,
  serialNumber: string,
  values: AparAssetUpdateValues,
  actor: AparActor
): Promise<void> {
  const parsed = assetFormSchema.parse({ ...values, serialNumber, assetStatus: "active" })
  const category = getSerialCategory(parsed.type)
  if (!category || parseAparSerialNumber(serialNumber)?.category !== category) {
    throw new Error("Kategori nomor seri harus sesuai jenis APAR")
  }
  const { assetStatus: _, serialNumber: __, ...assetUpdates } = parsed
  const ref = assetRef(projectId, serialNumber)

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
      serialNumber,
      type: "asset_updated",
      actor,
      area: parsed.currentArea,
      location: parsed.currentLocation,
      locationId: parsed.locationId,
      createdAt: serverTimestamp(),
    })
  })
}

export async function updateAparAssetStatus(
  projectId: string,
  serialNumber: string,
  assetStatus: AparAssetStatus,
  actor: AparActor
): Promise<void> {
  const ref = assetRef(projectId, serialNumber)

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
      serialNumber,
      type: "asset_status_changed",
      actor,
      area: current.currentArea,
      location: current.currentLocation,
      locationId: current.locationId,
      description: `Status changed to ${assetStatus}`,
      createdAt: serverTimestamp(),
    })
  })
}

export async function deleteAparAsset(
  projectId: string,
  serialNumber: string,
  actor: AparActor
): Promise<void> {
  const ref = assetRef(projectId, serialNumber)

  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(ref)
    if (!snapshot.exists()) throw new Error("APAR not found")
    const asset = snapshot.data() as AparAsset
    if ((asset.openFindingCount ?? 0) > 0) throw new Error("Tutup semua temuan APAR ini dulu sebelum menghapus")
    transaction.delete(ref)
    transaction.set(eventRef(projectId), {
      serialNumber,
      type: "asset_deleted",
      actor,
      area: asset.currentArea,
      location: asset.currentLocation,
      locationId: asset.locationId,
      description: `APAR ${serialNumber} deleted`,
      createdAt: serverTimestamp(),
    })
  })
}
