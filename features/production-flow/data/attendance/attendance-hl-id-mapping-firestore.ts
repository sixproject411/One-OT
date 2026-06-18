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

const COLLECTION_NAME = "productionFlowAttendanceHlIdMappings"

export interface AttendanceHlIdMappingSavedBy {
  uid: string
  fullName?: string
}

export interface AttendanceHlIdMappingRecord {
  id: string
  systemId: string
  systemName: string
  manualId: string
  manualName: string
  similarityScore: number | null
  createdAt: Date | null
  createdBy: AttendanceHlIdMappingSavedBy | null
}

interface AttendanceHlIdMappingFirestore {
  systemId?: unknown
  systemName?: unknown
  manualId?: unknown
  manualName?: unknown
  similarityScore?: unknown
  createdAt?: unknown
  createdBy?: unknown
}

interface SaveAttendanceHlIdMappingInput {
  systemId: string
  systemName: string
  manualId: string
  manualName: string
  similarityScore?: number | null
  createdBy?: AttendanceHlIdMappingSavedBy | null
}

function collectionRef(projectId: string) {
  return collection(db, "projects", projectId, COLLECTION_NAME)
}

function docRef(projectId: string, systemId: string) {
  return doc(collectionRef(projectId), systemId.trim())
}

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : ""
}

function parseCreatedBy(value: unknown): AttendanceHlIdMappingSavedBy | null {
  if (!value || typeof value !== "object") return null
  const record = value as Record<string, unknown>
  const uid = asString(record.uid)
  if (!uid) return null
  const fullName = asString(record.fullName)
  return { uid, fullName: fullName || undefined }
}

function fromFirestore(id: string, data: AttendanceHlIdMappingFirestore): AttendanceHlIdMappingRecord | null {
  const systemId = asString(data.systemId)
  const manualId = asString(data.manualId)
  if (!systemId || !manualId) return null

  const rawScore = typeof data.similarityScore === "number" && Number.isFinite(data.similarityScore)
    ? data.similarityScore
    : null

  return {
    id,
    systemId,
    systemName: asString(data.systemName),
    manualId,
    manualName: asString(data.manualName),
    similarityScore: rawScore,
    createdAt: parseFirestoreDate(data.createdAt),
    createdBy: parseCreatedBy(data.createdBy),
  }
}

export async function saveAttendanceHlIdMapping(
  projectId: string,
  input: SaveAttendanceHlIdMappingInput,
): Promise<{ error: string | null }> {
  const systemId = input.systemId.trim()
  const manualId = input.manualId.trim()
  if (!systemId || !manualId) {
    return { error: "System ID dan Manual ID wajib diisi." }
  }

  try {
    await setDoc(
      docRef(projectId, systemId),
      {
        systemId,
        systemName: input.systemName.trim(),
        manualId,
        manualName: input.manualName.trim(),
        similarityScore: typeof input.similarityScore === "number" && Number.isFinite(input.similarityScore)
          ? input.similarityScore
          : null,
        createdAt: serverTimestamp(),
        createdBy: input.createdBy ?? null,
      },
      { merge: true },
    )
    return { error: null }
  } catch {
    return { error: "Gagal menyimpan pemetaan ID HL." }
  }
}

export async function saveAttendanceHlIdMappingsBatch(
  projectId: string,
  inputs: SaveAttendanceHlIdMappingInput[],
): Promise<{ error: string | null; count: number }> {
  if (inputs.length === 0) {
    return { error: "Tidak ada mapping HL yang dipilih.", count: 0 }
  }

  try {
    const batch = writeBatch(db)
    let count = 0

    for (const input of inputs) {
      const systemId = input.systemId.trim()
      const manualId = input.manualId.trim()
      if (!systemId || !manualId) continue

      batch.set(
        docRef(projectId, systemId),
        {
          systemId,
          systemName: input.systemName.trim(),
          manualId,
          manualName: input.manualName.trim(),
          similarityScore: typeof input.similarityScore === "number" && Number.isFinite(input.similarityScore)
            ? input.similarityScore
            : null,
          createdAt: serverTimestamp(),
          createdBy: input.createdBy ?? null,
        },
        { merge: true },
      )
      count += 1
    }

    if (count === 0) {
      return { error: "Tidak ada mapping HL yang valid untuk disimpan.", count: 0 }
    }

    await batch.commit()
    return { error: null, count }
  } catch {
    return { error: "Gagal menyimpan batch pemetaan ID HL.", count: 0 }
  }
}

export async function deleteAttendanceHlIdMapping(projectId: string, systemId: string): Promise<{ error: string | null }> {
  const normalizedSystemId = systemId.trim()
  if (!normalizedSystemId) {
    return { error: "System ID tidak valid." }
  }

  try {
    await deleteDoc(docRef(projectId, normalizedSystemId))
    return { error: null }
  } catch {
    return { error: "Gagal menghapus pemetaan ID HL." }
  }
}

export async function deleteAttendanceHlIdMappingsBatch(
  projectId: string,
  systemIds: string[],
): Promise<{ error: string | null; count: number }> {
  if (systemIds.length === 0) {
    return { error: "Tidak ada mapping HL yang dipilih.", count: 0 }
  }

  try {
    const batch = writeBatch(db)
    let count = 0

    for (const systemId of systemIds) {
      const normalizedSystemId = systemId.trim()
      if (!normalizedSystemId) continue
      batch.delete(docRef(projectId, normalizedSystemId))
      count += 1
    }

    if (count === 0) {
      return { error: "Tidak ada mapping HL yang valid untuk dihapus.", count: 0 }
    }

    await batch.commit()
    return { error: null, count }
  } catch {
    return { error: "Gagal menghapus batch pemetaan ID HL.", count: 0 }
  }
}

export function subscribeAttendanceHlIdMappings(
  projectId: string,
  callback: (rows: AttendanceHlIdMappingRecord[]) => void,
): Unsubscribe {
  const q = query(collectionRef(projectId), orderBy("createdAt", "asc"))
  return onSnapshot(q, (snapshot) => {
    const rows = snapshot.docs
      .map((docSnapshot) => fromFirestore(docSnapshot.id, docSnapshot.data() as AttendanceHlIdMappingFirestore))
      .filter((row): row is AttendanceHlIdMappingRecord => row !== null)
    callback(rows)
  })
}
