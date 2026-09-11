import assert from "node:assert/strict"
import test from "node:test"

import { isExpectedPositionOptionsAccessError } from "./positions-access"

test("treats permission-denied as expected for protected position options", () => {
  assert.equal(
    isExpectedPositionOptionsAccessError({ code: "permission-denied" }),
    true
  )
})

test("keeps unexpected position option failures reportable", () => {
  assert.equal(
    isExpectedPositionOptionsAccessError({ code: "unavailable" }),
    false
  )
  assert.equal(isExpectedPositionOptionsAccessError(new Error("failed")), false)
})
