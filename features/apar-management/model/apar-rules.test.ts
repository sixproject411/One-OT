import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"

import { deriveInspectionResult } from "@/features/apar-management/lib/checklist"
import { buildQrPrintHtml, buildQrPrintHtmlChunked } from "@/features/apar-management/data/qr"
import { deriveComplianceStatus } from "@/features/apar-management/model/derived-status"
import { APAR_TUTORIAL_VIDEO_ID, getAparTutorialEmbedUrl, getAparTutorialThumbnailUrl, getAparTutorialWatchUrl } from "@/features/apar-management/model/constants"

const allOkChecklist = {
  cylinder: "OK",
  lever: "OK",
  hose: "OK",
  safetyLock: "OK",
  nozzle: "OK",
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

test("derives overdue within twenty four hours after due date", () => {
  assert.equal(
    deriveComplianceStatus({
      assetStatus: "active",
      nextDueAt: new Date("2026-09-01T00:00:00.000Z"),
      now: new Date("2026-09-01T05:00:00.000Z"),
    }),
    "overdue"
  )
})

import { assetFormSchema, inspectionFormSchema, locationIdSchema, reportFormSchema } from "@/features/apar-management/model/schema"

const baseInspection = {
  area: "area luar",
  location: "pos satpam",
  checklist: { cylinder: "OK", lever: "OK", hose: "OK", safetyLock: "OK", nozzle: "OK" },
  temporaryAction: "",
  grossWeightKg: 8,
} as const

test("accepts missing optional pressurePsi as undefined", () => {
  assert.equal(inspectionFormSchema.parse({ ...baseInspection, pressurePsi: undefined }).pressurePsi, undefined)
})

test("accepts numeric string pressurePsi", () => {
  assert.equal(inspectionFormSchema.parse({ ...baseInspection, pressurePsi: "150" }).pressurePsi, 150)
})

test("inspection form defaults blank pressurePsi to undefined", async () => {
  const source = await readFile("features/apar-management/ui/inspection-form.tsx", "utf8")
  assert.doesNotMatch(source, /pressurePsi: ""/)
})

test("accepts Lain-lain as report finding category", () => {
  const base = { area: "area luar", location: "pos satpam", description: "Cat hilang", temporaryAction: "" }
  assert.equal(reportFormSchema.safeParse({ ...base, categories: ["other", "cylinder"] }).success, true)
  assert.equal(reportFormSchema.safeParse({ ...base, categories: ["bogus"] }).success, false)
})

test("inspection checklist stays five items without Lain-lain", async () => {
  const [inspectionSource, reportSource] = await Promise.all([
    readFile("features/apar-management/ui/inspection-form.tsx", "utf8"),
    readFile("features/apar-management/ui/report-form.tsx", "utf8"),
  ])
  assert.doesNotMatch(inspectionSource, /APAR_FINDING_CATEGORIES/)
  assert.match(reportSource, /APAR_FINDING_CATEGORIES/)
})

test("accepts dotted location IDs and rejects invalid values", () => {
  assert.equal(locationIdSchema.safeParse("01.01.01").success, true)
  assert.equal(locationIdSchema.safeParse("0001.001.01").success, true)
  assert.equal(locationIdSchema.safeParse("01.01.0.1").success, false)
  assert.equal(locationIdSchema.safeParse(" 01.01.01 ").success, false)
})

test("asset form uses locationId instead of aparId", () => {
  const asset = {
    locationId: "01.01.01",
    type: "CO2",
    capacity: 3,
    brand: "Yamato",
    serialNumber: "WFPDN-CO-001",
    currentArea: "Produksi",
    currentLocation: "Line 1",
    assetStatus: "active",
    emptyWeightKg: 1,
    expiryDate: "2027-01-01",
    notes: "",
  }

  assert.equal(assetFormSchema.safeParse(asset).success, true)
  assert.equal(assetFormSchema.safeParse({ ...asset, locationId: undefined, aparId: "01.01.01" }).success, false)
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

test("rejects legacy ten-item inspection checklist", () => {
  assert.equal(
    inspectionFormSchema.safeParse({
      area: "Produksi",
      location: "Line 18",
      checklist: {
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
      },
      temporaryAction: "",
      grossWeightKg: 15.77,
    }).success,
    false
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

test("accepts two-decimal weights and rejects three-decimal weights", () => {
  const base = {
    area: "Produksi",
    location: "Line 18",
    checklist: allOkChecklist,
    temporaryAction: "",
  }
  assert.equal(inspectionFormSchema.safeParse({ ...base, grossWeightKg: 19.99 }).success, true)
  assert.equal(inspectionFormSchema.safeParse({ ...base, grossWeightKg: 15.775 }).success, false)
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

test("QR documents print fifteen outlined APAR labels in a 3x5 Letter grid", async () => {
  const assets = Array.from({ length: 15 }, (_, index) => ({ serialNumber: `SN-${index + 1}`, locationId: `01.01.${String(index + 1).padStart(2, "0")}` }))
  const single = buildQrPrintHtml(assets, "https://host")
  const chunked = await buildQrPrintHtmlChunked(assets, "https://host")
  const custom = buildQrPrintHtml(
    [{ serialNumber: "SN-123", locationId: "01.01.01" }],
    "https://host",
    { qrSizeMm: 34, aparIdSizePt: 16, serialSizePt: 9, hintSizePt: 8 }
  )

  assert.match(chunked, /Scan untuk inspeksi \/ report APAR/)
  assert.match(single, />SN-1</)
  assert.match(single, /ID Lokasi: 01\.01\.01/)
  assert.match(chunked, />SN-15</)
  assert.match(chunked, /ID Lokasi: 01\.01\.15/)
  assert.match(single, /@page\{size:Letter portrait;margin:12mm\}/)
  assert.match(single, /grid-template-columns:repeat\(3,1fr\)/)
  assert.match(single, /grid-auto-rows:51\.08mm/)
  assert.match(single, /\.label\{height:51\.08mm;padding:2mm.*border:0\.25mm dashed #9ca3af/)
  assert.match(single, /\.qr\{width:30mm;height:30mm/)
  assert.match(custom, /\.qr\{width:34mm;height:34mm/)
  assert.match(custom, /font-size:16pt/)
  assert.match(custom, /font-size:9pt/)
  assert.match(custom, /font-size:8pt/)
  assert.equal((single.match(/class="label"/g) ?? []).length, 15)
  assert.match(chunked, /\.labels\{[^}]*page-break-after:always/)
  assert.doesNotMatch(chunked, /\.label\{[^}]*page-break-after/)
  assert.doesNotMatch(chunked, /border:none/)
  assert.match(chunked, /break-inside:avoid/)
  assert.equal(single, chunked)
})

test("uses privacy-enhanced APAR tutorial video URLs", () => {
  assert.equal(APAR_TUTORIAL_VIDEO_ID, "JC5p2rNqx9c")
  assert.equal(getAparTutorialWatchUrl(), "https://www.youtube.com/watch?v=JC5p2rNqx9c")
  assert.equal(getAparTutorialThumbnailUrl(), "https://i.ytimg.com/vi/JC5p2rNqx9c/hqdefault.jpg")
  assert.equal(getAparTutorialEmbedUrl(), "https://www.youtube-nocookie.com/embed/JC5p2rNqx9c?autoplay=1&rel=0")
})
