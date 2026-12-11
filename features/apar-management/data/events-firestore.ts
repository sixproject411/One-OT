import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  where,
  type Unsubscribe,
} from "firebase/firestore"
import type { z } from "zod"

import { getInspectionResult } from "@/features/apar-management/lib/checklist"
import { APAR_PAGE_SIZE } from "@/features/apar-management/model/constants"
import { getNextDueAt, deriveComplianceStatus } from "@/features/apar-management/model/derived-status"
import {
  inspectionFormSchema,
  relocationFormSchema,
  reportFormSchema,
} from "@/features/apar-management/model/schema"
import type {
  AparActor,
  AparArea,
  AparAreaConfig,
  AparAsset,
  AparEvent,
  AparEventType,
  AparFinding,
  AparResult,
} from "@/features/apar-management/model/types"
import { db } from "@/lib/firebase/config"

export type AparInspectionFormValues = z.infer<typeof inspectionFormSchema>
export type AparReportFormValues = z.infer<typeof reportFormSchema>
export type AparRelocationFormValues = z.infer<typeof relocationFormSchema>
export type AparEventUpdateValues = AparInspectionFormValues | AparReportFormValues
export type AparEventFilters = {
  serialNumber?: string
  area?: AparArea
  result?: AparResult
  type?: AparEventType
}

function assetRef(projectId: string, serialNumber: string) {
  return doc(db, "projects", projectId, "assets", serialNumber)
}

function areaConfigRef(projectId: string, area: AparArea) {
  return doc(db, "projects", projectId, "areaConfigs", area)
}

function assertActiveAsset(snapshot: { exists(): boolean; data(): unknown }): AparAsset {
  if (!snapshot.exists()) throw new Error("APAR not found")
  const asset = snapshot.data() as AparAsset
  if (asset.assetStatus !== "active") throw new Error("APAR is not active")
  return asset
}

function assertActiveConfig(snapshot: { exists(): boolean; data(): unknown }): AparAreaConfig {
  if (!snapshot.exists()) throw new Error("Active area configuration not found")
  const config = snapshot.data() as AparAreaConfig
  if (!config.active) throw new Error("Active area configuration not found")
  return config
}

function assertConfig(snapshot: { exists(): boolean; data(): unknown }): AparAreaConfig {
  if (!snapshot.exists()) throw new Error("Area configuration not found")
  return snapshot.data() as AparAreaConfig
}

