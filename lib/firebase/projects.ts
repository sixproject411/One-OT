import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  serverTimestamp,
  type Unsubscribe,
} from "firebase/firestore"
import { db } from "./config"
import type {
  ProjectFirestore,
  ProjectFormData,
  ProjectStatus,
} from "@/lib/types/project"
import { isValidIconName } from "@/lib/utils/icon-mapper"

interface GetProjectByIdResult {
  data: ProjectFirestore | null
  error: Error | null
}

export function subscribeToProjects(
  callback: (projects: ProjectFirestore[]) => void
): Unsubscribe {
  const projectsQuery = query(
    collection(db, "projects"),
    orderBy("order", "asc")
  )

  return onSnapshot(
    projectsQuery,
    {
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
    }
  )
}

export async function getProjectById(
  projectId: string
): Promise<GetProjectByIdResult> {
  try {
    const docRef = doc(db, "projects", projectId)
    const docSnap = await getDoc(docRef)

    if (!docSnap.exists()) {
      return { data: null, error: null }
    }

    return {
      data: {
        ...(docSnap.data() as ProjectFirestore),
        id: docSnap.id,
      },
      error: null,
    }
  } catch (error) {
    console.error("Get project by ID error:", error)
    return {
      data: null,
      error: error instanceof Error ? error : new Error("Failed to fetch project by ID"),
    }
  }
}

export async function getAllProjects(): Promise<ProjectFirestore[]> {
  try {
    const q = query(collection(db, "projects"), orderBy("order", "asc"))
    const snapshot = await getDocs(q)
    return snapshot.docs.map((doc) => ({
      ...(doc.data() as ProjectFirestore),
      id: doc.id,
    }))
  } catch (error) {
    console.error("Get all projects error:", error)
    return []
  }
}

export async function createProject(
  data: ProjectFormData,
  adminEmail: string
) {
  try {
    if (!isValidIconName(data.iconName)) {
      return {
        error: "Invalid icon selected",
        id: null,
      }
    }

    const projectId = data.id.trim()
    const projectDocRef = doc(db, "projects", projectId)
    const existingProject = await getDoc(projectDocRef)

    if (existingProject.exists()) {
      return {
        error: `Project ID "${projectId}" already exists`,
        id: null,
      }
    }

    const existingQuery = query(
      collection(db, "projects"),
      where("name", "==", data.name.trim())
    )
    const existingDocs = await getDocs(existingQuery)

    if (!existingDocs.empty) {
      return {
        error: `Project with name "${data.name}" already exists`,
        id: null,
      }
    }

    const { id: _, ...projectData } = data

    await setDoc(projectDocRef, {
      ...projectData,
      name: data.name.trim(),
      description: data.description.trim(),
      statusReason: data.statusReason.trim(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      createdBy: adminEmail,
      updatedBy: adminEmail,
    })

    return { error: null, id: projectDocRef.id }
  } catch (error) {
    console.error("Create project error:", error)
    return {
      error: "Failed to create project. Please try again.",
      id: null,
    }
  }
}

export async function updateProject(
  projectId: string,
  data: ProjectFormData,
  adminEmail: string
) {
  try {
    const docRef = doc(db, "projects", projectId)
    const docSnap = await getDoc(docRef)

    if (!docSnap.exists()) {
      return { error: "Project not found" }
    }

    if (!isValidIconName(data.iconName)) {
      return { error: "Invalid icon selected" }
    }

    const currentData = docSnap.data() as ProjectFirestore

    if (currentData.name !== data.name) {
      const existingQuery = query(
        collection(db, "projects"),
        where("name", "==", data.name.trim())
      )
      const existingDocs = await getDocs(existingQuery)
      const duplicateExists = existingDocs.docs.some((d) => d.id !== projectId)

      if (duplicateExists) {
        return {
          error: `Project with name "${data.name}" already exists`,
        }
      }
    }

    const { id: _, ...projectData } = data

    await updateDoc(docRef, {
      ...projectData,
      name: data.name.trim(),
      description: data.description.trim(),
      statusReason: data.statusReason.trim(),
      updatedAt: serverTimestamp(),
      updatedBy: adminEmail,
    })

    return { error: null }
  } catch (error) {
    console.error("Update project error:", error)
    return {
      error: "Failed to update project. Please try again.",
    }
  }
}

export async function deleteProject(projectId: string) {
  try {
    await deleteDoc(doc(db, "projects", projectId))
    return { error: null }
  } catch (error) {
    console.error("Delete project error:", error)
    return {
      error: "Failed to delete project. Please try again.",
    }
  }
}

export async function getNextProjectOrder(): Promise<number> {
  try {
    const projects = await getAllProjects()
    if (projects.length === 0) {
      return 10
    }
    const maxOrder = Math.max(...projects.map((p) => p.order))
    return maxOrder + 10
  } catch (error) {
    console.error("Get next project order error:", error)
    return 10
  }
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

export async function updateProjectAccess(
  projectId: string,
  allowedUserIds: string[],
  adminEmail: string
) {
  try {
    await updateDoc(doc(db, "projects", projectId), {
      allowedUserIds,
      updatedAt: serverTimestamp(),
      updatedBy: adminEmail || "unknown",
    })

    return { error: null }
  } catch (error) {
    console.error("Update project access error:", error)
    return {
      error: "Failed to update project access. Please try again.",
    }
  }
}
