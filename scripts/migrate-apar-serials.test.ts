import assert from "node:assert/strict"
import test from "node:test"

import { chunkIntoBatches, planAparSerialMigration } from "./migrate-apar-serials"
import { AUGUST_APAR_WORKBOOK_PATH, loadAparAugustSeedPlan } from "./seed-apar-august-data"

const SERIAL_PATTERN = /^WFPDN-(CO|PW|FB)-(?!000$)\d{3}$/

test("plans copy-rewrite-delete for all 90 dotted-ID assets", async () => {
  const plan = await loadAparAugustSeedPlan(AUGUST_APAR_WORKBOOK_PATH)
  assert.equal(plan.assets.length, 90)

  const assets = plan.assets.map((asset) => ({
    id: asset.locationId,
    data: { type: asset.type, serialNumber: "-", aparId: asset.locationId, brand: asset.brand },
  }))
  const events = plan.assets.slice(0, 10).map((asset, index) => ({
    id: `event-${index}`,
    data: { aparId: asset.locationId, type: "inspection" },
  }))
  const findings = plan.assets.slice(0, 3).map((asset, index) => ({
    id: `finding-${index}`,
    data: { aparId: asset.locationId, status: "open" },
  }))

  const migration = planAparSerialMigration({ assets, events, findings, existingAssets: [] })

  assert.equal(migration.ok, true)
  assert.deepEqual(migration.errors, [])
  assert.equal(migration.assetCopies.length, 90)
  for (const copy of migration.assetCopies) {
    assert.match(copy.toSerial, SERIAL_PATTERN)
    assert.equal(copy.data.locationId, copy.fromId)
    assert.equal(copy.data.legacyId, copy.fromId)
    assert.equal(copy.data.serialNumber, copy.toSerial)
    assert.ok(!("aparId" in copy.data))
  }
  assert.equal(migration.eventUpdates.length, 10)
  for (const update of migration.eventUpdates) {
    const source = events.find((item) => item.id === update.id)
    const copy = migration.assetCopies.find((item) => item.fromId === source?.data.aparId)
    assert.equal(update.serialNumber, copy?.toSerial)
    assert.equal(update.locationId, source?.data.aparId)
  }
  assert.equal(migration.findingUpdates.length, 3)
  assert.equal(migration.assetDeletes.length, 90)
  assert.ok(migration.serialMaximums.length >= 1)
  for (const counter of migration.serialMaximums) {
    const categorySerials = migration.assetCopies
      .filter((copy) => copy.toSerial.includes(`-${counter.category}-`))
      .map((copy) => Number(copy.toSerial.slice(-3)))
    assert.equal(counter.maximum, Math.max(...categorySerials))
  }
})

test("rejects serial collisions from distinct location IDs", () => {
  const migration = planAparSerialMigration({
    assets: [
      { id: "01.01.01", data: { type: "CO2", serialNumber: "-" } },
      { id: "02.02.01", data: { type: "CO2", serialNumber: "-" } },
    ],
    events: [],
    findings: [],
    existingAssets: [],
  })

  assert.equal(migration.ok, false)
  assert.match(migration.errors.join("\n"), /tabrakan/)
  assert.equal(migration.assetCopies.length, 1)
})

test("rejects invalid source IDs and unknown types", () => {
  const migration = planAparSerialMigration({
    assets: [
      { id: "bukan-lokasi", data: { type: "CO2", serialNumber: "-" } },
      { id: "01.01.02", data: { type: "Foam", serialNumber: "-" } },
    ],
    events: [],
    findings: [],
    existingAssets: [],
  })

  assert.equal(migration.ok, false)
  assert.equal(migration.errors.length, 2)
  assert.equal(migration.assetCopies.length, 0)
})

test("rejects target collision with a foreign serial document", () => {
  const migration = planAparSerialMigration({
    assets: [{ id: "01.01.01", data: { type: "CO2", serialNumber: "-" } }],
    events: [],
    findings: [],
    existingAssets: [
      { id: "WFPDN-CO-001", data: { serialNumber: "WFPDN-CO-001", locationId: "99.99.99", legacyId: "99.99.99" } },
    ],
  })

  assert.equal(migration.ok, false)
  assert.match(migration.errors.join("\n"), /tabrakan/)
  assert.equal(migration.assetCopies.length, 0)
})

test("flags orphan events without a matching asset", () => {
  const migration = planAparSerialMigration({
    assets: [{ id: "01.01.01", data: { type: "CO2", serialNumber: "-" } }],
    events: [{ id: "event-orphan", data: { aparId: "07.07.07" } }],
    findings: [],
    existingAssets: [],
  })

  assert.equal(migration.ok, false)
  assert.match(migration.errors.join("\n"), /07\.07\.07/)
  assert.equal(migration.eventUpdates.length, 0)
})

test("rerun skips already-copied targets but still deletes old docs", () => {
  const input = {
    assets: [{ id: "01.01.01", data: { type: "CO2", serialNumber: "-" } }],
    events: [{ id: "event-1", data: { aparId: "01.01.01" } }],
    findings: [],
    existingAssets: [] as Array<{ id: string; data: Record<string, unknown> }>,
  }
  const first = planAparSerialMigration(input)
  assert.equal(first.assetCopies.length, 1)

  const rerun = planAparSerialMigration({
    ...input,
    existingAssets: first.assetCopies.map((copy) => ({
      id: copy.toSerial,
      data: { serialNumber: copy.toSerial, locationId: copy.fromId, legacyId: copy.fromId },
    })),
  })

  assert.equal(rerun.ok, true)
  assert.equal(rerun.assetCopies.length, 0)
  assert.deepEqual(rerun.assetDeletes, ["01.01.01"])
  assert.equal(rerun.eventUpdates.length, 1)
})

test("post-migration state plans zero writes", () => {
  const migration = planAparSerialMigration({
    assets: [],
    events: [{ id: "event-1", data: { serialNumber: "WFPDN-CO-001", locationId: "01.01.01" } }],
    findings: [{ id: "finding-1", data: { serialNumber: "WFPDN-CO-001", locationId: "01.01.01" } }],
    existingAssets: [
      { id: "WFPDN-CO-001", data: { serialNumber: "WFPDN-CO-001", locationId: "01.01.01", legacyId: "01.01.01" } },
    ],
  })

  assert.equal(migration.ok, true)
  assert.equal(migration.assetCopies.length, 0)
  assert.equal(migration.eventUpdates.length, 0)
  assert.equal(migration.findingUpdates.length, 0)
  assert.equal(migration.assetDeletes.length, 0)
  assert.equal(migration.serialMaximums.length, 1)
})

test("chunks writes below the Firestore 500-write limit", () => {
  const writes = Array.from({ length: 1200 }, (_, index) => index)

  assert.deepEqual(chunkIntoBatches(writes, 500).map((chunk) => chunk.length), [500, 500, 200])
  assert.deepEqual(chunkIntoBatches([], 500), [])
})
