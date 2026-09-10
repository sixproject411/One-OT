import { describe, it } from "node:test"
import assert from "node:assert/strict"
import { parseScannedSerialNumber } from "@/features/apar-management/lib/parse-scanned"

describe("parseScannedSerialNumber", () => {
  it("parses canonical serial URL", () => {
    assert.equal(parseScannedSerialNumber("https://host/apar/WFPDN-CO-001"), "WFPDN-CO-001")
  })
  it("parses canonical serial URL with trailing slash", () => {
    assert.equal(parseScannedSerialNumber("https://host/apar/WFPDN-CO-001/"), "WFPDN-CO-001")
  })
  it("rejects serial with trailing garbage in path", () => {
    assert.equal(parseScannedSerialNumber("https://host/apar/WFPDN-CO-001EVIL"), null)
  })
  it("rejects canonical URL with extra path segment", () => {
    assert.equal(parseScannedSerialNumber("https://host/apar/WFPDN-CO-001/extra"), null)
  })
  it("parses plain serial trimmed", () => {
    assert.equal(parseScannedSerialNumber(" WFPDN-CO-001 "), "WFPDN-CO-001")
  })
  it("normalizes lowercase plain serial", () => {
    assert.equal(parseScannedSerialNumber("wfpdn-co-001"), "WFPDN-CO-001")
  })
  it("normalizes lowercase serial URL", () => {
    assert.equal(parseScannedSerialNumber("https://host/apar/wfpdn-pw-042"), "WFPDN-PW-042")
  })
  it("returns null invalid", () => {
    assert.equal(parseScannedSerialNumber("BAD"), null)
    assert.equal(parseScannedSerialNumber("01.01.01"), null)
    assert.equal(parseScannedSerialNumber("WFPDN-CO-000"), null)
    assert.equal(parseScannedSerialNumber(""), null)
  })
})
