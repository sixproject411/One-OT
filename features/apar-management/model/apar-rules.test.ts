import assert from "node:assert/strict"
import test from "node:test"

import { deriveInspectionResult } from "@/features/apar-management/lib/checklist"
import { isValidAparId } from "@/features/apar-management/lib/ids"
import { buildQrPrintHtml, buildQrPrintHtmlChunked } from "@/features/apar-management/data/qr"
import { deriveComplianceStatus } from "@/features/apar-management/model/derived-status"
import { inspectionFormSchema } from "@/features/apar-management/model/schema"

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
  assert.equal(isValidAparId("01.01.01"), true)
  assert.equal(isValidAparId("0001.001.01"), true)
  assert.equal(isValidAparId("01.01.0.1"), false)
  assert.equal(isValidAparId("01.01"), false)
  assert.equal(isValidAparId("APAR-001"), false)
  assert.equal(isValidAparId(" 01.01.01 "), false)
})

test("allows an all-OK inspection without description", () => {
  assert.equal(
    inspectionFormSchema.safeParse({
      area: "Produksi",
      location: "Line 18",
      checklist: allOkChecklist,
      temporaryAction: "",
      grossWeightKg: 15.77,
    }).success,
    true
  )
})

test("requires description for an N.OK inspection", () => {
  assert.equal(
    inspectionFormSchema.safeParse({
      area: "Produksi",
      location: "Line 18",
      checklist: { ...allOkChecklist, hose: "N.OK" },
      description: "   ",
      temporaryAction: "",
      grossWeightKg: 15.77,
    }).success,
    false
  )
})

test("allows inspection without pressurePsi (CO2)", () => {
  assert.equal(
    inspectionFormSchema.safeParse({
      area: "Produksi",
      location: "Line 18",
      checklist: allOkChecklist,
      temporaryAction: "",
      grossWeightKg: 15.77,
    }).success,
    true
  )
})

test("allows inspection with integer PSI", () => {
  const parsed = inspectionFormSchema.safeParse({
    area: "Produksi",
    location: "Line 18",
    checklist: allOkChecklist,
    temporaryAction: "",
    grossWeightKg: 15.77,
    pressurePsi: 150,
  })
  assert.equal(parsed.success, true)
  if (parsed.success) assert.equal(parsed.data.pressurePsi, 150)
})

test("rejects invalid PSI values", () => {
  for (const pressurePsi of [0, -5, 150.5, 2000, "abc"]) {
    assert.equal(
      inspectionFormSchema.safeParse({
        area: "Produksi",
        location: "Line 18",
        checklist: allOkChecklist,
        temporaryAction: "",
        grossWeightKg: 15.77,
        pressurePsi,
      }).success,
      false
    )
  }
})

test("single and chunked QR documents share required print labels", async () => {
  const single = buildQrPrintHtml([{ aparId: "01.01.01" }], "https://host")
  const chunked = await buildQrPrintHtmlChunked([{ aparId: "01.01.01" }], "https://host")

  assert.match(single, /62mm/)
  assert.match(chunked, /Scan untuk inspeksi \/ report APAR/)
  assert.equal(single, chunked)
})
