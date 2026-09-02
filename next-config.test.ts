import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

test("allows same-origin camera access while blocking other sensitive APIs", () => {
  const config = readFileSync(new URL("./next.config.ts", import.meta.url), "utf8")

  assert.match(config, /camera=\(self\)/)
  assert.doesNotMatch(config, /camera=\(\)/)
  assert.match(config, /geolocation=\(\), microphone=\(\), payment=\(\), usb=\(\)/)
})
