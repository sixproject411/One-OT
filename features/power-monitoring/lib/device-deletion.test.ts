import assert from "node:assert/strict"
import test from "node:test"

import { deletePowerDeviceInOrder } from "@/features/power-monitoring/lib/device-deletion"

test("deletes both history collections before config and RTDB data", async () => {
  const calls: string[] = []
  const result = await deletePowerDeviceInOrder("UPA-PWR-001", {
    deleteHistoryCollection: async (path) => {
      calls.push(path.at(-1) ?? "")
      return path.at(-1) === "history" ? 3 : 2
    },
    deleteConfig: async () => {
      calls.push("config")
    },
    deleteRealtimeData: async () => {
      calls.push("rtdb")
    },
  })

  assert.deepEqual(calls, ["history", "dailyHistory", "config", "rtdb"])
  assert.deepEqual(result, { deletedHistoryDocs: 3 })
})
