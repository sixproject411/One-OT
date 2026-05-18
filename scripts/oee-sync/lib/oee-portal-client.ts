import { Browser, Page, chromium } from "playwright"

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
 * Wait for ASP.NET UpdatePanel async postback to complete.
 * Uses Sys.WebForms.PageRequestManager.get_isInAsyncPostBack() which returns
 * true while postback is in progress, false when complete.
 * Falls back to network idle detection if PageRequestManager is not available.
 */
async function waitForUpdatePanel(page: Page, timeout = 30000) {
  // Primary: wait for ASP.NET postback to finish
  const hasPageRequestManager = await page.evaluate(() =>
    typeof (window as any).Sys !== "undefined" &&
    (window as any).Sys.WebForms &&
    typeof (window as any).Sys.WebForms.PageRequestManager.getInstance === "function"
  )

  if (hasPageRequestManager) {
    // Wait until isInAsyncPostBack becomes false
    await page.waitForFunction(
      () => {
        const prm = (window as any).Sys.WebForms.PageRequestManager.getInstance()
        return prm && !prm.get_isInAsyncPostBack()
      },
      { timeout, polling: 100 }
    )
    return
  }

  // Fallback: wait for network to be idle (no requests for 500ms)
  await page.waitForLoadState("networkidle", { timeout })
}

/**
 * Wait for any visible loading indicator (spinner, overlay, progress) to disappear.
 * Checks common ASP.NET UpdateProgress and generic loading patterns.
 */
async function waitForLoadingGone(page: Page, timeout = 15000) {
  const selectors = [
    ".update-progress",
    ".loading",
    ".spinner",
    ".loader",
    "[class*='loading']",
    "[class*='spinner']",
    "[class*='overlay']",
  ]

  for (const selector of selectors) {
    const locator = page.locator(selector)
    const isVisible = await locator.isVisible().catch(() => false)
    if (isVisible) {
      await locator.waitFor({ state: "hidden", timeout }).catch(() => {})
    }
  }
}

/**
 * Combined wait: ensures both UpdatePanel postback is done AND no loading indicators remain.
 */
