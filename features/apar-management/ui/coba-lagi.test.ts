import { describe, it } from "node:test"
import assert from "node:assert/strict"

import { retryCameraStart } from "./apar-scanner"

describe("Coba lagi reprompt", () => {
  it("starts mounted scanner without checking permission state again", async () => {
    let startCalls = 0
    const startCamera = async () => {
      startCalls++
    }

    const started = await retryCameraStart(startCamera)

    assert.equal(started, true)
    assert.equal(startCalls, 1)
  })

  it("reports when scanner has not mounted yet", async () => {
    assert.equal(await retryCameraStart(null), false)
  })
})
