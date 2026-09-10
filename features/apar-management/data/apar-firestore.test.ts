import assert from "node:assert/strict"
import test, { after, afterEach, before } from "node:test"

import {
  collection,
  connectFirestoreEmulator,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  query,
  runTransaction,
  setDoc,
  Timestamp,
  terminate,
  where,
} from "firebase/firestore"

process.env.NEXT_PUBLIC_FIREBASE_API_KEY = "test-api-key"
process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN = "apar-management-test.local"
process.env.NEXT_PUBLIC_FIREBASE_APP_ID = "test-app-id"
process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "apar-management-test"

const projectId = "apar-management-integration-tests"
const serialNumber = "WFPDN-CO-001"
const locationId = "01.01.01"
const actor = { uid: "tester-1", name: "Test Operator", email: "test@example.com" }
const DAY_MS = 24 * 60 * 60 * 1000
const allOkChecklist = {
  cylinder: "OK",
  lever: "OK",
  hose: "OK",
  safetyLock: "OK",
  nozzle: "OK",
} as const

let db: ReturnType<typeof getFirestore>
let assets: typeof import("./assets-firestore")
let events: typeof import("./events-firestore")
let findings: typeof import("./findings-firestore")

function assetRef() {
  return doc(db, "projects", projectId, "assets", serialNumber)
}

async function clearEmulatorData() {
  const response = await fetch(
    "http://127.0.0.1:8088/emulator/v1/projects/apar-management-test/databases/(default)/documents",
    { method: "DELETE" }
  )
  assert.equal(response.ok, true)
}

async function seedAsset(nextDueAt = Timestamp.fromDate(new Date("2026-09-20T00:00:00.000Z"))) {
  await setDoc(assetRef(), {
    serialNumber,
    locationId,
    assetStatus: "active",
    type: "Dry chemical",
    capacity: 6,
    brand: "Test",
    legacyId: "",
    currentArea: "Produksi",
    currentLocation: "Line 1",
    emptyWeightKg: 12.55,
    expiryDate: Timestamp.fromDate(new Date("2028-09-12T00:00:00.000Z")),
    lastActivityAt: null,
    lastInspectionAt: null,
    lastResult: null,
    nextDueAt,
    complianceStatus: "on_time",
    openFindingCount: 0,
    notes: "",
    createdAt: Timestamp.now(),
    createdBy: actor.uid,
    updatedAt: Timestamp.now(),
    updatedBy: actor.uid,
  })
  await setDoc(doc(db, "projects", projectId, "areaConfigs", "Produksi"), {
    area: "Produksi",
    intervalDays: 30,
    effectiveFrom: Timestamp.now(),
    active: true,
    notes: "",
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  })
  await setDoc(doc(db, "projects", projectId, "areaConfigs", "QC"), {
    area: "QC",
    intervalDays: 45,
    effectiveFrom: Timestamp.now(),
    active: true,
    notes: "",
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  })
}

function assetValues(overrides: Partial<Parameters<typeof assets.createAparAsset>[1]> = {}) {
  return {
    locationId: "01.01.01",
    type: "CO2",
    capacity: 6,
    brand: "Test",
    serialNumber: "WFPDN-CO-001",
    currentArea: "Produksi",
    currentLocation: "Line 1",
    assetStatus: "active" as const,
    emptyWeightKg: 12.55,
    expiryDate: new Date("2028-09-12T00:00:00.000Z"),
    notes: "",
    ...overrides,
  }
}

before(async () => {
  const config = await import("@/lib/firebase/config")
  db = config.db
  connectFirestoreEmulator(db, "127.0.0.1", 8088)
  assets = await import("./assets-firestore")
  events = await import("./events-firestore")
  findings = await import("./findings-firestore")
  await clearEmulatorData()
})

afterEach(async () => {
  await clearEmulatorData()
})

after(async () => {
  await terminate(db)
})

test("assets sort by mutable location ID", async () => {
  await setDoc(doc(db, "projects", projectId, "assets", "WFPDN-CO-002"), { locationId: "02.01.01", serialNumber: "WFPDN-CO-002" })
  await setDoc(doc(db, "projects", projectId, "assets", "WFPDN-CO-001"), { locationId: "01.01.01", serialNumber: "WFPDN-CO-001" })

  const result = await assets.fetchAllAparAssets(projectId)

  assert.deepEqual(result.map((asset) => asset.locationId), ["01.01.01", "02.01.01"])
})

