export interface ProductLookupEntry {
  dateKey: string
  lineNumber: number
  shift: number
  itemNo: string
  description: string
}

export interface ProductLookupTable {
  get(
    dateKey: string,
    line: number,
    shift: number,
  ): { itemNo: string; description: string } | null
  size: number
}

export function buildProductLookupTable(
  oeeEntryRows: ProductLookupEntry[],
): ProductLookupTable {
  const map = new Map<string, ProductLookupEntry>()

  for (const row of oeeEntryRows) {
    if (row.itemNo === "None" || !row.itemNo) continue
    const key = `${row.dateKey}|${row.lineNumber}|${row.shift}`
    if (!map.has(key)) {
      map.set(key, row)
    }
  }

  return {
    get(
      dateKey: string,
      line: number,
      shift: number,
    ): { itemNo: string; description: string } | null {
      const current = map.get(`${dateKey}|${line}|${shift}`)
      if (current) {
        return { itemNo: current.itemNo, description: current.description }
      }

      for (let s = shift + 1; s <= 3; s++) {
        const next = map.get(`${dateKey}|${line}|${s}`)
        if (next) {
          return { itemNo: next.itemNo, description: next.description }
        }
      }

      const nextDate = getNextDate(dateKey)
      if (nextDate) {
        for (let s = 1; s <= 3; s++) {
          const nextDay = map.get(`${nextDate}|${line}|${s}`)
          if (nextDay) {
            return { itemNo: nextDay.itemNo, description: nextDay.description }
          }
        }
      }

      return null
    },
    get size() {
      return map.size
    },
  }
}

function getNextDate(dateKey: string): string | null {
  const parts = dateKey.split("-")
  if (parts.length !== 3) return null
  const year = parseInt(parts[0], 10)
  const month = parseInt(parts[1], 10)
  const day = parseInt(parts[2], 10)

  const date = new Date(year, month - 1, day)
  if (isNaN(date.getTime())) return null

  date.setDate(date.getDate() + 1)
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}
