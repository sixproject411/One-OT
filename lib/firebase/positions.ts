import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  updateDoc,
  writeBatch,
  deleteDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  serverTimestamp,
  type Unsubscribe,
} from "firebase/firestore"
import { db } from "./config"
import { isExpectedPositionOptionsAccessError } from "./positions-access"
import type {
  PositionFirestore,
  PositionFormData,
  PositionOptions,
  PositionOrderMode,
} from "@/lib/types/position"
import { generatePositionSlug } from "@/lib/types/position"

export async function getActivePositions(): Promise<PositionFirestore[]> {
  try {
    const options = await getPositionOptions()
    const orderMode = options?.orderMode ?? DEFAULT_ORDER_MODE
    const q = query(
      collection(db, "positions"),
      where("active", "==", true),
      orderBy("order", "asc")
    )
    const snapshot = await getDocs(q)
    const positions = snapshot.docs.map((doc) => ({
      ...(doc.data() as PositionFirestore),
      id: doc.id,
    }))
    return sortPositionsByMode(positions, orderMode)
  } catch (error) {
    console.error("Get active positions error:", error)
    return []
  }
}

const POSITION_OPTIONS_DOC = "meta"
const POSITION_OPTIONS_COLLECTION = "position-options"
const DEFAULT_ORDER_MODE: PositionOrderMode = "custom"

function normalizeOptions(values: string[]): string[] {
  const map = new Map<string, string>()

  values
    .map((value) => value.trim())
    .filter(Boolean)
    .forEach((value) => {
      const key = value.toLowerCase()
      if (!map.has(key)) {
        map.set(key, value)
      }
    })

  return Array.from(map.values())
}

export async function getPositionOptions(): Promise<PositionOptions | null> {
  try {
    const docRef = doc(db, POSITION_OPTIONS_COLLECTION, POSITION_OPTIONS_DOC)
    const docSnap = await getDoc(docRef)

    if (!docSnap.exists()) {
      return null
    }

    const data = docSnap.data() as PositionOptions
    return {
      departments: data.departments ?? [],
      levels: data.levels ?? [],
      orderMode: data.orderMode ?? DEFAULT_ORDER_MODE,
      updatedAt: data.updatedAt,
      updatedBy: data.updatedBy,
    }
  } catch (error) {
    // Registration is public while position options are admin-only.
    // Callers use the default sort order until the user is authenticated.
    if (isExpectedPositionOptionsAccessError(error)) {
      return null
    }

    console.error("Get position options error (position-options/meta):", error)
    return null
  }
}

export function subscribeToPositionOptions(
  callback: (options: PositionOptions) => void
): Unsubscribe {
  const docRef = doc(db, POSITION_OPTIONS_COLLECTION, POSITION_OPTIONS_DOC)

  return onSnapshot(
    docRef,
    {
      next: (snapshot) => {
        if (!snapshot.exists()) {
          callback({
            departments: [],
            levels: [],
            orderMode: DEFAULT_ORDER_MODE,
          })
          return
        }

        const data = snapshot.data() as PositionOptions
        callback({
          departments: data.departments ?? [],
          levels: data.levels ?? [],
          orderMode: data.orderMode ?? DEFAULT_ORDER_MODE,
          updatedAt: data.updatedAt,
          updatedBy: data.updatedBy,
        })
      },
      error: (error) => {
        console.error("Position options subscription error:", error)
        callback({
          departments: [],
          levels: [],
          orderMode: DEFAULT_ORDER_MODE,
        })
      },
    }
  )
}

export async function updatePositionOptions(
  departments: string[],
  levels: string[],
  adminEmail: string
) {
  try {
    const docRef = doc(db, POSITION_OPTIONS_COLLECTION, POSITION_OPTIONS_DOC)
    const cleanedDepartments = normalizeOptions(departments)
    const cleanedLevels = normalizeOptions(levels)

    await setDoc(
      docRef,
      {
        departments: cleanedDepartments,
        levels: cleanedLevels,
        updatedAt: serverTimestamp(),
        updatedBy: adminEmail || "unknown",
      },
      { merge: true }
    )

    return { error: null }
  } catch (error) {
    console.error("Update position options error:", error)
    return { error: "Failed to update position options. Please try again." }
  }
}

export async function updatePositionOrderMode(
  orderMode: PositionOrderMode,
  adminEmail: string
) {
  try {
    const docRef = doc(db, POSITION_OPTIONS_COLLECTION, POSITION_OPTIONS_DOC)
    await setDoc(
      docRef,
      {
        orderMode,
        updatedAt: serverTimestamp(),
        updatedBy: adminEmail || "unknown",
      },
      { merge: true }
    )

    return { error: null }
  } catch (error) {
    console.error("Update position order mode error:", error)
    return { error: "Failed to update order mode. Please try again." }
  }
}

