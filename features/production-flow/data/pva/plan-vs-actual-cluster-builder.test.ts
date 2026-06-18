import { strict as assert } from "node:assert"

import fixture from "@/features/production-flow/data/__fixtures__/cluster-mapping-sample.json"
import type { ItemMappingByLine } from "@/features/production-flow/data/item-mapping/item-mapping-by-line-firestore"
import type { ItemMappingCluster } from "@/features/production-flow/data/item-mapping/item-mapping-cluster-firestore"
import {
  buildPlanVsActualClusterAoa,
  normalizeItemNo,
} from "@/features/production-flow/data/pva/plan-vs-actual-cluster-builder"
import type { CellValue } from "@/features/production-flow/ui/lib/shared/dashboard-utils"

const DEFAULT_OPTIONS = {
  hideAwalMeta: false,
  hideUpdateMeta: false,
  hideLhpMeta: false,
}

function createMapping(overrides: Partial<ItemMappingByLine>): ItemMappingByLine {
  return {
    id: overrides.id ?? "m-default",
    lineCode: overrides.lineCode ?? "01",
    groupName: overrides.groupName ?? "Group",
    rpItemNos: overrides.rpItemNos ?? [],
    rpItemNames: overrides.rpItemNames ?? [],
    rpItemNo: overrides.rpItemNo ?? "",
    rpItemName: overrides.rpItemName ?? "",
    rpLines: overrides.rpLines ?? [],
    rpAwalItemNos: overrides.rpAwalItemNos ?? [],
    rpAwalItemNames: overrides.rpAwalItemNames ?? [],
    rpAwalItemNo: overrides.rpAwalItemNo ?? "",
    rpAwalItemName: overrides.rpAwalItemName ?? "",
    rpAwalLines: overrides.rpAwalLines ?? [],
    lhpItemNos: overrides.lhpItemNos ?? [],
    lhpItemNames: overrides.lhpItemNames ?? [],
    lhpItemNo: overrides.lhpItemNo ?? "",
    lhpItemName: overrides.lhpItemName ?? "",
    lhpLines: overrides.lhpLines ?? [],
    monthKey: overrides.monthKey ?? "2026-02",
    createdAt: overrides.createdAt ?? null,
  }
}

function createCluster(overrides: Partial<ItemMappingCluster>): ItemMappingCluster {
  return {
    id: overrides.id ?? "c-default",
    lineCode: overrides.lineCode ?? "01",
    clusterName: overrides.clusterName ?? "Cluster Test",
    groupIds: overrides.groupIds ?? [],
    monthKey: overrides.monthKey ?? "2026-02",
    order: overrides.order ?? 0,
    createdAt: overrides.createdAt ?? null,
    updatedAt: overrides.updatedAt ?? null,
  }
}

function createMergedAoa(rows: CellValue[][]): CellValue[][] {
  return [...fixture.headers, ...rows]
}

function getSingleClusterRow(result: CellValue[][] | null): CellValue[] {
  assert.ok(result, "Expected clustered output to be non-null")
  assert.equal(result.length, 4, "Expected 3 headers + 1 clustered row")
  const row = result[3]
  assert.ok(row, "Expected clustered data row")
  return row
}

function testRpOnlyMatch(): void {
  const mergedAoa = createMergedAoa([fixture.rows.rpOnly])
  const mappings = [
    createMapping({ id: "m-rp-only", lineCode: "01", rpItemNo: "RP-ONLY", lhpItemNo: "" }),
  ]
  const clusters = [createCluster({ id: "c-rp-only", lineCode: "01", clusterName: "Cluster RP", groupIds: ["m-rp-only"] })]

  const result = buildPlanVsActualClusterAoa(mergedAoa, mappings, clusters, DEFAULT_OPTIONS)
  const row = getSingleClusterRow(result)

  assert.equal(row[0], "01")
  assert.equal(row[1], "Cluster RP")
  assert.equal(row[5], "—")
  assert.equal(row[7], 10)
}

