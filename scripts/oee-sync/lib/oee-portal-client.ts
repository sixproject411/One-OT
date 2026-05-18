import { Browser, Page, chromium } from "playwright"

declare global {
  interface Window {
    Sys?: {
      WebForms?: {
        PageRequestManager: {
          getInstance(): {
            get_isInAsyncPostBack(): boolean
          }
        }
      }
    }
  }
}

export interface OeePortalConfig {
  baseUrl: string
  nik: string
  password: string
}

export interface DowntimeEntry {
  line: number
  shift: number
  regu: number
  itemDescription: string
  mulaiTanggal: string
  mulaiJam: string
  selesaiTanggal: string
  selesaiJam: string
  kategori: {
    level0: string
    level1: string
    level2?: string
    level3?: string
  }
  masukOee: boolean
  keterangan: string
}

const SHIFT_VALUES: Record<number, string> = {
  1: "SHF0005",
  2: "SHF0006",
  3: "SHF0007",
}

/**
 * Wait for ASP.NET UpdatePanel async partial postback to complete.
 * ONLY for dropdown cascades that trigger UpdatePanel — NOT for full page postbacks.
 * Uses Sys.WebForms.PageRequestManager.get_isInAsyncPostBack().
 * Pre-checks if postback already finished to avoid waiting for completed requests.
 */
async function waitForUpdatePanel(page: Page, timeout = 20000) {
  const hasPageRequestManager = await page.evaluate(() =>
    typeof window.Sys !== "undefined" &&
    window.Sys?.WebForms &&
    typeof window.Sys.WebForms.PageRequestManager.getInstance === "function"
  )

  if (hasPageRequestManager) {
    // Pre-check: if postback is already done, skip waiting entirely
    const isAlreadyIdle = await page.evaluate(() => {
      const prm = window.Sys?.WebForms?.PageRequestManager.getInstance()
      return !prm || !prm.get_isInAsyncPostBack()
    })
    if (isAlreadyIdle) return

    await page.waitForFunction(
      () => {
        const prm = window.Sys?.WebForms?.PageRequestManager.getInstance()
        return prm && !prm.get_isInAsyncPostBack()
      },
      { timeout, polling: 100 }
    )
    return
  }

  await page.waitForLoadState("networkidle", { timeout })
}

export interface ExistingDowntimeEntry {
  line: number
  dateKey: string
  shift: number
  keterangan: string
  durasi: number
}

export interface PortalDowntimeEntry {
  line: number
  dateKey: string
  shift: number
  itemDescription: string
  downtimeCategory: string
  spanWaktu: string
  durasi: number
  keterangan: string
  termasukHitunganDt: boolean
  lastUpdateDate: string
  lastUpdateBy: string
}

export class OeePortalClient {
  private browser: Browser | null = null
  private page: Page | null = null

  constructor(private config: OeePortalConfig) {}

  async init() {
    this.browser = await chromium.launch({ headless: false })
    this.page = await this.browser.newPage()
  }

  async close() {
    await this.browser?.close()
    this.browser = null
    this.page = null
  }

  async login() {
    if (!this.page) throw new Error("Browser not initialized")

    await this.page.goto(`${this.config.baseUrl}/OEE/`, {
      waitUntil: "load",
      timeout: 60000,
    })

    await this.page.getByRole("textbox", { name: "Employee NIK" }).fill(this.config.nik)
    await this.page.getByRole("textbox", { name: "Password" }).fill(this.config.password)
    await this.page.getByRole("button", { name: "Sign In" }).click()
    await this.page.waitForLoadState("load", { timeout: 60000 })
  }

  async navigateToDowntimeEntry(date: string) {
    if (!this.page) throw new Error("Browser not initialized")

    await this.page.goto(
      `${this.config.baseUrl}/OEE/FORM/DowntimeEntryForm.aspx`,
      { waitUntil: "load", timeout: 60000 },
    )

    await this.page.locator("#InBody_JadwalDt").waitFor({ state: "visible", timeout: 30000 })

    await this.page.locator("#InBody_JadwalDt").fill(date)

    await this.page.locator("#InBody_btnCek").click({ noWaitAfter: true })
    await this.page.waitForLoadState("load", { timeout: 60000 })

    await this.page.locator("#InBody_DowntimeTrxGv tr").nth(1).waitFor({ state: "visible", timeout: 30000 })
  }

