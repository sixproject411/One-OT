import type { AutoDraftLine, AutoDraftRow, ProductionItem } from "./types"

export function getItemShortLabel(
  type: "rpAwal" | "rpUpdate" | "lhp",
  itemNo: string | null,
  rpAwalItems: ProductionItem[],
  rpUpdateItems: ProductionItem[],
  lhpItems: ProductionItem[],
): string {
  if (!itemNo) return "Kosong"

  const item =
    type === "rpAwal"
      ? rpAwalItems.find((entry) => entry.itemNo === itemNo)
      : type === "rpUpdate"
        ? rpUpdateItems.find((entry) => entry.itemNo === itemNo)
        : lhpItems.find((entry) => entry.itemNo === itemNo)

  if (!item) return "Kosong"
  return `${item.itemNo} - ${item.item}`
}

export function appendManualDraftRow(
  prev: Record<string, AutoDraftLine>,
  lineCode: string,
): Record<string, AutoDraftLine> {
  const lineDraft = prev[lineCode]
  if (!lineDraft) return prev

  const manualRow: AutoDraftRow = {
    id: `${lineCode}::manual-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    rpAwalItemNo: null,
    rpUpdateItemNo: null,
    lhpItemNo: null,
    score: 0,
    confidence: "low",
    reasons: ["Baris manual"],
  }

  return {
    ...prev,
    [lineCode]: {
      ...lineDraft,
      rows: [...lineDraft.rows, manualRow],
    },
  }
}
