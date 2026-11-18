import { 
  collection, 
  doc, 
  addDoc, 
  updateDoc, 
  onSnapshot, 
  query, 
  orderBy 
} from "firebase/firestore"
import { db } from "@/lib/firebase/config"
import type { LaporanTeknikItem } from "../model/types"

const COLLECTION_NAME = "laporan-teknik"

export function subscribeLaporanTeknik(
  onData: (data: LaporanTeknikItem[]) => void, 
  onError?: (error: Error) => void
) {
  const q = query(collection(db, COLLECTION_NAME), orderBy("createdAt", "desc"))
  return onSnapshot(
    q, 
    (snapshot) => {
      const items = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as LaporanTeknikItem[]
      onData(items)
    }, 
    (error) => {
      console.error("Error subscribing laporan teknik:", error)
      onError?.(error)
    }
  )
}

export async function createLaporanTeknik(data: Omit<LaporanTeknikItem, "id" | "createdAt" | "updatedAt">) {
  const now = Date.now()
  return await addDoc(collection(db, COLLECTION_NAME), {
    ...data,
    createdAt: now,
    updatedAt: now,
  })
}

export async function updateLaporanTeknikStatus(id: string, status: LaporanTeknikItem["status"]) {
  const docRef = doc(db, COLLECTION_NAME, id)
  await updateDoc(docRef, {
    status,
    updatedAt: Date.now(),
  })
}
