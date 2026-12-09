import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"

test("APAR public client refreshes asset after field forms close", async () => {
  const client = await readFile("features/apar-management/ui/apar-public-client.tsx", "utf8")

  assert.match(client, /setRefresh/)
  assert.match(client, /refresh/, "effect must depend on refresh counter")
})

test("APAR page delegates asset lookup to public client subtree with login-gated actions", async () => {
  const page = await readFile("app/apar/[serialNumber]/page.tsx", "utf8")
  const client = await readFile("features/apar-management/ui/apar-public-client.tsx", "utf8")

  assert.doesNotMatch(page, /getAparAsset/)
  assert.match(page, /<AparPublicClient projectId=\{projectId\} serialNumber=\{serialNumber\} \/>/)
  assert.match(client, /getAparAsset\(projectId, serialNumber\)/)
  assert.match(client, /Login untuk Inspeksi \/ Lapor/)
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
  assert.match(masterTab, /Cari no\. seri, ID lokasi, merek, jenis, atau lokasi\.\.\./)
  assert.match(detailSheet, /<AlertDialog/)
  assert.match(detailSheet, /AlertDialogAction[^>]*onClick=\{\(\) => void saveStatus\(\)\}/)
  assert.match(detailSheet, /Ya, simpan/)
  assert.match(detailSheet, /Batal/)
  assert.match(detailSheet, /overscroll-contain/)
  assert.match(detailSheet, /AlertDialogCancel className="min-h-11"/)
  assert.match(detailSheet, /AlertDialogAction className="min-h-11"/)
})

test("APAR lists paginate with load-more and overview fetches full sets", async () => {
  const [historyTab, findingsTab, overviewTab, assetsData, eventsData, findingsData] = await Promise.all(
    [
      "features/apar-management/ui/inspection-history-tab.tsx",
      "features/apar-management/ui/findings-tab.tsx",
      "features/apar-management/ui/overview-tab.tsx",
      "features/apar-management/data/assets-firestore.ts",
      "features/apar-management/data/events-firestore.ts",
      "features/apar-management/data/findings-firestore.ts",
    ].map((file) => readFile(file, "utf8"))
  )

  assert.match(historyTab, /fetchAllAparEvents\(projectId\)/)
  assert.match(historyTab, /Muat lagi/)
  assert.match(findingsTab, /Muat lagi/)
  assert.match(overviewTab, /fetchAllAparAssets\(projectId\)/)
  assert.match(assetsData, /fetchAllAparAssets/)
  assert.match(eventsData, /fetchAllAparEvents/)
  assert.match(findingsData, /fetchAllAparFindings/)
})

test("APAR master paginates with full fetch on filter", async () => {
  const masterTab = await readFile("features/apar-management/ui/master-apar-tab.tsx", "utf8")

  assert.match(masterTab, /fetchAllAparAssets\(projectId\)/)
  assert.match(masterTab, /Muat lagi/)
  assert.match(masterTab, /setLimitCount\(\(value\) => value \+ APAR_PAGE_STEP\)/)
})

test("APAR bulk print opens popup synchronously with loading placeholder", async () => {
  const [masterTab, qr] = await Promise.all([
    readFile("features/apar-management/ui/master-apar-tab.tsx", "utf8"),
    readFile("features/apar-management/data/qr.ts", "utf8"),
  ])

  assert.match(masterTab, /Menyiapkan label cetak/)
  assert.match(qr, /Menyiapkan label cetak/)
})

test("APAR forms keep current area selectable when inactive", async () => {
  const files = await Promise.all(
    [
      "features/apar-management/ui/inspection-form.tsx",
      "features/apar-management/ui/report-form.tsx",
      "features/apar-management/ui/relocation-form.tsx",
      "features/apar-management/ui/event-edit-dialog.tsx",
      "features/apar-management/ui/finding-edit-dialog.tsx",
    ].map((file) => readFile(file, "utf8"))
  )

  for (const content of files) assert.match(content, /includes\((event\.area|asset\.currentArea|finding\.area)\)/)
})

