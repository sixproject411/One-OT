import assert from "node:assert/strict"
import test from "node:test"

import { Timestamp } from "firebase/firestore"

import {
  buildConsumptionByDeviceData,
  buildDevicePowerChartData,
  buildHistoryChartData,
  buildPowerTrendData,
  sumCumulativeEnergyConsumption,
  type DeviceHistorySeries,
} from "@/features/power-monitoring/lib/chart-data"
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
    { deviceId: "online", status: "online", latest: { power: 1.5 }, config: { displayName: "Boiler", enabled: true } },
    { deviceId: "offline", status: "offline", latest: { power: 2 }, config: { displayName: "Offline", enabled: true } },
    { deviceId: "disabled", status: "online", latest: { power: 3 }, config: { displayName: "Disabled", enabled: false } },
    { deviceId: "missing", status: "online", latest: {}, config: null },
  ] as PowerDevice[]

  assert.deepEqual(buildDevicePowerChartData(devices), [{ deviceId: "online", name: "Boiler", powerKw: 1.5 }])
})

test("calculates consumption by device from cumulative energy deltas", () => {
  const series: DeviceHistorySeries[] = [
    {
      deviceId: "boiler",
      name: "Boiler",
      readings: [
        { id: "a", timestamp: Timestamp.fromMillis(1_000), activePowerKw: 1, energyKwhDelivered: 10, voltageAvg: 0, currentAvg: 0, powerFactor: 0, frequencyHz: 0 },
        { id: "b", timestamp: Timestamp.fromMillis(2_000), activePowerKw: 1, energyKwhDelivered: 12.5, voltageAvg: 0, currentAvg: 0, powerFactor: 0, frequencyHz: 0 },
      ],
    },
    {
      deviceId: "mixer",
      name: "Mixer",
      readings: [
        { id: "c", timestamp: Timestamp.fromMillis(1_000), activePowerKw: 1, energyKwhDelivered: 30, voltageAvg: 0, currentAvg: 0, powerFactor: 0, frequencyHz: 0 },
        { id: "d", timestamp: Timestamp.fromMillis(2_000), activePowerKw: 1, energyKwhDelivered: 29, voltageAvg: 0, currentAvg: 0, powerFactor: 0, frequencyHz: 0 },
      ],
    },
  ]

  assert.deepEqual(buildConsumptionByDeviceData(series), [{ deviceId: "boiler", name: "Boiler", energyKwh: 2.5 }])
})

test("sums positive cumulative deltas and starts a new segment after reset", () => {
  assert.equal(sumCumulativeEnergyConsumption([
    { id: "a", timestamp: Timestamp.fromMillis(1_000), activePowerKw: 1, energyKwhDelivered: 10, voltageAvg: 0, currentAvg: 0, powerFactor: 0, frequencyHz: 0 },
    { id: "b", timestamp: Timestamp.fromMillis(2_000), activePowerKw: 1, energyKwhDelivered: 12.5, voltageAvg: 0, currentAvg: 0, powerFactor: 0, frequencyHz: 0 },
    { id: "c", timestamp: Timestamp.fromMillis(3_000), activePowerKw: 1, energyKwhDelivered: 2, voltageAvg: 0, currentAvg: 0, powerFactor: 0, frequencyHz: 0 },
    { id: "d", timestamp: Timestamp.fromMillis(4_000), activePowerKw: 1, energyKwhDelivered: 3.25, voltageAvg: 0, currentAvg: 0, powerFactor: 0, frequencyHz: 0 },
  ]), 3.75)
})

test("never returns negative cumulative consumption", () => {
  assert.equal(sumCumulativeEnergyConsumption([
    { id: "a", timestamp: Timestamp.fromMillis(1_000), activePowerKw: 1, energyKwhDelivered: 10, voltageAvg: 0, currentAvg: 0, powerFactor: 0, frequencyHz: 0 },
    { id: "b", timestamp: Timestamp.fromMillis(2_000), activePowerKw: 1, energyKwhDelivered: 2, voltageAvg: 0, currentAvg: 0, powerFactor: 0, frequencyHz: 0 },
  ]), 0)
})

test("builds history chart points for selected metric in timestamp order", () => {
  const readings = [
    { id: "b", timestamp: Timestamp.fromMillis(2_000), activePowerKw: 2, energyKwhDelivered: 11, voltageAvg: 0, currentAvg: 0, powerFactor: 0, frequencyHz: 0 },
    { id: "a", timestamp: Timestamp.fromMillis(1_000), activePowerKw: 1, energyKwhDelivered: 10, voltageAvg: 0, currentAvg: 0, powerFactor: 0, frequencyHz: 0 },
  ]

  assert.deepEqual(buildHistoryChartData(readings, "activePowerKw"), [
    { timestamp: 1_000, value: 1 },
    { timestamp: 2_000, value: 2 },
  ])
  assert.deepEqual(buildHistoryChartData(readings, "energyKwhDelivered"), [
    { timestamp: 1_000, value: 10 },
    { timestamp: 2_000, value: 11 },
  ])
})
