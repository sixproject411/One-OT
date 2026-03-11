export interface ProductionItem { itemNo: string; item: string; lines: string[] }

export type AutoMatchConfidence = "high" | "medium" | "low"

export type AutoMatchMode = "with-lhp" | "plan-only"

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

export type MappingSlotType = "rpAwal" | "rpUpdate" | "lhp"

export interface MappingDnDChipMeta {
  kind: "mapping-chip"
  mappingId: string
  lineCode: string
  slot: MappingSlotType
  itemNo: string
  itemName: string
  qty: number | null
}

export interface MappingDnDSlotMeta {
  kind: "mapping-slot"
  mappingId: string
  lineCode: string
  slot: MappingSlotType
}
