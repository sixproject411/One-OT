import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore"

import { PROJECTS } from "@/lib/data/projects"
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

export async function checkProjectsInitialized() {
  try {
    const snapshot = await getDocs(collection(db, "projects"))
    return !snapshot.empty
  } catch (error) {
    console.error("Check projects initialization error:", error)
    return false
  }
}

export async function initializeProjects() {
  try {
    const isInitialized = await checkProjectsInitialized()
    if (isInitialized) {
      return { error: null, initialized: false }
    }

    await Promise.all(
      PROJECTS.map((project) =>
        setDoc(doc(db, "projects", project.id), {
          id: project.id,
          status: "active",
          statusReason: "",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          updatedBy: "system",
        })
      )
    )

    return { error: null, initialized: true }
  } catch (error) {
    console.error("Initialize projects error:", error)
    return {
      error: "Failed to initialize projects. Please try again.",
      initialized: false,
    }
  }
}
