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

test("APAR management protects touch targets, table width, and status writes", async () => {
  const [dashboard, masterTab, detailSheet] = await Promise.all([
    readFile("features/apar-management/ui/dashboard.tsx", "utf8"),
    readFile("features/apar-management/ui/master-apar-tab.tsx", "utf8"),
    readFile("features/apar-management/ui/asset-detail-sheet.tsx", "utf8"),
  ])

  assert.match(dashboard, /TabsTrigger[^>]*min-h-11/)
  assert.match(masterTab, /hidden[^>]*overflow-x-auto[^>]*md:block/)
  assert.match(masterTab, /activeAssetIds/)
  assert.match(masterTab, /Checkbox className="[^"]*extend-touch-target"/)
  assert.match(masterTab, /name="apar-search" autoComplete="off"/)
  assert.match(masterTab, /Cari ID, merek, jenis, atau lokasi\.\.\./)
  assert.match(detailSheet, /<AlertDialog/)
  assert.match(detailSheet, /AlertDialogAction[^>]*onClick=\{\(\) => void saveStatus\(\)\}/)
  assert.match(detailSheet, /Ya, simpan/)
  assert.match(detailSheet, /Batal/)
  assert.match(detailSheet, /overscroll-contain/)
  assert.match(detailSheet, /AlertDialogCancel className="min-h-11"/)
  assert.match(detailSheet, /AlertDialogAction className="min-h-11"/)
})

test("APAR edit dialogs open with safe default values", async () => {
  const [eventDialog, findingDialog] = await Promise.all([
    readFile("features/apar-management/ui/event-edit-dialog.tsx", "utf8"),
    readFile("features/apar-management/ui/finding-edit-dialog.tsx", "utf8"),
  ])

  assert.match(eventDialog, /useForm<AparReportFormValues>\(\{[^}]*defaultValues: \{[^}]*categories: \[\]/)
  assert.match(findingDialog, /useForm<AparFindingUpdateValues>\(\{[^}]*defaultValues: \{[^}]*categories: \[\]/)
})

test("APAR dashboard exposes area config tab", async () => {
  const dashboard = await readFile("features/apar-management/ui/dashboard.tsx", "utf8")
  const areaTab = await readFile("features/apar-management/ui/area-config-tab.tsx", "utf8")
  assert.match(dashboard, /value="config"/)
  assert.match(dashboard, /Konfigurasi/)
  assert.match(areaTab, /subscribeAparAreaConfigs/)
  assert.doesNotMatch(dashboard, /ensureDefaultAparAreaConfigs/)
  assert.doesNotMatch(areaTab, /ensureDefaultAparAreaConfigs/)
  assert.match(areaTab, /createAparAreaConfig/)
  assert.match(areaTab, /updateAparAreaConfig/)
  assert.match(areaTab, /Interval hari/)
  assert.match(areaTab, /Switch/)
  assert.match(areaTab, /min-h-11/)
})
