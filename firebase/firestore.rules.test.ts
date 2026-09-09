import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"

test("firestore rules lock APAR paths by role", async () => {
  const rules = await readFile("firebase/firestore.rules", "utf8")

  assert.doesNotMatch(rules, /match \/\{document=\*\*\} \{\s*allow read, write: if true;/)
  assert.match(rules, /projectId != 'apar-management'/)
  assert.match(rules, /function isAdmin\(\)/)
  assert.match(rules, /match \/projects\/apar-management\/assets\//)
  assert.match(rules, /match \/projects\/apar-management\/areaConfigs\//)
  assert.match(rules, /match \/projects\/apar-management\/events\//)
  assert.match(rules, /match \/projects\/apar-management\/findings\//)
  assert.match(rules, /actor\.uid == request\.auth\.uid/)
})

test("APAR scripts sign in before writing", async () => {
  const [seed, migrate] = await Promise.all([
    readFile("scripts/seed-apar-august.ts", "utf8"),
    readFile("scripts/migrate-apar-serials.ts", "utf8"),
  ])

  assert.match(seed, /signInWithEmailAndPassword/)
  assert.match(migrate, /signInWithEmailAndPassword/)
})
