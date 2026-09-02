/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, afterEach } from "node:test"
import assert from "node:assert/strict"
import { getCameraPermissionState } from "@/features/apar-management/ui/apar-scanner"
describe("getCameraPermissionState", () => {
  const orig = (global as any).navigator
  const origDescriptor = Object.getOwnPropertyDescriptor(globalThis as any, "navigator")
  function setNavigator(value: any) {
    try {
      Object.defineProperty(globalThis as any, "navigator", {
        value,
        writable: true,
        configurable: true,
        enumerable: true,
      })
    } catch {
      ;(global as any).navigator = value
    }
  }
  afterEach(()=>{
    try {
      if (origDescriptor) Object.defineProperty(globalThis as any, "navigator", origDescriptor)
      else setNavigator(orig)
    } catch { setNavigator(orig) }
  })
  it("returns denied when query denied", async () => {
    setNavigator({ permissions: { query: async () => ({ state: "denied", onchange: null }) } })
    assert.equal(await getCameraPermissionState(), "denied")
  })
  it("returns prompt when query prompt", async () => {
    setNavigator({ permissions: { query: async () => ({ state: "prompt", onchange: null }) } })
    assert.equal(await getCameraPermissionState(), "prompt")
  })
  it("returns unsupported when no permissions", async () => {
    setNavigator({})
    assert.equal(await getCameraPermissionState(), "unsupported")
  })
})
