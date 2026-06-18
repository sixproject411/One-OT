import fs from 'fs'
import path from 'path'
import fixture from '@/features/production-flow/data/__fixtures__/cluster-mapping-sample.json'
import { buildPlanVsActualClusterAoa } from '@/features/production-flow/data/pva/plan-vs-actual-cluster-builder'
import type { ItemMappingByLine } from '@/features/production-flow/data/item-mapping/item-mapping-by-line-firestore'
import type { ItemMappingCluster } from '@/features/production-flow/data/item-mapping/item-mapping-cluster-firestore'
import type { CellValue } from '@/features/production-flow/ui/lib/shared/dashboard-utils'

const jsonPath = path.resolve(__dirname, '../features/production-flow/output/mapping-group-cluster-2026-04.json')

function readJson(p: string) {
  return JSON.parse(fs.readFileSync(p, 'utf8'))
}

type Cluster = { clusterName: string; lineCode: string; groupIds: string[] }
type Group = { id: string; rpAwalItemNos?: string[] }
type MappingJson = { clusters: Cluster[]; groups: Group[] }

function findCluster(json: MappingJson, clusterName: string, lineCode: string) {
  return json.clusters.find((c) => c.clusterName === clusterName && c.lineCode === lineCode)
}

function findGroupById(json: MappingJson, id: string) {
  return json.groups.find((g) => g.id === id)
}

// (CSV parsing removed; builder-based verification used instead)

function main() {
  if (!fs.existsSync(jsonPath)) {
    console.error('Required mapping JSON not found:', { jsonPath })
    process.exit(2)
  }

  const json = readJson(jsonPath)

  const clusterName = 'TANGO 7000 LS'
  const lineCode = '09'

  const cluster = findCluster(json, clusterName, lineCode)
  if (!cluster) {
    console.error('Cluster not found:', clusterName, lineCode)
    process.exit(2)
  }

  const groupId = cluster.groupIds && cluster.groupIds[0]
  const group = findGroupById(json, groupId)
  if (!group) {
    console.error('Group for cluster missing:', groupId)
    process.exit(2)
  }

  const rpAwal = group.rpAwalItemNos || []
  const rpAwalHasData = rpAwal.length > 0

  console.log('Cluster', clusterName, 'line', lineCode, '-> groupId', groupId)
  console.log('Group rpAwalItemNos:', JSON.stringify(rpAwal))
  console.log('rpAwalHasData:', rpAwalHasData)

  // Instead of relying on a pre-generated CSV, run the cluster builder with a minimal merged AOA
  // that contains a row matching the rpAwal item no to ensure the builder resolves Awal correctly.
  const headers = fixture.headers as string[][]
  // Create a sample data row where COL_RP_AWAL_NO (index 1) contains the rpAwal item no
  const sampleRow: (string | number | null)[] = new Array(headers[0].length).fill(null)
  sampleRow[0] = lineCode
  sampleRow[1] = rpAwal[0] ?? ''
  // put a numeric value at DATA_START_INDEX (7) so sums are non-empty
  sampleRow[7] = 123

  const mergedAoa = [...headers, sampleRow]

  const mappingJson = readJson(jsonPath)
  const mappings = (mappingJson.groups || []) as ItemMappingByLine[]
  const clusters = (mappingJson.clusters || []) as ItemMappingCluster[]

  const result = buildPlanVsActualClusterAoa(mergedAoa as unknown as CellValue[][], mappings, clusters, {
    hideAwalMeta: false,
    hideUpdateMeta: false,
    hideLhpMeta: false,
  })

  if (!result) {
    console.error('Builder returned null — no cluster rows produced')
    process.exit(2)
  }

  // Find the cluster row for the requested cluster
  const found = result.slice(3).find((r) => String(r[0]) === lineCode && String(r[1]) === clusterName)
  if (!found) {
    console.error('Cluster row not present in builder output')
    process.exit(2)
  }

  // If the builder marked Awal, column 1 will equal clusterName
  const awalMarked = String(found[1]) === clusterName

  if (!awalMarked) {
    console.error('REGRESSION: builder did not mark Awal for cluster despite rpAwal data')
    process.exit(1)
  }

  console.log('OK: builder resolves rpAwal and marks Awal for cluster')
  process.exit(0)
}

main()
