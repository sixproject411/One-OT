import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  type Unsubscribe,
  where,
} from "firebase/firestore"
import type { z } from "zod"

import { getInspectionResult } from "@/features/apar-management/lib/checklist"
import { APAR_PAGE_SIZE } from "@/features/apar-management/model/constants"
import { deriveComplianceStatus, getNextDueAt } from "@/features/apar-management/model/derived-status"
import { findingClosureSchema, reportFormSchema } from "@/features/apar-management/model/schema"
import type { AparActor, AparAsset, AparChecklist, AparEvent, AparFinding } from "@/features/apar-management/model/types"
import { db } from "@/lib/firebase/config"

export type AparFindingClosureValues = z.infer<typeof findingClosureSchema>
export type AparFindingUpdateValues = z.infer<typeof reportFormSchema>

function assetRef(projectId: string, aparId: string) {
  return doc(db, "projects", projectId, "assets", aparId)
}

function eventsRef(projectId: string) {
  return collection(db, "projects", projectId, "events")
}

function findingsRef(projectId: string) {
  return collection(db, "projects", projectId, "findings")
}

function getOpenFindingCount(findings: AparFinding[]) {
  return findings.filter((finding) => finding.status === "open").length
}

async function getInspectionSummary(input: {
  projectId: string
  transaction: Parameters<Parameters<typeof runTransaction>[1]>[0]
  asset: AparAsset
  events: AparEvent[]
}) {
  const latestInspection = input.events
    .filter((event) => event.type === "inspection")
    .sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis())[0]
  if (!latestInspection) {
    return {
      lastInspectionAt: null,
      lastResult: null,
      nextDueAt: null,
      complianceStatus: deriveComplianceStatus({ assetStatus: input.asset.assetStatus, nextDueAt: null, now: new Date() }),
    }
  }

  const configSnapshot = await input.transaction.get(doc(db, "projects", input.projectId, "areaConfigs", latestInspection.area))
  if (!configSnapshot.exists()) throw new Error("Area configuration not found")
  const nextDueAt = getNextDueAt(latestInspection.createdAt.toDate(), configSnapshot.data().intervalDays)
  return {
    lastInspectionAt: latestInspection.createdAt,
    lastResult: latestInspection.result ?? null,
    nextDueAt: nextDueAt ? Timestamp.fromDate(nextDueAt) : null,
    complianceStatus: deriveComplianceStatus({ assetStatus: input.asset.assetStatus, nextDueAt, now: new Date() }),
  }
}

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

export async function updateAparFinding(input: {
  projectId: string
  findingId: string
  values: AparFindingUpdateValues
  actor: AparActor
}): Promise<void> {
  const values = reportFormSchema.parse(input.values)
  const findingRef = doc(findingsRef(input.projectId), input.findingId)

  // Pre-read outside the transaction: the Web SDK cannot run queries inside
  // runTransaction, so the lists below are a best-effort snapshot while the
  // mutated docs stay transaction-guarded.
  const findingPreSnapshot = await getDoc(findingRef)
  if (!findingPreSnapshot.exists()) throw new Error("Finding not found")
  const findingAparId = (findingPreSnapshot.data() as AparFinding).aparId
  const [eventsSnapshot, findingsSnapshot] = await Promise.all([
    getDocs(query(eventsRef(input.projectId), where("aparId", "==", findingAparId))),
    getDocs(query(findingsRef(input.projectId), where("aparId", "==", findingAparId))),
  ])
  const allEvents = eventsSnapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as AparEvent)
  const allFindings = findingsSnapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as AparFinding)

  await runTransaction(db, async (transaction) => {
    const findingSnapshot = await transaction.get(findingRef)
    if (!findingSnapshot.exists()) throw new Error("Finding not found")
    const finding = { id: findingSnapshot.id, ...findingSnapshot.data() } as AparFinding
    if (finding.status !== "open") throw new Error("Only open findings can be edited")

    const sourceEventRef = doc(eventsRef(input.projectId), finding.sourceEventId)
    const sourceEventSnapshot = await transaction.get(sourceEventRef)
    if (!sourceEventSnapshot.exists()) throw new Error("Source event not found")
    const sourceEvent = { id: sourceEventSnapshot.id, ...sourceEventSnapshot.data() } as AparEvent
    if (sourceEvent.type !== "inspection" && sourceEvent.type !== "report") throw new Error("Only inspection and report findings can be edited")

    const assetSnapshot = await transaction.get(assetRef(input.projectId, finding.aparId))
    if (!assetSnapshot.exists()) throw new Error("APAR not found")
    const asset = assetSnapshot.data() as AparAsset
    if (asset.assetStatus !== "active") throw new Error("APAR is not active")
    const configSnapshot = await transaction.get(doc(db, "projects", input.projectId, "areaConfigs", values.area))
    if (!configSnapshot.exists() || (configSnapshot.data() as { active?: boolean }).active !== true) {
      throw new Error("Active area configuration not found")
    }

    let updatedEvent: AparEvent
    let sourceEventUpdates: Record<string, unknown>
    if (sourceEvent.type === "inspection") {
      if (!sourceEvent.checklist) throw new Error("Inspection checklist not found")
      const checklist: AparChecklist = { ...sourceEvent.checklist }
      for (const key of Object.keys(checklist) as Array<keyof typeof checklist>) {
        checklist[key] = values.categories.includes(key) ? "N.OK" : "OK"
      }
      const inspection = getInspectionResult(checklist)
      updatedEvent = {
        ...sourceEvent,
        actor: input.actor,
        area: values.area,
        location: values.location,
        checklist: inspection.checklist,
        result: inspection.result,
        categories: inspection.failedCategories,
        description: values.description,
        temporaryAction: values.temporaryAction,
      }
      sourceEventUpdates = {
        actor: input.actor,
        area: values.area,
        location: values.location,
        checklist: inspection.checklist,
        result: inspection.result,
        categories: inspection.failedCategories,
        description: values.description,
        temporaryAction: values.temporaryAction,
      }
    } else {
      updatedEvent = {
        ...sourceEvent,
        actor: input.actor,
        area: values.area,
        location: values.location,
        categories: values.categories,
        description: values.description,
        temporaryAction: values.temporaryAction,
      }
      sourceEventUpdates = {
        actor: input.actor,
        area: values.area,
        location: values.location,
        categories: values.categories,
        description: values.description,
        temporaryAction: values.temporaryAction,
      }
    }
    const summary = await getInspectionSummary({
      projectId: input.projectId,
      transaction,
      asset,
      events: allEvents.map((event) => event.id === sourceEvent.id ? updatedEvent : event),
    })
    const categories = updatedEvent.categories ?? []
    transaction.update(sourceEventRef, sourceEventUpdates)
    transaction.update(findingRef, {
      area: values.area,
      location: values.location,
      categories,
      description: values.description,
      temporaryAction: values.temporaryAction,
      updatedAt: serverTimestamp(),
    })
    transaction.update(assetRef(input.projectId, finding.aparId), {
      ...summary,
      openFindingCount: getOpenFindingCount(allFindings),
      lastActivityAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      updatedBy: input.actor.uid,
    })
  })
}

