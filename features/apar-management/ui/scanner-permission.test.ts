/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, afterEach } from "node:test"
import assert from "node:assert/strict"
import { getCameraPermissionState, getScannerControlState } from "@/features/apar-management/ui/apar-scanner"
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

describe("getScannerControlState", () => {
  it("disables controls while camera startup is pending", () => {
    assert.deepEqual(getScannerControlState(true, false), {
      canStart: false,
      canStop: false,
      canUpload: false,
    })
  })

  it("enables only stop when camera is running", () => {
    assert.deepEqual(getScannerControlState(false, true), {
      canStart: false,
      canStop: true,
      canUpload: true,
    })
  })

  it("enables start and upload while camera is stopped", () => {
    assert.deepEqual(getScannerControlState(false, false), {
      canStart: true,
      canStop: false,
      canUpload: true,
    })
  })
})