export async function applyPositionOrder(
  orderedIds: string[],
  adminEmail: string
) {
  try {
    const batchSize = 450
    let updatedCount = 0

    for (let index = 0; index < orderedIds.length; index += batchSize) {
      const batch = writeBatch(db)
      const slice = orderedIds.slice(index, index + batchSize)

      slice.forEach((id, sliceIndex) => {
        const orderValue = index + sliceIndex + 1
        const docRef = doc(db, "positions", id)
        batch.update(docRef, {
          order: orderValue,
          updatedAt: serverTimestamp(),
          updatedBy: adminEmail || "unknown",
        })
      })

      if (slice.length > 0) {
        await batch.commit()
        updatedCount += slice.length
      }
    }

    return { error: null, updatedCount }
  } catch (error) {
    console.error("Apply position order error:", error)
    return { error: "Failed to update position order. Please try again." }
  }
}

export function sortPositionsByMode(
  positions: PositionFirestore[],
  orderMode: PositionOrderMode
): PositionFirestore[] {
  const sorted = [...positions]

  if (orderMode === "custom") {
    return sorted.sort((a, b) => a.order - b.order)
  }

  if (orderMode === "alpha-asc" || orderMode === "alpha-desc") {
    sorted.sort((a, b) => a.name.localeCompare(b.name))
    if (orderMode === "alpha-desc") {
      sorted.reverse()
    }
    return sorted
  }

  if (orderMode === "created-asc" || orderMode === "created-desc") {
    sorted.sort((a, b) => {
      const aTime = a.createdAt?.toMillis?.() ?? 0
      const bTime = b.createdAt?.toMillis?.() ?? 0
      return aTime - bTime
    })
    if (orderMode === "created-desc") {
      sorted.reverse()
    }
    return sorted
  }

  return sorted
}

async function countPositionsByField(
  field: "department" | "level",
  value: string
): Promise<number> {
  try {
    const q = query(collection(db, "positions"), where(field, "==", value))
    const snapshot = await getDocs(q)
    return snapshot.size
  } catch (error) {
    console.error("Count positions error:", error)
    return 0
  }
}

export async function countPositionsByDepartment(value: string): Promise<number> {
  return countPositionsByField("department", value)
}

export async function countPositionsByLevel(value: string): Promise<number> {
  return countPositionsByField("level", value)
}

async function renamePositionOption(
  field: "department" | "level",
  oldValue: string,
  newValue: string,
  adminEmail: string
) {
  try {
    const docRef = doc(db, POSITION_OPTIONS_COLLECTION, POSITION_OPTIONS_DOC)
    const docSnap = await getDoc(docRef)

    if (!docSnap.exists()) {
      return { error: "Position options not configured yet." }
    }

    const data = docSnap.data() as PositionOptions
    const currentValues =
      field === "department" ? data.departments ?? [] : data.levels ?? []

    const trimmedNewValue = newValue.trim()
    if (!trimmedNewValue) {
      return { error: "New value cannot be empty." }
    }

    const oldValueKey = oldValue.trim().toLowerCase()
    const newValueKey = trimmedNewValue.toLowerCase()

    if (!currentValues.some((value) => value.toLowerCase() === oldValueKey)) {
      return { error: "Value not found in options." }
    }

    const isDuplicate = currentValues.some(
      (value) =>
        value.toLowerCase() === newValueKey && value.toLowerCase() !== oldValueKey
    )

    if (isDuplicate) {
      return { error: "This value already exists." }
    }

    const updatedValues = currentValues.map((value) =>
      value.toLowerCase() === oldValueKey ? trimmedNewValue : value
    )

    const q = query(collection(db, "positions"), where(field, "==", oldValue))
    const snapshot = await getDocs(q)
    const docs = snapshot.docs

    const batchSize = 450
    let updatedCount = 0

    for (let index = 0; index < docs.length; index += batchSize) {
      const batch = writeBatch(db)
      const slice = docs.slice(index, index + batchSize)

      slice.forEach((docSnap) => {
        batch.update(docSnap.ref, {
          [field]: trimmedNewValue,
          updatedAt: serverTimestamp(),
          updatedBy: adminEmail || "unknown",
        })
      })

      if (slice.length > 0) {
        await batch.commit()
        updatedCount += slice.length
      }
    }

    await updateDoc(docRef, {
      [field === "department" ? "departments" : "levels"]: normalizeOptions(
        updatedValues
      ),
      updatedAt: serverTimestamp(),
      updatedBy: adminEmail || "unknown",
    })

    return { error: null, updatedCount }
  } catch (error) {
    console.error("Rename position option error:", error)
    return { error: "Failed to rename option. Please try again." }
  }
}

export async function renameDepartment(
  oldValue: string,
  newValue: string,
  adminEmail: string
) {
  return renamePositionOption("department", oldValue, newValue, adminEmail)
}