  async getLineCounts(): Promise<Map<number, number>> {
    if (!this.page) throw new Error("Browser not initialized")

    const rows = await this.page.locator("#InBody_DowntimeTrxGv tr").all()
    const counts = new Map<number, number>()

    for (let i = 1; i < rows.length; i++) {
      const cells = await rows[i].locator("td").allTextContents()
      const lineText = cells[0]?.trim()
      const countText = cells[1]?.trim()
      const lineMatch = lineText.match(/Line\s+(\d+)/i)
      if (lineMatch) {
        const line = parseInt(lineMatch[1], 10)
        const count = parseInt(countText, 10)
        if (!isNaN(line) && !isNaN(count)) {
          counts.set(line, count)
        }
      }
    }

    return counts
  }

  async getExistingEntries(line: number, dateKey: string): Promise<ExistingDowntimeEntry[]> {
    if (!this.page) throw new Error("Browser not initialized")

    const lineLabel = line === 9 ? "Line 9" : `Line ${line}`

    const rows = this.page.locator("#InBody_DowntimeTrxGv tr")
    const rowCount = await rows.count()

    for (let i = 0; i < rowCount; i++) {
      const row = rows.nth(i)
      const rowText = await row.innerText().catch(() => "")
      if (rowText.includes(lineLabel)) {
        const links = await row.locator("a").all()
        if (links.length < 2) return []

        await Promise.all([
          this.page.waitForURL('**/DowntimeEntryFormDetail.aspx', { waitUntil: 'commit', timeout: 60000 }),
          links[1].click(),
        ])

        await this.page.waitForLoadState('load', { timeout: 60000 })

        // Wait for detail table to be visible instead of hardcoded timeout
        await this.page.locator("#InBody_DowntimeTrxGv tr").nth(1).waitFor({ state: "visible", timeout: 30000 })

        const detailRows = await this.page.locator("#InBody_DowntimeTrxGv tr").all()
        const entries: ExistingDowntimeEntry[] = []

        for (let j = 1; j < detailRows.length; j++) {
          const cells = await detailRows[j].locator("td").allTextContents()
          const shiftText = cells[1]?.trim()
          const keterangan = cells[6]?.trim()
          const durasiText = cells[5]?.trim()

          const shiftMatch = shiftText.match(/Shift\s+(\d+)/i)
          const durasiMatch = durasiText?.match(/([\d.]+)\s*menit/)

          if (shiftMatch && durasiMatch) {
            entries.push({
              line,
              dateKey: dateKey,
              shift: parseInt(shiftMatch[1], 10),
              keterangan: keterangan || "",
              durasi: Math.round(parseFloat(durasiMatch[1])),
            })
          }
        }

        // Go back to list page
        await this.page.goto(
          `${this.config.baseUrl}/OEE/FORM/DowntimeEntryForm.aspx`,
          { waitUntil: "load", timeout: 60000 },
        )
        await this.page.locator("#InBody_DowntimeTrxGv tr").nth(1).waitFor({ state: "visible", timeout: 30000 })

        // Re-apply date filter — navigating back clears the date field
        await this.page.locator("#InBody_JadwalDt").fill(dateKey)
        await this.page.locator("#InBody_btnCek").click({ noWaitAfter: true })
        await this.page.waitForLoadState("load", { timeout: 60000 })
        await this.page.locator("#InBody_DowntimeTrxGv tr").nth(1).waitFor({ state: "visible", timeout: 30000 })

        return entries
      }
    }

    return []
  }

