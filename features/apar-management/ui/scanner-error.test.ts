import { describe, it } from "node:test"
import assert from "node:assert/strict"
import { getScannerErrorMessage } from "@/features/apar-management/ui/apar-scanner"
describe("getScannerErrorMessage", () => {
  it("maps NotAllowedError", () => {
    const m = getScannerErrorMessage(Object.assign(new Error("x"), { name: "NotAllowedError" }))
    assert.match(m, /Izin kamera ditolak/)
    assert.match(m, /diblokir/)
    assert.match(m, /NotAllowedError/)
  })
  it("maps SecurityError", () => {
    const m = getScannerErrorMessage(Object.assign(new Error("Only secure origins"), { name: "SecurityError" }))
    assert.match(m, /HTTPS/)
  })
  it("maps Overconstrained with constraint", () => {
    const e = Object.assign(new Error("facingMode"), { name: "OverconstrainedError", constraint: "facingMode" })
    const m = getScannerErrorMessage(e)
    assert.match(m, /Kamera belakang tidak cocok/)
    assert.match(m, /facingMode/)
  })
  it("maps string error", () => {
    const m = getScannerErrorMessage("NotFoundError: DevicesNotFoundError")
    assert.match(m, /Tidak ada kamera/)
  })
  it("maps insecure string", () => {
    const m = getScannerErrorMessage("TypeError: mediaDevices is undefined")
    assert.match(m, /tidak mendukung|HTTPS/)
  })
})
