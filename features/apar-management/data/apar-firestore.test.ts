import assert from "node:assert/strict"
import test, { after, afterEach, before } from "node:test"

import {
  collection,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  query,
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
const aparId = "APAR-001"
const actor = { uid: "tester-1", name: "Test Operator", email: "test@example.com" }
const DAY_MS = 24 * 60 * 60 * 1000
const allOkChecklist = {
  pressureGauge: "OK",
  safetyPin: "OK",
  seal: "OK",
  hose: "OK",
  nozzle: "OK",
  cylinderCondition: "OK",
  bracketPlacement: "OK",
  signage: "OK",
  accessibility: "OK",
  refillCondition: "OK",
} as const

let db: ReturnType<typeof getFirestore>
let events: typeof import("./events-firestore")
let findings: typeof import("./findings-firestore")

function assetRef() {
  return doc(db, "projects", projectId, "assets", aparId)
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
    aparId,
    assetStatus: "active",
    type: "Dry chemical",
    capacity: "6 kg",
    brand: "Test",
    serialNumber: "SER-001",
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

before(async () => {
  const config = await import("@/lib/firebase/config")
  db = config.db
  connectFirestoreEmulator(db, "127.0.0.1", 8088)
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

test("N.OK inspection writes one event and one finding", async () => {
  await seedAsset()

  const result = await events.submitAparInspection({
    projectId,
    aparId,
    values: {
      area: "Produksi",
      location: "Line 1",
      checklist: { ...allOkChecklist, hose: "N.OK", safetyPin: "N.OK" },
      description: "Hose cracked",
      temporaryAction: "Tagged for replacement",
      netWeightKg: 3.22,
    },
    actor,
  })

  assert.ok(result.findingId)
  const inspectionEvents = await getDocs(
    query(
      collection(db, "projects", projectId, "events"),
      where("aparId", "==", aparId),
      where("type", "==", "inspection")
    )
  )
  const assetFindings = await getDocs(
    query(collection(db, "projects", projectId, "findings"), where("aparId", "==", aparId))
  )
  const asset = (await getDoc(assetRef())).data()

  assert.equal(inspectionEvents.size, 1)
  assert.equal(assetFindings.size, 1)
  assert.deepEqual(assetFindings.docs[0].data().categories.sort(), ["hose", "safetyPin"])
  assert.equal(asset?.openFindingCount, 1)
})

test("inspection uses submitted location and area interval", async () => {
  await seedAsset()
  const beforeSubmit = Date.now()

  await events.submitAparInspection({
    projectId,
    aparId,
    values: {
      area: "QC",
      location: "Lab-2",
      checklist: allOkChecklist,
      description: "",
      temporaryAction: "",
      netWeightKg: 3.22,
    },
    actor,
  })

  const inspectionEvents = await getDocs(
    query(
      collection(db, "projects", projectId, "events"),
      where("aparId", "==", aparId),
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
    aparId,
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

test("relocation retains asset APAR ID", async () => {
  await seedAsset()

  await events.relocateApar({
    projectId,
    aparId,
    values: { area: "QC", location: "Lab 1", reason: "Coverage change" },
    actor,
  })

  const asset = (await getDoc(assetRef())).data()
  assert.equal(asset?.aparId, aparId)
  assert.equal(asset?.currentArea, "QC")
  assert.equal(asset?.currentLocation, "Lab 1")
})

test("repeated finding closure rejects", async () => {
  await seedAsset()
  const inspection = await events.submitAparInspection({
    projectId,
    aparId,
    values: {
      area: "Produksi",
      location: "Line 1",
      checklist: { ...allOkChecklist, hose: "N.OK" },
      description: "Hose cracked",
      temporaryAction: "Tagged for replacement",
      netWeightKg: 3.22,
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
      where("aparId", "==", aparId),
      where("type", "==", "finding_closure")
    )
  )
  const closure = closureEvents.docs[0].data()
  assert.equal(closureEvents.size, 1)
  assert.deepEqual(closure.assetSnapshot, {
    assetStatus: "active",
    type: "Dry chemical",
    capacity: "6 kg",
    brand: "Test",
    serialNumber: "SER-001",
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