export async function deleteAparFinding(input: {
  projectId: string
  findingId: string
  actor: AparActor
}): Promise<void> {
  const findingRef = doc(findingsRef(input.projectId), input.findingId)

  // Pre-read outside the transaction (same reason as updateAparFinding above).
  const findingPreSnapshot = await getDoc(findingRef)
  if (!findingPreSnapshot.exists()) throw new Error("Finding not found")
  const findingAparId = (findingPreSnapshot.data() as AparFinding).aparId
  const [eventsSnapshot, findingsSnapshot] = await Promise.all([
    getDocs(query(eventsRef(input.projectId), where("aparId", "==", findingAparId))),
    getDocs(query(findingsRef(input.projectId), where("aparId", "==", findingAparId))),
  ])
  const allEvents = eventsSnapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as AparEvent)
  const allFindings = findingsSnapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as AparFinding)

  await runTransaction(db, async (transaction) => {
    const findingSnapshot = await transaction.get(findingRef)
    if (!findingSnapshot.exists()) throw new Error("Finding not found")
    const finding = { id: findingSnapshot.id, ...findingSnapshot.data() } as AparFinding
    if (finding.status === "closed") throw new Error("Temuan sudah ditutup, tidak bisa dihapus")
    const sourceEventRef = doc(eventsRef(input.projectId), finding.sourceEventId)
    const [sourceEventSnapshot, assetSnapshot] = await Promise.all([
      transaction.get(sourceEventRef),
      transaction.get(assetRef(input.projectId, finding.aparId)),
    ])
    if (!assetSnapshot.exists()) throw new Error("APAR not found")
    const asset = assetSnapshot.data() as AparAsset
    const summary = await getInspectionSummary({ projectId: input.projectId, transaction, asset, events: allEvents })

    transaction.delete(findingRef)
    if (sourceEventSnapshot.exists()) transaction.update(sourceEventRef, { findingId: null })
    transaction.update(assetRef(input.projectId, finding.aparId), {
      ...summary,
      openFindingCount: getOpenFindingCount(allFindings.filter((item) => item.id !== finding.id)),
      lastActivityAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      updatedBy: input.actor.uid,
    })
  })
}

export function subscribeAparFindings(
  projectId: string,
  status: "open" | "closed" | "all",
  onData: (findings: AparFinding[]) => void,
  onError: (error: Error) => void,
  limitCount: number = APAR_PAGE_SIZE
): Unsubscribe {
  return onSnapshot(
    query(collection(db, "projects", projectId, "findings"), orderBy("createdAt", "desc"), limit(limitCount)),
    (snapshot) => onData(
      snapshot.docs
        .map((finding) => ({ id: finding.id, ...finding.data() }) as AparFinding)
        .filter((finding) => status === "all" || finding.status === status)
    ),
    onError
  )
}

export async function fetchAllAparFindings(projectId: string): Promise<AparFinding[]> {
  const snapshot = await getDocs(query(collection(db, "projects", projectId, "findings"), orderBy("createdAt", "desc")))
  return snapshot.docs.map((finding) => ({ id: finding.id, ...finding.data() }) as AparFinding)
}
