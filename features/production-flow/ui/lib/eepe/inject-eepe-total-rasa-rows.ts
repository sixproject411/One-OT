import { CellValue } from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import { parseNumericValue } from "@/features/production-flow/ui/lib/eepe/eepe-manual-bs-processing"

export function injectEepeTotalRasaRows(
  aoa: CellValue[][],
  dataStartCol: number,
  rasaCol: number = 1,
): CellValue[][] {
  const HEADER_ROWS = 6
  if (aoa.length <= HEADER_ROWS) return aoa.map(row => [...row])

  const body = aoa.slice(HEADER_ROWS)
  const groups = new Map<string, { rasaRows: CellValue[][], totals: number[] }>()

  body.forEach(row => {
    const line = String(row[0] ?? "").trim().toUpperCase()
    const rasa = String(row[rasaCol] ?? "").trim().toUpperCase()
    const metric = String(row[3] ?? "").trim()
    if (!/^\d+$/.test(line) || rasa === "TOTAL" || !metric) return

    const key = `${line}|${metric}`
    let group = groups.get(key)
    if (!group) {
      group = { rasaRows: [], totals: new Array(aoa[0].length - dataStartCol).fill(0) }
      groups.set(key, group)
    }
    group.rasaRows.push(row)

    for (let i = 0; i < group.totals.length; i++) {
      const num = parseNumericValue(row[dataStartCol + i])
      if (num !== null) group.totals[i] += num
    }
  })

  const out = aoa.slice(0, HEADER_ROWS)
  let prevLine = ""
  body.forEach(row => {
    const line = String(row[0] ?? "").trim().toUpperCase()
    if (line !== prevLine) {
      Array.from(groups.keys())
        .filter(k => k.startsWith(line))
        .forEach(key => {
          const { totals } = groups.get(key)!
          const totalRow = new Array(aoa[0].length).fill("" as CellValue)
          totalRow[0] = line
          totalRow[rasaCol] = "TOTAL"
          totalRow[3] = key.split("|")[1]
          for (let i = 0; i < totals.length; i++) {
            const v = totals[i]
            totalRow[dataStartCol + i] = Math.abs(v) > 1e-9 ? v : ""
          }
          out.push(totalRow)
        })
      prevLine = line
    }
    out.push(row)
  })

  return out
}