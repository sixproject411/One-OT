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
  assert.match(rules, /affectedKeys\(\)\s*\.hasOnly\(\[/)
  assert.match(rules, /openedBy == request\.auth\.uid/)
})

test("rules block privilege escalation and forgery", async () => {
  const rules = await readFile("firebase/firestore.rules", "utf8")

  assert.match(rules, /role == 'user'/)
  assert.match(rules, /'inspection', 'report'/)
  assert.match(rules, /unchangedKeys/)
})

test("edit buttons visible to owner or admin", async () => {
  const [findingsTab, historyTab] = await Promise.all([
    readFile("features/apar-management/ui/findings-tab.tsx", "utf8"),
    readFile("features/apar-management/ui/inspection-history-tab.tsx", "utf8"),
  ])

  assert.match(findingsTab, /openedBy !== actor\?\.uid/)
  assert.match(historyTab, /actor\?\.uid !== event\.actor\.uid/)
})

test("non-APAR paths keep legacy open behavior", async () => {
  const rules = await readFile("firebase/firestore.rules", "utf8")

  assert.match(rules, /match \/projects\/\{projectId\} \{[^}]*allow read, write: if true;/)
  assert.match(rules, /match \/\{path=\*\*}\/activity\/\{activityId\} \{[^}]*allow read, write: if true;/)
  assert.match(rules, /match \/ai-provider-models\/\{provider\}\/models\/\{modelId\} \{[^}]*allow read, write: if true;/)
})

test("position options require authentication for reads and admin for writes", async () => {
  const rules = await readFile("firebase/firestore.rules", "utf8")
  const optionsBlock = rules.slice(
    rules.indexOf("match /position-options/{optionId}"),
    rules.indexOf("match /{path=**}/activity")
  )

  assert.match(optionsBlock, /allow read: if isSignedIn\(\);/)
  assert.match(optionsBlock, /allow write: if isAdmin\(\);/)
})

test("event update does not compare missing status field", async () => {
  const rules = await readFile("firebase/firestore.rules", "utf8")
  const eventsBlock = rules.slice(rules.indexOf("events/{eventId}"), rules.indexOf("findings/{findingId}"))
  assert.doesNotMatch(eventsBlock, /\.status/)
})

test("APAR scripts sign in before writing", async () => {
  const [seed, migrate] = await Promise.all([
    readFile("scripts/seed-apar-august.ts", "utf8"),
    readFile("scripts/migrate-apar-serials.ts", "utf8"),
  ])

  assert.match(seed, /signInWithEmailAndPassword/)
  assert.match(migrate, /signInWithEmailAndPassword/)
})

test("APAR asset document ID binds to serial and update freezes it", async () => {
  const rules = await readFile("firebase/firestore.rules", "utf8")
  const assetsBlock = rules.slice(rules.indexOf("assets/{assetId}"), rules.indexOf("areaConfigs/{area}"))

  assert.match(assetsBlock, /request\.resource\.data\.serialNumber == assetId/)
  assert.match(assetsBlock, /request\.resource\.data\.serialNumber == resource\.data\.serialNumber/)
  assert.doesNotMatch(assetsBlock, /aparId/)
})

test("APAR serialMaximums counters are admin-written", async () => {
  const rules = await readFile("firebase/firestore.rules", "utf8")
  const countersBlock = rules.slice(rules.indexOf("match /projects/apar-management/serialMaximums"), rules.indexOf("areaConfigs/{area}"))

  assert.match(countersBlock, /match \/projects\/apar-management\/serialMaximums\/\{category\}/)
  assert.match(countersBlock, /allow read: if isSignedIn\(\);/)
  assert.match(countersBlock, /allow create, update: if isAdmin\(\)/)
  assert.match(countersBlock, /maximum is int/)
})

test("APAR event updates freeze serialNumber and permit location snapshots", async () => {
  const rules = await readFile("firebase/firestore.rules", "utf8")
  const eventsBlock = rules.slice(rules.indexOf("events/{eventId}"), rules.indexOf("findings/{findingId}"))

  assert.match(eventsBlock, /unchangedKeys\(\)\.hasAll\(\['serialNumber', 'type', 'actor', 'createdAt'\]\)/)
  assert.match(eventsBlock, /hasOnly\(\['area', 'location', 'locationId',/)
  assert.doesNotMatch(eventsBlock, /aparId/)
})

test("APAR finding updates freeze serialNumber", async () => {
  const rules = await readFile("firebase/firestore.rules", "utf8")
  const findingsBlock = rules.slice(rules.indexOf("findings/{findingId}"))

  assert.match(findingsBlock, /request\.resource\.data\.serialNumber == resource\.data\.serialNumber/)
  assert.doesNotMatch(findingsBlock, /aparId/)
})
