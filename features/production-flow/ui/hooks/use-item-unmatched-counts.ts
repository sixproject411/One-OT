"use client"

import { useEffect, useMemo, useState } from "react"
import type { Unsubscribe } from "firebase/firestore"

import {
  subscribeRpWaferItemsByMonth,
  subscribeRpWaferAwalItemsByMonth,
  subscribeLhpInputFgItemsByMonth,
  type ProductionItemsDocument,
} from "@/features/production-flow/data/master/production-items-firestore"
import {
  subscribeItemMappingGroups,
  type ItemMappingByLine,
} from "@/features/production-flow/data/item-mapping/item-mapping-by-line-firestore"
import { makeLineItemKey } from "@/features/production-flow/ui/components/item-database/shared"

export interface UnmatchedCounts {
  loading: boolean
  notMatched: number
  rpUnmatched: number
  rpAwalUnmatched: number
  lhpUnmatched: number
}

export function useItemUnmatchedCounts(
  projectId: string,
  monthKey: string,
): UnmatchedCounts {
  const [snapshot, setSnapshot] = useState<{
    key: string
    rpItems: ProductionItemsDocument | null
    rpAwalItems: ProductionItemsDocument | null
    lhpItems: ProductionItemsDocument | null
    mappings: ItemMappingByLine[]
  }>({ key: "", rpItems: null, rpAwalItems: null, lhpItems: null, mappings: [] })

  const activeKey = projectId && monthKey ? `${projectId}:${monthKey}` : ""

  useEffect(() => {
    if (!activeKey) return

    let rp: ProductionItemsDocument | null = null
    let rpAwal: ProductionItemsDocument | null = null
    let lhp: ProductionItemsDocument | null = null
    let mappings: ItemMappingByLine[] = []
    let rpReady = false
    let rpAwalReady = false
    let lhpReady = false
    let mappingsReady = false
    let isStale = false

    const tryPublish = () => {
      if (isStale) return
      if (!(rpReady && rpAwalReady && lhpReady && mappingsReady)) return
      setSnapshot({ key: activeKey, rpItems: rp, rpAwalItems: rpAwal, lhpItems: lhp, mappings })
    }

    const unsubs: Unsubscribe[] = [
      subscribeRpWaferItemsByMonth(
        projectId,
        monthKey,
        (data) => { rp = data; rpReady = true; tryPublish() },
        () => { rp = null; rpReady = true; tryPublish() },
      ),
      subscribeRpWaferAwalItemsByMonth(
        projectId,
        monthKey,
        (data) => { rpAwal = data; rpAwalReady = true; tryPublish() },
        () => { rpAwal = null; rpAwalReady = true; tryPublish() },
      ),
      subscribeLhpInputFgItemsByMonth(
        projectId,
        monthKey,
        (data) => { lhp = data; lhpReady = true; tryPublish() },
        () => { lhp = null; lhpReady = true; tryPublish() },
      ),
      subscribeItemMappingGroups(projectId, monthKey, (data) => {
        mappings = data; mappingsReady = true; tryPublish()
      }),
    ]

    return () => {
      isStale = true
      unsubs.forEach((u) => u())
    }
  }, [activeKey, projectId, monthKey])

  const loading = Boolean(activeKey) && snapshot.key !== activeKey

  const counts = useMemo(() => {
    if (loading || !activeKey) {
      return { notMatched: 0, rpUnmatched: 0, rpAwalUnmatched: 0, lhpUnmatched: 0 }
    }

    const { rpItems, rpAwalItems, lhpItems, mappings } = snapshot

    const rpKeys = new Set<string>()
    const rpAwalKeys = new Set<string>()
    const lhpKeys = new Set<string>()

    const addItem = (set: Set<string>, doc: ProductionItemsDocument | null) => {
      if (!doc?.items) return
      for (const item of doc.items) {
        for (const line of item.lines) {
          set.add(makeLineItemKey(line, item.itemNo))
        }
      }
    }

    addItem(rpKeys, rpItems)
    addItem(rpAwalKeys, rpAwalItems)
    addItem(lhpKeys, lhpItems)

    const rpMatched = new Set<string>()
    const rpAwalMatched = new Set<string>()
    const lhpMatched = new Set<string>()
    const rpRegistered = new Set<string>()
    const rpAwalRegistered = new Set<string>()
    const lhpRegistered = new Set<string>()

    for (const m of mappings) {
      if (m.rpItemNos.length > 0 && m.lhpItemNos.length > 0) {
        m.rpItemNos.forEach((no) => rpMatched.add(makeLineItemKey(m.lineCode, no)))
      }
      if (m.rpItemNos.length > 0 && m.lhpItemNos.length === 0) {
        m.rpItemNos.forEach((no) => rpRegistered.add(makeLineItemKey(m.lineCode, no)))
      }
      if (m.rpAwalItemNos.length > 0 && m.lhpItemNos.length > 0) {
        m.rpAwalItemNos.forEach((no) => rpAwalMatched.add(makeLineItemKey(m.lineCode, no)))
      }
      if (m.rpAwalItemNos.length > 0 && m.lhpItemNos.length === 0) {
        m.rpAwalItemNos.forEach((no) => rpAwalRegistered.add(makeLineItemKey(m.lineCode, no)))
      }
      if ((m.rpItemNos.length > 0 || m.rpAwalItemNos.length > 0) && m.lhpItemNos.length > 0) {
        m.lhpItemNos.forEach((no) => lhpMatched.add(makeLineItemKey(m.lineCode, no)))
      }
      if (m.rpItemNos.length === 0 && m.rpAwalItemNos.length === 0 && m.lhpItemNos.length > 0) {
        m.lhpItemNos.forEach((no) => lhpRegistered.add(makeLineItemKey(m.lineCode, no)))
      }
    }

    const rpUnmatched = Math.max(0, rpKeys.size - rpMatched.size - rpRegistered.size)
    const rpAwalUnmatched = Math.max(0, rpAwalKeys.size - rpAwalMatched.size - rpAwalRegistered.size)
    const lhpUnmatched = Math.max(0, lhpKeys.size - lhpMatched.size - lhpRegistered.size)

    return {
      notMatched: rpUnmatched + rpAwalUnmatched + lhpUnmatched,
      rpUnmatched,
      rpAwalUnmatched,
      lhpUnmatched,
    }
  }, [loading, activeKey, snapshot])

  return { loading, ...counts }
}
