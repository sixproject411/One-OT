import { toast } from "sonner"

import { addItemMappingByLine } from "@/features/production-flow/data/item-mapping/item-mapping-by-line-firestore"

import type { ProductionItem } from "./types"
import { makeLineItemKey, normalizeLineCode } from "./shared"

interface RunBulkMappingParams {
  bulkInput: string
  projectId: string
  monthKey: string
  mappedRpUpdateLineKeys: Set<string>
  mappedRpAwalLineKeys: Set<string>
  mappedLhpLineKeys: Set<string>
  rpUpdateItemByCode: Map<string, ProductionItem>
  rpAwalItemByCode: Map<string, ProductionItem>
  lhpItemByCode: Map<string, ProductionItem>
}

interface RunBulkMappingResult {
  added: number
  shouldClearInput: boolean
}

export async function runBulkMapping({
  bulkInput,
  projectId,
  monthKey,
  mappedRpUpdateLineKeys,
  mappedRpAwalLineKeys,
  mappedLhpLineKeys,
  rpUpdateItemByCode,
  rpAwalItemByCode,
  lhpItemByCode,
}: RunBulkMappingParams): Promise<RunBulkMappingResult> {
  const rows = bulkInput
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)

  if (rows.length === 0) {
    toast.error("Bulk input masih kosong")
    return { added: 0, shouldClearInput: false }
  }

  const usedRpUpdate = new Set(mappedRpUpdateLineKeys)
  const usedRpAwal = new Set(mappedRpAwalLineKeys)
  const usedLhp = new Set(mappedLhpLineKeys)

  let added = 0
  let skippedInvalid = 0
  let skippedNotFound = 0
  let skippedDuplicate = 0

  for (const row of rows) {
    const parts = row.split(/[;,\t|]/).map((part) => part.trim())
    const rpAwalCode = (parts[0] ?? "").toUpperCase()
    const rpUpdateCode = (parts[1] ?? "").toUpperCase()
    const lhpCode = (parts[2] ?? "").toUpperCase()

    if (!rpAwalCode && !rpUpdateCode && !lhpCode) {
      skippedInvalid += 1
      continue
    }

    const rpAwalItem = rpAwalCode ? rpAwalItemByCode.get(rpAwalCode) : undefined
    const rpUpdateItem = rpUpdateCode ? rpUpdateItemByCode.get(rpUpdateCode) : undefined
    const lhpItem = lhpCode ? lhpItemByCode.get(lhpCode) : undefined

    const hasMissingCode =
      (rpAwalCode && !rpAwalItem) ||
      (rpUpdateCode && !rpUpdateItem) ||
      (lhpCode && !lhpItem)

    if (hasMissingCode) {
      skippedNotFound += 1
      continue
    }

    const lineCode = normalizeLineCode(
      rpAwalItem?.lines[0] ?? rpUpdateItem?.lines[0] ?? lhpItem?.lines[0] ?? "",
    )
    if (!lineCode) {
      skippedInvalid += 1
      continue
    }

    const rpUpdateKey = rpUpdateItem?.itemNo ? makeLineItemKey(lineCode, rpUpdateItem.itemNo) : null
    const rpAwalKey = rpAwalItem?.itemNo ? makeLineItemKey(lineCode, rpAwalItem.itemNo) : null
    const lhpKey = lhpItem?.itemNo ? makeLineItemKey(lineCode, lhpItem.itemNo) : null

    const hasDuplicate =
      (rpUpdateKey ? usedRpUpdate.has(rpUpdateKey) : false) ||
      (rpAwalKey ? usedRpAwal.has(rpAwalKey) : false) ||
      (lhpKey ? usedLhp.has(lhpKey) : false)

    if (hasDuplicate) {
      skippedDuplicate += 1
      continue
    }

    await addItemMappingByLine(projectId, monthKey, {
      lineCode,
      groupName: "Group",
      rpItemNos: rpUpdateItem?.itemNo ? [rpUpdateItem.itemNo] : [],
      rpItemNames: rpUpdateItem?.item ? [rpUpdateItem.item] : [],
      rpItemNo: rpUpdateItem?.itemNo ?? "",
      rpItemName: rpUpdateItem?.item ?? "",
      rpAwalItemNos: rpAwalItem?.itemNo ? [rpAwalItem.itemNo] : [],
      rpAwalItemNames: rpAwalItem?.item ? [rpAwalItem.item] : [],
      rpAwalItemNo: rpAwalItem?.itemNo ?? "",
      rpAwalItemName: rpAwalItem?.item ?? "",
      lhpItemNos: lhpItem?.itemNo ? [lhpItem.itemNo] : [],
      lhpItemNames: lhpItem?.item ? [lhpItem.item] : [],
      lhpItemNo: lhpItem?.itemNo ?? "",
      lhpItemName: lhpItem?.item ?? "",
    })

    if (rpUpdateKey) usedRpUpdate.add(rpUpdateKey)
    if (rpAwalKey) usedRpAwal.add(rpAwalKey)
    if (lhpKey) usedLhp.add(lhpKey)
    added += 1
  }

  if (added > 0) {
    toast.success("Bulk mapping selesai", {
      description: `${added} ditambahkan, ${skippedDuplicate} duplikat, ${skippedNotFound} tidak ditemukan, ${skippedInvalid} tidak valid`,
    })
  } else {
    toast.error("Tidak ada mapping yang ditambahkan", {
      description: `${skippedDuplicate} duplikat, ${skippedNotFound} tidak ditemukan, ${skippedInvalid} tidak valid`,
    })
  }

  return { added, shouldClearInput: added > 0 }
}
