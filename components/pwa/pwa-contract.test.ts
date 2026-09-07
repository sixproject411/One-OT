import assert from "node:assert/strict"
import test from "node:test"

import { isNextInternalRequest, PWA_PRECACHE_PATHS } from "./pwa-contract"

test("identifies Next RSC and Flight requests", () => {
  assert.equal(
    isNextInternalRequest({ headers: new Headers({ RSC: "1" }), url: "https://upapdn.homes/projects" }),
    true,
  )
  assert.equal(
    isNextInternalRequest({
      headers: new Headers({ Accept: "text/x-component" }),
      url: "https://upapdn.homes/projects",
    }),
    true,
  )
  assert.equal(
    isNextInternalRequest({ headers: new Headers(), url: "https://upapdn.homes/_next/data/build-id/page" }),
    true,
  )
})

test("precache list contains identity assets but no application route", () => {
  const precachePaths: readonly string[] = PWA_PRECACHE_PATHS

  assert.equal(precachePaths.includes("/offline"), true)
  assert.equal(precachePaths.includes("/icons/icon-maskable-512.png"), true)
  assert.equal(precachePaths.includes("/projects"), false)
})
