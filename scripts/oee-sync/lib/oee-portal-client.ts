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

    await this.page.goto(`${this.config.baseUrl}/OEE/`)
    await this.page.waitForLoadState("networkidle")

    await this.page.fill("#Employee_NIK", this.config.nik)
    await this.page.fill("#Employee_Password", this.config.password)
    await this.page.click("#LoginBtn")
    await this.page.waitForLoadState("networkidle")
  }

  async navigateToDowntimeEntry(date: string) {
    if (!this.page) throw new Error("Browser not initialized")

    await this.page.goto(
      `${this.config.baseUrl}/OEE/FORM/DowntimeEntryForm.aspx`,
    )
    await this.page.waitForLoadState("networkidle")

    await this.page.fill("#InBody_txtTanggal", date)
    await this.page.click("#InBody_btnCekMesin")
    await this.page.waitForLoadState("networkidle")
  }

  async openDowntimeFormForLine(line: number) {
    if (!this.page) throw new Error("Browser not initialized")

    const lineLabel = line === 9 ? "Line 9" : `Line ${line}`
    const rowSelector = `tr:has(td:text-is("${lineLabel}"))`
    const detailsLink = this.page.locator(
      `${rowSelector} a:has-text("+")`,
    )

    if (await detailsLink.count() === 0) {
      throw new Error(`No "+" link found for ${lineLabel}`)
    }

    await detailsLink.first().click()
    await this.page.waitForLoadState("networkidle")
  }

  async fillDowntimeForm(entry: DowntimeEntry) {
    if (!this.page) throw new Error("Browser not initialized")

    await this.selectDropdown("#InBody_ddlShift", String(entry.shift))
    await this.selectDropdown("#InBody_ddlRegu", String(entry.regu))

    await this.selectItemProduk(entry.itemDescription)

    await this.page.fill("#InBody_txtMulaiTanggal", entry.mulaiTanggal)
    await this.page.fill("#InBody_txtMulaiJam", entry.mulaiJam)
    await this.page.fill("#InBody_txtSelesaiTanggal", entry.selesaiTanggal)
    await this.page.fill("#InBody_txtSelesaiJam", entry.selesaiJam)

    await this.selectKategori(entry.kategori)

    const radioValue = entry.masukOee ? "0" : "1"
    await this.page.check(`#InBody_rblMasukHitungan_${radioValue}`)

    await this.page.fill("#InBody_txtKeterangan", entry.keterangan)
  }

  async submitForm() {
    if (!this.page) throw new Error("Browser not initialized")

    await this.page.click("#InBody_btnSimpan")
    await this.page.waitForLoadState("networkidle")
  }

  async goBack() {
    if (!this.page) throw new Error("Browser not initialized")

    await this.page.click("#InBody_btnKembali")
    await this.page.waitForLoadState("networkidle")
  }

  private async selectDropdown(selector: string, value: string) {
    if (!this.page) throw new Error("Browser not initialized")

    await this.page.selectOption(selector, { value })
    await this.page.waitForLoadState("networkidle")
  }

  private async selectItemProduk(description: string) {
    if (!this.page) throw new Error("Browser not initialized")

    await this.page.click("#InBody_ddlItem")
    await this.page.fill("#InBody_txtSearchItem", description)
    await this.page.waitForTimeout(500)

    const option = this.page.locator(
      `#InBody_ddlItem option:has-text("${description}")`,
    )
    if (await option.count() > 0) {
      await option.first().click()
      await this.page.waitForLoadState("networkidle")
    } else {
      console.warn(`  ⚠ Product not found: ${description}`)
    }
  }

  private async selectKategori(kategori: DowntimeEntry["kategori"]) {
    if (!this.page) throw new Error("Browser not initialized")

    await this.selectDropdown("#InBody_ddlKat0", kategori.level0)

    if (kategori.level1) {
      await this.selectDropdown("#InBody_ddlKat1", kategori.level1)
    }

    if (kategori.level2) {
      await this.selectDropdown("#InBody_ddlKat2", kategori.level2)
    }

    if (kategori.level3) {
      await this.selectDropdown("#InBody_ddlKat3", kategori.level3)
    }
  }
}
