import { describe, it } from "node:test"
import assert from "node:assert/strict"
import { parseScannedAparId } from "@/features/apar-management/lib/parse-scanned"

describe("parseScannedAparId", () => {
  it("parses canonical URL", () => {
    assert.equal(parseScannedAparId("https://host/apar/01.01.01"), "01.01.01")
  })
  it("parses plain id trimmed", () => {
    assert.equal(parseScannedAparId(" 01.01.01 "), "01.01.01")
  })
  it("parses 4-digit segments", () => {
    assert.equal(parseScannedAparId("0001.001.01"), "0001.001.01")
  })
  it("returns null invalid", () => {
    assert.equal(parseScannedAparId("BAD"), null)
    assert.equal(parseScannedAparId("01.01"), null)
  })
})