export async function renameLevel(
  oldValue: string,
  newValue: string,
  adminEmail: string
) {
  return renamePositionOption("level", oldValue, newValue, adminEmail)
}

export async function getAllPositions(): Promise<PositionFirestore[]> {
  try {
    const options = await getPositionOptions()
    const orderMode = options?.orderMode ?? DEFAULT_ORDER_MODE
    const q = query(collection(db, "positions"), orderBy("order", "asc"))
    const snapshot = await getDocs(q)
    const positions = snapshot.docs.map((doc) => ({
      ...(doc.data() as PositionFirestore),
      id: doc.id,
    }))
    return sortPositionsByMode(positions, orderMode)
  } catch (error) {
    console.error("Get all positions error:", error)
    return []
  }
}

export function subscribeToPositions(
  callback: (positions: PositionFirestore[]) => void
): Unsubscribe {
  const q = query(collection(db, "positions"), orderBy("order", "asc"))

  return onSnapshot(
    q,
    {
      next: (snapshot) => {
        const positions = snapshot.docs.map((doc) => ({
          ...(doc.data() as PositionFirestore),
          id: doc.id,
        }))
        callback(positions)
      },
      error: (error) => {
        console.error("Positions subscription error:", error)
        callback([])
      },
    }
  )
}

export async function createPosition(
  data: PositionFormData,
  adminEmail: string
) {
  try {
    const slug = generatePositionSlug(data.name)

    const existingQuery = query(
      collection(db, "positions"),
      where("slug", "==", slug)
    )
    const existingDocs = await getDocs(existingQuery)

    if (!existingDocs.empty) {
      return {
        error: `Position with name "${data.name}" already exists`,
        id: null,
      }
    }

    const docRef = doc(collection(db, "positions"))
    await setDoc(docRef, {
      ...data,
      slug,
      permissions: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      createdBy: adminEmail,
      updatedBy: adminEmail,
    })

    return { error: null, id: docRef.id }
  } catch (error) {
    console.error("Create position error:", error)
    return {
      error: "Failed to create position. Please try again.",
      id: null,
    }
  }
}

export async function updatePosition(
  docId: string,
  data: PositionFormData,
  adminEmail: string
) {
  try {
    const docRef = doc(db, "positions", docId)
    const docSnap = await getDoc(docRef)

    if (!docSnap.exists()) {
      return { error: "Position not found" }
    }

    const currentData = docSnap.data() as PositionFirestore
    const newSlug = generatePositionSlug(data.name)

    if (currentData.name !== data.name) {
      const existingQuery = query(
        collection(db, "positions"),
        where("slug", "==", newSlug)
      )
      const existingDocs = await getDocs(existingQuery)
      const duplicateExists = existingDocs.docs.some((d) => d.id !== docId)

      if (duplicateExists) {
        return {
          error: `Position with name "${data.name}" already exists`,
        }
      }
    }

    await updateDoc(docRef, {
      ...data,
      slug: newSlug,
      updatedAt: serverTimestamp(),
      updatedBy: adminEmail,
    })

    return { error: null }
  } catch (error) {
    console.error("Update position error:", error)
    return {
      error: "Failed to update position. Please try again.",
    }
  }
}

export async function deletePosition(docId: string, positionName: string) {
  try {
    const usersQuery = query(
      collection(db, "users"),
      where("position", "==", positionName)
    )
    const usersSnapshot = await getDocs(usersQuery)

    if (!usersSnapshot.empty) {
      return {
        error: `Cannot delete: ${usersSnapshot.size} user(s) currently have this position. Please reassign them first.`,
      }
    }

    await deleteDoc(doc(db, "positions", docId))

    return { error: null }
  } catch (error) {
    console.error("Delete position error:", error)
    return {
      error: "Failed to delete position. Please try again.",
    }
  }
}

export async function archivePosition(docId: string, adminEmail: string) {
  try {
    await updateDoc(doc(db, "positions", docId), {
      active: false,
      updatedAt: serverTimestamp(),
      updatedBy: adminEmail,
    })

    return { error: null }
  } catch (error) {
    console.error("Archive position error:", error)
    return {
      error: "Failed to archive position. Please try again.",
    }
  }
}

export async function restorePosition(docId: string, adminEmail: string) {
  try {
    await updateDoc(doc(db, "positions", docId), {
      active: true,
      updatedAt: serverTimestamp(),
      updatedBy: adminEmail,
    })

    return { error: null }
  } catch (error) {
    console.error("Restore position error:", error)
    return {
      error: "Failed to restore position. Please try again.",
    }
  }
}

export async function checkPositionsInitialized(): Promise<boolean> {
  try {
    const snapshot = await getDocs(collection(db, "positions"))
    return !snapshot.empty
  } catch (error) {
    console.error("Check positions initialization error:", error)
    return false
  }
}
