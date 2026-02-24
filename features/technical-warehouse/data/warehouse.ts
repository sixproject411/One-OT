import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  type DocumentData,
  type FirestoreError,
  type QueryDocumentSnapshot,
  type Unsubscribe,
  updateDoc,
} from "firebase/firestore"
import { db } from "@/lib/firebase/config"
import type { Transaction, WarehouseItem } from "@/features/technical-warehouse/model/types"

const PROJECT_COLLECTION = "projects"
const TECHNICAL_WAREHOUSE_PROJECT_ID = "technical-warehouse"
const INVENTORY_COLLECTION = "inventory"
const TRANSACTIONS_COLLECTION = "transactions"

type WarehouseItemWriteData = Omit<WarehouseItem, "id" | "lastUpdated">

export interface StockTransactionInput {
  itemId: string
  type: Transaction["type"]
  quantity: number
  userId: string
  userName: string
  referenceId?: string
  notes?: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function toDate(value: unknown): Date {
  if (value instanceof Date) {
    return value
  }

  if (value instanceof Timestamp) {
    return value.toDate()
  }

  return new Date()
}

function parseCategory(value: unknown): WarehouseItem["category"] {
  if (
    value === "spare_part" ||
    value === "tool" ||
    value === "consumable" ||
    value === "safety_gear"
  ) {
    return value
  }

  return "consumable"
}

function parseCriticality(value: unknown): WarehouseItem["criticality"] {
  if (value === "vital" || value === "essential" || value === "consumable") {
    return value
  }

  return "essential"
}

function mapSpecifications(value: unknown): Record<string, string> {
  if (!isRecord(value)) {
    return {}
  }

  const parsed: Record<string, string> = {}

  for (const [key, rawValue] of Object.entries(value)) {
    if (typeof rawValue === "string") {
      parsed[key] = rawValue
    }
  }

  return parsed
}

function mapWarehouseItem(docSnapshot: QueryDocumentSnapshot<DocumentData>): WarehouseItem {
  const data = docSnapshot.data()
  const location = isRecord(data.location) ? data.location : {}
  const stockLevel = isRecord(data.stockLevel) ? data.stockLevel : {}

  return {
    id: docSnapshot.id,
    sku: typeof data.sku === "string" ? data.sku : "-",
    name: typeof data.name === "string" ? data.name : "Barang Tanpa Nama",
    description: typeof data.description === "string" ? data.description : "",
    category: parseCategory(data.category),
    location: {
      aisle: typeof location.aisle === "string" ? location.aisle : "-",
      shelf: typeof location.shelf === "string" ? location.shelf : "-",
      bin: typeof location.bin === "string" ? location.bin : "-",
    },
    stockLevel: {
      current: typeof stockLevel.current === "number" ? stockLevel.current : 0,
      minimum: typeof stockLevel.minimum === "number" ? stockLevel.minimum : 0,
      maximum: typeof stockLevel.maximum === "number" ? stockLevel.maximum : 0,
      unit: typeof stockLevel.unit === "string" ? stockLevel.unit : "pcs",
    },
    criticality: parseCriticality(data.criticality),
    specifications: mapSpecifications(data.specifications),
    lastUpdated: toDate(data.lastUpdated),
    imageUrl: typeof data.imageUrl === "string" ? data.imageUrl : undefined,
  }
}

function getInventoryCollection() {
  return collection(
    db,
    PROJECT_COLLECTION,
    TECHNICAL_WAREHOUSE_PROJECT_ID,
    INVENTORY_COLLECTION
  )
}

function getTransactionsCollection() {
  return collection(
    db,
    PROJECT_COLLECTION,
    TECHNICAL_WAREHOUSE_PROJECT_ID,
    TRANSACTIONS_COLLECTION
  )
}

function removeUndefinedFields(data: Record<string, unknown>): Record<string, unknown> {
  const cleanedEntries = Object.entries(data).filter(([, value]) => value !== undefined)

  return Object.fromEntries(cleanedEntries)
}

export function subscribeToInventory(
  callback: (items: WarehouseItem[]) => void,
  onError?: (error: FirestoreError) => void
): Unsubscribe {
  const inventoryQuery = query(getInventoryCollection(), orderBy("name", "asc"))

  return onSnapshot(
    inventoryQuery,
    {
      next: (snapshot) => {
        const items = snapshot.docs.map(mapWarehouseItem)
        callback(items)
      },
      error: (error) => {
        console.error("Kesalahan langganan inventaris gudang teknik:", error)
        callback([])
        onError?.(error)
      },
    }
  )
}

export async function addWarehouseItem(
  data: WarehouseItemWriteData
): Promise<{ error: string | null; id: string | null }> {
  try {
    const docRef = await addDoc(getInventoryCollection(), {
      ...data,
      sku: data.sku.trim(),
      name: data.name.trim(),
      description: data.description.trim(),
      lastUpdated: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })

    return { error: null, id: docRef.id }
  } catch (error) {
    console.error("Kesalahan tambah barang inventaris:", error)
    return {
      error: "Gagal menambah barang inventaris. Silakan coba lagi.",
      id: null,
    }
  }
}

export async function updateWarehouseItem(
  itemId: string,
  data: Partial<WarehouseItemWriteData>
): Promise<{ error: string | null }> {
  try {
    const itemRef = doc(getInventoryCollection(), itemId)
    const payload = removeUndefinedFields(data as unknown as Record<string, unknown>)

    await updateDoc(itemRef, {
      ...payload,
      lastUpdated: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })

    return { error: null }
  } catch (error) {
    console.error("Kesalahan perbarui barang inventaris:", error)
    return {
      error: "Gagal memperbarui barang inventaris. Silakan coba lagi.",
    }
  }
}

export async function deleteWarehouseItem(itemId: string): Promise<{ error: string | null }> {
  try {
    await deleteDoc(doc(getInventoryCollection(), itemId))
    return { error: null }
  } catch (error) {
    console.error("Kesalahan hapus barang inventaris:", error)
    return {
      error: "Gagal menghapus barang inventaris. Silakan coba lagi.",
    }
  }
}

export async function processStockTransaction(
  transactionInput: StockTransactionInput
): Promise<{ error: string | null; transactionId: string | null }> {
  const itemRef = doc(getInventoryCollection(), transactionInput.itemId)
  const transactionRef = doc(getTransactionsCollection())

  try {
    await runTransaction(db, async (transaction) => {
      const itemSnapshot = await transaction.get(itemRef)

      if (!itemSnapshot.exists()) {
        throw new Error("Barang inventaris tidak ditemukan")
      }

      const itemData = itemSnapshot.data()
      const stockLevel = isRecord(itemData.stockLevel) ? itemData.stockLevel : {}
      const currentStock = typeof stockLevel.current === "number" ? stockLevel.current : 0

      if (transactionInput.type !== "adjustment" && transactionInput.quantity <= 0) {
        throw new Error("Jumlah harus lebih dari nol")
      }

      if (transactionInput.type === "adjustment" && transactionInput.quantity < 0) {
        throw new Error("Stok akhir tidak boleh negatif")
      }

      const normalizedQuantity =
        transactionInput.type === "adjustment"
          ? transactionInput.quantity
          : Math.abs(transactionInput.quantity)

      let nextStock = currentStock

      if (transactionInput.type === "check_out") {
        nextStock = currentStock - normalizedQuantity
      } else if (transactionInput.type === "check_in" || transactionInput.type === "restock") {
        nextStock = currentStock + normalizedQuantity
      } else {
        nextStock = normalizedQuantity
      }

      if (nextStock < 0) {
        throw new Error("Stok tidak cukup untuk transaksi ini")
      }

      const transactionQuantity =
        transactionInput.type === "adjustment"
          ? Math.abs(nextStock - currentStock)
          : normalizedQuantity
      const resolvedItemName =
        typeof itemData.name === "string" ? itemData.name : "Barang Tidak Dikenal"

      transaction.update(itemRef, {
        "stockLevel.current": nextStock,
        lastUpdated: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })

      transaction.set(transactionRef, {
        itemId: transactionInput.itemId,
        itemName: resolvedItemName,
        type: transactionInput.type,
        quantity: transactionQuantity,
        userId: transactionInput.userId,
        userName: transactionInput.userName,
        referenceId: transactionInput.referenceId ?? null,
        notes: transactionInput.notes ?? "",
        previousStock: currentStock,
        nextStock,
        timestamp: serverTimestamp(),
      })
    })

    return { error: null, transactionId: transactionRef.id }
  } catch (error) {
    console.error("Kesalahan proses transaksi stok:", error)
    return {
      error: error instanceof Error ? error.message : "Gagal memproses transaksi stok",
      transactionId: null,
    }
  }
}

export function subscribeToWarehouseTransactions(
  callback: (transactions: Transaction[]) => void,
  options?: {
    limitCount?: number
    onError?: (error: FirestoreError) => void
  }
): Unsubscribe {
  const limitCount = options?.limitCount ?? 20

  const transactionsQuery = query(
    getTransactionsCollection(),
    orderBy("timestamp", "desc"),
    limit(limitCount)
  )

  return onSnapshot(
    transactionsQuery,
    {
      next: (snapshot) => {
        const transactions = snapshot.docs.map((docSnapshot) => {
          const data = docSnapshot.data()

          return {
            id: docSnapshot.id,
            itemId: typeof data.itemId === "string" ? data.itemId : "",
            itemName: typeof data.itemName === "string" ? data.itemName : undefined,
            type: data.type as Transaction["type"],
            quantity: typeof data.quantity === "number" ? data.quantity : 0,
            userId: typeof data.userId === "string" ? data.userId : "",
            userName: typeof data.userName === "string" ? data.userName : "",
            timestamp: toDate(data.timestamp),
            previousStock:
              typeof data.previousStock === "number" ? data.previousStock : undefined,
            nextStock: typeof data.nextStock === "number" ? data.nextStock : undefined,
            referenceId: typeof data.referenceId === "string" ? data.referenceId : undefined,
            notes: typeof data.notes === "string" ? data.notes : undefined,
          } satisfies Transaction
        })

        callback(transactions)
      },
      error: (error) => {
        console.error("Kesalahan langganan transaksi gudang teknik:", error)
        callback([])
        options?.onError?.(error)
      },
    }
  )
}

export async function getWarehouseItemById(itemId: string): Promise<WarehouseItem | null> {
  try {
    const docSnapshot = await getDoc(doc(getInventoryCollection(), itemId))

    if (!docSnapshot.exists()) {
      return null
    }

    return mapWarehouseItem(docSnapshot as QueryDocumentSnapshot<DocumentData>)
  } catch (error) {
    console.error("Kesalahan ambil barang berdasarkan ID:", error)
    return null
  }
}
