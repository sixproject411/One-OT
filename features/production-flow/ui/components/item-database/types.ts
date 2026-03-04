export interface ProductionItem { itemNo: string; item: string; lines: string[] }

export type AutoMatchConfidence = "high" | "medium" | "low"

export interface AutoMatchSuggestion {
  id: string
  line: string
  rpAwal: ProductionItem | null
  rpUpdate: ProductionItem | null
  lhp: ProductionItem | null
  score: number
  confidence: AutoMatchConfidence
  reasons: string[]
}

export interface AutoDraftRow {
  id: string
  rpAwalItemNo: string | null
  rpUpdateItemNo: string | null
  lhpItemNo: string | null
  score: number
  confidence: AutoMatchConfidence
  reasons: string[]
}

export interface AutoDraftLine {
  line: string
  rows: AutoDraftRow[]
  pool: {
    rpAwal: string[]
    rpUpdate: string[]
    lhp: string[]
  }
}

export interface AutoDnDMeta {
  line: string
  area: "pool" | "slot"
  type: "rpAwal" | "rpUpdate" | "lhp"
  rowId?: string
  itemNo: string
}