test("create writes serial number as asset document ID", async () => {
  await setDoc(doc(db, "projects", projectId, "areaConfigs", "Produksi"), {
    area: "Produksi",
    intervalDays: 30,
    effectiveFrom: Timestamp.now(),
    active: true,
    notes: "",
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  })

  await assets.createAparAsset(projectId, assetValues(), actor)

  assert.equal((await getDoc(doc(db, "projects", projectId, "assets", "WFPDN-CO-001"))).exists(), true)
  assert.equal((await assets.getAparAsset(projectId, "WFPDN-CO-001")).data?.locationId, "01.01.01")
})

test("asset audit events retain location ID snapshots", async () => {
  await setDoc(doc(db, "projects", projectId, "areaConfigs", "Produksi"), {
    area: "Produksi",
    intervalDays: 30,
    effectiveFrom: Timestamp.now(),
    active: true,
    notes: "",
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  })
  await assets.createAparAsset(projectId, assetValues(), actor)
  const { assetStatus: _, serialNumber: __, ...updates } = assetValues({ locationId: "02.01.01" })
  await assets.updateAparAsset(projectId, serialNumber, updates, actor)
  await assets.updateAparAssetStatus(projectId, serialNumber, "inactive", actor)
  await assets.deleteAparAsset(projectId, serialNumber, actor)

  const eventSnapshot = await getDocs(query(
    collection(db, "projects", projectId, "events"),
    where("serialNumber", "==", serialNumber)
  ))
  const locationIdsByType = Object.fromEntries(eventSnapshot.docs.map((event) => [
    event.data().type,
    event.data().locationId,
  ]))

  assert.deepEqual(locationIdsByType, {
    asset_created: "01.01.01",
    asset_updated: "02.01.01",
    asset_status_changed: "02.01.01",
    asset_deleted: "02.01.01",
  })
})

test("create rejects a serial number not greater than its category maximum", async () => {
  await setDoc(doc(db, "projects", projectId, "assets", "WFPDN-CO-002"), { locationId: "02.01.01", serialNumber: "WFPDN-CO-002" })

  await assert.rejects(
    assets.createAparAsset(projectId, assetValues(), actor),
    /nomor seri harus lebih besar dari nomor terakhir kategori/i
  )
})

test("next serial suggestion uses category maximum from asset document IDs", async () => {
  await setDoc(doc(db, "projects", projectId, "assets", "WFPDN-CO-002"), { locationId: "02.01.01", serialNumber: "WFPDN-CO-002" })

  assert.equal(await assets.getNextAparSerialNumber(projectId, "CO2"), "WFPDN-CO-003")
})

test("next serial suggestion retains category maximum from its counter after an asset is deleted", async () => {
  await setDoc(doc(db, "projects", projectId, "areaConfigs", "Produksi"), {
    area: "Produksi",
    intervalDays: 30,
    effectiveFrom: Timestamp.now(),
    active: true,
    notes: "",
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  })
  await assets.createAparAsset(projectId, assetValues({ serialNumber: "WFPDN-CO-002" }), actor)
  await deleteDoc(doc(db, "projects", projectId, "assets", "WFPDN-CO-002"))

  assert.equal(await assets.getNextAparSerialNumber(projectId, "CO2"), "WFPDN-CO-003")
})

test("stale lower serial rejects from counter after higher serial commits and asset is deleted", async () => {
  await setDoc(doc(db, "projects", projectId, "areaConfigs", "Produksi"), {
    area: "Produksi",
    intervalDays: 30,
    effectiveFrom: Timestamp.now(),
    active: true,
    notes: "",
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  })
  const staleSerial = "WFPDN-CO-002"
  await assets.createAparAsset(projectId, assetValues({ serialNumber: "WFPDN-CO-003" }), actor)
  await deleteDoc(doc(db, "projects", projectId, "assets", "WFPDN-CO-003"))

  await assert.rejects(
    assets.createAparAsset(projectId, assetValues({ serialNumber: staleSerial }), actor),
    /nomor seri harus lebih besar dari nomor terakhir kategori/i
  )
  assert.equal((await getDoc(doc(db, "projects", projectId, "assets", "WFPDN-CO-003"))).exists(), false)
  assert.equal((await getDoc(doc(db, "projects", projectId, "assets", "WFPDN-CO-002"))).exists(), false)
  assert.equal((await getDoc(doc(db, "projects", projectId, "serialMaximums", "CO"))).data()?.maximum, 3)
})

