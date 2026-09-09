import { describe, it } from "node:test"
import assert from "node:assert/strict"
import { parseScannedAparId } from "@/features/apar-management/lib/parse-scanned"

describe("parseScannedAparId", () => {
  it("parses canonical URL", () => {
    assert.equal(parseScannedAparId("https://host/apar/01.01.01"), "01.01.01")
  })
  it("parses canonical URL with trailing slash", () => {
    assert.equal(parseScannedAparId("https://host/apar/01.01.01/"), "01.01.01")
  })
  it("rejects ID with trailing garbage in path", () => {
    assert.equal(parseScannedAparId("https://host/apar/01.01.01EVIL"), null)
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
