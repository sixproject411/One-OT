import {
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  writeBatch,
} from "firebase/firestore"

import {
  deleteMesinGraph,
  getMesinGraph,
  saveMesinGraph,
  type MesinGraphEdge,
  type MesinGraphNode,
} from "@/features/production-flow/data/mesin-graph-firestore"
import { formatDateJakarta } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { db } from "@/lib/firebase/config"

interface MasterMesinFirestore {
  mesinCode: string
  mesinName: string
  lineNumber: number
  mesinType: string
  sortOrder: number
  color: string
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface CopyLineMesinsResult {
  copiedCount: number
  layoutCopied: boolean
  error: string | null
  warning: string | null
}

export interface CopyAllLinesResult {
  totalTargets: number
  successTargets: number
  failedTargets: number
  copiedMesinTotal: number
  layoutCopiedTargets: number
  errors: string[]
  warnings: string[]
}

const MESIN_COLLECTION = "productionFlowMasterMesins"

function collectionRef(projectId: string) {
  return collection(db, "projects", projectId, MESIN_COLLECTION)
}

function formatLineNumber(lineNumber: number): string {
  return String(lineNumber).padStart(2, "0")
}

function makeUniqueMesinCode(baseCode: string, targetLine: number, existingCodes: Set<string>): string {
  const normalized = baseCode.trim().replace(/\s+/g, "")
  const suffix = `-L${formatLineNumber(targetLine)}`
  const baseCandidate = `${normalized}${suffix}`

  if (!existingCodes.has(baseCandidate)) {
    existingCodes.add(baseCandidate)
    return baseCandidate
  }

  let index = 2
  while (existingCodes.has(`${baseCandidate}-${index}`)) {
    index += 1
  }

  const candidate = `${baseCandidate}-${index}`
  existingCodes.add(candidate)
  return candidate
}

export async function copyLineMesinsToLine(
  projectId: string,
  sourceLineNumber: number,
  targetLineNumber: number,
  options?: { overwrite?: boolean },
): Promise<CopyLineMesinsResult> {
  if (sourceLineNumber <= 0 || targetLineNumber <= 0) {
    return {
      copiedCount: 0,
      layoutCopied: false,
      error: "LINE sumber dan tujuan wajib dipilih.",
      warning: null,
    }
  }

  if (sourceLineNumber === targetLineNumber) {
    return {
      copiedCount: 0,
      layoutCopied: false,
      error: "LINE sumber dan tujuan tidak boleh sama.",
      warning: null,
    }
  }

  try {
    const snap = await getDocs(query(collectionRef(projectId), orderBy("sortOrder", "asc")))
    const allMesins = snap.docs.map((entry) => ({
      id: entry.id,
      ...(entry.data() as MasterMesinFirestore),
    }))

    const sourceMesins = allMesins.filter((item) => item.lineNumber === sourceLineNumber)
    const targetMesins = allMesins.filter((item) => item.lineNumber === targetLineNumber)

    if (sourceMesins.length === 0) {
      return {
        copiedCount: 0,
        layoutCopied: false,
        error: `LINE ${formatLineNumber(sourceLineNumber)} tidak punya mesin untuk dicopy.`,
        warning: null,
      }
    }

    const overwriteTarget = options?.overwrite === true

    if (targetMesins.length > 0 && !overwriteTarget) {
      return {
        copiedCount: 0,
        layoutCopied: false,
        error: `LINE ${formatLineNumber(targetLineNumber)} harus kosong sebelum copy.`,
        warning: null,
      }
    }

    const now = formatDateJakarta(new Date())
    const existingCodes = new Set(
      allMesins
        .filter((item) => overwriteTarget ? item.lineNumber !== targetLineNumber : true)
        .map((item) => item.mesinCode.trim()),
    )
    const idMap = new Map<string, string>()

    const batch = writeBatch(db)
    if (overwriteTarget && targetMesins.length > 0) {
      for (const target of targetMesins) {
        batch.delete(doc(collectionRef(projectId), target.id))
      }
    }

    for (const source of sourceMesins) {
      const ref = doc(collectionRef(projectId))
      idMap.set(source.id, ref.id)

      const mesinCode = makeUniqueMesinCode(source.mesinCode, targetLineNumber, existingCodes)

      batch.set(ref, {
        mesinCode,
        mesinName: source.mesinName,
        lineNumber: targetLineNumber,
        mesinType: source.mesinType,
        sortOrder: source.sortOrder,
        color: source.color,
        isActive: source.isActive,
        createdAt: now,
        updatedAt: now,
      } as MasterMesinFirestore)
    }

    await batch.commit()

    const sourceGraph = await getMesinGraph(projectId, sourceLineNumber)
    if (!sourceGraph) {
      if (overwriteTarget) {
        const deleteGraphResult = await deleteMesinGraph(projectId, targetLineNumber)
        if (deleteGraphResult.error) {
          return {
            copiedCount: sourceMesins.length,
            layoutCopied: false,
            error: null,
            warning: "Mesin berhasil dicopy, namun layout sumber tidak ditemukan dan layout tujuan gagal direset.",
          }
        }
      }

      return {
        copiedCount: sourceMesins.length,
        layoutCopied: false,
        error: null,
        warning: overwriteTarget
          ? "Mesin berhasil di-overwrite, namun layout sumber tidak ditemukan sehingga layout tujuan direset."
          : "Mesin berhasil dicopy, namun layout sumber tidak ditemukan.",
      }
    }

    const copiedNodes: MesinGraphNode[] = sourceGraph.nodes
      .map((node) => {
        const mappedId = idMap.get(node.mesinId)
        if (!mappedId) return null
        return {
          mesinId: mappedId,
          x: node.x,
          y: node.y,
        }
      })
      .filter((node): node is MesinGraphNode => node !== null)

    const mappedEdges = sourceGraph.edges
      .map((edge, index) => {
        const mappedSource = idMap.get(edge.source)
        const mappedTarget = idMap.get(edge.target)
        if (!mappedSource || !mappedTarget) return null

        return {
          id: `${mappedSource}-${mappedTarget}-${index}`,
          source: mappedSource,
          target: mappedTarget,
          waypoints: (edge.waypoints ?? []).map((point) => ({ x: point.x, y: point.y })),
        }
      })

    const copiedEdges: MesinGraphEdge[] = mappedEdges.filter(
      (edge): edge is NonNullable<(typeof mappedEdges)[number]> => edge !== null,
    )

    const saveLayoutResult = await saveMesinGraph(
      projectId,
      targetLineNumber,
      copiedNodes,
      copiedEdges,
      sourceGraph.gridSettings,
    )

    return {
      copiedCount: sourceMesins.length,
      layoutCopied: !saveLayoutResult.error,
      error: null,
      warning: saveLayoutResult.error ? "Mesin berhasil dicopy, namun layout gagal dicopy." : null,
    }
  } catch (error) {
    console.error("copyLineMesinsToLine error:", error)
    return {
      copiedCount: 0,
      layoutCopied: false,
      error: "Gagal copy mesin antar LINE.",
      warning: null,
    }
  }
}

export async function copyLineMesinsToAllLines(
  projectId: string,
  sourceLineNumber: number,
  targetLineNumbers: number[],
  options?: { overwrite?: boolean },
): Promise<CopyAllLinesResult> {
  const targets = Array.from(
    new Set(
      targetLineNumbers.filter(
        (lineNumber) => lineNumber > 0 && lineNumber !== sourceLineNumber,
      ),
    ),
  )

  if (sourceLineNumber <= 0) {
    return {
      totalTargets: 0,
      successTargets: 0,
      failedTargets: 0,
      copiedMesinTotal: 0,
      layoutCopiedTargets: 0,
      errors: ["LINE sumber wajib dipilih."],
      warnings: [],
    }
  }

  if (targets.length === 0) {
    return {
      totalTargets: 0,
      successTargets: 0,
      failedTargets: 0,
      copiedMesinTotal: 0,
      layoutCopiedTargets: 0,
      errors: ["Tidak ada LINE tujuan yang valid."],
      warnings: [],
    }
  }

  const errors: string[] = []
  const warnings: string[] = []
  let successTargets = 0
  let copiedMesinTotal = 0
  let layoutCopiedTargets = 0

  for (const targetLineNumber of targets) {
    const result = await copyLineMesinsToLine(
      projectId,
      sourceLineNumber,
      targetLineNumber,
      options,
    )

    if (result.error) {
      errors.push(`LINE ${formatLineNumber(targetLineNumber)}: ${result.error}`)
      continue
    }

    successTargets += 1
    copiedMesinTotal += result.copiedCount
    if (result.layoutCopied) {
      layoutCopiedTargets += 1
    }
    if (result.warning) {
      warnings.push(`LINE ${formatLineNumber(targetLineNumber)}: ${result.warning}`)
    }
  }

  return {
    totalTargets: targets.length,
    successTargets,
    failedTargets: targets.length - successTargets,
    copiedMesinTotal,
    layoutCopiedTargets,
    errors,
    warnings,
  }
}
