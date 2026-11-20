import assert from "node:assert/strict"
import test from "node:test"

import { STATUS_TRANSITIONS } from "./constants"

test("reported hanya boleh ke in_progress atau cancelled", () => {
  assert.deepEqual(STATUS_TRANSITIONS.reported, ["in_progress", "cancelled"])
})

test("closed tidak punya transisi", () => {
  assert.deepEqual(STATUS_TRANSITIONS.closed, [])
})

test("resolved bisa kembali ke in_progress", () => {
  assert.ok(STATUS_TRANSITIONS.resolved.includes("in_progress"))
})
