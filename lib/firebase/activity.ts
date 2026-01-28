import {
  addDoc,
  collection,
  collectionGroup,
  deleteDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  doc,
  documentId,
  writeBatch,
  updateDoc,
  where,
  limit,
  type Unsubscribe,
} from "firebase/firestore"

import { db } from "@/lib/firebase/config"
import type { Role } from "@/lib/types/user"

export const ACTIVITY_ACTIONS = [
  "power_pulse",
  "history_edit",
  "history_delete",
  "settings_update",
] as const

export type ActivityLogAction = (typeof ACTIVITY_ACTIONS)[number]

export interface ActivityLog {
  id: string
  projectId: string
  projectName?: string
  userId: string
  userName?: string
  userEmail?: string
  role?: Role
  action: ActivityLogAction
  entityType: string
  entityId?: string
  metadata?: Record<string, unknown>
  createdAt?: Timestamp
}

export interface ActivityLogPayload {
  projectId: string
  projectName?: string
  userId: string
  userName?: string
  userEmail?: string
  role?: Role
  action: ActivityLogAction
  entityType: string
  entityId?: string
  metadata?: Record<string, unknown>
}

export interface ActivityLogQueryOptions {
  isAdmin: boolean
  userId?: string
  projectId?: string
  limitCount?: number
  dateRange?: { from: Date; to: Date }
}

export async function createActivityLog(projectId: string, payload: ActivityLogPayload) {
  const activityCollection = collection(db, "projects", projectId, "activity")
  await addDoc(activityCollection, {
    ...payload,
    projectId,
    createdAt: serverTimestamp(),
  })
}

export function subscribeActivityLog(
  options: ActivityLogQueryOptions,
  onData: (events: ActivityLog[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const constraints = []
  const effectiveUserId = options.userId ?? "__missing__"

  if (!options.isAdmin) {
    constraints.push(where("userId", "==", effectiveUserId))
  }

  if (options.projectId) {
    constraints.push(where("projectId", "==", options.projectId))
  }

  if (options.dateRange) {
    const endOfDay = new Date(options.dateRange.to)
    endOfDay.setHours(23, 59, 59, 999)
    constraints.push(where("createdAt", ">=", Timestamp.fromDate(options.dateRange.from)))
    constraints.push(where("createdAt", "<=", Timestamp.fromDate(endOfDay)))
  }

  constraints.push(orderBy("createdAt", "desc"))

  if (options.limitCount) {
    constraints.push(limit(options.limitCount))
  }

  const activityQuery = query(collectionGroup(db, "activity"), ...constraints)

  return onSnapshot(activityQuery, {
    next: (snapshot) => {
      const activities = snapshot.docs.map((docSnapshot) => ({
        ...(docSnapshot.data() as Omit<ActivityLog, "id">),
        id: docSnapshot.id,
      }))
      onData(activities)
    },
    error: (error) => {
      onError?.(error)
    },
  })
}

export async function updateActivityLog(
  projectId: string,
  activityId: string,
  data: { metadata: Record<string, unknown> }
) {
  const activityRef = doc(db, "projects", projectId, "activity", activityId)
  await updateDoc(activityRef, data)
}

export async function deleteActivityLog(projectId: string, activityId: string) {
  const activityRef = doc(db, "projects", projectId, "activity", activityId)
  await deleteDoc(activityRef)
}

export async function deleteAllActivityLogs() {
  const batchSize = 450
  let deletedCount = 0

  while (true) {
    const activityQuery = query(
      collectionGroup(db, "activity"),
      orderBy(documentId()),
      limit(batchSize)
    )
    const snapshot = await getDocs(activityQuery)

    if (snapshot.empty) {
      break
    }

    const batch = writeBatch(db)
    snapshot.docs.forEach((docSnap) => {
      batch.delete(docSnap.ref)
    })
    await batch.commit()
    deletedCount += snapshot.docs.length

    if (snapshot.docs.length < batchSize) {
      break
    }
  }

  return deletedCount
}
