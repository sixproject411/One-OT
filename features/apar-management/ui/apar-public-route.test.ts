import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"

test("APAR page delegates asset lookup to protected client subtree", async () => {
  const page = await readFile("app/apar/[aparId]/page.tsx", "utf8")
  const client = await readFile("features/apar-management/ui/apar-public-client.tsx", "utf8")

  assert.doesNotMatch(page, /getAparAsset/)
  assert.match(page, /<ProtectedRoute><AparPublicClient projectId=\{projectId\} aparId=\{aparId\} \/><\/ProtectedRoute>/)
  assert.match(client, /getAparAsset\(projectId, aparId\)/)
})