test("APAR forms reset only on dialog open transition", async () => {
  const files = await Promise.all(
    [
      "features/apar-management/ui/inspection-form.tsx",
      "features/apar-management/ui/report-form.tsx",
      "features/apar-management/ui/relocation-form.tsx",
      "features/apar-management/ui/asset-form-dialog.tsx",
      "features/apar-management/ui/event-edit-dialog.tsx",
      "features/apar-management/ui/finding-edit-dialog.tsx",
    ].map((file) => readFile(file, "utf8"))
  )

  for (const content of files) assert.match(content, /previousOpen\.current/)
})

test("APAR asset delete handler enforces admin gate", async () => {
  const detailSheet = await readFile("features/apar-management/ui/asset-detail-sheet.tsx", "utf8")

  assert.match(detailSheet, /async function handleDelete\(\) \{[^}]*if \(!isAdmin\)/)
  assert.match(detailSheet, /if \(asset\?\.serialNumber !== previousSerial\.current\)/)
})

test("APAR edit dialogs open with safe default values", async () => {
  const [eventDialog, findingDialog] = await Promise.all([
    readFile("features/apar-management/ui/event-edit-dialog.tsx", "utf8"),
    readFile("features/apar-management/ui/finding-edit-dialog.tsx", "utf8"),
  ])

  assert.match(eventDialog, /useForm<AparReportFormValues>\(\{[^}]*defaultValues: \{[^}]*categories: \[\]/)
  assert.match(findingDialog, /useForm<AparFindingUpdateValues>\(\{[^}]*defaultValues: \{[^}]*categories: \[\]/)
})

test("APAR dialogs lock outside and escape while saving", async () => {
  const [eventDialog, findingDialog, assetDialog] = await Promise.all([
    readFile("features/apar-management/ui/event-edit-dialog.tsx", "utf8"),
    readFile("features/apar-management/ui/finding-edit-dialog.tsx", "utf8"),
    readFile("features/apar-management/ui/asset-form-dialog.tsx", "utf8"),
  ])

  for (const content of [eventDialog, findingDialog, assetDialog]) {
    assert.match(content, /onInteractOutside=\{\(event\) => \{ if \(form\.formState\.isSubmitting\) event\.preventDefault\(\) \}\}/)
    assert.match(content, /onEscapeKeyDown=\{\(event\) => \{ if \(form\.formState\.isSubmitting\) event\.preventDefault\(\) \}\}/)
  }
})

test("APAR area creation trims client input", async () => {
  const areaTab = await readFile("features/apar-management/ui/area-config-tab.tsx", "utf8")

  assert.match(areaTab, /area: newArea\.trim\(\)/)
})

test("APAR asset writes reject duplicate serial numbers", async () => {
  const assets = await readFile("features/apar-management/data/assets-firestore.ts", "utf8")

  assert.match(assets, /APAR already exists/)
  assert.match(assets, /Nomor seri harus lebih besar dari nomor terakhir kategori/)
  assert.match(assets, /existingAsset\.exists\(\)/)
})

test("APAR date filters use shadcn pickers, not native inputs", async () => {
  const [assetForm, history, overview] = await Promise.all([
    readFile("features/apar-management/ui/asset-form-dialog.tsx", "utf8"),
    readFile("features/apar-management/ui/inspection-history-tab.tsx", "utf8"),
    readFile("features/apar-management/ui/overview-tab.tsx", "utf8"),
  ])

  assert.match(assetForm, /<AparDatePicker/)
  assert.match(history, /<AparDatePicker/)
  assert.match(overview, /<AparMonthPicker/)
  assert.doesNotMatch(assetForm, /type="date"/)
  assert.doesNotMatch(history, /type="date"/)
  assert.doesNotMatch(overview, /type="month"/)
})
test("APAR admin-only actions render disabled with lock tooltip for non-admin", async () => {
  const [helper, masterTab, detailSheet, dashboard, findingsTab, historyTab, overviewTab] = await Promise.all([
    readFile("features/apar-management/ui/admin-button.tsx", "utf8"),
    readFile("features/apar-management/ui/master-apar-tab.tsx", "utf8"),
    readFile("features/apar-management/ui/asset-detail-sheet.tsx", "utf8"),
    readFile("features/apar-management/ui/dashboard.tsx", "utf8"),
    readFile("features/apar-management/ui/findings-tab.tsx", "utf8"),
    readFile("features/apar-management/ui/inspection-history-tab.tsx", "utf8"),
    readFile("features/apar-management/ui/overview-tab.tsx", "utf8"),
  ])

  assert.match(helper, /AdminButton/)
  assert.match(helper, /Khusus admin/)
  assert.match(helper, /Tooltip/)
  assert.match(masterTab, /AdminButton/)
  assert.match(detailSheet, /AdminButton/)
  assert.match(dashboard, /AdminButton|isAdmin/)
  assert.match(findingsTab, /AdminButton/)
  assert.match(historyTab, /AdminButton/)
  assert.match(overviewTab, /AdminButton/)
})

test("APAR admin-only submits reject non-admin with toast", async () => {
  const [assetForm, relocationForm, closureDialog, eventDialog, areaTab] = await Promise.all([
    readFile("features/apar-management/ui/asset-form-dialog.tsx", "utf8"),
    readFile("features/apar-management/ui/relocation-form.tsx", "utf8"),
    readFile("features/apar-management/ui/finding-closure-dialog.tsx", "utf8"),
    readFile("features/apar-management/ui/event-edit-dialog.tsx", "utf8"),
    readFile("features/apar-management/ui/area-config-tab.tsx", "utf8"),
  ])

  for (const source of [assetForm, relocationForm, closureDialog, areaTab]) {
    assert.match(source, /isAdmin/)
    assert.match(source, /Khusus admin/)
  }
  assert.match(eventDialog, /isAdmin/)
  assert.match(eventDialog, /Hanya pemilik atau admin/)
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

test("APAR serial is identity and locationId is location code", async () => {
  const [page, client, masterTab, detailSheet, overviewTab, historyTab, findingsTab, qrLabel, qr, scannerDialog] =
    await Promise.all(
      [
        "app/apar/[serialNumber]/page.tsx",
        "features/apar-management/ui/apar-public-client.tsx",
        "features/apar-management/ui/master-apar-tab.tsx",
        "features/apar-management/ui/asset-detail-sheet.tsx",
        "features/apar-management/ui/overview-tab.tsx",
        "features/apar-management/ui/inspection-history-tab.tsx",
        "features/apar-management/ui/findings-tab.tsx",
        "features/apar-management/ui/qr-label-dialog.tsx",
        "features/apar-management/data/qr.ts",
        "features/apar-management/ui/apar-scanner-dialog.tsx",
      ].map((file) => readFile(file, "utf8"))
    )

  assert.match(page, /serialNumber/)
  assert.doesNotMatch(page, /aparId/)
  assert.match(client, /serialNumber/)
  assert.match(client, /locationId/)
  assert.doesNotMatch(client, /asset\.aparId/)
  assert.match(masterTab, /asset\.serialNumber/)
  assert.match(masterTab, /asset\.locationId/)
  assert.match(masterTab, /No\. Seri/)
  assert.match(masterTab, /ID Lokasi/)
  assert.doesNotMatch(masterTab, /asset\.aparId/)
  assert.match(detailSheet, /asset\.serialNumber/)
  assert.match(detailSheet, /asset\.locationId/)
  assert.doesNotMatch(detailSheet, /asset\.aparId/)
  assert.match(overviewTab, /asset\.serialNumber/)
  assert.match(overviewTab, /event\.serialNumber/)
  assert.doesNotMatch(overviewTab, /asset\.aparId/)
  assert.doesNotMatch(overviewTab, /event\.aparId/)
  assert.match(historyTab, /event\.serialNumber/)
  assert.doesNotMatch(historyTab, /event\.aparId/)
  assert.match(findingsTab, /finding\.serialNumber/)
  assert.match(findingsTab, /finding\.locationId/)
  assert.doesNotMatch(findingsTab, /finding\.aparId/)
  assert.match(qrLabel, /serialNumber/)
  assert.match(qrLabel, /locationId/)
  assert.doesNotMatch(qrLabel, /aparId: string/)
  assert.match(qr, /\/apar\/\$\{encodeURIComponent\(normalizeSerial\(serialNumber\)\)\}/)
  assert.match(qr, /serialNumber/)
  assert.doesNotMatch(qr, /normalizeAparId/)
  assert.match(scannerDialog, /parseScannedSerialNumber/)
})