async function waitForPageReady(page: Page, timeout = 30000) {
  await Promise.all([
    waitForUpdatePanel(page, timeout),
    waitForLoadingGone(page, timeout),
  ])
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

    // Wait for the date input to be ready
    await this.page.locator("#InBody_JadwalDt").waitFor({ state: "visible", timeout: 30000 })

    // Fill date (type="date" requires YYYY-MM-DD)
    await this.page.locator("#InBody_JadwalDt").fill(date)

    // Wait for UpdatePanel postback + loading to finish after clicking "Cek Mesin"
    await Promise.all([
      this.page.waitForResponse(
        (res) =>
          res.url().includes("DowntimeEntryForm.aspx") &&
          res.request().method() === "POST" &&
          res.status() === 200,
        { timeout: 60000 }
      ),
      this.page.locator("#InBody_btnCek").click(),
    ])

    await waitForPageReady(this.page, 30000)

    // Wait for the table to have at least 2 rows (header + at least 1 data row)
    await this.page.locator("#InBody_DowntimeTrxGv tr").nth(1).waitFor({ state: "visible", timeout: 30000 })
  }

  async openDowntimeFormForLine(line: number) {
    if (!this.page) throw new Error("Browser not initialized")

    const lineLabel = line === 9 ? "Line 9" : `Line ${line}`

    // Find the row containing the line label
    const rows = this.page.locator("#InBody_DowntimeTrxGv tr")
    const rowCount = await rows.count()

    for (let i = 0; i < rowCount; i++) {
      const row = rows.nth(i)
      const rowText = await row.innerText().catch(() => "")
      if (rowText.includes(lineLabel)) {
        // Click the first link in the Action cell (the "+" Details link)
        const detailsLink = row.locator("a").first()
        await detailsLink.waitFor({ state: "visible", timeout: 10000 })

        // Wait for navigation to form page
        await Promise.all([
          this.page.waitForResponse(
            (res) =>
              res.url().includes("DowntimeEntryFormSub.aspx") &&
              res.request().method() === "POST" &&
              res.status() === 200,
            { timeout: 60000 }
          ),
          detailsLink.click(),
        ])

        await waitForPageReady(this.page, 30000)

        // Wait for form to be ready
        await this.page.locator("#InBody_ddlShift").waitFor({ state: "visible", timeout: 30000 })
        return
      }
    }

    throw new Error(`No Details link found for ${lineLabel}`)
  }

  async fillDowntimeForm(entry: DowntimeEntry) {
    if (!this.page) throw new Error("Browser not initialized")

    const shiftValue = SHIFT_VALUES[entry.shift]

    // Step 1: Fill non-category fields first
    if (shiftValue) {
      await this.page.selectOption("#InBody_ddlShift", { value: shiftValue })
    }

    await this.page.selectOption("#InBody_ddlRegu", { value: String(entry.regu) })

    await this.selectItemProduk(entry.itemDescription)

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

    // Step 2: Category chain — each triggers UpdatePanel postback
    await this.selectDropdown("#InBody_ddlKat0", entry.kategori.level0)

    if (entry.kategori.level1) {
      await this.selectDropdown("#InBody_ddlKat1", entry.kategori.level1)
    }

    // Level 2 selection triggers postback that populates Level 3 options
    const level2Value = entry.kategori.level2 ?? ""
    await this.selectDropdown("#InBody_ddlKat2", level2Value)

    // Level 3 — select first available non -1 option
    const level3Value = entry.kategori.level3
    if (level3Value) {
      await this.selectDropdown("#InBody_ddlKat3", level3Value)
    } else {
      await this.selectFirstNonDefault("#InBody_ddlKat3")
    }
  }

  async submitForm() {
    if (!this.page) throw new Error("Browser not initialized")

    // Click Simpan Data
    await this.page.locator("#InBody_btnSimpan").click()

    // Wait for confirmation dialog to appear (button "Tidak" becomes visible)
    await this.page.locator("#InBody_btnRtrn").waitFor({ state: "visible", timeout: 10000 })

    // Click "Tidak" to confirm submission via evaluate (Cloudflare Rocket Loader blocks programmatic clicks)
    await this.page.evaluate(() => {
      const btn = document.getElementById("InBody_btnRtrn")
      if (btn) (btn as HTMLElement).click()
    })

    // Wait for UpdatePanel postback + navigation to list page
    await Promise.all([
      this.page.waitForResponse(
        (res) =>
          res.url().includes("DowntimeEntryForm.aspx") &&
          !res.url().includes("DowntimeEntryFormSub.aspx") &&
          res.request().method() === "POST" &&
          res.status() === 200,
        { timeout: 60000 }
      ),
      waitForPageReady(this.page, 30000),
    ])

    // Check if we were redirected to list page (success)
    const currentUrl = this.page.url()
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

    await Promise.all([
      this.page.waitForResponse(
        (res) =>
          res.url().includes("DowntimeEntryForm.aspx") &&
          res.request().method() === "POST" &&
          res.status() === 200,
        { timeout: 60000 }
      ),
      this.page.locator("#InBody_btnBack").click(),
    ])

    await waitForPageReady(this.page, 30000)

    // Wait for table to be visible again
    await this.page.locator("#InBody_DowntimeTrxGv tr").nth(1).waitFor({ state: "visible", timeout: 30000 })
  }

  private async selectItemProduk(description: string) {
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
    } else {
      console.warn(`  ⚠ Product not found in options: ${description}`)
      console.log(`    Available options (first 5): ${JSON.stringify(options.slice(0, 5))}`)
    }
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
        // Wait for UpdatePanel postback to complete (no hardcoded timeout)
        await waitForUpdatePanel(this.page, 15000)
        return
      }
    }

    // Fallback: try selecting by value directly
    await this.page.selectOption(selector, value)
    await waitForUpdatePanel(this.page, 15000)
  }
}