  async getAllEntriesForDate(dateKey: string): Promise<Map<number, PortalDowntimeEntry[]>> {
    if (!this.page) throw new Error("Browser not initialized")

    const result = new Map<number, PortalDowntimeEntry[]>()

    const lineCounts = await this.getLineCounts()
    const linesWithEntries = Array.from(lineCounts.entries())
      .filter(([, count]) => count > 0)
      .map(([line]) => line)

    for (const line of linesWithEntries) {
      const lineLabel = line === 9 ? "Line 9" : `Line ${line}`

      const rows = this.page.locator("#InBody_DowntimeTrxGv tr")
      const rowCount = await rows.count()

      let foundRow = false
      for (let i = 0; i < rowCount; i++) {
        const row = rows.nth(i)
        const rowText = await row.innerText().catch(() => "")
        if (rowText.includes(lineLabel)) {
          const links = await row.locator("a").all()
          if (links.length < 2) break

          await Promise.all([
            this.page.waitForURL('**/DowntimeEntryFormDetail.aspx', { waitUntil: 'commit', timeout: 60000 }),
            links[1].click(),
          ])

          await this.page.waitForLoadState('load', { timeout: 60000 })
          await this.page.locator("#InBody_DowntimeTrxGv tr").nth(1).waitFor({ state: "visible", timeout: 30000 })

          const detailRows = await this.page.locator("#InBody_DowntimeTrxGv tr").all()
          const entries: PortalDowntimeEntry[] = []

          for (let j = 1; j < detailRows.length; j++) {
            const cells = await detailRows[j].locator("td").allTextContents()
            const _mesinText = cells[0]?.trim() || ""
            const shiftText = cells[1]?.trim() || ""
            const itemText = cells[2]?.trim() || ""
            const downtimeText = cells[3]?.trim() || ""
            const spanText = cells[4]?.trim() || ""
            const durasiText = cells[5]?.trim() || ""
            const keteranganText = cells[6]?.trim() || ""
            const termasukText = cells[7]?.trim() || ""
            const updateDateText = cells[8]?.trim() || ""
            const updateByText = cells[9]?.trim() || ""

            const shiftMatch = shiftText.match(/Shift\s+(\d+)/i)
            const durasiMatch = durasiText?.match(/([\d.]+)\s*menit/)

            if (shiftMatch && durasiMatch) {
              entries.push({
                line,
                dateKey: dateKey,
                shift: parseInt(shiftMatch[1], 10),
                itemDescription: itemText,
                downtimeCategory: downtimeText,
                spanWaktu: spanText,
                durasi: Math.round(parseFloat(durasiMatch[1])),
                keterangan: keteranganText,
                termasukHitunganDt: termasukText.toLowerCase() === "ya",
                lastUpdateDate: updateDateText,
                lastUpdateBy: updateByText,
              })
            }
          }

          if (entries.length > 0) {
            result.set(line, entries)
          }

          // Go back to list page
          await this.page.goto(
            `${this.config.baseUrl}/OEE/FORM/DowntimeEntryForm.aspx`,
            { waitUntil: "load", timeout: 60000 },
          )
          await this.page.locator("#InBody_DowntimeTrxGv tr").nth(1).waitFor({ state: "visible", timeout: 30000 })

          // Re-apply date filter
          await this.page.locator("#InBody_JadwalDt").fill(dateKey)
          await this.page.locator("#InBody_btnCek").click({ noWaitAfter: true })
          await this.page.waitForLoadState("load", { timeout: 60000 })
          await this.page.locator("#InBody_DowntimeTrxGv tr").nth(1).waitFor({ state: "visible", timeout: 30000 })

          foundRow = true
          break
        }
      }

      if (!foundRow) break
    }

    return result
  }

  async openDowntimeFormForLine(line: number) {
    if (!this.page) throw new Error("Browser not initialized")

    const lineLabel = line === 9 ? "Line 9" : `Line ${line}`

    const rows = this.page.locator("#InBody_DowntimeTrxGv tr")
    const rowCount = await rows.count()

    for (let i = 0; i < rowCount; i++) {
      const row = rows.nth(i)
      const rowText = await row.innerText().catch(() => "")
      if (rowText.includes(lineLabel)) {
        const detailsLink = row.locator("a").first()
        await detailsLink.waitFor({ state: "visible", timeout: 10000 })

        // "+" link triggers: POST current page → 302 → GET DowntimeEntryFormSub.aspx
        // Use waitForURL with waitUntil:'commit' to catch the navigation,
        // then waitForLoadState('load') for full page resources.
        await Promise.all([
          this.page.waitForURL('**/DowntimeEntryFormSub.aspx', { waitUntil: 'commit', timeout: 60000 }),
          detailsLink.click(),
        ])

        await this.page.waitForLoadState('load', { timeout: 60000 })

        // Wait for form to be ready — definitive signal that page is fully interactive
        await this.page.locator("#InBody_ddlShift").waitFor({ state: "visible", timeout: 30000 })
        return
      }
    }

    throw new Error(`No Details link found for ${lineLabel}`)
  }

