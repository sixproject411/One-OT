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
      waitUntil: "domcontentloaded",
      timeout: 30000,
    })
    await this.page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {})

    await this.page.getByRole("textbox", { name: "Employee NIK" }).fill(this.config.nik)
    await this.page.getByRole("textbox", { name: "Password" }).fill(this.config.password)
    await this.page.getByRole("button", { name: "Sign In" }).click()
    await this.page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {})
  }

  async navigateToDowntimeEntry(date: string) {
    if (!this.page) throw new Error("Browser not initialized")

    await this.page.goto(
      `${this.config.baseUrl}/OEE/FORM/DowntimeEntryForm.aspx`,
      { waitUntil: "domcontentloaded", timeout: 30000 },
    )
    await this.page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {})
    await this.page.waitForTimeout(1000)

    await this.page.locator("#InBody_JadwalDt").fill(date)
    await this.page.locator("#InBody_btnCek").click()
    await this.page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {})
    await this.page.waitForTimeout(1000)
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
        const detailsLink = row.locator('[id*="Details"]:not([id*="EditDetails"])').first()
        if (await detailsLink.isVisible().catch(() => false)) {
          await detailsLink.click()
          await this.page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {})
          await this.page.waitForTimeout(1000)
          return
        }
      }
    }

    throw new Error(`No Details link found for ${lineLabel}`)
  }

  async fillDowntimeForm(entry: DowntimeEntry) {
    if (!this.page) throw new Error("Browser not initialized")

    const shiftValue = SHIFT_VALUES[entry.shift]

    // Step 1: Fill non-category fields first (they survive postbacks)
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

    // Step 2: Category chain — each triggers postback, wait between each
    // Level 0 → wait → Level 1 → wait → Level 2 → wait → Level 3
    await this.selectDropdown("#InBody_ddlKat0", entry.kategori.level0)

    if (entry.kategori.level1) {
      await this.selectDropdown("#InBody_ddlKat1", entry.kategori.level1)
    }

    // Level 2 selection triggers postback that populates Level 3 options
    const level2Value = entry.kategori.level2 ?? ""
    await this.selectDropdown("#InBody_ddlKat2", level2Value)

    // Level 3 — select first available non -1 option (populated after Level 2 postback)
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
    await this.page.waitForTimeout(2000)

    // Check if confirmation dialog appeared
    const dialogVisible = await this.page.evaluate(() => {
      const btn = document.getElementById("InBody_btnRtrn")
      return btn ? (btn as HTMLElement).offsetParent !== null : false
    })

    if (dialogVisible) {
      // Click "Tidak" to confirm submission
      await this.page.evaluate(() => {
        const btn = document.getElementById("InBody_btnRtrn")
        if (btn) (btn as HTMLElement).click()
      })
      await this.page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {})
      await this.page.waitForTimeout(3000)
    }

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

    await this.page.locator("#InBody_btnBack").click()
    await this.page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {})
    await this.page.waitForTimeout(1000)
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
      await this.page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {})
      await this.page.waitForTimeout(500)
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
        await this.page.selectOption(selector, { value: val })
        await this.page.waitForTimeout(500)
        return
      }
    }
  }

  private async selectDropdown(selector: string, value: string) {
    if (!this.page) throw new Error("Browser not initialized")

    const options = await this.page.locator(`${selector} option`).all()
    for (const opt of options) {
      const optValue = await opt.getAttribute("value").catch(() => "")
      const optLabel = await opt.textContent().catch(() => "")
      if (optValue === value || optLabel === value) {
        await this.page.selectOption(selector, { value: optValue })
        await this.page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {})
        await this.page.waitForTimeout(1500)
        return
      }
    }

    // Fallback: try selecting by value directly
    await this.page.selectOption(selector, { value })
    await this.page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {})
    await this.page.waitForTimeout(1500)
  }
}
