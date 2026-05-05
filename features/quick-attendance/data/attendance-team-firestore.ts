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

export interface AttendanceTeam {
  id: string
  teamCode: string
  teamName: string
  isActive: boolean
  createdAt: Date | null
  updatedAt: Date | null
}

interface AttendanceTeamFirestore {
  teamCode: string
  teamName: string
  isActive: boolean
  createdAt?: unknown
  updatedAt?: unknown
}

export interface AttendanceTeamFormData {
  teamCode: string
  teamName: string
  isActive: boolean
}

const COLLECTION_NAME = "quickAttendanceTeams"

function collectionRef(projectId: string) {
  return collection(db, "projects", projectId, COLLECTION_NAME)
}

function docRef(projectId: string, teamCode: string) {
  return doc(collectionRef(projectId), teamCode.trim().toUpperCase())
}

function fromFirestore(id: string, data: AttendanceTeamFirestore): AttendanceTeam {
  return {
    id,
    teamCode: typeof data.teamCode === "string" ? data.teamCode : id,
    teamName: typeof data.teamName === "string" ? data.teamName : "",
    isActive: typeof data.isActive === "boolean" ? data.isActive : true,
    createdAt: parseFirestoreDate(data.createdAt),
    updatedAt: parseFirestoreDate(data.updatedAt),
  }
}

async function hasDuplicateTeamCode(projectId: string, teamCode: string): Promise<boolean> {
  const q = query(
    collectionRef(projectId),
    where("teamCode", "==", teamCode.trim().toUpperCase()),
  )
  const snapshot = await getDocs(q)
  return !snapshot.empty
}

export async function saveAttendanceTeam(
  projectId: string,
  data: AttendanceTeamFormData,
): Promise<{ error: string | null }> {
  const teamCode = data.teamCode.trim().toUpperCase()
  if (!teamCode) {
    return { error: "Kode regu wajib diisi." }
  }

  if (!data.teamName.trim()) {
    return { error: "Nama regu wajib diisi." }
  }

  try {
    const existing = await getDoc(docRef(projectId, teamCode))
    if (!existing.exists()) {
      const duplicate = await hasDuplicateTeamCode(projectId, teamCode)
      if (duplicate) {
        return { error: `Regu ${teamCode} sudah ada.` }
      }
    }

    await setDoc(
      docRef(projectId, teamCode),
      {
        teamCode,
        teamName: data.teamName.trim(),
        isActive: data.isActive,
        createdAt: existing.exists() ? existing.data().createdAt ?? serverTimestamp() : serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    )

    return { error: null }
  } catch (error) {
    console.error("saveAttendanceTeam error:", error)
    return { error: "Gagal menyimpan regu." }
  }
}

export async function deleteAttendanceTeam(
  projectId: string,
  teamCode: string,
): Promise<{ error: string | null }> {
  try {
    await deleteDoc(docRef(projectId, teamCode))
    return { error: null }
  } catch (error) {
    console.error("deleteAttendanceTeam error:", error)
    return { error: "Gagal menghapus regu." }
  }
}

export async function getAttendanceTeam(
  projectId: string,
  teamCode: string,
): Promise<AttendanceTeam | null> {
  const snapshot = await getDoc(docRef(projectId, teamCode))
  if (!snapshot.exists()) return null
  return fromFirestore(snapshot.id, snapshot.data() as AttendanceTeamFirestore)
}

export async function getAttendanceTeams(projectId: string): Promise<AttendanceTeam[]> {
  const q = query(collectionRef(projectId), orderBy("teamCode", "asc"))
  const snapshot = await getDocs(q)
  return snapshot.docs.map((item) =>
    fromFirestore(item.id, item.data() as AttendanceTeamFirestore),
  )
}

export function subscribeAttendanceTeams(
  projectId: string,
  callback: (teams: AttendanceTeam[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const q = query(collectionRef(projectId), orderBy("teamCode", "asc"))
  return onSnapshot(q, {
    next: (snapshot) => {
      callback(
        snapshot.docs.map((item) =>
          fromFirestore(item.id, item.data() as AttendanceTeamFirestore),
        ),
      )
    },
    error: (error) => {
      console.error("subscribeAttendanceTeams error:", error)
      callback([])
      onError?.(error)
    },
  })
}
