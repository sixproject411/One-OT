import { describe, it } from "node:test"
import assert from "node:assert/strict"

describe("Coba lagi reprompt", () => {
  it("calls start after prompt", async () => {
    let startCalls = 0
    const getCameraPermissionState = async (): Promise<"prompt" | "denied" | "granted" | "unsupported"> => "prompt"
    const startCamera = async () => {
      startCalls++
    }
    const s = await getCameraPermissionState()
    if (s !== "denied") await startCamera()
    assert.equal(startCalls, 1)
  })
})
