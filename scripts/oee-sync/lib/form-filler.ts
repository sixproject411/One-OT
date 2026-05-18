import { mapCategory, getCategoryPath } from "./category-mapper"
import { ReguLookupTable } from "./regu-resolver"
import { ProductLookupTable } from "./product-resolver"
import { DowntimeEntry } from "./oee-portal-client"

export interface DowntimeRecord {
  dateKey: string
  line: number
  shift: number
  keterangan: string
  stopKarena: string
  noMesin: string
  jamMulai: string
  jamSelesai: string
  lineStopMinutes: number
}

export interface EnrichedEntry {
  record: DowntimeRecord
  regu: number | null
  product: { itemNo: string; description: string } | null
  kategori: {
    level0: string
    level1: string
    level2: string
    level3: string
    masukOee: boolean
    path: string
  }
  canSubmit: boolean
  skipReason?: string
}

export function enrichDowntimeRecord(
  record: DowntimeRecord,
  reguLookup: ReguLookupTable,
  productLookup: ProductLookupTable,
): EnrichedEntry {
  const regu = reguLookup.get({
    dateKey: record.dateKey,
    line: record.line,
    shift: record.shift,
  })

  const product = productLookup.get(
    record.dateKey,
    record.line,
    record.shift,
  )

  const mapped = mapCategory(record.keterangan, record.stopKarena)
  const path = getCategoryPath(mapped)

  const canSubmit = regu !== null && product !== null && mapped.masukOee
  const skipReason = !canSubmit
    ? regu === null
      ? "Regu not found"
      : product === null
        ? "Product not found"
        : "Machine downtime excluded"
    : undefined

  return {
    record,
    regu,
    product,
    kategori: {
      level0: mapped.level0,
      level1: mapped.level1,
      level2: mapped.level2,
      level3: mapped.level3,
      masukOee: mapped.masukOee,
      path,
    },
    canSubmit,
    skipReason,
  }
}

export function toPortalEntry(enriched: EnrichedEntry): DowntimeEntry {
  const [year, month, day] = enriched.record.dateKey.split("-")
  const formattedDate = `${year}-${month}-${day}`

  // Calculate selesaiTanggal — add 1 day if end time crosses midnight
  const crossesMidnight = enriched.record.jamSelesai < enriched.record.jamMulai
  let selesaiDate = formattedDate
  if (crossesMidnight) {
    const d = new Date(`${year}-${month}-${day}T00:00:00`)
    d.setDate(d.getDate() + 1)
    selesaiDate = d.toISOString().split("T")[0]
  }

  return {
    line: enriched.record.line,
    shift: enriched.record.shift,
    regu: enriched.regu!,
    itemDescription: enriched.product!.description,
    mulaiTanggal: formattedDate,
    mulaiJam: enriched.record.jamMulai,
    selesaiTanggal: selesaiDate,
    selesaiJam: enriched.record.jamSelesai,
    kategori: {
      level0: enriched.kategori.level0,
      level1: enriched.kategori.level1,
      level2: enriched.kategori.level2 || undefined,
      level3: enriched.kategori.level3 || undefined,
    },
    masukOee: enriched.kategori.masukOee,
    keterangan: enriched.record.keterangan,
  }
}
