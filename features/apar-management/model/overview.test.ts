import assert from "node:assert/strict"
import test from "node:test"
import { Timestamp } from "firebase/firestore"

import { deriveAparOverview, getAparAsyncState } from "@/features/apar-management/model/overview"
import type { AparAsset, AparEvent, AparFinding } from "@/features/apar-management/model/types"

const timestamp = (value: string) => Timestamp.fromDate(new Date(value))

test("overview derives an error state separately from empty data", () => {
  assert.deepEqual(getAparAsyncState(true, null), "loading")
  assert.deepEqual(getAparAsyncState(false, "permission-denied"), "error")
  assert.deepEqual(getAparAsyncState(false, null), "loaded")
})

function asset(overrides: Partial<AparAsset>): AparAsset {
  return {
    serialNumber: "WFPDN-CO-001",
    locationId: "01.01.01",
    assetStatus: "active",
    type: "Dry chemical",
    capacity: 6,
    brand: "Test",
    legacyId: "",
    currentArea: "Produksi",
    currentLocation: "Line 1",
    emptyWeightKg: 12.55,
    expiryDate: timestamp("2028-09-12T00:00:00.000Z"),
    lastActivityAt: null,
    lastInspectionAt: null,
    lastResult: null,
    nextDueAt: null,
    complianceStatus: "unknown",
    openFindingCount: 0,
    notes: "",
    createdAt: timestamp("2026-09-01T00:00:00.000Z"),
    createdBy: "tester",
    updatedAt: timestamp("2026-09-01T00:00:00.000Z"),
    updatedBy: "tester",
    ...overrides,
  }
}

test("derives overview due status from next due time despite stale persisted status", () => {
  const assets = [
    asset({ serialNumber: "WFPDN-CO-001", locationId: "01.01.01", complianceStatus: "on_time", nextDueAt: timestamp("2026-08-30T00:00:00.000Z"), lastResult: "N.OK" }),
    asset({ serialNumber: "WFPDN-CO-002", locationId: "01.01.02", complianceStatus: "on_time", nextDueAt: timestamp("2026-08-29T00:00:00.000Z") }),
    asset({ serialNumber: "WFPDN-CO-003", locationId: "01.01.03", complianceStatus: "overdue", nextDueAt: timestamp("2026-09-04T00:00:00.000Z") }),
    asset({ serialNumber: "WFPDN-CO-004", locationId: "01.01.04", complianceStatus: "due_soon", nextDueAt: timestamp("2026-09-20T00:00:00.000Z") }),
    asset({ serialNumber: "WFPDN-CO-005", locationId: "01.01.05", assetStatus: "inactive", complianceStatus: "on_time" }),
  ]
  const findings: AparFinding[] = [{
    id: "finding-1",
    findingNumber: "FND-2026-TEST",
    serialNumber: "WFPDN-CO-001",
    locationId: "01.01.01",
    sourceEventId: "event-1",
    sourceType: "inspection",
    openedAt: timestamp("2026-09-01T00:00:00.000Z"),
    openedBy: "tester",
    area: "Produksi",
    location: "Line 1",
    categories: ["hose"],
    description: "Hose cracked",
    temporaryAction: "Tagged",
    status: "open",
    correctiveAction: "",
    closedAt: null,
    closedBy: null,
    closureNotes: "",
    createdAt: timestamp("2026-09-01T00:00:00.000Z"),
    updatedAt: timestamp("2026-09-01T00:00:00.000Z"),
  }]
  const events: AparEvent[] = [{
    id: "event-1",
    serialNumber: "WFPDN-CO-001",
    locationId: "01.01.01",
    type: "inspection",
    actor: { uid: "tester", name: "Tester", email: "test@example.com" },
    area: "Produksi",
    location: "Line 1",
    result: "N.OK",
    createdAt: timestamp("2026-09-01T00:00:00.000Z"),
  }]

  const overview = deriveAparOverview({
    assets,
    findings,
    events,
    now: new Date("2026-09-01T00:00:00.000Z"),
  })

  assert.deepEqual(overview.counts, {
    totalActive: 4,
    onTime: 1,
    dueSoon: 1,
    overdue: 2,
    openFindings: 1,
    currentNotOk: 1,
  })
  assert.deepEqual(overview.overdueAssets.map((value) => value.serialNumber), ["WFPDN-CO-002", "WFPDN-CO-001"])
  assert.deepEqual(overview.recentNotOkEvents, events)
})

test("sorts recent N.OK events newest first before slicing", () => {
  const event = (id: string, createdAt: string): AparEvent => ({
    id,
    serialNumber: "WFPDN-CO-001",
    locationId: "01.01.01",
    type: "inspection",
    actor: { uid: "tester", name: "Tester", email: "test@example.com" },
    area: "Produksi",
    location: "Line 1",
    result: "N.OK",
    createdAt: timestamp(createdAt),
  })
  const events = [event("old", "2026-08-01T00:00:00.000Z"), event("new", "2026-09-01T00:00:00.000Z"), event("mid", "2026-08-15T00:00:00.000Z")]

  const overview = deriveAparOverview({ assets: [], findings: [], events, now: new Date("2026-09-02T00:00:00.000Z") })

  assert.deepEqual(overview.recentNotOkEvents.map((value) => value.id), ["new", "mid", "old"])
})
