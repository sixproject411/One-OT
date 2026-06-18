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

const COLLECTION_NAME = "productionFlowFuzzyMatchDecisions"

export interface AttendanceFuzzyDecisionSavedBy {
  uid: string
  fullName?: string
}

export interface AttendanceFuzzyDecisionRecord {
  id: string
  systemNormalizedName: string
  manualNormalizedName: string
  status: "accepted" | "skipped"
  createdAt: Date | null
  createdBy: AttendanceFuzzyDecisionSavedBy | null
}

interface AttendanceFuzzyDecisionFirestore {
  systemNormalizedName?: unknown
  manualNormalizedName?: unknown
  status?: unknown
  createdAt?: unknown
  createdBy?: unknown
}

export interface SaveAttendanceFuzzyDecisionInput {
  systemNormalizedName: string
  manualNormalizedName: string
  status: "accepted" | "skipped"
  createdBy?: AttendanceFuzzyDecisionSavedBy | null
}

function collectionRef(projectId: string) {
  return collection(db, "projects", projectId, COLLECTION_NAME)
}

function buildDecisionId(systemNormalizedName: string, manualNormalizedName: string) {
  return `${systemNormalizedName.trim()}::${manualNormalizedName.trim()}`
}

function docRef(projectId: string, systemNormalizedName: string, manualNormalizedName: string) {
  return doc(collectionRef(projectId), buildDecisionId(systemNormalizedName, manualNormalizedName))
}

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : ""
}

function parseCreatedBy(value: unknown): AttendanceFuzzyDecisionSavedBy | null {
  if (!value || typeof value !== "object") return null
  const record = value as Record<string, unknown>
  const uid = asString(record.uid)
  if (!uid) return null
  const fullName = asString(record.fullName)
  return { uid, fullName: fullName || undefined }
}

function fromFirestore(id: string, data: AttendanceFuzzyDecisionFirestore): AttendanceFuzzyDecisionRecord | null {
  const systemNormalizedName = asString(data.systemNormalizedName)
  const manualNormalizedName = asString(data.manualNormalizedName)
  const status = data.status === "accepted" || data.status === "skipped" ? data.status : ""
  if (!systemNormalizedName || !manualNormalizedName || !status) return null

  return {
    id,
    systemNormalizedName,
    manualNormalizedName,
    status,
    createdAt: parseFirestoreDate(data.createdAt),
    createdBy: parseCreatedBy(data.createdBy),
  }
}

export async function saveAttendanceFuzzyDecision(
  projectId: string,
  input: SaveAttendanceFuzzyDecisionInput,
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
        manualNormalizedName,
        status: input.status,
        createdAt: serverTimestamp(),
        createdBy: input.createdBy ?? null,
      },
      { merge: true },
    )
    return { error: null }
  } catch {
    return { error: "Gagal menyimpan keputusan fuzzy match." }
  }
}

export async function saveAttendanceFuzzyDecisionsBatch(
  projectId: string,
  inputs: SaveAttendanceFuzzyDecisionInput[],
): Promise<{ error: string | null; count: number }> {
  if (inputs.length === 0) {
    return { error: "Tidak ada keputusan fuzzy yang dipilih.", count: 0 }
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
          manualNormalizedName,
          status: input.status,
          createdAt: serverTimestamp(),
          createdBy: input.createdBy ?? null,
        },
        { merge: true },
      )
      count += 1
    }

    if (count === 0) {
      return { error: "Tidak ada keputusan fuzzy yang valid untuk disimpan.", count: 0 }
    }

    await batch.commit()
    return { error: null, count }
  } catch {
    return { error: "Gagal menyimpan batch keputusan fuzzy match.", count: 0 }
  }
}

export async function deleteAttendanceFuzzyDecision(
  projectId: string,
  systemNormalizedName: string,
  manualNormalizedName: string,
): Promise<{ error: string | null }> {
  const normalizedSystem = systemNormalizedName.trim()
  const normalizedManual = manualNormalizedName.trim()
  if (!normalizedSystem || !normalizedManual) {
    return { error: "Pasangan nama fuzzy tidak valid." }
  }

  try {
    await deleteDoc(docRef(projectId, normalizedSystem, normalizedManual))
    return { error: null }
  } catch {
    return { error: "Gagal menghapus keputusan fuzzy match." }
  }
}

export async function deleteAttendanceFuzzyDecisionsBatch(
  projectId: string,
  ids: string[],
): Promise<{ error: string | null; count: number }> {
  if (ids.length === 0) {
    return { error: "Tidak ada keputusan fuzzy yang dipilih.", count: 0 }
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
      return { error: "Tidak ada keputusan fuzzy yang valid untuk dihapus.", count: 0 }
    }

    await batch.commit()
    return { error: null, count }
  } catch {
    return { error: "Gagal menghapus batch keputusan fuzzy match.", count: 0 }
  }
}

export function subscribeAttendanceFuzzyDecisions(
  projectId: string,
  callback: (rows: AttendanceFuzzyDecisionRecord[]) => void,
): Unsubscribe {
  const q = query(collectionRef(projectId), orderBy("createdAt", "asc"))
  return onSnapshot(q, (snapshot) => {
    const rows = snapshot.docs
      .map((docSnapshot) => fromFirestore(docSnapshot.id, docSnapshot.data() as AttendanceFuzzyDecisionFirestore))
      .filter((row): row is AttendanceFuzzyDecisionRecord => row !== null)
    callback(rows)
  })
}
