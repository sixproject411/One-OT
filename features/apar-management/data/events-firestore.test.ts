import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"

import type { AparEvent, AparFinding } from "@/features/apar-management/model/types"

process.env.NEXT_PUBLIC_FIREBASE_API_KEY = "test-api-key"
process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN = "apar-management-test.local"
process.env.NEXT_PUBLIC_FIREBASE_APP_ID = "test-app-id"
process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "apar-management-test"

async function loadHelper() {
  const eventsModule = await import("@/features/apar-management/data/events-firestore")
  return eventsModule.assertEventDeletable
}

const event = (overrides: Partial<AparEvent> = {}): AparEvent => ({
  id: "event-1",
  serialNumber: "WFPDN-CO-001",
  type: "inspection",
  actor: { uid: "tester", name: "Tester", email: "test@example.com" },
  area: "area luar",
  location: "pos satpam",
  locationId: "01.01.01",
  createdAt: { toMillis: () => 1, toDate: () => new Date(1) } as AparEvent["createdAt"],
  ...overrides,
})

const finding = (overrides: Partial<AparFinding> = {}): AparFinding => ({
  id: "finding-1",
  findingNumber: "FND-2026-1",
  serialNumber: "WFPDN-CO-001",
  sourceEventId: "event-1",
  sourceType: "inspection",
  openedAt: { toMillis: () => 1, toDate: () => new Date(1) } as AparFinding["openedAt"],
  openedBy: "tester",
  area: "area luar",
  location: "pos satpam",
  locationId: "01.01.01",
  categories: [],
  description: "retak",
  temporaryAction: "tandai",
  status: "open",
  correctiveAction: "",
  closedAt: null,
  closedBy: null,
  closureNotes: "",
  createdAt: { toMillis: () => 1, toDate: () => new Date(1) } as AparFinding["createdAt"],
  updatedAt: { toMillis: () => 1, toDate: () => new Date(1) } as AparFinding["updatedAt"],
  ...overrides,
})

test("rejects deleting an event whose linked finding is closed", async () => {
  const assertEventDeletable = await loadHelper()
  assert.throws(() => assertEventDeletable(event(), finding({ status: "closed" })), /sudah ditutup/)
})

test("allows deleting events with open or no linked finding", async () => {
  const assertEventDeletable = await loadHelper()
  assert.doesNotThrow(() => assertEventDeletable(event(), finding()))
  assert.doesNotThrow(() => assertEventDeletable(event(), undefined))
})

test("updateAparEvent rejects editing events with closed findings", async () => {
  await loadHelper()
  const source = await readFile("features/apar-management/data/events-firestore.ts", "utf8")
  assert.match(source, /linkedFinding\?\.status === "closed"\) throw new Error\("Temuan sudah ditutup, aktivitas tidak bisa diubah"\)/)
})

test("deleteAparAsset rejects assets with open findings", async () => {
  await loadHelper()
  const source = await readFile("features/apar-management/data/assets-firestore.ts", "utf8")
  assert.match(source, /openFindingCount \?\? 0\) > 0\) throw new Error\("Tutup semua temuan APAR ini dulu/)
})

test("finding writes keep queries outside transactions", async () => {
  await loadHelper()
  const source = await readFile("features/apar-management/data/findings-firestore.ts", "utf8")
  const txBlocks = source.split("runTransaction(db, async (transaction) => {").slice(1)
  assert.ok(txBlocks.length > 0)
  for (const block of txBlocks) {
    const body = block.slice(0, block.indexOf("\n  })"))
    assert.doesNotMatch(body, /[^.]getDocs\(query\(/)
  }
  assert.match(source, /if \(finding\.status === "closed"\) throw new Error\("Temuan sudah ditutup, tidak bisa dihapus"\)/)
  assert.match(source, /asset\.assetStatus !== "active"\) throw new Error\("APAR is not active"\)/)
  assert.match(source, /active !== true\) \{\s*\n?\s*throw new Error\("Active area configuration not found"\)/)
})

test("finding summary history is re-read through each transaction attempt", async () => {
  await loadHelper()
  const source = await readFile("features/apar-management/data/findings-firestore.ts", "utf8")

  assert.match(source, /async function getCurrentAssetHistory/)
  assert.match(source, /Promise\.all\(eventRefs\.docs\.map\(\(item\) => transaction\.get\(item\.ref\)\)\)/)
  assert.match(source, /Promise\.all\(findingRefs\.docs\.map\(\(item\) => transaction\.get\(item\.ref\)\)\)/)
  assert.doesNotMatch(source, /const allEvents =/)
  assert.doesNotMatch(source, /const allFindings =/)
})

test("rejects deleting non-editable event types", async () => {
  const assertEventDeletable = await loadHelper()
  assert.throws(() => assertEventDeletable(event({ type: "relocation" }), undefined), /Only inspection and report/)
})

test("event and finding persistence use serial identity and location ID snapshots", async () => {
  await loadHelper()
  const eventsSource = await readFile("features/apar-management/data/events-firestore.ts", "utf8")
  const findingsSource = await readFile("features/apar-management/data/findings-firestore.ts", "utf8")

  assert.doesNotMatch(eventsSource, /aparId/)
  assert.doesNotMatch(findingsSource, /aparId/)
  assert.match(eventsSource, /serialNumber: input\.serialNumber/)
  assert.match(eventsSource, /locationId: asset\.locationId/)
  assert.match(findingsSource, /finding\.serialNumber/)
})