test("update rejects a type whose category differs from immutable serial number", async () => {
  await seedAsset()
  const { assetStatus: _, serialNumber: __, ...updates } = assetValues({ type: "Powder" })

  await assert.rejects(
    assets.updateAparAsset(projectId, "WFPDN-CO-001", updates, actor),
    /kategori nomor seri harus sesuai jenis apar/i
  )
})

test("N.OK inspection writes serial identity and historical location snapshots", async () => {
  await seedAsset()

  const result = await events.submitAparInspection({
    projectId,
    serialNumber,
    values: {
      area: "Produksi",
      location: "Line 1",
      checklist: { ...allOkChecklist, hose: "N.OK", lever: "N.OK" },
      description: "Hose cracked",
      temporaryAction: "Tagged for replacement",
      grossWeightKg: 15.77,
    },
    actor,
  })

  assert.ok(result.findingId)
  const inspectionEvents = await getDocs(
    query(
      collection(db, "projects", projectId, "events"),
      where("serialNumber", "==", serialNumber),
      where("type", "==", "inspection")
    )
  )
  const assetFindings = await getDocs(
    query(collection(db, "projects", projectId, "findings"), where("serialNumber", "==", serialNumber))
  )
  const asset = (await getDoc(assetRef())).data()

  assert.equal(inspectionEvents.size, 1)
  assert.equal(assetFindings.size, 1)
  assert.equal(inspectionEvents.docs[0].data().serialNumber, serialNumber)
  assert.equal(inspectionEvents.docs[0].data().locationId, locationId)
  assert.equal(assetFindings.docs[0].data().serialNumber, serialNumber)
  assert.equal(assetFindings.docs[0].data().locationId, locationId)
  assert.deepEqual(assetFindings.docs[0].data().categories.sort(), ["hose", "lever"])
  assert.equal(asset?.openFindingCount, 1)
})

test("inspection uses submitted location and area interval", async () => {
  await seedAsset()
  const beforeSubmit = Date.now()

  await events.submitAparInspection({
    projectId,
    serialNumber,
    values: {
      area: "QC",
      location: "Lab-2",
      checklist: allOkChecklist,
      description: "",
      temporaryAction: "",
      grossWeightKg: 15.77,
    },
    actor,
  })

  const inspectionEvents = await getDocs(
    query(
      collection(db, "projects", projectId, "events"),
      where("serialNumber", "==", serialNumber),
      where("type", "==", "inspection")
    )
  )
  const event = inspectionEvents.docs[0].data()
  const asset = (await getDoc(assetRef())).data()
  const inspectedAt = asset?.lastInspectionAt.toDate().getTime()

  assert.equal(event.area, "QC")
  assert.equal(event.location, "Lab-2")
  assert.ok(inspectedAt >= beforeSubmit)
  assert.equal(asset?.nextDueAt.toDate().getTime(), inspectedAt + 45 * DAY_MS)
})

test("report leaves asset inspection due date unchanged", async () => {
  const dueAt = Timestamp.fromDate(new Date("2026-09-20T00:00:00.000Z"))
  await seedAsset(dueAt)

  await events.submitAparReport({
    projectId,
    serialNumber,
    values: {
      area: "Produksi",
      location: "Line 1",
      categories: ["hose"],
      description: "Missing hose",
      temporaryAction: "Marked unavailable",
    },
    actor,
  })

  assert.equal((await getDoc(assetRef())).data()?.nextDueAt.toMillis(), dueAt.toMillis())
})

