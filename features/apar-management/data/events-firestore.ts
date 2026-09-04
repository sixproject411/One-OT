import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  type Unsubscribe,
} from "firebase/firestore"
import type { z } from "zod"

import { getInspectionResult } from "@/features/apar-management/lib/checklist"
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
  AparResult,
} from "@/features/apar-management/model/types"
import { db } from "@/lib/firebase/config"

export type AparInspectionFormValues = z.infer<typeof inspectionFormSchema>
export type AparReportFormValues = z.infer<typeof reportFormSchema>
export type AparRelocationFormValues = z.infer<typeof relocationFormSchema>
export type AparEventFilters = {
  aparId?: string
  area?: AparArea
  result?: AparResult
  type?: AparEventType
}

function assetRef(projectId: string, aparId: string) {
  return doc(db, "projects", projectId, "assets", aparId)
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

function getFindingNumber(eventId: string) {
  return `FND-${new Date().getFullYear()}-${eventId.slice(0, 8).toUpperCase()}`
}

export async function submitAparInspection(input: {
  projectId: string
  aparId: string
  values: AparInspectionFormValues
  actor: AparActor
}): Promise<{ eventId: string; findingId?: string }> {
  const values = inspectionFormSchema.parse(input.values)
  const event = doc(collection(db, "projects", input.projectId, "events"))
  const finding = doc(collection(db, "projects", input.projectId, "findings"))
  let findingId: string | undefined

  await runTransaction(db, async (transaction) => {
    const asset = assertActiveAsset(await transaction.get(assetRef(input.projectId, input.aparId)))
    if (!asset.expiryDate) throw new Error("Tgl Exp belum diisi. Lengkapi di Detail APAR.")
    const config = assertActiveConfig(await transaction.get(areaConfigRef(input.projectId, values.area)))
    const inspection = getInspectionResult(values.checklist)
    const now = new Date()
    const nextDueAt = getNextDueAt(now, config.intervalDays)

    const emptyWeightKg = (asset.emptyWeightKg as number | null | undefined) ?? null
    const grossWeightKg = values.grossWeightKg
    if (emptyWeightKg != null && grossWeightKg <= emptyWeightKg)
      throw new Error(`Brutto (${grossWeightKg.toFixed(2)} kg) harus lebih besar dari kosong (${emptyWeightKg.toFixed(2)} kg)`)
    const netWeightKg = emptyWeightKg != null ? Math.round((grossWeightKg - emptyWeightKg) * 100) / 100 : null
    if (netWeightKg != null && netWeightKg < 0.01) throw new Error("Netto minimal 0.01 kg")
    const pressurePsi = values.pressurePsi ?? null
    transaction.set(event, {
      aparId: input.aparId,
      type: "inspection",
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
      pressurePsi,
      ...(inspection.result === "N.OK" ? { findingId: finding.id } : {}),
      createdAt: serverTimestamp(),
    })
    transaction.update(assetRef(input.projectId, input.aparId), {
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
        aparId: input.aparId,
        sourceEventId: event.id,
        sourceType: "inspection",
        openedAt: serverTimestamp(),
        openedBy: input.actor.uid,
        area: values.area,
        location: values.location,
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
  aparId: string
  values: AparReportFormValues
  actor: AparActor
}): Promise<{ eventId: string; findingId: string }> {
  const values = reportFormSchema.parse(input.values)
  const event = doc(collection(db, "projects", input.projectId, "events"))
  const finding = doc(collection(db, "projects", input.projectId, "findings"))

  await runTransaction(db, async (transaction) => {
    const asset = assertActiveAsset(await transaction.get(assetRef(input.projectId, input.aparId)))
    if (!asset.expiryDate) throw new Error("Tgl Exp belum diisi. Lengkapi di Detail APAR.")
    transaction.set(event, {
      aparId: input.aparId,
      type: "report",
      actor: input.actor,
      area: values.area,
      location: values.location,
      categories: values.categories,
      description: values.description,
      temporaryAction: values.temporaryAction,
      findingId: finding.id,
      createdAt: serverTimestamp(),
    })
    transaction.set(finding, {
      findingNumber: getFindingNumber(event.id),
      aparId: input.aparId,
      sourceEventId: event.id,
      sourceType: "report",
      openedAt: serverTimestamp(),
      openedBy: input.actor.uid,
      area: values.area,
      location: values.location,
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
    transaction.update(assetRef(input.projectId, input.aparId), {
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
  aparId: string
  values: AparRelocationFormValues
  actor: AparActor
}): Promise<string> {
  const values = relocationFormSchema.parse(input.values)
  const event = doc(collection(db, "projects", input.projectId, "events"))

  await runTransaction(db, async (transaction) => {
    const asset = assertActiveAsset(await transaction.get(assetRef(input.projectId, input.aparId)))
    const config = assertActiveConfig(await transaction.get(areaConfigRef(input.projectId, values.area)))
    const now = new Date()
    const nextDueAt = getNextDueAt(asset.lastInspectionAt?.toDate() ?? null, config.intervalDays)
    transaction.set(event, {
      aparId: input.aparId,
      type: "relocation",
      actor: input.actor,
      area: values.area,
      location: values.location,
      relocation: {
        previousArea: asset.currentArea,
        previousLocation: asset.currentLocation,
        reason: values.reason,
      },
      createdAt: serverTimestamp(),
    })
    transaction.update(assetRef(input.projectId, input.aparId), {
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

export function subscribeAparEvents(
  projectId: string,
  filters: AparEventFilters,
  onData: (events: AparEvent[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, "projects", projectId, "events"), orderBy("createdAt", "desc"), limit(300)),
    (snapshot) => {
      const events = snapshot.docs.map((event) => event.data() as AparEvent).filter((event) => (
        (!filters.aparId || event.aparId === filters.aparId) &&
        (!filters.area || event.area === filters.area) &&
        (!filters.result || event.result === filters.result) &&
        (!filters.type || event.type === filters.type)
      ))
      onData(events)
    },
    onError
  )
}
