import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
  writeBatch,
} from "firebase/firestore"

import { parseFirestoreDate } from "@/features/production-flow/data/shared/firestore-date-utils"
import { db } from "@/lib/firebase/config"

const COLLECTION_NAME = "productionFlowAttendanceNameMappings"

export interface AttendanceNameMappingSavedBy {
  uid: string
  fullName?: string
}

export interface AttendanceNameMappingRecord {
  id: string
  systemNormalizedName: string
  systemName: string
  systemId: string
  manualNormalizedName: string
  manualName: string
  manualId: string
  similarityScore: number | null
  createdAt: Date | null
  createdBy: AttendanceNameMappingSavedBy | null
}

interface AttendanceNameMappingFirestore {
  systemNormalizedName?: unknown
  systemName?: unknown
  systemId?: unknown
  manualNormalizedName?: unknown
  manualName?: unknown
  manualId?: unknown
  similarityScore?: unknown
  createdAt?: unknown
  createdBy?: unknown
}

export interface SaveAttendanceNameMappingInput {
  systemNormalizedName: string
  systemName: string
  systemId: string
  manualNormalizedName: string
  manualName: string
  manualId: string
  similarityScore?: number | null
  createdBy?: AttendanceNameMappingSavedBy | null
}

function collectionRef(projectId: string) {
  return collection(db, "projects", projectId, COLLECTION_NAME)
}

export function buildAttendanceNameMappingId(systemNormalizedName: string, manualNormalizedName: string) {
  return `${systemNormalizedName.trim()}::${manualNormalizedName.trim()}`
}

function docRef(projectId: string, systemNormalizedName: string, manualNormalizedName: string) {
  return doc(collectionRef(projectId), buildAttendanceNameMappingId(systemNormalizedName, manualNormalizedName))
}

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : ""
}

function parseCreatedBy(value: unknown): AttendanceNameMappingSavedBy | null {
  if (!value || typeof value !== "object") return null
  const record = value as Record<string, unknown>
  const uid = asString(record.uid)
  if (!uid) return null
  const fullName = asString(record.fullName)
  return { uid, fullName: fullName || undefined }
}

function fromFirestore(id: string, data: AttendanceNameMappingFirestore): AttendanceNameMappingRecord | null {
  const systemNormalizedName = asString(data.systemNormalizedName)
  const manualNormalizedName = asString(data.manualNormalizedName)
  if (!systemNormalizedName || !manualNormalizedName) return null

  const similarityRaw = typeof data.similarityScore === "number" && Number.isFinite(data.similarityScore)
    ? data.similarityScore
    : null

  return {
    id,
    systemNormalizedName,
    systemName: asString(data.systemName),
    systemId: asString(data.systemId),
    manualNormalizedName,
    manualName: asString(data.manualName),
    manualId: asString(data.manualId),
    similarityScore: similarityRaw,
    createdAt: parseFirestoreDate(data.createdAt),
    createdBy: parseCreatedBy(data.createdBy),
  }
}

export async function saveAttendanceNameMapping(
  projectId: string,
  input: SaveAttendanceNameMappingInput,
): Promise<{ error: string | null }> {
  const systemNormalizedName = input.systemNormalizedName.trim()
  const manualNormalizedName = input.manualNormalizedName.trim()
  if (!systemNormalizedName || !manualNormalizedName) {
    return { error: "Nama system dan manual wajib diisi." }
  }

  try {
    await setDoc(
      docRef(projectId, systemNormalizedName, manualNormalizedName),
      {
        systemNormalizedName,
        systemName: input.systemName.trim(),
        systemId: input.systemId.trim(),
        manualNormalizedName,
        manualName: input.manualName.trim(),
        manualId: input.manualId.trim(),
        similarityScore: input.similarityScore ?? null,
        createdAt: serverTimestamp(),
        createdBy: input.createdBy ?? null,
      },
      { merge: true },
    )
    return { error: null }
  } catch {
    return { error: "Gagal menyimpan mapping nama." }
  }
}

export async function saveAttendanceNameMappingsBatch(
  projectId: string,
  inputs: SaveAttendanceNameMappingInput[],
): Promise<{ error: string | null; count: number }> {
  if (inputs.length === 0) {
    return { error: "Tidak ada mapping yang dipilih.", count: 0 }
  }

  try {
    const batch = writeBatch(db)
    let count = 0

    for (const input of inputs) {
      const systemNormalizedName = input.systemNormalizedName.trim()
      const manualNormalizedName = input.manualNormalizedName.trim()
      if (!systemNormalizedName || !manualNormalizedName) continue

      batch.set(
        docRef(projectId, systemNormalizedName, manualNormalizedName),
        {
          systemNormalizedName,
          systemName: input.systemName.trim(),
          systemId: input.systemId.trim(),
          manualNormalizedName,
          manualName: input.manualName.trim(),
          manualId: input.manualId.trim(),
          similarityScore: input.similarityScore ?? null,
          createdAt: serverTimestamp(),
          createdBy: input.createdBy ?? null,
        },
        { merge: true },
      )
      count += 1
    }

    if (count === 0) {
      return { error: "Tidak ada mapping valid untuk disimpan.", count: 0 }
    }

    await batch.commit()
    return { error: null, count }
  } catch {
    return { error: "Gagal menyimpan batch mapping nama.", count: 0 }
  }
}

export async function deleteAttendanceNameMapping(
  projectId: string,
  systemNormalizedName: string,
  manualNormalizedName: string,
): Promise<{ error: string | null }> {
  const normalizedSystem = systemNormalizedName.trim()
  const normalizedManual = manualNormalizedName.trim()
  if (!normalizedSystem || !normalizedManual) {
    return { error: "Mapping nama tidak valid." }
  }

  try {
    await deleteDoc(docRef(projectId, normalizedSystem, normalizedManual))
    return { error: null }
  } catch {
    return { error: "Gagal menghapus mapping nama." }
  }
}

export async function deleteAttendanceNameMappingsBatch(
  projectId: string,
  ids: string[],
): Promise<{ error: string | null; count: number }> {
  if (ids.length === 0) {
    return { error: "Tidak ada mapping yang dipilih.", count: 0 }
  }

  try {
    const batch = writeBatch(db)
    let count = 0

    for (const id of ids) {
      const normalizedId = id.trim()
      if (!normalizedId) continue
      batch.delete(doc(collectionRef(projectId), normalizedId))
      count += 1
    }

    if (count === 0) {
      return { error: "Tidak ada mapping valid untuk dihapus.", count: 0 }
    }

    await batch.commit()
    return { error: null, count }
  } catch {
    return { error: "Gagal menghapus batch mapping nama.", count: 0 }
  }
}

export function subscribeAttendanceNameMappings(
  projectId: string,
  callback: (rows: AttendanceNameMappingRecord[]) => void,
): Unsubscribe {
  const q = query(collectionRef(projectId), orderBy("createdAt", "asc"))
  return onSnapshot(q, (snapshot) => {
    const rows = snapshot.docs
      .map((docSnapshot) => fromFirestore(docSnapshot.id, docSnapshot.data() as AttendanceNameMappingFirestore))
      .filter((row): row is AttendanceNameMappingRecord => row !== null)
    callback(rows)
  })
}
