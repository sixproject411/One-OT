import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from "firebase/firestore"

import { parseFirestoreDate } from "@/features/production-flow/data/shared/firestore-date-utils"
import { db } from "@/lib/firebase/config"

export interface MasterMesinType {
  id: string
  typeName: string
  typeKey: string
  isActive: boolean
  createdAt: Date | null
  updatedAt: Date | null
}

interface MasterMesinTypeFirestore {
  typeName: string
  typeKey: string
  isActive: boolean
  createdAt?: unknown
  updatedAt?: unknown
}

export interface MasterMesinTypeFormData {
  typeName: string
  isActive: boolean
}

const TYPE_COLLECTION = "productionFlowMasterMesinTypes"
const MESIN_COLLECTION = "productionFlowMasterMesins"

function normalizeTypeName(value: string): string {
  return value.trim().replace(/\s+/g, " ")
}

function toTypeKey(typeName: string): string {
  return normalizeTypeName(typeName).toLowerCase()
}

function typeCollectionRef(projectId: string) {
  return collection(db, "projects", projectId, TYPE_COLLECTION)
}

function mesinCollectionRef(projectId: string) {
  return collection(db, "projects", projectId, MESIN_COLLECTION)
}

function fromFirestore(id: string, data: MasterMesinTypeFirestore): MasterMesinType {
  return {
    id,
    typeName: data.typeName ?? "",
    typeKey: data.typeKey ?? "",
    isActive: typeof data.isActive === "boolean" ? data.isActive : true,
    createdAt: parseFirestoreDate(data.createdAt),
    updatedAt: parseFirestoreDate(data.updatedAt),
  }
}

async function checkDuplicateType(projectId: string, typeKey: string, excludeId?: string): Promise<boolean> {
  const q = query(typeCollectionRef(projectId), where("typeKey", "==", typeKey))
  const snap = await getDocs(q)
  if (!excludeId) return !snap.empty
  return snap.docs.some((entry) => entry.id !== excludeId)
}

export async function addMasterMesinType(
  projectId: string,
  data: MasterMesinTypeFormData,
): Promise<{ id: string | null; error: string | null }> {
  const typeName = normalizeTypeName(data.typeName)
  if (!typeName) return { id: null, error: "Nama tipe mesin tidak boleh kosong." }

  const typeKey = toTypeKey(typeName)
  const duplicate = await checkDuplicateType(projectId, typeKey)
  if (duplicate) {
    return { id: null, error: `Tipe mesin "${typeName}" sudah ada.` }
  }

  try {
    const ref = await addDoc(typeCollectionRef(projectId), {
      typeName,
      typeKey,
      isActive: data.isActive,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    } as MasterMesinTypeFirestore)
    return { id: ref.id, error: null }
  } catch (error) {
    console.error("addMasterMesinType error:", error)
    return { id: null, error: "Gagal menambah tipe mesin." }
  }
}

export async function updateMasterMesinType(
  projectId: string,
  typeId: string,
  data: MasterMesinTypeFormData,
): Promise<{ error: string | null }> {
  const typeName = normalizeTypeName(data.typeName)
  if (!typeName) return { error: "Nama tipe mesin tidak boleh kosong." }

  const typeKey = toTypeKey(typeName)
  const duplicate = await checkDuplicateType(projectId, typeKey, typeId)
  if (duplicate) {
    return { error: `Tipe mesin "${typeName}" sudah ada.` }
  }

  try {
    await updateDoc(doc(typeCollectionRef(projectId), typeId), {
      typeName,
      typeKey,
      isActive: data.isActive,
      updatedAt: serverTimestamp(),
    })
    return { error: null }
  } catch (error) {
    console.error("updateMasterMesinType error:", error)
    return { error: "Gagal memperbarui tipe mesin." }
  }
}

export async function deleteMasterMesinType(
  projectId: string,
  typeId: string,
): Promise<{ error: string | null }> {
  try {
    const typeDoc = await getDoc(doc(typeCollectionRef(projectId), typeId))
    if (!typeDoc.exists()) return { error: "Tipe mesin tidak ditemukan." }

    const typeData = typeDoc.data() as MasterMesinTypeFirestore
    const typeName = normalizeTypeName(typeData.typeName)

    const usageQuery = query(mesinCollectionRef(projectId), where("mesinType", "==", typeName), limit(1))
    const usageSnap = await getDocs(usageQuery)
    if (!usageSnap.empty) {
      return { error: `Tipe "${typeName}" masih dipakai mesin dan tidak bisa dihapus.` }
    }

    await deleteDoc(doc(typeCollectionRef(projectId), typeId))
    return { error: null }
  } catch (error) {
    console.error("deleteMasterMesinType error:", error)
    return { error: "Gagal menghapus tipe mesin." }
  }
}

export function subscribeMasterMesinTypes(
  projectId: string,
  callback: (types: MasterMesinType[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const q = query(typeCollectionRef(projectId), orderBy("typeName", "asc"))
  return onSnapshot(q, {
    next: (snap) => {
      callback(snap.docs.map((entry) => fromFirestore(entry.id, entry.data() as MasterMesinTypeFirestore)))
    },
    error: (error) => {
      console.error("subscribeMasterMesinTypes error:", error)
      callback([])
      onError?.(error)
    },
  })
}
