import assert from "node:assert/strict"
import test from "node:test"

import { isWorkflowRecordType } from "./report-type"

test("LKM, PM, dan LKT mengikuti alur status", () => {
  assert.equal(isWorkflowRecordType("lkm"), true)
  assert.equal(isWorkflowRecordType("pm"), true)
  assert.equal(isWorkflowRecordType("lkt"), true)
})

test("meteran tidak mengikuti alur status, laporan lama tetap mengikuti", () => {
  assert.equal(isWorkflowRecordType("gas-meter"), false)
  assert.equal(isWorkflowRecordType("electricity-meter"), false)
  assert.equal(isWorkflowRecordType("water-meter"), false)
  assert.equal(isWorkflowRecordType(undefined), true)
})
