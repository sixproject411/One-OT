import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  type Unsubscribe,
} from "firebase/firestore"
import type { z } from "zod"

import { findingClosureSchema } from "@/features/apar-management/model/schema"
import type { AparActor, AparAsset, AparFinding } from "@/features/apar-management/model/types"
import { db } from "@/lib/firebase/config"

export type AparFindingClosureValues = z.infer<typeof findingClosureSchema>

export async function closeAparFinding(input: {
  projectId: string
  findingId: string
  values: AparFindingClosureValues
  actor: AparActor
}): Promise<void> {
  const values = findingClosureSchema.parse(input.values)
  const findingRef = doc(db, "projects", input.projectId, "findings", input.findingId)

  await runTransaction(db, async (transaction) => {
    const findingSnapshot = await transaction.get(findingRef)
    if (!findingSnapshot.exists()) throw new Error("Finding not found")
    const finding = findingSnapshot.data() as AparFinding
    if (finding.status === "closed") throw new Error("Finding already closed")

    const assetRef = doc(db, "projects", input.projectId, "assets", finding.aparId)
    const assetSnapshot = await transaction.get(assetRef)
    if (!assetSnapshot.exists()) throw new Error("APAR not found")
    const asset = assetSnapshot.data() as AparAsset
    if (asset.assetStatus !== "active") throw new Error("APAR is not active")

    transaction.update(findingRef, {
      status: "closed",
      correctiveAction: values.correctiveAction,
      closedAt: serverTimestamp(),
      closedBy: input.actor.uid,
      closureNotes: values.closureNotes,
      updatedAt: serverTimestamp(),
    })
    transaction.update(assetRef, {
      lastActivityAt: serverTimestamp(),
      openFindingCount: Math.max(0, asset.openFindingCount - 1),
      updatedAt: serverTimestamp(),
      updatedBy: input.actor.uid,
    })
    transaction.set(doc(collection(db, "projects", input.projectId, "events")), {
      aparId: asset.aparId,
      type: "finding_closure",
      actor: input.actor,
      area: asset.currentArea,
      location: asset.currentLocation,
      assetSnapshot: {
        assetStatus: asset.assetStatus,
        type: asset.type,
        capacity: asset.capacity,
        brand: asset.brand,
        serialNumber: asset.serialNumber,
        currentArea: asset.currentArea,
        currentLocation: asset.currentLocation,
        emptyWeightKg: (asset.emptyWeightKg as number | null | undefined) ?? null,
        expiryDate: (asset.expiryDate as unknown as import("firebase/firestore").Timestamp | null | undefined) ?? null,
        lastInspectionAt: asset.lastInspectionAt,
        lastResult: asset.lastResult,
        nextDueAt: asset.nextDueAt,
        complianceStatus: asset.complianceStatus,
        openFindingCount: asset.openFindingCount,
      },
      correctiveAction: values.correctiveAction,
      closureNotes: values.closureNotes,
      findingId: input.findingId,
      createdAt: serverTimestamp(),
    })
  })
}

export function subscribeAparFindings(
  projectId: string,
  status: "open" | "closed" | "all",
  onData: (findings: AparFinding[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, "projects", projectId, "findings"), orderBy("createdAt", "desc"), limit(300)),
    (snapshot) => onData(
      snapshot.docs
        .map((finding) => ({ id: finding.id, ...finding.data() }) as AparFinding)
        .filter((finding) => status === "all" || finding.status === status)
    ),
    onError
  )
}