test("relocation changes placement and location ID without changing serial identity", async () => {
  await seedAsset()

  await events.relocateApar({
    projectId,
    serialNumber,
    values: { locationId: "02.01.01", area: "QC", location: "Lab 1", reason: "Coverage change" },
    actor,
  })

  const asset = (await getDoc(assetRef())).data()
  assert.equal(asset?.serialNumber, serialNumber)
  assert.equal(asset?.locationId, "02.01.01")
  assert.equal(asset?.currentArea, "QC")
  assert.equal(asset?.currentLocation, "Lab 1")

  const relocation = (await getDocs(query(
    collection(db, "projects", projectId, "events"),
    where("serialNumber", "==", serialNumber),
    where("type", "==", "relocation")
  ))).docs[0]
  assert.equal(relocation.data().serialNumber, serialNumber)
  assert.equal(relocation.data().locationId, "02.01.01")
  await assert.rejects(
    events.deleteAparEvent({ projectId, eventId: relocation.id, actor }),
    /only inspection and report/i
  )
})

test("repeated finding closure rejects", async () => {
  await seedAsset()
  const inspection = await events.submitAparInspection({
    projectId,
    serialNumber,
    values: {
      area: "Produksi",
      location: "Line 1",
      checklist: { ...allOkChecklist, hose: "N.OK" },
      description: "Hose cracked",
      temporaryAction: "Tagged for replacement",
      grossWeightKg: 15.77,
    },
    actor,
  })

  await findings.closeAparFinding({
    projectId,
    findingId: inspection.findingId!,
    values: { correctiveAction: "Replaced hose", closureNotes: "Verified" },
    actor,
  })

  const closureEvents = await getDocs(
    query(
      collection(db, "projects", projectId, "events"),
      where("serialNumber", "==", serialNumber),
      where("type", "==", "finding_closure")
    )
  )
  const closure = closureEvents.docs[0].data()
  assert.equal(closureEvents.size, 1)
  assert.equal(closure.serialNumber, serialNumber)
  assert.equal(closure.locationId, locationId)
  assert.deepEqual(closure.assetSnapshot, {
    assetStatus: "active",
    type: "Dry chemical",
    capacity: 6,
    brand: "Test",
    serialNumber,
    currentArea: "Produksi",
    currentLocation: "Line 1",
    emptyWeightKg: 12.55,
    expiryDate: closure.assetSnapshot.expiryDate,
    lastInspectionAt: closure.assetSnapshot.lastInspectionAt,
    lastResult: "N.OK",
    nextDueAt: closure.assetSnapshot.nextDueAt,
    complianceStatus: "on_time",
    openFindingCount: 1,
  })

  await assert.rejects(
    findings.closeAparFinding({
      projectId,
      findingId: inspection.findingId!,
      values: { correctiveAction: "Replaced hose", closureNotes: "Verified" },
      actor,
    }),
    /already closed/i
  )
})

test("finding summary remains correct after a barrier-forced transaction retry", async () => {
  await seedAsset()
  const inspection = await events.submitAparInspection({
    projectId,
    serialNumber,
    values: {
      area: "Produksi",
      location: "Line 1",
      checklist: { ...allOkChecklist, hose: "N.OK" },
      description: "Inspection finding",
      temporaryAction: "Tagged",
      grossWeightKg: 15.77,
    },
    actor,
  })

  let retryAttempts = 0
  let signalFirstAttempt!: () => void
  let releaseFirstAttempt!: () => void
  const firstAttempt = new Promise<void>((resolve) => { signalFirstAttempt = resolve })
  const release = new Promise<void>((resolve) => { releaseFirstAttempt = resolve })
  const retriedTransaction = runTransaction(db, async (transaction) => {
    retryAttempts += 1
    await transaction.get(assetRef())
    if (retryAttempts === 1) {
      signalFirstAttempt()
      await release
    }
    transaction.update(assetRef(), { retryMarker: retryAttempts })
  })

  await firstAttempt
  await runTransaction(db, async (transaction) => {
    await transaction.get(assetRef())
    transaction.update(assetRef(), { retryMarker: "competing commit" })
  })
  releaseFirstAttempt()
  await retriedTransaction
  assert.equal(retryAttempts, 2)

  await findings.updateAparFinding({
    projectId,
    findingId: inspection.findingId!,
    values: {
      area: "QC",
      location: "Lab 1",
      categories: ["lever"],
      description: "Lever damaged",
      temporaryAction: "Blocked",
    },
    actor,
  })

  const asset = (await getDoc(assetRef())).data()
  assert.equal(asset?.openFindingCount, 1)
  assert.equal(asset?.lastResult, "N.OK")
  assert.equal(asset?.complianceStatus, "on_time")
  assert.equal(asset?.nextDueAt.toDate().getTime(), asset?.lastInspectionAt.toDate().getTime() + 45 * DAY_MS)
})

