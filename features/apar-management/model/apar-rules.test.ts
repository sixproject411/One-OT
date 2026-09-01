import assert from "node:assert/strict"
import test from "node:test"

import {
  deriveComplianceStatus,
  deriveInspectionResult,
  isValidAparId,
} from "@/features/apar-management"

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

test("derives OK when every checklist item is OK", () => {
  assert.equal(deriveInspectionResult(allOkChecklist), "OK")
})

test("derives N.OK when any checklist item is N.OK", () => {
  assert.equal(
    deriveInspectionResult({ ...allOkChecklist, hose: "N.OK" }),
    "N.OK"
  )
})

test("derives unknown for inactive assets", () => {
  assert.equal(
    deriveComplianceStatus({
      assetStatus: "inactive",
      nextDueAt: new Date("2026-09-08T00:00:00.000Z"),
      now: new Date("2026-09-01T00:00:00.000Z"),
    }),
    "unknown"
  )
})

test("derives due_soon seven days before due date", () => {
  assert.equal(
    deriveComplianceStatus({
      assetStatus: "active",
      nextDueAt: new Date("2026-09-08T00:00:00.000Z"),
      now: new Date("2026-09-01T00:00:00.000Z"),
    }),
    "due_soon"
  )
})

test("derives overdue after due date", () => {
  assert.equal(
    deriveComplianceStatus({
      assetStatus: "active",
      nextDueAt: new Date("2026-08-31T00:00:00.000Z"),
      now: new Date("2026-09-01T00:00:00.000Z"),
    }),
    "overdue"
  )
})

test("validates canonical APAR IDs", () => {
  assert.equal(isValidAparId("APAR-001"), true)
  assert.equal(isValidAparId("APAR-1"), false)
  assert.equal(isValidAparId(" apar-001 "), false)
  assert.equal(isValidAparId("apar-001"), false)
})
