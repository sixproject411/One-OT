import type { ProductionItem } from "@/features/production-flow/data/master/production-items-firestore"

export interface DeriveMppItemsOptions {
  sourceKey: "rencana" | "real"
}

interface MppDerivedEntry {
  itemNo: string
  item: string
  lines: string[]
}

const MPP_DATA_ROW_START_INDEX = 3
const MPP_LINE_COLUMN_INDEX = 0
const MPP_ITEM_COLUMN_INDEX = 1

export function deriveMppItemsFromPivot(
  aoa: Array<Array<string | number | null>>,
  options: DeriveMppItemsOptions,
): ProductionItem[] {
  const entries = new Map<string, MppDerivedEntry>()

  for (let rowIndex = MPP_DATA_ROW_START_INDEX; rowIndex < aoa.length; rowIndex += 1) {
    const row = aoa[rowIndex]
    if (!Array.isArray(row)) {
      continue
    }

    const lineLabel = String(row[MPP_LINE_COLUMN_INDEX] ?? "").trim()
    const itemLabel = String(row[MPP_ITEM_COLUMN_INDEX] ?? "").trim()

    if (!lineLabel || !itemLabel) {
      continue
    }

    const normalizedLineCode = normalizeMppLineCode(lineLabel)
    const normalizedItemKey = normalizeMppItemKey(itemLabel)
    if (!normalizedLineCode || !normalizedItemKey) {
      continue
    }

    const identityKey = `${normalizedLineCode}::${normalizedItemKey}`
    const itemNo = buildMppItemNo(options.sourceKey, normalizedLineCode, normalizedItemKey)
    const existing = entries.get(identityKey)

    if (existing) {
      if (!existing.lines.includes(normalizedLineCode)) {
        existing.lines.push(normalizedLineCode)
        existing.lines.sort((left, right) => left.localeCompare(right, undefined, { numeric: true }))
      }

      if (itemLabel.length > existing.item.length) {
        existing.item = itemLabel
      }

      continue
    }

    entries.set(identityKey, {
      itemNo,
      item: itemLabel,
      lines: [normalizedLineCode],
    })
  }

  return Array.from(entries.values()).sort((left, right) => {
    const leftLine = left.lines[0] ?? ""
    const rightLine = right.lines[0] ?? ""
    const lineCompare = leftLine.localeCompare(rightLine, undefined, { numeric: true })
    if (lineCompare !== 0) {
      return lineCompare
    }

    return left.item.localeCompare(right.item)
  })
}

function normalizeMppLineCode(lineLabel: string): string {
  const trimmed = lineLabel.trim().toUpperCase()
  const match = trimmed.match(/LINE\s*0*(\d{1,2})/) ?? trimmed.match(/^0*(\d{1,2})$/)
  if (!match) {
    return ""
  }

  return String(Number(match[1])).padStart(2, "0")
}

function normalizeMppItemKey(itemLabel: string): string {
  return itemLabel
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

function buildMppItemNo(sourceKey: DeriveMppItemsOptions["sourceKey"], lineCode: string, normalizedItemKey: string): string {
  const hash = hashString(`${sourceKey}::${lineCode}::${normalizedItemKey}`)
  return `MPP-${sourceKey.toUpperCase()}-${lineCode}-${hash}`
}

function hashString(value: string): string {
  let hash = 2166136261

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }

  return (hash >>> 0).toString(36).toUpperCase()
}
