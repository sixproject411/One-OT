import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Unsubscribe,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"
import { parseFirestoreDate } from "@/features/quick-attendance/data/firestore-date-utils"

export interface ProductionLine {
  id: string
  lineCode: string
  lineName: string
  area: string
  isActive: boolean
  createdAt: Date | null
  updatedAt: Date | null
}

interface ProductionLineFirestore {
  lineCode: string
  lineName: string
  area: string
  isActive: boolean
  createdAt?: unknown
  updatedAt?: unknown
}

export interface ProductionLineFormData {
  lineCode: string
  lineName: string
  area: string
  isActive: boolean
}

const COLLECTION_NAME = "quickAttendanceProductionLines"

function collectionRef(projectId: string) {
  return collection(db, "projects", projectId, COLLECTION_NAME)
}

function docRef(projectId: string, lineCode: string) {
  return doc(collectionRef(projectId), lineCode.trim().toUpperCase())
}

function fromFirestore(id: string, data: ProductionLineFirestore): ProductionLine {
  return {
    id,
    lineCode: typeof data.lineCode === "string" ? data.lineCode : id,
    lineName: typeof data.lineName === "string" ? data.lineName : "",
    area: typeof data.area === "string" ? data.area : "WAFER",
    isActive: typeof data.isActive === "boolean" ? data.isActive : true,
    createdAt: parseFirestoreDate(data.createdAt),
    updatedAt: parseFirestoreDate(data.updatedAt),
  }
}

async function hasDuplicateLineCode(projectId: string, lineCode: string): Promise<boolean> {
  const q = query(
    collectionRef(projectId),
    where("lineCode", "==", lineCode.trim().toUpperCase()),
  )
  const snapshot = await getDocs(q)
  return !snapshot.empty
}

export async function saveProductionLine(
  projectId: string,
  data: ProductionLineFormData,
): Promise<{ error: string | null }> {
  const lineCode = data.lineCode.trim().toUpperCase()
  if (!lineCode) {
    return { error: "Kode line wajib diisi." }
  }

  if (!data.lineName.trim()) {
    return { error: "Nama line wajib diisi." }
  }

  try {
    const existing = await getDoc(docRef(projectId, lineCode))
    if (!existing.exists()) {
      const duplicate = await hasDuplicateLineCode(projectId, lineCode)
      if (duplicate) {
        return { error: `Line ${lineCode} sudah ada.` }
      }
    }

    await setDoc(
      docRef(projectId, lineCode),
      {
        lineCode,
        lineName: data.lineName.trim(),
        area: data.area.trim() || "WAFER",
        isActive: data.isActive,
        createdAt: existing.exists() ? existing.data().createdAt ?? serverTimestamp() : serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    )

    return { error: null }
  } catch (error) {
    console.error("saveProductionLine error:", error)
    return { error: "Gagal menyimpan line produksi." }
  }
}

export async function deleteProductionLine(
  projectId: string,
  lineCode: string,
): Promise<{ error: string | null }> {
  try {
    await deleteDoc(docRef(projectId, lineCode))
    return { error: null }
  } catch (error) {
    console.error("deleteProductionLine error:", error)
    return { error: "Gagal menghapus line produksi." }
  }
}

export async function getProductionLine(
  projectId: string,
  lineCode: string,
): Promise<ProductionLine | null> {
  const snapshot = await getDoc(docRef(projectId, lineCode))
  if (!snapshot.exists()) return null
  return fromFirestore(snapshot.id, snapshot.data() as ProductionLineFirestore)
}

export async function getProductionLines(projectId: string): Promise<ProductionLine[]> {
  const q = query(collectionRef(projectId), orderBy("lineCode", "asc"))
  const snapshot = await getDocs(q)
  return snapshot.docs.map((item) =>
    fromFirestore(item.id, item.data() as ProductionLineFirestore),
  )
}

export function subscribeProductionLines(
  projectId: string,
  callback: (lines: ProductionLine[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const q = query(collectionRef(projectId), orderBy("lineCode", "asc"))
  return onSnapshot(q, {
    next: (snapshot) => {
      callback(
        snapshot.docs.map((item) =>
          fromFirestore(item.id, item.data() as ProductionLineFirestore),
        ),
      )
    },
    error: (error) => {
      console.error("subscribeProductionLines error:", error)
      callback([])
      onError?.(error)
    },
  })
}