  async fillDowntimeForm(entry: DowntimeEntry): Promise<{ success: boolean; reason?: string }> {
    if (!this.page) throw new Error("Browser not initialized")

    const shiftValue = SHIFT_VALUES[entry.shift]

    if (shiftValue) {
      await this.page.selectOption("#InBody_ddlShift", { value: shiftValue })
    }

    await this.page.selectOption("#InBody_ddlRegu", { value: String(entry.regu) })

    const itemFound = await this.selectItemProduk(entry.itemDescription)
    if (!itemFound) {
      return { success: false, reason: `Item not found in portal dropdown — "${entry.itemDescription}"` }
    }

    await this.page.locator("#InBody_txtDateStart").fill(entry.mulaiTanggal)
    await this.page.locator("#InBody_txtTimeStart").fill(entry.mulaiJam)
    await this.page.locator("#InBody_txtDateEnd").fill(entry.selesaiTanggal)
    await this.page.locator("#InBody_txtTimeEnd").fill(entry.selesaiJam)

    if (entry.masukOee) {
      await this.page.check("#InBody_InclRadBtnList_0")
    } else {
      await this.page.check("#InBody_InclRadBtnList_1")
    }

    await this.page.locator("#InBody_txtKeterangan").fill(entry.keterangan)

    // Category chain — each triggers UpdatePanel partial postback
    // Log each step for diagnostics
    const steps: string[] = []

    const selectAndLog = async (selector: string, value: string, label: string) => {
      const start = Date.now()
      steps.push(`[START] ${label}: "${value}"`)
      await this.selectDropdown(selector, value)
      steps.push(`[DONE] ${label} in ${Date.now() - start}ms`)
    }

    await selectAndLog("#InBody_ddlKat0", entry.kategori.level0, "Level 0")

    if (entry.kategori.level1) {
      await selectAndLog("#InBody_ddlKat1", entry.kategori.level1, "Level 1")
    }

    const level2Value = entry.kategori.level2 ?? ""
    await selectAndLog("#InBody_ddlKat2", level2Value, "Level 2")

    const level3Value = entry.kategori.level3
    if (level3Value) {
      await selectAndLog("#InBody_ddlKat3", level3Value, "Level 3")
    } else {
      const start = Date.now()
      steps.push(`[START] Level 3: first non-default`)
      await this.selectFirstNonDefault("#InBody_ddlKat3")
      steps.push(`[DONE] Level 3 in ${Date.now() - start}ms`)
    }

    if (steps.length > 0) {
      console.log(`    [form] Category chain steps:`)
      steps.forEach((s) => console.log(`      ${s}`))
    }

    return { success: true }
  }

