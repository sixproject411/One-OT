import { readFile } from "node:fs/promises"
import { join } from "node:path"

const RECAP_TEMPLATE_PATH = join(
  process.cwd(),
  "features/apar-management/public/F.425.IC CO Rekap Pemeriksaan APAR BULAN Agustus  2026.xlsx"
)

export function getAparRecapTemplate(): Promise<Buffer> {
  return readFile(RECAP_TEMPLATE_PATH)
}
