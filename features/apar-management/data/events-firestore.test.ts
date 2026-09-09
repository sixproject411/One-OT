import assert from "node:assert/strict"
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
  aparId: "01.01.01",
  type: "inspection",
  actor: { uid: "tester", name: "Tester", email: "test@example.com" },
  area: "area luar",
  location: "pos satpam",
  createdAt: { toMillis: () => 1, toDate: () => new Date(1) } as AparEvent["createdAt"],
  ...overrides,
})

const finding = (overrides: Partial<AparFinding> = {}): AparFinding => ({
  id: "finding-1",
  findingNumber: "FND-2026-1",
  aparId: "01.01.01",
  sourceEventId: "event-1",
  sourceType: "inspection",
  openedAt: { toMillis: () => 1, toDate: () => new Date(1) } as AparFinding["openedAt"],
  openedBy: "tester",
  area: "area luar",
  location: "pos satpam",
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

test("rejects deleting non-editable event types", async () => {
  const assertEventDeletable = await loadHelper()
  assert.throws(() => assertEventDeletable(event({ type: "relocation" }), undefined), /Only inspection and report/)
})