test("event and finding CRUD keep linked records and asset summary synchronized", async () => {
  await seedAsset()
  const inspection = await events.submitAparInspection({
    projectId,
    serialNumber,
    values: {
      area: "Produksi",
      location: "Line 1",
      checklist: { ...allOkChecklist, hose: "N.OK" },
      description: "Hose cracked",
      temporaryAction: "Tagged",
      grossWeightKg: 15.77,
    },
    actor,
  })

  await events.updateAparEvent({
    projectId,
    eventId: inspection.eventId,
    values: {
      area: "QC",
      location: "Lab 2",
      checklist: allOkChecklist,
      description: "",
      temporaryAction: "",
      grossWeightKg: 15.8,
    },
    actor,
  })

  assert.equal((await getDoc(doc(db, "projects", projectId, "findings", inspection.findingId!))).exists(), false)
  const afterInspectionUpdate = (await getDoc(assetRef())).data()
  assert.equal(afterInspectionUpdate?.openFindingCount, 0)
  assert.equal(afterInspectionUpdate?.lastResult, "OK")
  assert.equal(afterInspectionUpdate?.nextDueAt.toDate().getTime(), afterInspectionUpdate?.lastInspectionAt.toDate().getTime() + 45 * DAY_MS)

  await events.deleteAparEvent({ projectId, eventId: inspection.eventId, actor })
  const afterInspectionDelete = (await getDoc(assetRef())).data()
  assert.equal(afterInspectionDelete?.lastInspectionAt, null)
  assert.equal(afterInspectionDelete?.lastResult, null)
  assert.equal(afterInspectionDelete?.nextDueAt, null)

  const report = await events.submitAparReport({
    projectId,
    serialNumber,
    values: {
      area: "Produksi",
      location: "Line 1",
      categories: ["hose"],
      description: "Missing hose",
      temporaryAction: "Tagged",
    },
    actor,
  })

  await findings.updateAparFinding({
    projectId,
    findingId: report.findingId,
    values: {
      area: "QC",
      location: "Lab 3",
      categories: ["lever"],
      description: "Lever damaged",
      temporaryAction: "Blocked",
    },
    actor,
  })

  const updatedReport = (await getDoc(doc(db, "projects", projectId, "events", report.eventId))).data()
  const updatedFinding = (await getDoc(doc(db, "projects", projectId, "findings", report.findingId))).data()
  assert.deepEqual(updatedFinding?.categories, ["lever"])
  assert.equal(updatedFinding?.description, "Lever damaged")
  assert.equal(updatedReport?.location, updatedFinding?.location)
  assert.deepEqual(updatedReport?.categories, updatedFinding?.categories)

  await events.deleteAparEvent({ projectId, eventId: report.eventId, actor })
  assert.equal((await getDoc(doc(db, "projects", projectId, "events", report.eventId))).exists(), false)
  assert.equal((await getDoc(doc(db, "projects", projectId, "findings", report.findingId))).exists(), false)
  assert.equal((await getDoc(assetRef())).data()?.openFindingCount, 0)
})

test("finding delete rejects closed findings", async () => {
  await seedAsset()
  const report = await events.submitAparReport({
    projectId,
    serialNumber,
    values: {
      area: "Produksi",
      location: "Line 1",
      categories: ["hose"],
      description: "Missing hose",
      temporaryAction: "Tagged",
    },
    actor,
  })
  await findings.closeAparFinding({
    projectId,
    findingId: report.findingId,
    values: { correctiveAction: "Replaced hose", closureNotes: "Verified" },
    actor,
  })

  await assert.rejects(
    findings.updateAparFinding({
      projectId,
      findingId: report.findingId,
      values: {
        area: "Produksi",
        location: "Line 1",
        categories: ["hose"],
        description: "Missing hose",
        temporaryAction: "Tagged",
      },
      actor,
    }),
    /only open findings/i
  )

  await assert.rejects(
    findings.deleteAparFinding({ projectId, findingId: report.findingId, actor }),
    /sudah ditutup/i
  )
  assert.equal((await getDoc(doc(db, "projects", projectId, "findings", report.findingId))).exists(), true)
  assert.equal((await getDoc(assetRef())).data()?.openFindingCount, 0)
})
