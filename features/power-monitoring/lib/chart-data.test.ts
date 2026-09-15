import assert from "node:assert/strict"
import test from "node:test"

import { Timestamp } from "firebase/firestore"

import { buildDevicePowerChartData, buildPowerTrendData } from "@/features/power-monitoring/lib/chart-data"
import type { PowerDevice } from "@/features/power-monitoring/model/types"

test("aggregates history power by timestamp in kW", () => {
  const first = Timestamp.fromMillis(1_000)
  const second = Timestamp.fromMillis(16_000)

  assert.deepEqual(buildPowerTrendData([
    { id: "a", timestamp: first, activePowerKw: 1.25, energyKwhDelivered: 0, voltageAvg: 0, currentAvg: 0, powerFactor: 0, frequencyHz: 0 },
    { id: "b", timestamp: first, activePowerKw: 0.75, energyKwhDelivered: 0, voltageAvg: 0, currentAvg: 0, powerFactor: 0, frequencyHz: 0 },
    { id: "c", timestamp: second, activePowerKw: 2, energyKwhDelivered: 0, voltageAvg: 0, currentAvg: 0, powerFactor: 0, frequencyHz: 0 },
  ]), [
    { timestamp: 1_000, powerKw: 2 },
    { timestamp: 16_000, powerKw: 2 },
  ])
})

test("includes only online enabled devices with numeric power", () => {
  const devices = [
    { deviceId: "online", status: "online", latest: { power: 1_500 }, config: { displayName: "Boiler", enabled: true } },
    { deviceId: "offline", status: "offline", latest: { power: 2_000 }, config: { displayName: "Offline", enabled: true } },
    { deviceId: "disabled", status: "online", latest: { power: 3_000 }, config: { displayName: "Disabled", enabled: false } },
    { deviceId: "missing", status: "online", latest: {}, config: null },
  ] as PowerDevice[]

  assert.deepEqual(buildDevicePowerChartData(devices), [{ deviceId: "online", name: "Boiler", powerKw: 1.5 }])
})
