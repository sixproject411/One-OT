import { describe, it } from "node:test"
import assert from "node:assert/strict"
import { parseScannedAparId } from "@/features/apar-management/lib/parse-scanned"

describe("parseScannedAparId", () => {
  it("parses canonical URL", () => {
    assert.equal(parseScannedAparId("https://host/apar/APAR-001"), "APAR-001")
  })
  it("parses plain id case-insensitive", () => {
    assert.equal(parseScannedAparId("apar-001"), "APAR-001")
  })
  it("returns null invalid", () => {
    assert.equal(parseScannedAparId("BAD"), null)
  })
})
