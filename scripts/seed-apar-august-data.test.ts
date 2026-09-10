import assert from "node:assert/strict"
import test from "node:test"

import { AUGUST_APAR_WORKBOOK_PATH, buildAparSerialNumber, loadAparAugustSeedPlan, needsSerialMigration } from "./seed-apar-august-data"

test("flags only placeholder serials for migration", () => {
  assert.equal(needsSerialMigration("-"), true)
  assert.equal(needsSerialMigration(""), true)
  assert.equal(needsSerialMigration("WFPDN-CO-001"), false)
  assert.equal(needsSerialMigration("SN-REAL-123"), false)
})
test("builds WFPDN serial numbers from location ID tail segment", () => {
  assert.equal(buildAparSerialNumber("CO2", "01.01.01"), "WFPDN-CO-001")
  assert.equal(buildAparSerialNumber("CO2", "02.01.70"), "WFPDN-CO-070")
  assert.equal(buildAparSerialNumber("CO2", "01.01.87"), "WFPDN-CO-087")
  assert.equal(buildAparSerialNumber("Powder", "03.01.80"), "WFPDN-PW-080")
  assert.equal(buildAparSerialNumber("Fireball", "09.09.3"), "WFPDN-FB-003")
})

test("loads all August APAR master records with normalized placeholder values", async () => {
  const plan = await loadAparAugustSeedPlan(AUGUST_APAR_WORKBOOK_PATH)

  assert.deepEqual(plan.areas, [
    "ballmill atm",
    "gudang belakang",
    "kantor qc",
    "area teknik",
    "area luar",
    "line 21 24",
    "line 19 20",
    "line 09 dan 18",
  ])
  assert.equal(plan.assets.length, 90)

  const first = plan.assets.find((asset) => asset.locationId === "01.01.01")
  assert.deepEqual(first, {
    locationId: "01.01.01",
    type: "CO2",
    capacity: 3.2,
    brand: "General",
    serialNumber: "WFPDN-CO-001",
    currentArea: "line 09 dan 18",
    currentLocation: "packing sekunder line 09",
    emptyWeightKg: 6.3,
    expiryDate: new Date("2028-01-10T00:00:00.000Z"),
    notes: "Impor Agustus 2026 - lengkapi data",
  })

  const powder = plan.assets.find((asset) => asset.type === "Powder")
  assert.equal(powder?.emptyWeightKg, 2.3)

  const anomalous = plan.assets.find((asset) => asset.locationId === "01.01.88")
  assert.equal(anomalous?.capacity, 4.2)
  assert.equal(anomalous?.emptyWeightKg, null)
  assert.match(anomalous?.notes ?? "", /cek kapasitas/i)
})

test("rejects duplicate serials derived from distinct location IDs", async () => {
  const plan = await loadAparAugustSeedPlan(AUGUST_APAR_WORKBOOK_PATH)
  const dupes = plan.assets.filter(
    (a, i) => plan.assets.findIndex((b) => b.serialNumber === a.serialNumber) !== i,
  )
  assert.deepEqual(dupes, [])
})
