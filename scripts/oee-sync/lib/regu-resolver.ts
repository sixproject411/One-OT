const REGU_LETTER_TO_NUMBER: Record<string, number> = {
  G: 1,
  H: 3,
  I: 2,
}

export function reguLetterToNumber(letter: string): number | null {
  const normalized = letter.trim().toUpperCase()
  return REGU_LETTER_TO_NUMBER[normalized] ?? null
}

export interface ReguLookupKey {
  dateKey: string
  line: number
  shift: number
}

export interface ReguLookupTable {
  get(key: ReguLookupKey): number | null
  size: number
}

export function buildReguLookupTable(
  oeeEntryRows: Array<{
    dateKey: string
    lineNumber: number
    shift: number
    regu: string
  }>,
): ReguLookupTable {
  const map = new Map<string, number>()

  for (const row of oeeEntryRows) {
    const key = `${row.dateKey}|${row.lineNumber}|${row.shift}`
    const reguNum = reguLetterToNumber(row.regu)
    if (reguNum !== null) {
      map.set(key, reguNum)
    }
  }

  return {
    get(key: ReguLookupKey): number | null {
      const lookupKey = `${key.dateKey}|${key.line}|${key.shift}`
      return map.get(lookupKey) ?? null
    },
    get size() {
      return map.size
    },
  }
}
