import {
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type DocumentData,
  type Unsubscribe,
} from "firebase/firestore"

import { MP_CODE_REGEX } from "@/components/dashboard/production-daily-report-form/schema"
import { db } from "@/lib/firebase/config"

const CONFIG_COLLECTION = "productionDailyReportConfig"
const CONFIG_DOC_ID = "latest"

export interface ProductCatalogItem {
  id: string
  canonicalName: string
  aliases: string[]
}

export interface SharedProductionDailyReportConfig {
  mpCodes: string[]
  productNames: string[]
  products: ProductCatalogItem[]
  updatedAt: Date | null
  updatedBy: {
    uid: string
    fullName?: string
  } | null
}

interface SaveConfigInput {
  projectId: string
  mpCodes?: string[]
  productNames?: string[]
  products?: ProductCatalogItem[]
  updatedBy: {
    uid: string
    fullName?: string
  }
}

function configDocRef(projectId: string) {
  return doc(db, "projects", projectId, CONFIG_COLLECTION, CONFIG_DOC_ID)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

export function normalizeProductLabel(value: string): string {
  return value.trim().replace(/\s+/g, " ")
}

function normalizeKey(value: string): string {
  return normalizeProductLabel(value).toLocaleLowerCase()
}

function buildStableProductId(canonicalName: string): string {
  const normalized = normalizeKey(canonicalName)
  const compact = normalized.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
  return `prd-${compact || "item"}`
}

function createProductCatalogItem(canonicalName: string, aliases: string[] = []): ProductCatalogItem {
  return {
    id: buildStableProductId(canonicalName),
    canonicalName: normalizeProductLabel(canonicalName),
    aliases: aliases.map((alias) => normalizeProductLabel(alias)).filter(Boolean),
  }
}

export function normalizeMpCodes(mpCodes: string[]): string[] {
  const seen = new Set<string>()
  const normalized = mpCodes
    .map((code) => code.trim().toUpperCase())
    .filter((code) => MP_CODE_REGEX.test(code))
    .filter((code) => {
      if (seen.has(code)) {
        return false
      }

      seen.add(code)
      return true
    })

  return normalized.sort((first, second) => first.localeCompare(second))
}

export function normalizeProductNames(productNames: string[]): string[] {
  const seen = new Set<string>()
  const normalized: string[] = []

  productNames.forEach((name) => {
    const collapsed = name.trim().replace(/\s+/g, " ")
    if (!collapsed) {
      return
    }

    const key = collapsed.toLocaleLowerCase()
    if (seen.has(key)) {
      return
    }

    seen.add(key)
    normalized.push(collapsed)
  })

  return normalized.sort((first, second) => first.localeCompare(second, undefined, { sensitivity: "base" }))
}

export function normalizeProductCatalog(products: ProductCatalogItem[]): ProductCatalogItem[] {
  const byCanonical = new Map<string, ProductCatalogItem>()
  const usedIds = new Set<string>()

  products.forEach((product) => {
    const canonicalName = normalizeProductLabel(product.canonicalName)
    if (!canonicalName) {
      return
    }

    const canonicalKey = normalizeKey(canonicalName)
    const current = byCanonical.get(canonicalKey)

    if (!current) {
      byCanonical.set(canonicalKey, {
        id: product.id || buildStableProductId(canonicalName),
        canonicalName,
        aliases: product.aliases.map((alias) => normalizeProductLabel(alias)).filter(Boolean),
      })
      return
    }

    current.aliases.push(...product.aliases.map((alias) => normalizeProductLabel(alias)).filter(Boolean))
  })

  const allCanonicalKeys = new Set(byCanonical.keys())

  const normalized = Array.from(byCanonical.values()).map((product) => {
    const canonicalKey = normalizeKey(product.canonicalName)
    const aliasSeen = new Set<string>()
    const aliases = product.aliases
      .map((alias) => normalizeProductLabel(alias))
      .filter((alias) => {
        if (!alias) {
          return false
        }

        const aliasKey = normalizeKey(alias)
        if (aliasKey === canonicalKey || allCanonicalKeys.has(aliasKey) || aliasSeen.has(aliasKey)) {
          return false
        }

        aliasSeen.add(aliasKey)
        return true
      })
      .sort((first, second) => first.localeCompare(second, undefined, { sensitivity: "base" }))

    let nextId = product.id || buildStableProductId(product.canonicalName)
    if (usedIds.has(nextId)) {
      const baseId = buildStableProductId(product.canonicalName)
      let counter = 2
      nextId = `${baseId}-${counter}`
      while (usedIds.has(nextId)) {
        counter += 1
        nextId = `${baseId}-${counter}`
      }
    }
    usedIds.add(nextId)

    return {
      id: nextId,
      canonicalName: product.canonicalName,
      aliases,
    }
  })

  return normalized.sort((first, second) =>
    first.canonicalName.localeCompare(second.canonicalName, undefined, { sensitivity: "base" })
  )
}

export function resolveCanonicalProductName(products: ProductCatalogItem[], inputName: string): string | null {
  const searchKey = normalizeKey(inputName)
  if (!searchKey) {
    return null
  }

  for (const product of products) {
    if (normalizeKey(product.canonicalName) === searchKey) {
      return product.canonicalName
    }

    if (product.aliases.some((alias) => normalizeKey(alias) === searchKey)) {
      return product.canonicalName
    }
  }

  return null
}

export function upsertProductNamesToCatalog(
  products: ProductCatalogItem[],
  rawProductNames: string[]
): { products: ProductCatalogItem[]; addedCount: number } {
  let nextProducts = normalizeProductCatalog(products)
  let addedCount = 0

  rawProductNames.forEach((rawName) => {
    const normalizedName = normalizeProductLabel(rawName)
    if (!normalizedName) {
      return
    }

    const existingCanonical = resolveCanonicalProductName(nextProducts, normalizedName)
    if (existingCanonical) {
      return
    }

    addedCount += 1
    nextProducts = normalizeProductCatalog([...nextProducts, createProductCatalogItem(normalizedName)])
  })

  return { products: nextProducts, addedCount }
}

export function subscribeProductionDailyReportConfigLatest(
  projectId: string,
  onData: (config: SharedProductionDailyReportConfig | null) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    configDocRef(projectId),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null)
        return
      }

      const rawData = snapshot.data() as DocumentData
      const mpCodes = Array.isArray(rawData.mpCodes)
        ? normalizeMpCodes(rawData.mpCodes.filter((value): value is string => typeof value === "string"))
        : []
      const products = Array.isArray(rawData.products)
        ? normalizeProductCatalog(
            rawData.products
              .filter((value): value is Record<string, unknown> => isRecord(value))
              .map((value) => ({
                id: typeof value.id === "string" ? value.id : "",
                canonicalName: typeof value.canonicalName === "string" ? value.canonicalName : "",
                aliases: Array.isArray(value.aliases)
                  ? value.aliases.filter((alias): alias is string => typeof alias === "string")
                  : [],
              }))
          )
        : normalizeProductCatalog(
            Array.isArray(rawData.productNames)
              ? rawData.productNames
                  .filter((value): value is string => typeof value === "string")
                  .map((name) => createProductCatalogItem(name))
              : []
          )
      const productNames = products.map((product) => product.canonicalName)

      const updatedBy = isRecord(rawData.updatedBy) && typeof rawData.updatedBy.uid === "string"
        ? {
            uid: rawData.updatedBy.uid,
            fullName: typeof rawData.updatedBy.fullName === "string" ? rawData.updatedBy.fullName : undefined,
          }
        : null

      const updatedAt =
        rawData.updatedAt && typeof rawData.updatedAt.toDate === "function"
          ? rawData.updatedAt.toDate()
          : null

      onData({
        mpCodes,
        productNames,
        products,
        updatedAt,
        updatedBy,
      })
    },
    (error) => {
      onError?.(error)
    }
  )
}

export async function saveProductionDailyReportConfigLatest({
  projectId,
  mpCodes,
  productNames,
  products,
  updatedBy,
}: SaveConfigInput): Promise<{ error: string | null }> {
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
      updatedBy: {
        uid: updatedBy.uid,
        ...(updatedBy.fullName ? { fullName: updatedBy.fullName } : {}),
      },
    }

    if (mpCodes) {
      payload.mpCodes = normalizeMpCodes(mpCodes)
    }

    let normalizedProducts: ProductCatalogItem[] | null = null

    if (products) {
      normalizedProducts = normalizeProductCatalog(products)
    } else if (productNames) {
      normalizedProducts = normalizeProductCatalog(productNames.map((name) => createProductCatalogItem(name)))
    }

    if (normalizedProducts) {
      payload.products = normalizedProducts
      payload.productNames = normalizedProducts.map((product) => product.canonicalName)
    }

    await setDoc(
      configDocRef(projectId),
      payload,
      { merge: true }
    )

    return { error: null }
  } catch (error) {
    console.error("Error saving production daily report config:", error)
    return { error: "Failed to save production config" }
  }
}
