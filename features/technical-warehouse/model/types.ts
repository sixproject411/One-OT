export const STOCK_TRANSACTION_TYPES = ["check_out", "check_in", "restock", "adjustment"] as const
export type StockTransactionType = (typeof STOCK_TRANSACTION_TYPES)[number]

export type Criticality = "vital" | "essential" | "consumable"
export type ItemCategory = "spare_part" | "tool" | "consumable" | "safety_gear"
export type ItemStatus = "good" | "low" | "critical" | "out_of_stock"

export interface WarehouseItem {
  id: string
  sku: string
  name: string
  description: string
  category: ItemCategory
  location: {
    aisle: string
    shelf: string
    bin: string
  }
  stockLevel: {
    current: number
    minimum: number
    maximum: number
    unit: string
  }
  criticality: Criticality
  specifications: Record<string, string>
  lastUpdated: Date
  imageUrl?: string
}

export interface Transaction {
  id: string
  itemId: string
  itemName?: string
  type: StockTransactionType
  quantity: number
  userId: string
  userName: string
  timestamp: Date
  previousStock?: number
  nextStock?: number
  referenceId?: string
  notes?: string
}
