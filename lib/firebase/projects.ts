import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"
import type { ProjectFirestore, ProjectStatus } from "@/lib/types/project"

export function subscribeToProjects(
  callback: (projects: ProjectFirestore[]) => void
) {
  const projectsQuery = query(collection(db, "projects"))

  return onSnapshot(projectsQuery, {
    next: (snapshot) => {
      const projects = snapshot.docs.map((docSnapshot) => {
        return {
          ...(docSnapshot.data() as ProjectFirestore),
          id: docSnapshot.id,
        }
      })

      callback(projects)
    },
    error: (error) => {
      console.error("Projects subscription error:", error)
      callback([])
    },
  })
}

export async function updateProjectStatus(
  projectId: string,
  status: ProjectStatus,
  reason: string,
  adminEmail: string
) {
  try {
    await updateDoc(doc(db, "projects", projectId), {
      status,
      statusReason: reason.trim(),
      updatedAt: serverTimestamp(),
      updatedBy: adminEmail || "unknown",
    })

    return { error: null }
  } catch (error) {
    console.error("Update project status error:", error)
    return {
      error: "Failed to update project status. Please try again.",
    }
  }
}
