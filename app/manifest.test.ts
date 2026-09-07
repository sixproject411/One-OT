import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import test from "node:test"

import manifest from "./manifest"

test("manifest describes branded standard and maskable icons", () => {
  const result = manifest()

  assert.equal(result.name, "OT-UPA Insight - PT Ultra Prima Abadi")
  assert.equal(result.short_name, "OT-UPA")
  assert.equal(result.lang, "id-ID")
  assert.equal(result.theme_color, "#17335A")
  assert.deepEqual(result.icons, [
    { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    {
      src: "/icons/icon-maskable-512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "maskable",
    },
  ])
})

test("manifest icon assets exist", () => {
  for (const path of [
    "public/icons/icon-192.png",
    "public/icons/icon-512.png",
    "public/icons/icon-maskable-512.png",
    "public/icons/apple-touch-icon-180.png",
    "app/icon.svg",
  ]) {
    assert.ok(existsSync(path), `Missing ${path}`)
  }
})