function testLhpOnlyMatch(): void {
  const mergedAoa = createMergedAoa([fixture.rows.lhpOnly])
  const mappings = [
    createMapping({ id: "m-lhp-only", lineCode: "01", rpItemNo: "", lhpItemNo: "LHP-ONLY" }),
  ]
  const clusters = [createCluster({ id: "c-lhp-only", lineCode: "01", clusterName: "Cluster LHP", groupIds: ["m-lhp-only"] })]

  const result = buildPlanVsActualClusterAoa(mergedAoa, mappings, clusters, DEFAULT_OPTIONS)
  const row = getSingleClusterRow(result)

  assert.equal(row[0], "01")
  assert.equal(row[1], "—")
  assert.equal(row[5], "Cluster LHP")
  assert.equal(row[7], 20)
}

function testRpPriorityOverLhpWhenBothPresent(): void {
  const mergedAoa = createMergedAoa([fixture.rows.rpPriority, fixture.rows.lhpPriority])
  const mappings = [
    createMapping({
      id: "m-rp-priority",
      lineCode: "01",
      rpItemNo: "RP-PRIORITY",
      lhpItemNo: "LHP-PRIORITY",
    }),
  ]
  const clusters = [createCluster({ id: "c-rp-priority", lineCode: "01", clusterName: "Cluster Priority", groupIds: ["m-rp-priority"] })]

  const result = buildPlanVsActualClusterAoa(mergedAoa, mappings, clusters, DEFAULT_OPTIONS)
  const row = getSingleClusterRow(result)

  assert.equal(row[7], 11, "RP lookup should resolve first and ignore fallback LHP row")
}

function testNoMatchReturnsNullWithoutCrash(): void {
  const mergedAoa = createMergedAoa([fixture.rows.rpOnly])
  const mappings = [
    createMapping({ id: "m-no-match", lineCode: "01", rpItemNo: "MISSING-RP", lhpItemNo: "MISSING-LHP" }),
  ]
  const clusters = [createCluster({ id: "c-no-match", lineCode: "01", clusterName: "Cluster Missing", groupIds: ["m-no-match"] })]

  const originalWarn = console.warn
  const warnings: string[] = []
  console.warn = (message?: unknown, ...optionalParams: unknown[]) => {
    warnings.push([String(message ?? ""), ...optionalParams.map((param) => String(param))].join(" "))
  }

  try {
    const result = buildPlanVsActualClusterAoa(mergedAoa, mappings, clusters, DEFAULT_OPTIONS)
    assert.equal(result, null)
    assert.ok(
      warnings.some((entry) => entry.includes("Unmatched mapping: id=m-no-match")),
      "Expected unmatched mapping warning to be emitted",
    )
  } finally {
    console.warn = originalWarn
  }
}

function testDuplicateNormalizedItemNoLastSeenWins(): void {
  const mergedAoa = createMergedAoa([fixture.rows.dupFirst, fixture.rows.dupLast])
  const mappings = [
    createMapping({ id: "m-dup", lineCode: "01", rpItemNo: "DUP-01", lhpItemNo: "" }),
  ]
  const clusters = [createCluster({ id: "c-dup", lineCode: "01", clusterName: "Cluster Duplicate", groupIds: ["m-dup"] })]

  const result = buildPlanVsActualClusterAoa(mergedAoa, mappings, clusters, DEFAULT_OPTIONS)
  const row = getSingleClusterRow(result)

  assert.equal(row[7], 40, "Duplicate normalized keys should overwrite with last seen row")
}

function testPlaceholderNormalizationBehavior(): void {
  assert.equal(normalizeItemNo(" — "), "")
  assert.equal(normalizeItemNo("null"), "")
  assert.equal(normalizeItemNo("undefined"), "")
  assert.equal(normalizeItemNo("ab\u00A0–\u00A012"), "AB - 12")
}

function run(): void {
  testRpOnlyMatch()
  testLhpOnlyMatch()
  testRpPriorityOverLhpWhenBothPresent()
  testNoMatchReturnsNullWithoutCrash()
  testDuplicateNormalizedItemNoLastSeenWins()
  testPlaceholderNormalizationBehavior()

  console.log("plan-vs-actual-cluster-builder.test.ts: PASS")
}

run()
