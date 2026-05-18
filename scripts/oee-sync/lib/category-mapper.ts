import { CATEGORY_MAPPINGS, CategoryMapping } from "../config/category-mapping"

export interface MappedCategory {
  level0: string
  level1: string
  level2: string
  level3: string
  masukOee: boolean
  matchedKeywords: string[]
}

export function mapCategory(
  keterangan: string,
  stopKarena: string,
  customMappings?: CategoryMapping[],
): MappedCategory {
  const mappings = customMappings ?? CATEGORY_MAPPINGS
  const text = `${keterangan} ${stopKarena}`.toLowerCase()

  for (const mapping of mappings) {
    if (mapping.keywords.length === 0) continue
    const matched = mapping.keywords.filter((kw) =>
      text.includes(kw.toLowerCase()),
    )
    if (matched.length > 0) {
      return {
        level0: mapping.level0,
        level1: mapping.level1,
        level2: mapping.level2,
        level3: mapping.level3,
        masukOee: mapping.masukOee,
        matchedKeywords: matched,
      }
    }
  }

  const fallback = mappings.find((m) => m.keywords.length === 0)!
  return {
    level0: fallback.level0,
    level1: fallback.level1,
    level2: fallback.level2,
    level3: fallback.level3,
    masukOee: fallback.masukOee,
    matchedKeywords: [],
  }
}

export function getCategoryPath(mapped: MappedCategory): string {
  const parts = [mapped.level0, mapped.level1]
    .filter(Boolean)
  if (mapped.level2) parts.push(mapped.level2)
  if (mapped.level3) parts.push(mapped.level3)
  return parts.join(" > ")
}
