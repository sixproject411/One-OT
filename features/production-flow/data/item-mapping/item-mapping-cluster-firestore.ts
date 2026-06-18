import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  Unsubscribe,
  updateDoc,
  where,
} from "firebase/firestore"

import { parseFirestoreDate } from "@/features/production-flow/data/shared/firestore-date-utils"
import { db } from "@/lib/firebase/config"

export interface ItemMappingCluster {
  id: string
  lineCode: string
  clusterName: string
  groupIds: string[]
  monthKey: string
  order: number
  createdAt: Date | null
  updatedAt: Date | null
}

interface ItemMappingClusterFirestore {
  lineCode: string
  clusterName?: string
  groupIds?: string[]
  monthKey: string
  order?: number
  createdAt?: unknown
  updatedAt?: unknown
}

function collectionRef(projectId: string) {
  return collection(db, "projects", projectId, "productionFlowItemMappingClusters")
}

function normalizeLineCode(value: string): string {
  const normalized = value.trim().toUpperCase()
  const match = normalized.match(/LINE\s*0*(\d{1,2})/) ?? normalized.match(/^0*(\d{1,2})$/)
  if (!match) return normalized
  return String(Number(match[1])).padStart(2, "0")
}

function normalizeStringArray(values: unknown): string[] {
  if (!Array.isArray(values)) return []
  return values
    .map((value) => (typeof value === "string" ? value.trim() : ""))
    .filter(Boolean)
}

function clusterNameIndex(name: string): number {
  const match = name.trim().match(/^CLUSTER\s+(\d+)$/i)
  if (!match) return 0
  const parsed = Number.parseInt(match[1], 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
}

function fromFirestore(id: string, data: ItemMappingClusterFirestore): ItemMappingCluster {
  return {
    id,
    lineCode: normalizeLineCode(data.lineCode ?? ""),
    clusterName: (data.clusterName ?? "").trim() || "Cluster",
    groupIds: normalizeStringArray(data.groupIds),
    monthKey: data.monthKey ?? "",
    order: Number.isFinite(data.order) ? Number(data.order) : 0,
    createdAt: parseFirestoreDate(data.createdAt),
    updatedAt: parseFirestoreDate(data.updatedAt),
  }
}

export function subscribeItemMappingClusters(
  projectId: string,
  monthKey: string,
  callback: (clusters: ItemMappingCluster[]) => void,
): Unsubscribe {
  const q = query(collectionRef(projectId), where("monthKey", "==", monthKey))
  return onSnapshot(q, (snap) => {
    const clusters = snap.docs
      .map((item) => fromFirestore(item.id, item.data() as ItemMappingClusterFirestore))
      .sort((left, right) => {
        const lineCompare = left.lineCode.localeCompare(right.lineCode, undefined, { numeric: true })
        if (lineCompare !== 0) return lineCompare
        if (left.order !== right.order) return left.order - right.order
        return left.clusterName.localeCompare(right.clusterName, undefined, {
          numeric: true,
          sensitivity: "base",
        })
      })
    callback(clusters)
  })
}

export async function addItemMappingCluster(
  projectId: string,
  monthKey: string,
  lineCode: string,
): Promise<string> {
  const normalizedLineCode = normalizeLineCode(lineCode)
  const q = query(
    collectionRef(projectId),
    where("monthKey", "==", monthKey),
    where("lineCode", "==", normalizedLineCode),
  )
  const snapshot = await getDocs(q)
  const existingClusters = snapshot.docs.map((item) => item.data() as ItemMappingClusterFirestore)
  const nextNameIndex =
    existingClusters.reduce((max, cluster) => Math.max(max, clusterNameIndex(cluster.clusterName ?? "")), 0) + 1
  const nextOrder =
    existingClusters.reduce((max, cluster) => {
      const value = Number(cluster.order)
      return Number.isFinite(value) ? Math.max(max, value) : max
    }, 0) + 1

  const payload: ItemMappingClusterFirestore = {
    lineCode: normalizedLineCode,
    clusterName: `Cluster ${nextNameIndex}`,
    groupIds: [],
    monthKey,
    order: nextOrder,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }

  const ref = await addDoc(collectionRef(projectId), payload)
  return ref.id
}

export async function renameItemMappingCluster(
  projectId: string,
  clusterId: string,
  clusterName: string,
): Promise<void> {
  const nextName = clusterName.trim()
  if (!nextName) return
  await updateDoc(doc(collectionRef(projectId), clusterId), {
    clusterName: nextName,
    updatedAt: serverTimestamp(),
  })
}

export async function deleteItemMappingCluster(projectId: string, clusterId: string): Promise<void> {
  await deleteDoc(doc(collectionRef(projectId), clusterId))
}

export async function assignItemMappingGroupToCluster(
  projectId: string,
  clusterId: string,
  groupId: string,
): Promise<void> {
  await updateDoc(doc(collectionRef(projectId), clusterId), {
    groupIds: arrayUnion(groupId),
    updatedAt: serverTimestamp(),
  })
}

export async function unassignItemMappingGroupFromCluster(
  projectId: string,
  clusterId: string,
  groupId: string,
): Promise<void> {
  await updateDoc(doc(collectionRef(projectId), clusterId), {
    groupIds: arrayRemove(groupId),
    updatedAt: serverTimestamp(),
  })
}
