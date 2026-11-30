import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  type Unsubscribe,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"
import type { Machine } from "../model/types"

export function machinesRef() {
  return collection(db, "projects", "input-laporan-teknik", "machines")
}

function machineRef(machineId: string) {
  return doc(db, "projects", "input-laporan-teknik", "machines", machineId)
}

export function subscribeMachines(
  onData: (machines: Machine[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const machinesQuery = query(machinesRef(), orderBy("name", "asc"))
  return onSnapshot(
    machinesQuery,
    (snapshot) => {
      onData(snapshot.docs.map((item) => ({
        ...(item.data() as Omit<Machine, "id">),
        id: item.id,
      })))
    },
    (error) => onError?.(error)
  )
}

export async function createMachine(input: {
  code: string
  name: string
  line: string
  area: string
  active: boolean
  specifications?: string
  notes?: string
  components?: Machine["components"]
}) {
  await addDoc(machinesRef(), {
    ...input,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
}

export async function updateMachine(
  machineId: string,
  input: Partial<Omit<Machine, "id" | "createdAt" | "updatedAt">>
) {
  await updateDoc(machineRef(machineId), {
    ...input,
    updatedAt: serverTimestamp(),
  })
}

export async function deleteMachine(machineId: string) {
  await deleteDoc(machineRef(machineId))
}
