"use client"

import { useEffect, useMemo, useState } from "react"
import { PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core"
import { toast } from "sonner"
import { useAuth } from "@/lib/firebase/auth-context"
import {
  addItemMappingByLine,
  deleteAllItemMappingsByLine,
  deleteItemMappingByLine,
  updateItemMappingsByLineBatch,
  type ItemMappingByLine,
} from "@/features/production-flow/data/item-mapping-by-line-firestore"
import {
  subscribeLhpInputFgByMonth,
  type LhpInputFgSavedDocument,
} from "@/features/production-flow/data/lhp-input-fg-firestore"
import {
  subscribeRpWaferAwalByMonth,
  type RpWaferAwalSavedDocument,
} from "@/features/production-flow/data/rp-wafer-awal-firestore"
import {
  subscribeRpWaferByMonth,
  type RpWaferSavedDocument,
} from "@/features/production-flow/data/rp-wafer-firestore"
import {
  buildQtyByLineItemMap,
  codeSimilarity,
  confidenceFromScore,
  getNormalizedItemLines,
  itemHasLine,
  makeLineItemKey,
  maxWeightAssignments,
  nameSimilarity,
  normalizeLineCode,
  pairScore,
  parseCutoffDay,
} from "./shared"
import { runBulkMapping } from "./bulk-mapping"
import { appendManualDraftRow, getItemShortLabel as getShortLabel } from "./draft-helpers"
import { MappingEditorView } from "./mapping-editor-view"
import type {
  AutoMatchMode,
  AutoDraftLine,
  AutoDraftRow,
  AutoMatchSuggestion,
  MappingDnDChipMeta,
  MappingDnDSlotMeta,
  MappingSlotType,
  ProductionItem,
} from "./types"

export function MappingEditor({
  projectId,
  reportMonthKey,
  rpUpdateItems,
  rpAwalItems,
  lhpItems,
  mappings,
}: {
  projectId: string
  reportMonthKey: string
  rpUpdateItems: ProductionItem[]
  rpAwalItems: ProductionItem[]
  lhpItems: ProductionItem[]
  mappings: ItemMappingByLine[]
}) {
  const { user } = useAuth()
  const [selectedRpUpdate, setSelectedRpUpdate] = useState("")
  const [selectedRpAwal, setSelectedRpAwal] = useState("")
  const [selectedLhp, setSelectedLhp] = useState("")
  const [manualLine, setManualLine] = useState("")
  const [isAdding, setIsAdding] = useState(false)
  const [bulkInput, setBulkInput] = useState("")
  const [isBulkAdding, setIsBulkAdding] = useState(false)
  const [autoSuggestions, setAutoSuggestions] = useState<AutoMatchSuggestion[]>([])
  const [autoDraftLines, setAutoDraftLines] = useState<Record<string, AutoDraftLine>>({})
  const [selectedAutoLine, setSelectedAutoLine] = useState<string>("all")
  const [autoMatchMode, setAutoMatchMode] = useState<AutoMatchMode>("with-lhp")
  const [cutoffInput, setCutoffInput] = useState("")
  const [isGeneratingAuto, setIsGeneratingAuto] = useState(false)
  const [isApplyingAuto, setIsApplyingAuto] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [isDeletingAllMappings, setIsDeletingAllMappings] = useState(false)
  const [selectedMappingLine, setSelectedMappingLine] = useState<string>("all")
  const [isSavingMappingDnD, setIsSavingMappingDnD] = useState(false)
  const [rpUpdateLatest, setRpUpdateLatest] = useState<RpWaferSavedDocument | null>(null)
  const [rpAwalLatest, setRpAwalLatest] = useState<RpWaferAwalSavedDocument | null>(null)
  const [lhpLatest, setLhpLatest] = useState<LhpInputFgSavedDocument | null>(null)

  const mappedRpUpdateLineKeys = useMemo(
    () => new Set(mappings.filter((m) => m.rpItemNo).map((m) => makeLineItemKey(m.lineCode, m.rpItemNo))),
    [mappings],
  )
  const mappedRpAwalLineKeys = useMemo(
    () => new Set(mappings.filter((m) => m.rpAwalItemNo).map((m) => makeLineItemKey(m.lineCode, m.rpAwalItemNo))),
    [mappings],
  )
  const mappedLhpLineKeys = useMemo(
    () => new Set(mappings.filter((m) => m.lhpItemNo).map((m) => makeLineItemKey(m.lineCode, m.lhpItemNo))),
    [mappings],
  )

  const availableRpUpdate = rpUpdateItems
  const availableRpAwal = rpAwalItems
  const availableLhp = lhpItems

  const rpUpdateItemByCode = useMemo(
    () => new Map(rpUpdateItems.map((item) => [item.itemNo.trim().toUpperCase(), item])),
    [rpUpdateItems],
  )
  const rpAwalItemByCode = useMemo(
    () => new Map(rpAwalItems.map((item) => [item.itemNo.trim().toUpperCase(), item])),
    [rpAwalItems],
  )
  const lhpItemByCode = useMemo(
    () => new Map(lhpItems.map((item) => [item.itemNo.trim().toUpperCase(), item])),
    [lhpItems],
  )

  const sortedMappings = useMemo(
    () => [...mappings].sort((a, b) => {
      const lineA = a.lineCode ?? "zzz"
      const lineB = b.lineCode ?? "zzz"
      const lineCmp = lineA.localeCompare(lineB, undefined, { numeric: true })
      if (lineCmp !== 0) return lineCmp

      const rankA = a.rpItemNo && a.rpAwalItemNo && a.lhpItemNo ? 0 : (a.rpItemNo || a.rpAwalItemNo) && a.lhpItemNo ? 1 : (a.rpItemNo || a.rpAwalItemNo) ? 2 : 3
      const rankB = b.rpItemNo && b.rpAwalItemNo && b.lhpItemNo ? 0 : (b.rpItemNo || b.rpAwalItemNo) && b.lhpItemNo ? 1 : (b.rpItemNo || b.rpAwalItemNo) ? 2 : 3
      if (rankA !== rankB) return rankA - rankB

      const codeA = a.rpItemNo || a.rpAwalItemNo || a.lhpItemNo
      const codeB = b.rpItemNo || b.rpAwalItemNo || b.lhpItemNo
      return codeA.localeCompare(codeB)
    }),
    [mappings],
  )

  const autoSummary = useMemo(() => {
    const high = autoSuggestions.filter((suggestion) => suggestion.confidence === "high").length
    const medium = autoSuggestions.filter((suggestion) => suggestion.confidence === "medium").length
    const low = autoSuggestions.filter((suggestion) => suggestion.confidence === "low").length
    return { high, medium, low }
  }, [autoSuggestions])

  const autoLineOptions = useMemo(() => {
    const lineSet = new Set<string>()
    for (const item of [...availableRpAwal, ...availableRpUpdate, ...availableLhp]) {
      const normalizedLines = getNormalizedItemLines(item)
      normalizedLines.forEach((line) => lineSet.add(line))
    }
    return Array.from(lineSet).sort((left, right) => left.localeCompare(right, undefined, { numeric: true }))
  }, [availableLhp, availableRpAwal, availableRpUpdate])

  const mappingLineOptions = useMemo(
    () => Array.from(new Set(sortedMappings.map((mapping) => mapping.lineCode).filter(Boolean))).sort((left, right) => left.localeCompare(right, undefined, { numeric: true })),
    [sortedMappings],
  )

  const manualLineOptions = autoLineOptions

  const availableRpAwalManual = useMemo(
    () =>
      manualLine
        ? availableRpAwal.filter(
            (item) =>
              itemHasLine(item, manualLine)
              && !mappedRpAwalLineKeys.has(makeLineItemKey(manualLine, item.itemNo)),
          )
        : availableRpAwal,
    [availableRpAwal, manualLine, mappedRpAwalLineKeys],
  )

  const availableRpUpdateManual = useMemo(
    () =>
      manualLine
        ? availableRpUpdate.filter(
            (item) =>
              itemHasLine(item, manualLine)
              && !mappedRpUpdateLineKeys.has(makeLineItemKey(manualLine, item.itemNo)),
          )
        : availableRpUpdate,
    [availableRpUpdate, manualLine, mappedRpUpdateLineKeys],
  )

  const availableLhpManual = useMemo(
    () =>
      manualLine
        ? availableLhp.filter(
            (item) =>
              itemHasLine(item, manualLine)
              && !mappedLhpLineKeys.has(makeLineItemKey(manualLine, item.itemNo)),
          )
        : availableLhp,
    [availableLhp, manualLine, mappedLhpLineKeys],
  )

  const autoDraftLineEntries = useMemo(
    () => Object.entries(autoDraftLines).sort(([left], [right]) => left.localeCompare(right, undefined, { numeric: true })),
    [autoDraftLines],
  )

  useEffect(() => {
    if (
      selectedAutoLine !== "all"
      && !autoLineOptions.includes(selectedAutoLine)
    ) {
      setSelectedAutoLine("all")
    }
  }, [autoLineOptions, selectedAutoLine])

  useEffect(() => {
    if (selectedMappingLine !== "all" && !mappingLineOptions.includes(selectedMappingLine)) {
      setSelectedMappingLine("all")
    }
  }, [mappingLineOptions, selectedMappingLine])

  useEffect(() => {
    if (!reportMonthKey) {
      setRpUpdateLatest(null)
      setRpAwalLatest(null)
      setLhpLatest(null)
      return () => {}
    }

    const unsubRpUpdate = subscribeRpWaferByMonth(
      projectId,
      reportMonthKey,
      (data) => setRpUpdateLatest(data),
      () => setRpUpdateLatest(null),
    )
    const unsubRpAwal = subscribeRpWaferAwalByMonth(
      projectId,
      reportMonthKey,
      (data) => setRpAwalLatest(data),
      () => setRpAwalLatest(null),
    )
    const unsubLhp = subscribeLhpInputFgByMonth(
      projectId,
      reportMonthKey,
      (data) => setLhpLatest(data),
      () => setLhpLatest(null),
    )

    return () => {
      unsubRpUpdate()
      unsubRpAwal()
      unsubLhp()
    }
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!manualLine && manualLineOptions.length > 0) {
      setManualLine(manualLineOptions[0])
      return
    }
    if (manualLine && !manualLineOptions.includes(manualLine)) {
      setManualLine(manualLineOptions[0] ?? "")
      return
    }
    if (manualLine) {
      if (selectedRpAwal && !itemHasLine(rpAwalItems.find((item) => item.itemNo === selectedRpAwal) ?? { itemNo: "", item: "", lines: [] }, manualLine)) {
        setSelectedRpAwal("")
      }
      if (selectedRpUpdate && !itemHasLine(rpUpdateItems.find((item) => item.itemNo === selectedRpUpdate) ?? { itemNo: "", item: "", lines: [] }, manualLine)) {
        setSelectedRpUpdate("")
      }
      if (selectedLhp && !itemHasLine(lhpItems.find((item) => item.itemNo === selectedLhp) ?? { itemNo: "", item: "", lines: [] }, manualLine)) {
        setSelectedLhp("")
      }
    }
  }, [
    lhpItems,
    manualLine,
    manualLineOptions,
    rpAwalItems,
    rpUpdateItems,
    selectedLhp,
    selectedRpAwal,
    selectedRpUpdate,
  ])

  const cutoffDay = useMemo(() => parseCutoffDay(cutoffInput), [cutoffInput])

  const rpUpdateQtyMap = useMemo(
    () => buildQtyByLineItemMap(rpUpdateLatest?.aoa ?? [], cutoffDay),
    [cutoffDay, rpUpdateLatest?.aoa],
  )
  const rpAwalQtyMap = useMemo(
    () => buildQtyByLineItemMap(rpAwalLatest?.aoa ?? [], cutoffDay),
    [cutoffDay, rpAwalLatest?.aoa],
  )
  const lhpQtyMap = useMemo(
    () => buildQtyByLineItemMap(lhpLatest?.aoa ?? [], cutoffDay),
    [cutoffDay, lhpLatest?.aoa],
  )

  function getChipQty(type: "rpAwal" | "rpUpdate" | "lhp", lineCode: string, itemNo: string): number | null {
    const key = makeLineItemKey(lineCode, itemNo)
    if (type === "rpAwal") return rpAwalQtyMap.get(key) ?? null
    if (type === "rpUpdate") return rpUpdateQtyMap.get(key) ?? null
    return lhpQtyMap.get(key) ?? null
  }

  const selectedAutoSuggestions = useMemo(
    () => autoDraftLineEntries.flatMap(([, lineDraft]) =>
      lineDraft.rows
        .filter((row) => row.rpAwalItemNo || row.rpUpdateItemNo || row.lhpItemNo)
        .map((row) => {
          const rpAwal = row.rpAwalItemNo ? rpAwalItems.find((item) => item.itemNo === row.rpAwalItemNo) ?? null : null
          const rpUpdate = row.rpUpdateItemNo ? rpUpdateItems.find((item) => item.itemNo === row.rpUpdateItemNo) ?? null : null
          const lhp = row.lhpItemNo ? lhpItems.find((item) => item.itemNo === row.lhpItemNo) ?? null : null
          return {
            id: row.id,
            line: lineDraft.line,
            rpAwal,
            rpUpdate,
            lhp,
            score: row.score,
            confidence: row.confidence,
            reasons: row.reasons,
          } satisfies AutoMatchSuggestion
        }),
    ),
    [autoDraftLineEntries, lhpItems, rpAwalItems, rpUpdateItems],
  )

  function buildAutoSuggestionsForLine(
    lineCode: string,
    usedRpAwalGlobal: Set<string>,
    usedRpUpdateGlobal: Set<string>,
    usedLhpGlobal: Set<string>,
  ): AutoMatchSuggestion[] {
    const rpAwalPool = availableRpAwal.filter(
      (item) =>
        itemHasLine(item, lineCode)
        && !mappedRpAwalLineKeys.has(makeLineItemKey(lineCode, item.itemNo))
        && !usedRpAwalGlobal.has(makeLineItemKey(lineCode, item.itemNo)),
    )
    const rpUpdatePool = availableRpUpdate.filter(
      (item) =>
        itemHasLine(item, lineCode)
        && !mappedRpUpdateLineKeys.has(makeLineItemKey(lineCode, item.itemNo))
        && !usedRpUpdateGlobal.has(makeLineItemKey(lineCode, item.itemNo)),
    )
    const lhpPool = availableLhp.filter(
      (item) =>
        itemHasLine(item, lineCode)
        && !mappedLhpLineKeys.has(makeLineItemKey(lineCode, item.itemNo))
        && !usedLhpGlobal.has(makeLineItemKey(lineCode, item.itemNo)),
    )

    if (autoMatchMode === "plan-only") {
      if (rpAwalPool.length === 0 || rpUpdatePool.length === 0) {
        return []
      }

      const assignments = maxWeightAssignments(
        rpAwalPool.map((rpAwal) => rpUpdatePool.map((rpUpdate) => pairScore(rpAwal, rpUpdate, "rp-rp"))),
      )

      const suggestions: AutoMatchSuggestion[] = []
      assignments.forEach(([awalIndex, updateIndex]) => {
        const rpAwal = rpAwalPool[awalIndex]
        const rpUpdate = rpUpdatePool[updateIndex]
        if (!rpAwal || !rpUpdate) return

        const score = pairScore(rpAwal, rpUpdate, "rp-rp")
        if (score < 0.42) return

        const reasons: string[] = [`Strict LINE ${lineCode}`, "Mode tanpa LHP (RP Awal ↔ RP Update)"]
        if (codeSimilarity(rpAwal.itemNo, rpUpdate.itemNo) >= 0.99) {
          reasons.push("Kode RP Awal dan RP Update sama")
        }
        if (nameSimilarity(rpAwal.item, rpUpdate.item) >= 0.52) {
          reasons.push("Nama RP Awal dan RP Update mirip")
        }

        suggestions.push({
          id: `${lineCode}__${rpAwal.itemNo}__${rpUpdate.itemNo}__plan-only`,
          line: lineCode,
          rpAwal,
          rpUpdate,
          lhp: null,
          score,
          confidence: confidenceFromScore(score),
          reasons,
        })

        usedRpAwalGlobal.add(makeLineItemKey(lineCode, rpAwal.itemNo))
        usedRpUpdateGlobal.add(makeLineItemKey(lineCode, rpUpdate.itemNo))
      })

      return suggestions.sort((left, right) => right.score - left.score)
    }

    if (lhpPool.length === 0 || (rpAwalPool.length === 0 && rpUpdatePool.length === 0)) {
      return []
    }

    const awalToUpdate =
      rpAwalPool.length > 0 && rpUpdatePool.length > 0
        ? maxWeightAssignments(
            rpAwalPool.map((rpAwal) => rpUpdatePool.map((rpUpdate) => pairScore(rpAwal, rpUpdate, "rp-rp"))),
          )
        : []

    const updateByAwal = new Map<number, number>()
    const usedUpdateIndexes = new Set<number>()
    awalToUpdate.forEach(([awalIndex, updateIndex]) => {
      updateByAwal.set(awalIndex, updateIndex)
      usedUpdateIndexes.add(updateIndex)
    })

    const planPairs: Array<{ rpAwal: ProductionItem | null; rpUpdate: ProductionItem | null; planScore: number }> = []
    rpAwalPool.forEach((rpAwal, awalIndex) => {
      const updateIndex = updateByAwal.get(awalIndex)
      const rpUpdate = updateIndex !== undefined ? rpUpdatePool[updateIndex] : null
      const planScore = rpUpdate ? pairScore(rpAwal, rpUpdate, "rp-rp") : 0
      planPairs.push({ rpAwal, rpUpdate, planScore })
    })
    rpUpdatePool.forEach((rpUpdate, updateIndex) => {
      if (!usedUpdateIndexes.has(updateIndex)) {
        planPairs.push({ rpAwal: null, rpUpdate, planScore: 0 })
      }
    })

    const lhpToPlanAssignments = maxWeightAssignments(
      lhpPool.map((lhp) =>
        planPairs.map((planPair) => {
          const scoreAwalLhp = planPair.rpAwal ? pairScore(planPair.rpAwal, lhp, "rp-lhp") : 0
          const scoreUpdateLhp = planPair.rpUpdate ? pairScore(planPair.rpUpdate, lhp, "rp-lhp") : 0
          const score =
            scoreAwalLhp * (planPair.rpAwal ? 0.45 : 0) +
            scoreUpdateLhp * (planPair.rpUpdate ? 0.45 : 0) +
            planPair.planScore * (planPair.rpAwal && planPair.rpUpdate ? 0.1 : 0)
          return score
        }),
      ),
    )

    const suggestions: AutoMatchSuggestion[] = []
    lhpToPlanAssignments.forEach(([lhpIndex, pairIndex]) => {
      const lhp = lhpPool[lhpIndex]
      const pair = planPairs[pairIndex]
      if (!lhp || !pair) return

      const scoreAwalLhp = pair.rpAwal ? pairScore(pair.rpAwal, lhp, "rp-lhp") : 0
      const scoreUpdateLhp = pair.rpUpdate ? pairScore(pair.rpUpdate, lhp, "rp-lhp") : 0
      const score =
        scoreAwalLhp * (pair.rpAwal ? 0.45 : 0) +
        scoreUpdateLhp * (pair.rpUpdate ? 0.45 : 0) +
        pair.planScore * (pair.rpAwal && pair.rpUpdate ? 0.1 : 0)

      if (score < 0.38) return

      const reasons: string[] = [`Strict LINE ${lineCode}`]
      if (pair.rpAwal && pair.rpUpdate && codeSimilarity(pair.rpAwal.itemNo, pair.rpUpdate.itemNo) >= 0.99) {
        reasons.push("Kode RP Awal dan RP Update sama")
      }
      if (pair.rpAwal && nameSimilarity(pair.rpAwal.item, lhp.item) >= 0.52) {
        reasons.push("Nama RP Awal dan LHP mirip")
      }
      if (pair.rpUpdate && nameSimilarity(pair.rpUpdate.item, lhp.item) >= 0.52) {
        reasons.push("Nama RP Update dan LHP mirip")
      }

      suggestions.push({
        id: `${lineCode}__${pair.rpAwal?.itemNo ?? ""}__${pair.rpUpdate?.itemNo ?? ""}__${lhp.itemNo}`,
        line: lineCode,
        rpAwal: pair.rpAwal,
        rpUpdate: pair.rpUpdate,
        lhp,
        score,
        confidence: confidenceFromScore(score),
        reasons,
      })

      if (pair.rpAwal) usedRpAwalGlobal.add(makeLineItemKey(lineCode, pair.rpAwal.itemNo))
      if (pair.rpUpdate) usedRpUpdateGlobal.add(makeLineItemKey(lineCode, pair.rpUpdate.itemNo))
      usedLhpGlobal.add(makeLineItemKey(lineCode, lhp.itemNo))
    })

    return suggestions.sort((left, right) => right.score - left.score)
  }

  function buildAutoSuggestions(): AutoMatchSuggestion[] {
    const usedRpAwalGlobal = new Set<string>()
    const usedRpUpdateGlobal = new Set<string>()
    const usedLhpGlobal = new Set<string>()
    const targetLines = selectedAutoLine === "all" ? autoLineOptions : [selectedAutoLine]

    const suggestions: AutoMatchSuggestion[] = []
    for (const lineCode of targetLines) {
      if (!lineCode) continue
      const lineSuggestions = buildAutoSuggestionsForLine(
        lineCode,
        usedRpAwalGlobal,
        usedRpUpdateGlobal,
        usedLhpGlobal,
      )
      suggestions.push(...lineSuggestions)
    }

    return suggestions.slice(0, 120)
  }

  function buildDraftLinesFromSuggestions(suggestions: AutoMatchSuggestion[]): Record<string, AutoDraftLine> {
    const byLine = new Map<string, AutoMatchSuggestion[]>()
    const targetLines = selectedAutoLine === "all" ? autoLineOptions : [selectedAutoLine]
    targetLines.forEach((lineCode) => {
      if (lineCode) byLine.set(lineCode, [])
    })

    suggestions.forEach((suggestion) => {
      const list = byLine.get(suggestion.line) ?? []
      list.push(suggestion)
      byLine.set(suggestion.line, list)
    })

    const draft: Record<string, AutoDraftLine> = {}
    for (const [line, lineSuggestions] of byLine.entries()) {
      const rows: AutoDraftRow[] = lineSuggestions.map((suggestion, index) => ({
        id: `${line}::row-${index + 1}`,
        rpAwalItemNo: suggestion.rpAwal?.itemNo ?? null,
        rpUpdateItemNo: suggestion.rpUpdate?.itemNo ?? null,
        lhpItemNo: suggestion.lhp?.itemNo ?? null,
        score: suggestion.score,
        confidence: suggestion.confidence,
        reasons: suggestion.reasons,
      }))

      const usedAwal = new Set(
        rows
          .map((row) => row.rpAwalItemNo)
          .filter((value): value is string => Boolean(value))
          .map((itemNo) => makeLineItemKey(line, itemNo)),
      )
      const usedUpdate = new Set(
        rows
          .map((row) => row.rpUpdateItemNo)
          .filter((value): value is string => Boolean(value))
          .map((itemNo) => makeLineItemKey(line, itemNo)),
      )
      const usedLhp = new Set(
        rows
          .map((row) => row.lhpItemNo)
          .filter((value): value is string => Boolean(value))
          .map((itemNo) => makeLineItemKey(line, itemNo)),
      )

      const selectPoolItems = (
        items: ProductionItem[],
        used: Set<string>,
        mapped: Set<string>,
      ): string[] => {
        return items
          .filter((item) => {
            const lineItemKey = makeLineItemKey(line, item.itemNo)
            if (used.has(lineItemKey)) return false
            if (mapped.has(lineItemKey)) return false
            return itemHasLine(item, line)
          })
          .map((item) => item.itemNo)
      }

      const poolAwal = selectPoolItems(availableRpAwal, usedAwal, mappedRpAwalLineKeys)
      const poolUpdate = selectPoolItems(availableRpUpdate, usedUpdate, mappedRpUpdateLineKeys)
      const poolLhp = selectPoolItems(availableLhp, usedLhp, mappedLhpLineKeys)

      const totalPoolCount = poolAwal.length + poolUpdate.length + poolLhp.length
      if (rows.length === 0 && totalPoolCount > 0) {
        rows.push({
          id: `${line}::manual-${Date.now()}-${Math.random().toString(16).slice(2)}`,
          rpAwalItemNo: null,
          rpUpdateItemNo: null,
          lhpItemNo: null,
          score: 0,
          confidence: "low",
          reasons: ["Baris manual"],
        })
      }

      if (rows.length === 0 && totalPoolCount === 0) {
        continue
      }

      draft[line] = {
        line,
        rows,
        pool: {
          rpAwal: poolAwal,
          rpUpdate: poolUpdate,
          lhp: poolLhp,
        },
      }
    }

    return draft
  }

  function moveItemBetweenSlots(
    lineDraft: AutoDraftLine,
    source: { area: "pool" | "slot"; type: "rpAwal" | "rpUpdate" | "lhp"; rowId?: string },
    target: { area: "pool" | "slot"; type: "rpAwal" | "rpUpdate" | "lhp"; rowId?: string },
    itemNo: string,
  ): AutoDraftLine {
    if (source.type !== target.type) return lineDraft
    const key = source.type
    const next: AutoDraftLine = {
      ...lineDraft,
      rows: lineDraft.rows.map((row) => ({ ...row })),
      pool: {
        rpAwal: [...lineDraft.pool.rpAwal],
        rpUpdate: [...lineDraft.pool.rpUpdate],
        lhp: [...lineDraft.pool.lhp],
      },
    }

    const field = key === "rpAwal" ? "rpAwalItemNo" : key === "rpUpdate" ? "rpUpdateItemNo" : "lhpItemNo"

    if (source.area === "pool") {
      next.pool[key] = next.pool[key].filter((value) => value !== itemNo)
    } else if (source.rowId) {
      const sourceRow = next.rows.find((row) => row.id === source.rowId)
      if (sourceRow) {
        sourceRow[field] = null
      }
    }

    if (target.area === "pool") {
      if (!next.pool[key].includes(itemNo)) next.pool[key].push(itemNo)
    } else if (target.rowId) {
      const targetRow = next.rows.find((row) => row.id === target.rowId)
      if (targetRow) {
        const existing = targetRow[field]
        if (existing && existing !== itemNo) {
          if (source.area === "slot" && source.rowId) {
            const sourceRow = next.rows.find((row) => row.id === source.rowId)
            if (sourceRow) {
              sourceRow[field] = existing
            } else if (!next.pool[key].includes(existing)) {
              next.pool[key].push(existing)
            }
          } else if (!next.pool[key].includes(existing)) {
            next.pool[key].push(existing)
          }
        }
        targetRow[field] = itemNo
      }
    }

    return next
  }

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  function handleAutoDraftDragEnd(event: DragEndEvent): void {
    const { active, over } = event
    if (!over) return
    const activeData = active.data.current as
      | { line: string; area: "pool" | "slot"; type: "rpAwal" | "rpUpdate" | "lhp"; rowId?: string; itemNo: string }
      | undefined
    const overData = over.data.current as
      | { line: string; area: "pool" | "slot"; type: "rpAwal" | "rpUpdate" | "lhp"; rowId?: string }
      | undefined
    if (!activeData || !overData) return
    if (activeData.line !== overData.line) return
    if (activeData.type !== overData.type) return

    setAutoDraftLines((prev) => {
      const lineDraft = prev[activeData.line]
      if (!lineDraft) return prev
      const updatedLine = moveItemBetweenSlots(
        lineDraft,
        { area: activeData.area, type: activeData.type, rowId: activeData.rowId },
        { area: overData.area, type: overData.type, rowId: overData.rowId },
        activeData.itemNo,
      )
      return {
        ...prev,
        [activeData.line]: updatedLine,
      }
    })
  }

  function getSlotPair(
    mapping: ItemMappingByLine,
    slot: MappingSlotType,
  ): { itemNo: string; itemName: string } {
    if (slot === "rpAwal") {
      return { itemNo: mapping.rpAwalItemNo ?? "", itemName: mapping.rpAwalItemName ?? "" }
    }
    if (slot === "rpUpdate") {
      return { itemNo: mapping.rpItemNo ?? "", itemName: mapping.rpItemName ?? "" }
    }
    return { itemNo: mapping.lhpItemNo ?? "", itemName: mapping.lhpItemName ?? "" }
  }

  function toSlotPatch(
    slot: MappingSlotType,
    pair: { itemNo: string; itemName: string },
  ) {
    if (slot === "rpAwal") {
      return {
        rpAwalItemNo: pair.itemNo,
        rpAwalItemName: pair.itemName,
      }
    }
    if (slot === "rpUpdate") {
      return {
        rpItemNo: pair.itemNo,
        rpItemName: pair.itemName,
      }
    }
    return {
      lhpItemNo: pair.itemNo,
      lhpItemName: pair.itemName,
    }
  }

  async function handleMappingListDragEnd(event: DragEndEvent): Promise<void> {
    if (!user || selectedMappingLine === "all" || isSavingMappingDnD) return

    const { active, over } = event
    if (!over) return

    const activeData = active.data.current as MappingDnDChipMeta | undefined
    const overData = over.data.current as MappingDnDSlotMeta | undefined
    if (!activeData || !overData) return
    if (activeData.kind !== "mapping-chip" || overData.kind !== "mapping-slot") return
    if (activeData.slot !== overData.slot) return
    if (activeData.mappingId === overData.mappingId) return
    if (activeData.lineCode !== overData.lineCode) return
    if (activeData.lineCode !== selectedMappingLine || overData.lineCode !== selectedMappingLine) return

    const sourceMapping = mappings.find((mapping) => mapping.id === activeData.mappingId)
    const targetMapping = mappings.find((mapping) => mapping.id === overData.mappingId)
    if (!sourceMapping || !targetMapping) return

    const sourcePair = getSlotPair(sourceMapping, activeData.slot)
    const targetPair = getSlotPair(targetMapping, overData.slot)
    if (!sourcePair.itemNo) return

    setIsSavingMappingDnD(true)
    try {
      if (targetPair.itemNo) {
        await updateItemMappingsByLineBatch(projectId, [
          {
            id: sourceMapping.id,
            patch: toSlotPatch(activeData.slot, targetPair),
          },
          {
            id: targetMapping.id,
            patch: toSlotPatch(overData.slot, sourcePair),
          },
        ])
        toast.success("Pasangan mapping ditukar")
      } else {
        await updateItemMappingsByLineBatch(projectId, [
          {
            id: sourceMapping.id,
            patch: toSlotPatch(activeData.slot, { itemNo: "", itemName: "" }),
          },
          {
            id: targetMapping.id,
            patch: toSlotPatch(overData.slot, sourcePair),
          },
        ])
        toast.success("Item dipindahkan ke pasangan baru")
      }
    } catch {
      toast.error("Gagal memperbarui mapping via drag & drop")
    } finally {
      setIsSavingMappingDnD(false)
    }
  }

  async function handleGenerateAutoMatch() {
    setIsGeneratingAuto(true)
    try {
      const suggestions = buildAutoSuggestions()
      const draftLines = buildDraftLinesFromSuggestions(suggestions)
      setAutoSuggestions(suggestions)
      setAutoDraftLines(draftLines)

      if (Object.keys(draftLines).length === 0) {
        toast.error("Semua item sudah terpasangkan, tidak ada yang bisa dimatch")
      } else if (suggestions.length === 0) {
        toast.info("Tidak ada kandidat auto-match, silakan assign manual via drag & drop")
      } else {
        toast.success("Auto-match selesai", {
          description: `${suggestions.length} kandidat ditemukan`,
        })
      }
    } finally {
      setIsGeneratingAuto(false)
    }
  }

  async function handleApplyAutoMatch() {
    if (!user) return
    if (selectedAutoSuggestions.length === 0) {
      toast.error("Pilih minimal satu kandidat auto-match")
      return
    }

    setIsApplyingAuto(true)
    let added = 0
    try {
      for (const suggestion of selectedAutoSuggestions) {
        await addItemMappingByLine(projectId, {
          lineCode: suggestion.line,
          rpItemNo: suggestion.rpUpdate?.itemNo ?? "",
          rpItemName: suggestion.rpUpdate?.item ?? "",
          rpAwalItemNo: suggestion.rpAwal?.itemNo ?? "",
          rpAwalItemName: suggestion.rpAwal?.item ?? "",
          lhpItemNo: suggestion.lhp?.itemNo ?? "",
          lhpItemName: suggestion.lhp?.item ?? "",
        })
        added += 1
      }

      setAutoSuggestions([])
      setAutoDraftLines({})
      toast.success("Auto-match diterapkan", { description: `${added} mapping ditambahkan` })
    } catch {
      toast.error("Gagal menerapkan auto-match")
    } finally {
      setIsApplyingAuto(false)
    }
  }

  async function handleAdd() {
    if ((!selectedRpUpdate && !selectedRpAwal && !selectedLhp) || !user) return
    const rpUpdateItem = rpUpdateItems.find((i) => i.itemNo === selectedRpUpdate)
    const rpAwalItem = rpAwalItems.find((i) => i.itemNo === selectedRpAwal)
    const lhpItem = lhpItems.find((i) => i.itemNo === selectedLhp)

    setIsAdding(true)
    try {
      const lineCode = normalizeLineCode(manualLine)
      if (!lineCode) {
        toast.error("Pilih LINE manual terlebih dahulu")
        setIsAdding(false)
        return
      }
      const isDuplicateForLine =
        (rpUpdateItem?.itemNo ? mappedRpUpdateLineKeys.has(makeLineItemKey(lineCode, rpUpdateItem.itemNo)) : false)
        || (rpAwalItem?.itemNo ? mappedRpAwalLineKeys.has(makeLineItemKey(lineCode, rpAwalItem.itemNo)) : false)
        || (lhpItem?.itemNo ? mappedLhpLineKeys.has(makeLineItemKey(lineCode, lhpItem.itemNo)) : false)
      if (isDuplicateForLine) {
        toast.error(`Pasangan untuk LINE ${lineCode} sudah ada`)
        setIsAdding(false)
        return
      }
      await addItemMappingByLine(projectId, {
        lineCode,
        rpItemNo: rpUpdateItem?.itemNo ?? "",
        rpItemName: rpUpdateItem?.item ?? "",
        rpAwalItemNo: rpAwalItem?.itemNo ?? "",
        rpAwalItemName: rpAwalItem?.item ?? "",
        lhpItemNo: lhpItem?.itemNo ?? "",
        lhpItemName: lhpItem?.item ?? "",
      })
      setSelectedRpUpdate("")
      setSelectedRpAwal("")
      setSelectedLhp("")
      toast.success("Mapping berhasil ditambahkan")
    } catch {
      toast.error("Gagal menambahkan mapping")
    } finally {
      setIsAdding(false)
    }
  }

  async function handleDelete(id: string) {
    setDeletingId(id)
    try {
      await deleteItemMappingByLine(projectId, id)
      toast.success("Mapping dihapus")
    } catch {
      toast.error("Gagal menghapus mapping")
    } finally {
      setDeletingId(null)
    }
  }

  async function handleDeleteAllMappings() {
    if (!user) return
    if (mappings.length === 0) {
      toast.info("Tidak ada mapping untuk dihapus")
      return
    }

    setIsDeletingAllMappings(true)
    try {
      const result = await deleteAllItemMappingsByLine(projectId)
      toast.success("Semua mapping dihapus", {
        description: `${result.deletedCount} pasangan berhasil dihapus`,
      })
    } catch {
      toast.error("Gagal menghapus semua mapping")
    } finally {
      setIsDeletingAllMappings(false)
    }
  }

  async function handleBulkAdd() {
    if (!user) return

    setIsBulkAdding(true)
    try {
      const result = await runBulkMapping({
        bulkInput,
        projectId,
        mappedRpUpdateLineKeys,
        mappedRpAwalLineKeys,
        mappedLhpLineKeys,
        rpUpdateItemByCode,
        rpAwalItemByCode,
        lhpItemByCode,
      })

      if (result.shouldClearInput) {
        setBulkInput("")
      }
    } catch {
      toast.error("Gagal memproses bulk mapping")
    } finally {
      setIsBulkAdding(false)
    }
  }

  function getItemShortLabel(type: "rpAwal" | "rpUpdate" | "lhp", itemNo: string | null): string {
    return getShortLabel(type, itemNo, rpAwalItems, rpUpdateItems, lhpItems)
  }

  function handleAddAutoDraftRow(lineCode: string): void {
    setAutoDraftLines((prev) => appendManualDraftRow(prev, lineCode))
  }

  const canAdd = (!!selectedRpUpdate || !!selectedRpAwal || !!selectedLhp) && !isAdding

  const noItemsAtAll = rpUpdateItems.length === 0 && rpAwalItems.length === 0 && lhpItems.length === 0
  const mappingListDnDEnabled = Boolean(user) && selectedMappingLine !== "all" && !isSavingMappingDnD

  return (
    <MappingEditorView
      noItemsAtAll={noItemsAtAll}
      manualLine={manualLine}
      setManualLine={setManualLine}
      manualLineOptions={manualLineOptions}
      availableRpAwalManual={availableRpAwalManual}
      selectedRpAwal={selectedRpAwal}
      setSelectedRpAwal={setSelectedRpAwal}
      availableRpUpdateManual={availableRpUpdateManual}
      selectedRpUpdate={selectedRpUpdate}
      setSelectedRpUpdate={setSelectedRpUpdate}
      availableLhpManual={availableLhpManual}
      selectedLhp={selectedLhp}
      setSelectedLhp={setSelectedLhp}
      isAdding={isAdding}
      canAdd={canAdd}
      handleAdd={handleAdd}
      bulkInput={bulkInput}
      setBulkInput={setBulkInput}
      isBulkAdding={isBulkAdding}
      handleBulkAdd={handleBulkAdd}
      hasUser={Boolean(user)}
      selectedAutoLine={selectedAutoLine}
      setSelectedAutoLine={setSelectedAutoLine}
      autoMatchMode={autoMatchMode}
      setAutoMatchMode={setAutoMatchMode}
      autoLineOptions={autoLineOptions}
      cutoffInput={cutoffInput}
      setCutoffInput={setCutoffInput}
      isGeneratingAuto={isGeneratingAuto}
      handleGenerateAutoMatch={handleGenerateAutoMatch}
      isApplyingAuto={isApplyingAuto}
      handleApplyAutoMatch={handleApplyAutoMatch}
      selectedAutoSuggestions={selectedAutoSuggestions}
      autoDraftLineEntries={autoDraftLineEntries}
      autoSummary={autoSummary}
      sensors={sensors}
      handleAutoDraftDragEnd={handleAutoDraftDragEnd}
      handleAddAutoDraftRow={handleAddAutoDraftRow}
      getItemShortLabel={getItemShortLabel}
      getChipQty={getChipQty}
      cutoffDay={cutoffDay}
      mappings={mappings}
      sortedMappings={sortedMappings}
      selectedMappingLine={selectedMappingLine}
      setSelectedMappingLine={setSelectedMappingLine}
      mappingLineOptions={mappingLineOptions}
      mappingListDnDEnabled={mappingListDnDEnabled}
      isSavingMappingDnD={isSavingMappingDnD}
      handleMappingListDragEnd={handleMappingListDragEnd}
      deletingId={deletingId}
      handleDelete={handleDelete}
      isDeletingAllMappings={isDeletingAllMappings}
      handleDeleteAllMappings={handleDeleteAllMappings}
    />
  )
}
