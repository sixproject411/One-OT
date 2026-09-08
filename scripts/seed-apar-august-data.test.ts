import assert from "node:assert/strict"
import test from "node:test"

import { AUGUST_APAR_WORKBOOK_PATH, loadAparAugustSeedPlan } from "./seed-apar-august-data"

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

  const first = plan.assets.find((asset) => asset.aparId === "01.01.01")
  assert.deepEqual(first, {
    aparId: "01.01.01",
    type: "CO2",
    capacity: 3.2,
    brand: "General",
    serialNumber: "-",
    currentArea: "line 09 dan 18",
    currentLocation: "packing sekunder line 09",
    emptyWeightKg: 6.3,
    expiryDate: new Date("2028-01-10T00:00:00.000Z"),
    notes: "Impor Agustus 2026 - lengkapi data",
  })

  const powder = plan.assets.find((asset) => asset.type === "Powder")
  assert.equal(powder?.emptyWeightKg, 2.3)

  const anomalous = plan.assets.find((asset) => asset.aparId === "01.01.88")
  assert.equal(anomalous?.capacity, 4.2)
  assert.equal(anomalous?.emptyWeightKg, null)
  assert.match(anomalous?.notes ?? "", /cek kapasitas/i)
})