  async submitForm() {
    if (!this.page) throw new Error("Browser not initialized")

    console.log(`    [submit] Clicking Save button...`)
    await this.page.locator("#InBody_btnSimpan").click({ noWaitAfter: true })

    // Wait for confirmation dialog to appear (postback completes)
    console.log(`    [submit] Waiting for confirmation dialog...`)
    await this.page.locator("#InBody_btnRtrn").waitFor({ state: "visible", timeout: 30000 })
    console.log(`    [submit] Dialog appeared, clicking "Tidak"...`)

    // Click "Tidak" — use Playwright native click (bypasses Cloudflare Rocket Loader)
    // page.evaluate().click() does NOT work because Rocket Loader blocks programmatic clicks
    console.log(`    [submit] Dialog appeared, clicking "Tidak"...`)
    await this.page.locator("#InBody_btnRtrn").click({ noWaitAfter: true })

    // Wait for navigation back to list page (full page postback + redirect)
    // Use URL polling — ASP.NET redirect chains fire commit on initial postback, not final redirect
    console.log(`    [submit] Waiting for navigation back to list page...`)
    const beforeUrl = this.page.url()
    console.log(`    [submit] Current URL before wait: ${beforeUrl}`)

    try {
      await this.page.waitForFunction(
        () => window.location.href.includes("DowntimeEntryForm.aspx") &&
              !window.location.href.includes("DowntimeEntryFormSub.aspx"),
        { timeout: 90000, polling: 500 }
      )
    } catch (_error) {
      const currentUrl = this.page.url()
      console.log(`    [submit] Navigation wait failed. Current URL: ${currentUrl}`)
      throw new Error(`Navigation timeout — stuck at ${currentUrl}`)
    }

    await this.page.waitForLoadState("load", { timeout: 30000 })

    // Verify we're on the list page (success)
    const currentUrl = this.page.url()
    console.log(`    [submit] Navigation complete. URL: ${currentUrl}`)
    if (currentUrl.includes("DowntimeEntryForm.aspx") && !currentUrl.includes("DowntimeEntryFormSub.aspx")) {
      return { success: true, message: "Submitted successfully" }
    }

    // Check for validation errors
    const errors = await this.page.evaluate(() => {
      const spans = document.querySelectorAll("span[style*='display'], .alert-text, .text-danger")
      const visible: string[] = []
      spans.forEach((s) => {
        const style = window.getComputedStyle(s)
        if (style.display !== "none" && s.textContent?.trim()) {
          visible.push(s.textContent.trim())
        }
      })
      return visible
    })

    if (errors.length > 0) {
      return { success: false, message: `Validation errors: ${errors.join(", ")}` }
    }

    return { success: false, message: "Submit failed — form not submitted" }
  }

  async goBack() {
    if (!this.page) throw new Error("Browser not initialized")

    // "Kembali" triggers full page postback back to list page
    console.log(`    [goBack] Clicking Kembali button...`)
    await this.page.locator("#InBody_btnBack").click({ noWaitAfter: true })

    try {
      await this.page.waitForFunction(
        () => window.location.href.includes("DowntimeEntryForm.aspx") &&
              !window.location.href.includes("DowntimeEntryFormSub.aspx"),
        { timeout: 90000, polling: 500 }
      )
      await this.page.waitForLoadState("load", { timeout: 30000 })
    } catch (_error) {
      // Recovery: if navigation wait fails, force navigate to list page
      console.log(`    [goBack] Navigation wait failed, forcing navigation to list page...`)
      await this.page.goto(
        `${this.config.baseUrl}/OEE/FORM/DowntimeEntryForm.aspx`,
        { waitUntil: "load", timeout: 60000 }
      )
    }

    // Wait for table to be visible again
    await this.page.locator("#InBody_DowntimeTrxGv tr").nth(1).waitFor({ state: "visible", timeout: 30000 })
  }

  private async selectItemProduk(description: string): Promise<boolean> {
    if (!this.page) throw new Error("Browser not initialized")

    const ddlItem = this.page.locator("#InBody_ddlItem")
    const options = await ddlItem.locator("option").allTextContents()

    const matchingOption = options.find((o) => {
      const descParts = description.split(" ")
      const keyParts = descParts.slice(0, 4)
      return keyParts.every((part) => o.includes(part))
    })

    if (matchingOption) {
      await this.page.selectOption("#InBody_ddlItem", { label: matchingOption })
      return true
    }

    return false
  }

  private async selectFirstNonDefault(selector: string) {
    if (!this.page) throw new Error("Browser not initialized")

    const options = await this.page.locator(`${selector} option`).all()
    for (const opt of options) {
      const val = await opt.getAttribute("value")
      if (val && val !== "-1") {
        await this.page.selectOption(selector, val)
        await waitForUpdatePanel(this.page, 15000)
        return
      }
    }
  }

  private async selectDropdown(selector: string, value: string) {
    if (!this.page) throw new Error("Browser not initialized")

    const options = await this.page.locator(`${selector} option`).all()
    for (const opt of options) {
      const optValue = (await opt.getAttribute("value")) ?? ""
      const optLabel = (await opt.textContent()) ?? ""
      if (optValue === value || optLabel === value) {
        await this.page.selectOption(selector, optValue)
        await waitForUpdatePanel(this.page, 15000)
        return
      }
    }

    await this.page.selectOption(selector, value)
    await waitForUpdatePanel(this.page, 15000)
  }
}
