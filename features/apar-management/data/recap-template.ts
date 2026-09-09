import { readFile } from "node:fs/promises"
import { join } from "node:path"

const RECAP_TEMPLATE_PATH = join(process.cwd(), "features/apar-management/public/apar-recap-template.xlsx")

export async function getAparRecapTemplate(): Promise<Buffer> {
  try {
    return await readFile(RECAP_TEMPLATE_PATH)
  } catch {
    throw new Error(`Template rekap tidak ditemukan di ${RECAP_TEMPLATE_PATH}. Pulihkan apar-recap-template.xlsx lalu coba lagi.`)
  }
}