function getFindingNumber(eventId: string) {
  return `FND-${new Date().getFullYear()}-${eventId.slice(0, 8).toUpperCase()}`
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

async function getCurrentAssetHistory(
  transaction: Parameters<Parameters<typeof runTransaction>[1]>[0],
  projectId: string,
  serialNumber: string
): Promise<{ events: AparEvent[]; findings: AparFinding[] }> {
  // Query only discovers refs. Each document used for summary/linkage is read
  // through transaction so a retry derives state from fresh document data.
  const [eventRefs, findingRefs] = await Promise.all([
    getDocs(query(eventsRef(projectId), where("serialNumber", "==", serialNumber))),
    getDocs(query(findingsRef(projectId), where("serialNumber", "==", serialNumber))),
  ])
  const [eventSnapshots, findingSnapshots] = await Promise.all([
    Promise.all(eventRefs.docs.map((item) => transaction.get(item.ref))),
    Promise.all(findingRefs.docs.map((item) => transaction.get(item.ref))),
  ])
  return {
    events: eventSnapshots.map((item) => ({ id: item.id, ...item.data() }) as AparEvent),
    findings: findingSnapshots.map((item) => ({ id: item.id, ...item.data() }) as AparFinding),
  }
}

async function getInspectionSummary(input: {
  projectId: string
  transaction: Parameters<Parameters<typeof runTransaction>[1]>[0]
  asset: AparAsset
  inspections: AparEvent[]
}) {
  const latestInspection = input.inspections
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

  const config = assertConfig(await input.transaction.get(areaConfigRef(input.projectId, latestInspection.area)))
  const inspectedAt = latestInspection.createdAt.toDate()
  const nextDueAt = getNextDueAt(inspectedAt, config.intervalDays)
  return {
    lastInspectionAt: latestInspection.createdAt,
    lastResult: latestInspection.result ?? null,
    nextDueAt: nextDueAt ? Timestamp.fromDate(nextDueAt) : null,
    complianceStatus: deriveComplianceStatus({ assetStatus: input.asset.assetStatus, nextDueAt, now: new Date() }),
  }
}

function findingData(input: {
  eventId: string
  serialNumber: string
  locationId: string
  sourceType: "inspection" | "report"
  area: AparArea
  location: string
  categories: AparFinding["categories"]
  description: string
  temporaryAction: string
  actor: AparActor
}) {
  return {
    findingNumber: getFindingNumber(input.eventId),
    serialNumber: input.serialNumber,
    sourceEventId: input.eventId,
    sourceType: input.sourceType,
    openedAt: serverTimestamp(),
    openedBy: input.actor.uid,
    area: input.area,
    location: input.location,
    locationId: input.locationId,
    categories: input.categories,
    description: input.description,
    temporaryAction: input.temporaryAction,
    status: "open" as const,
    correctiveAction: "",
    closedAt: null,
    closedBy: null,
    closureNotes: "",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }
}

export async function submitAparInspection(input: {
  projectId: string
  serialNumber: string
  values: AparInspectionFormValues
  actor: AparActor
}): Promise<{ eventId: string; findingId?: string }> {
  const values = inspectionFormSchema.parse(input.values)
  const event = doc(collection(db, "projects", input.projectId, "events"))
  const finding = doc(collection(db, "projects", input.projectId, "findings"))
  let findingId: string | undefined

  await runTransaction(db, async (transaction) => {
    const asset = assertActiveAsset(await transaction.get(assetRef(input.projectId, input.serialNumber)))
    if (!asset.expiryDate) throw new Error("Tgl Exp belum diisi. Lengkapi di Detail APAR.")
    const config = assertActiveConfig(await transaction.get(areaConfigRef(input.projectId, values.area)))
    const inspection = getInspectionResult(values.checklist)
    const now = new Date()
    const nextDueAt = getNextDueAt(now, config.intervalDays)

    const emptyWeightKg = (asset.emptyWeightKg as number | null | undefined) ?? null
    const grossWeightKg = values.grossWeightKg ?? null
    if (grossWeightKg != null && emptyWeightKg != null && grossWeightKg <= emptyWeightKg)
      throw new Error(`Brutto (${grossWeightKg.toFixed(2)} kg) harus lebih besar dari kosong (${emptyWeightKg.toFixed(2)} kg)`)
    const netWeightKg = grossWeightKg != null && emptyWeightKg != null ? Math.round((grossWeightKg - emptyWeightKg) * 100) / 100 : null
    if (netWeightKg != null && netWeightKg < 0.01) throw new Error("Netto minimal 0.01 kg")
    const pressurePsi = values.pressurePsi ?? null
    transaction.set(event, {
      serialNumber: input.serialNumber,
      type: "inspection",
      actor: input.actor,
      area: values.area,
      location: values.location,
      locationId: asset.locationId,
      checklist: inspection.checklist,
      result: inspection.result,
      categories: inspection.failedCategories,
      description: values.description ?? "",
      temporaryAction: values.temporaryAction,
      netWeightKg,
      grossWeightKg,
      emptyWeightKg,
      pressurePsi,
      ...(inspection.result === "N.OK" ? { findingId: finding.id } : {}),
      createdAt: serverTimestamp(),
    })
    transaction.update(assetRef(input.projectId, input.serialNumber), {
      lastActivityAt: serverTimestamp(),
      lastInspectionAt: Timestamp.fromDate(now),
      lastResult: inspection.result,
      nextDueAt: nextDueAt ? Timestamp.fromDate(nextDueAt) : null,
      complianceStatus: deriveComplianceStatus({ assetStatus: asset.assetStatus, nextDueAt, now }),
      openFindingCount: asset.openFindingCount + (inspection.result === "N.OK" ? 1 : 0),
      updatedAt: serverTimestamp(),
      updatedBy: input.actor.uid,
    })

    if (inspection.result === "N.OK") {
      findingId = finding.id
      transaction.set(finding, {
        findingNumber: getFindingNumber(event.id),
        serialNumber: input.serialNumber,
        sourceEventId: event.id,
        sourceType: "inspection",
        openedAt: serverTimestamp(),
        openedBy: input.actor.uid,
        area: values.area,
        location: values.location,
        locationId: asset.locationId,
        categories: inspection.failedCategories,
        description: values.description ?? "",
        temporaryAction: values.temporaryAction,
        status: "open",
        correctiveAction: "",
        closedAt: null,
        closedBy: null,
        closureNotes: "",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    }
  })

  return { eventId: event.id, findingId }
}

export async function submitAparReport(input: {
  projectId: string
  serialNumber: string
  values: AparReportFormValues
  actor: AparActor
}): Promise<{ eventId: string; findingId: string }> {
  const values = reportFormSchema.parse(input.values)
  const event = doc(collection(db, "projects", input.projectId, "events"))
  const finding = doc(collection(db, "projects", input.projectId, "findings"))

  await runTransaction(db, async (transaction) => {
    const asset = assertActiveAsset(await transaction.get(assetRef(input.projectId, input.serialNumber)))
    if (!asset.expiryDate) throw new Error("Tgl Exp belum diisi. Lengkapi di Detail APAR.")
    assertActiveConfig(await transaction.get(areaConfigRef(input.projectId, values.area)))
    transaction.set(event, {
      serialNumber: input.serialNumber,
      type: "report",
      actor: input.actor,
      area: values.area,
      location: values.location,
      locationId: asset.locationId,
      categories: values.categories,
      description: values.description,
      temporaryAction: values.temporaryAction,
      findingId: finding.id,
      createdAt: serverTimestamp(),
    })
    transaction.set(finding, {
      findingNumber: getFindingNumber(event.id),
      serialNumber: input.serialNumber,
      sourceEventId: event.id,
      sourceType: "report",
      openedAt: serverTimestamp(),
      openedBy: input.actor.uid,
      area: values.area,
      location: values.location,
      locationId: asset.locationId,
      categories: values.categories,
      description: values.description,
      temporaryAction: values.temporaryAction,
      status: "open",
      correctiveAction: "",
      closedAt: null,
      closedBy: null,
      closureNotes: "",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    transaction.update(assetRef(input.projectId, input.serialNumber), {
      lastActivityAt: serverTimestamp(),
      openFindingCount: asset.openFindingCount + 1,
      updatedAt: serverTimestamp(),
      updatedBy: input.actor.uid,
    })
  })

  return { eventId: event.id, findingId: finding.id }
}

export async function relocateApar(input: {
  projectId: string
  serialNumber: string
  values: AparRelocationFormValues
  actor: AparActor
}): Promise<string> {
  const values = relocationFormSchema.parse(input.values)
  const event = doc(collection(db, "projects", input.projectId, "events"))

  await runTransaction(db, async (transaction) => {
    const asset = assertActiveAsset(await transaction.get(assetRef(input.projectId, input.serialNumber)))
    const config = assertActiveConfig(await transaction.get(areaConfigRef(input.projectId, values.area)))
    const now = new Date()
    const nextDueAt = getNextDueAt(asset.lastInspectionAt?.toDate() ?? null, config.intervalDays)
    transaction.set(event, {
      serialNumber: input.serialNumber,
      type: "relocation",
      actor: input.actor,
      area: values.area,
      location: values.location,
      locationId: values.locationId,
      relocation: {
        previousArea: asset.currentArea,
        previousLocation: asset.currentLocation,
        reason: values.reason,
      },
      createdAt: serverTimestamp(),
    })
    transaction.update(assetRef(input.projectId, input.serialNumber), {
      locationId: values.locationId,
      currentArea: values.area,
      currentLocation: values.location,
      lastActivityAt: serverTimestamp(),
      nextDueAt: nextDueAt ? Timestamp.fromDate(nextDueAt) : null,
      complianceStatus: deriveComplianceStatus({ assetStatus: asset.assetStatus, nextDueAt, now }),
      updatedAt: serverTimestamp(),
      updatedBy: input.actor.uid,
    })
  })

  return event.id
}

export async function updateAparEvent(input: {
  projectId: string
  eventId: string
  values: AparEventUpdateValues
  actor: AparActor
}): Promise<void> {
  const eventRef = doc(db, "projects", input.projectId, "events", input.eventId)

  await runTransaction(db, async (transaction) => {
    const eventSnapshot = await transaction.get(eventRef)
    if (!eventSnapshot.exists()) throw new Error("Event not found")
    const event = { id: eventSnapshot.id, ...eventSnapshot.data() } as AparEvent
    if (event.type !== "inspection" && event.type !== "report") throw new Error("Only inspection and report events can be edited")

    const assetSnapshot = await transaction.get(assetRef(input.projectId, event.serialNumber))
    if (!assetSnapshot.exists()) throw new Error("APAR not found")
    const asset = assetSnapshot.data() as AparAsset
    const { events: allEvents, findings: allFindings } = await getCurrentAssetHistory(
      transaction,
      input.projectId,
      event.serialNumber
    )
    const linkedFinding = allFindings.find((finding) => finding.id === event.findingId || finding.sourceEventId === event.id)
    if (linkedFinding?.status === "closed") throw new Error("Temuan sudah ditutup, aktivitas tidak bisa diubah")

    if (event.type === "inspection") {
      const values = inspectionFormSchema.parse(input.values)
      assertActiveConfig(await transaction.get(areaConfigRef(input.projectId, values.area)))
      const emptyWeightKg = (asset.emptyWeightKg as number | null | undefined) ?? null
      const grossWeightKg = values.grossWeightKg ?? null
      if (grossWeightKg != null && emptyWeightKg != null && grossWeightKg <= emptyWeightKg)
        throw new Error(`Brutto (${grossWeightKg.toFixed(2)} kg) harus lebih besar dari kosong (${emptyWeightKg.toFixed(2)} kg)`)
      const netWeightKg = grossWeightKg != null && emptyWeightKg != null ? Math.round((grossWeightKg - emptyWeightKg) * 100) / 100 : null
      if (netWeightKg != null && netWeightKg < 0.01) throw new Error("Netto minimal 0.01 kg")
      const inspection = getInspectionResult(values.checklist)
      const nextFindingRef = inspection.result === "N.OK" && !linkedFinding ? doc(findingsRef(input.projectId)) : null
      const findingId = inspection.result === "N.OK" ? linkedFinding?.id ?? nextFindingRef?.id : undefined
      const updatedEvent: AparEvent = {
        ...event,
        actor: input.actor,
        area: values.area,
        location: values.location,
        checklist: inspection.checklist,
        result: inspection.result,
        categories: inspection.failedCategories,
        description: values.description ?? "",
        temporaryAction: values.temporaryAction,
        netWeightKg,
        grossWeightKg,
        emptyWeightKg,
        pressurePsi: values.pressurePsi ?? null,
        findingId,
      }
      const summary = await getInspectionSummary({
        projectId: input.projectId,
        transaction,
        asset,
        inspections: allEvents.map((item) => item.id === event.id ? updatedEvent : item),
      })

      transaction.update(eventRef, {
        actor: event.actor,
        area: values.area,
        location: values.location,
        checklist: inspection.checklist,
        result: inspection.result,
        categories: inspection.failedCategories,
        description: values.description ?? "",
        temporaryAction: values.temporaryAction,
        netWeightKg,
        grossWeightKg,
        emptyWeightKg,
        pressurePsi: values.pressurePsi ?? null,
        findingId: findingId ?? null,
      })
      if (inspection.result === "OK" && linkedFinding) transaction.delete(doc(findingsRef(input.projectId), linkedFinding.id))
      if (inspection.result === "N.OK" && linkedFinding) {
        transaction.update(doc(findingsRef(input.projectId), linkedFinding.id), {
          area: values.area,
          location: values.location,
          categories: inspection.failedCategories,
          description: values.description ?? "",
          temporaryAction: values.temporaryAction,
          updatedAt: serverTimestamp(),
        })
      }
      if (inspection.result === "N.OK" && nextFindingRef) transaction.set(nextFindingRef, findingData({
        eventId: eventSnapshot.id,
        serialNumber: event.serialNumber,
        locationId: asset.locationId,
        sourceType: "inspection",
        area: values.area,
        location: values.location,
        categories: inspection.failedCategories,
        description: values.description ?? "",
        temporaryAction: values.temporaryAction,
        actor: input.actor,
      }))
      const nextFindings = inspection.result === "OK"
        ? allFindings.filter((finding) => finding.id !== linkedFinding?.id)
        : linkedFinding
          ? allFindings
          : [...allFindings, { id: findingId!, status: "open" } as AparFinding]
      transaction.update(assetRef(input.projectId, event.serialNumber), {
        ...summary,
        openFindingCount: getOpenFindingCount(nextFindings),
        lastActivityAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        updatedBy: input.actor.uid,
      })
      return
    }

    const values = reportFormSchema.parse(input.values)
    assertActiveConfig(await transaction.get(areaConfigRef(input.projectId, values.area)))
    const nextFindingRef = linkedFinding ? null : doc(findingsRef(input.projectId))
    const findingId = linkedFinding?.id ?? nextFindingRef!.id
    const summary = await getInspectionSummary({
      projectId: input.projectId,
      transaction,
      asset,
      inspections: allEvents,
    })
    transaction.update(eventRef, {
      actor: event.actor,
      area: values.area,
      location: values.location,
      categories: values.categories,
      description: values.description,
      temporaryAction: values.temporaryAction,
      findingId,
    })
    if (linkedFinding) {
      transaction.update(doc(findingsRef(input.projectId), linkedFinding.id), {
        area: values.area,
        location: values.location,
        categories: values.categories,
        description: values.description,
        temporaryAction: values.temporaryAction,
        updatedAt: serverTimestamp(),
      })
    } else {
      transaction.set(nextFindingRef!, findingData({
        eventId: eventSnapshot.id,
        serialNumber: event.serialNumber,
        locationId: asset.locationId,
        sourceType: "report",
        area: values.area,
        location: values.location,
        categories: values.categories,
        description: values.description,
        temporaryAction: values.temporaryAction,
        actor: input.actor,
      }))
    }
    transaction.update(assetRef(input.projectId, event.serialNumber), {
      ...summary,
      openFindingCount: getOpenFindingCount(linkedFinding ? allFindings : [...allFindings, { id: findingId, status: "open" } as AparFinding]),
      lastActivityAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      updatedBy: input.actor.uid,
    })
  })
}

export function assertEventDeletable(event: AparEvent, linkedFinding: AparFinding | undefined): void {
  if (event.type !== "inspection" && event.type !== "report") throw new Error("Only inspection and report events can be deleted")
  if (linkedFinding?.status === "closed") throw new Error("Temuan sudah ditutup, aktivitas tidak bisa dihapus")
}

export async function deleteAparEvent(input: {
  projectId: string
  eventId: string
  actor: AparActor
}): Promise<void> {
  const eventRef = doc(db, "projects", input.projectId, "events", input.eventId)

  await runTransaction(db, async (transaction) => {
    const eventSnapshot = await transaction.get(eventRef)
    if (!eventSnapshot.exists()) throw new Error("Event not found")
    const event = { id: eventSnapshot.id, ...eventSnapshot.data() } as AparEvent

    const assetSnapshot = await transaction.get(assetRef(input.projectId, event.serialNumber))
    if (!assetSnapshot.exists()) throw new Error("APAR not found")
    const asset = assetSnapshot.data() as AparAsset
    const { events: allEvents, findings: allFindings } = await getCurrentAssetHistory(
      transaction,
      input.projectId,
      event.serialNumber
    )
    const linkedFinding = allFindings.find((finding) => finding.id === event.findingId || finding.sourceEventId === event.id)
    assertEventDeletable(event, linkedFinding)
    const summary = await getInspectionSummary({
      projectId: input.projectId,
      transaction,
      asset,
      inspections: allEvents.filter((item) => item.id !== event.id),
    })

    transaction.delete(eventRef)
    if (linkedFinding) transaction.delete(doc(findingsRef(input.projectId), linkedFinding.id))
    transaction.update(assetRef(input.projectId, event.serialNumber), {
      ...summary,
      openFindingCount: getOpenFindingCount(allFindings.filter((finding) => finding.id !== linkedFinding?.id)),
      lastActivityAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      updatedBy: input.actor.uid,
    })
  })
}

export function subscribeAparEvents(
  projectId: string,
  filters: AparEventFilters,
  onData: (events: AparEvent[]) => void,
  onError: (error: Error) => void,
  limitCount: number = APAR_PAGE_SIZE
): Unsubscribe {
  return onSnapshot(
    query(collection(db, "projects", projectId, "events"), orderBy("createdAt", "desc"), limit(limitCount)),
    (snapshot) => {
      const events = snapshot.docs.map((event) => ({ id: event.id, ...event.data() }) as AparEvent).filter((event) => (
        (!filters.serialNumber || event.serialNumber === filters.serialNumber) &&
        (!filters.area || event.area === filters.area) &&
        (!filters.result || event.result === filters.result) &&
        (!filters.type || event.type === filters.type)
      ))
      onData(events)
    },
    onError
  )
}

export async function fetchAllAparEvents(projectId: string): Promise<AparEvent[]> {
  const snapshot = await getDocs(query(collection(db, "projects", projectId, "events"), orderBy("createdAt", "desc")))
  return snapshot.docs.map((event) => ({ id: event.id, ...event.data() }) as AparEvent)
}
