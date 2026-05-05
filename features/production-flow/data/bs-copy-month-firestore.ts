import { getBpBsEstimations, saveBpBsEstimations } from "@/features/production-flow/data/bp-bs-estimation-firestore"
import {
  getBpMetricVisibility,
  saveBpMetricVisibility,
} from "@/features/production-flow/data/bp-metric-visibility-firestore"
import {
  getBpRekapBsByMonth,
  saveBpRekapBsByMonth,
} from "@/features/production-flow/data/bp-rekap-bs-firestore"
import {
  getBsBpTableConfig,
  saveBsBpTableConfig,
} from "@/features/production-flow/data/bs-bp-table-config-firestore"
import {
  getBsEepePerGramasiTableConfig,
  saveBsEepePerGramasiTableConfig,
} from "@/features/production-flow/data/bs-eepe-per-gramasi-table-config-firestore"
import {
  getBsEepeTableConfig,
  saveBsEepeTableConfig,
} from "@/features/production-flow/data/bs-eepe-table-config-firestore"
import {
  getEepeManualEstimations,
  saveEepeManualEstimations,
} from "@/features/production-flow/data/eepe-manual-estimation-firestore"
import {
  getEepeManualMonthlyByMonth,
  saveEepeManualMonthlyByMonth,
} from "@/features/production-flow/data/eepe-manual-monthly-firestore"
import {
  getEepeManualPershiftMonthlyByMonth,
  saveEepeManualPershiftMonthlyByMonth,
} from "@/features/production-flow/data/eepe-manual-pershift-monthly-firestore"
import {
  getEepeManualPpicPershiftMonthlyByMonth,
  saveEepeManualPpicPershiftMonthlyByMonth,
} from "@/features/production-flow/data/eepe-manual-ppic-pershift-monthly-firestore"
import {
  getEepePerGramasiMonthlyByMonth,
  saveEepePerGramasiMonthlyByMonth,
} from "@/features/production-flow/data/eepe-per-gramasi-monthly-firestore"
import { sanitizeMonthKey } from "@/features/production-flow/data/month-key-utils"

type BsCopyScope =
  | "bp"
  | "eepe-manual"
  | "eepe-manual-pershift"
  | "eepe-manual-per-gramasi"

interface BsCopyUpdatedBy {
  uid: string
  fullName?: string
}

interface CopyBsMonthDataParams {
  projectId: string
  scope: BsCopyScope
  sourceMonthKey: string
  targetMonthKeys: string[]
  updatedBy: BsCopyUpdatedBy
}

interface CopyBsMonthDataResult {
  copiedMonthKeys: string[]
  skippedMonthKeys: string[]
  copiedDocumentCount: number
}

type CopyOperation = (projectId: string, sourceMonthKey: string, targetMonthKey: string, updatedBy: BsCopyUpdatedBy) => Promise<number>

const copyBpMonth: CopyOperation = async (
  projectId,
  sourceMonthKey,
  targetMonthKey,
  updatedBy,
) => {
  let copiedCount = 0

  const bpDoc = await getBpRekapBsByMonth(projectId, sourceMonthKey)
  if (bpDoc) {
    const result = await saveBpRekapBsByMonth(projectId, targetMonthKey, {
      aoa: bpDoc.aoa,
      metadata: bpDoc.metadata,
      savedBy: updatedBy,
    })
    if (result.error) throw new Error(result.error)
    copiedCount += 1
  }

  const estimationDoc = await getBpBsEstimations(projectId, sourceMonthKey)
  if (estimationDoc) {
    const result = await saveBpBsEstimations(projectId, {
      monthKey: targetMonthKey,
      alluThresholdPct: estimationDoc.alluThresholdPct,
      nonAlluThresholdPct: estimationDoc.nonAlluThresholdPct,
      updatedBy,
    })
    if (result.error) throw new Error(result.error)
    copiedCount += 1
  }

  const metricVisibilityDoc = await getBpMetricVisibility(projectId, sourceMonthKey)
  if (metricVisibilityDoc) {
    const result = await saveBpMetricVisibility(
      projectId,
      targetMonthKey,
      metricVisibilityDoc.disabledMetrics,
      updatedBy,
    )
    if (result.error) throw new Error(result.error)
    copiedCount += 1
  }

  const tableConfigDoc = await getBsBpTableConfig(projectId, sourceMonthKey)
  if (tableConfigDoc) {
    const result = await saveBsBpTableConfig(projectId, {
      monthKey: targetMonthKey,
      config: tableConfigDoc.config,
      updatedBy,
    })
    if (result.error) throw new Error(result.error)
    copiedCount += 1
  }

  return copiedCount
}

const copyEepeManualMonth: CopyOperation = async (
  projectId,
  sourceMonthKey,
  targetMonthKey,
  updatedBy,
) => {
  let copiedCount = 0

  const manualDoc = await getEepeManualMonthlyByMonth(projectId, sourceMonthKey)
  if (manualDoc) {
    const result = await saveEepeManualMonthlyByMonth(projectId, targetMonthKey, {
      aoa: manualDoc.aoa,
      metadata: manualDoc.metadata,
      savedBy: updatedBy,
    })
    if (result.error) throw new Error(result.error)
    copiedCount += 1
  }

  const estimationDoc = await getEepeManualEstimations(projectId, sourceMonthKey)
  if (estimationDoc) {
    const result = await saveEepeManualEstimations(projectId, {
      monthKey: targetMonthKey,
      mode: estimationDoc.mode,
      modeByLine: estimationDoc.modeByLine,
      totalsByLine: estimationDoc.totalsByLine,
      metricsByLine: estimationDoc.metricsByLine,
      totalModeConfigByLine: estimationDoc.totalModeConfigByLine,
      updatedBy,
    })
    if (result.error) throw new Error(result.error)
    copiedCount += 1
  }

  const tableConfigDoc = await getBsEepeTableConfig(projectId, sourceMonthKey, "eepe-manual")
  if (tableConfigDoc) {
    const result = await saveBsEepeTableConfig(projectId, {
      sourceKey: "eepe-manual",
      monthKey: targetMonthKey,
      config: tableConfigDoc.config,
      updatedBy,
    })
    if (result.error) throw new Error(result.error)
    copiedCount += 1
  }

  return copiedCount
}

const copyEepeManualPershiftMonth: CopyOperation = async (
  projectId,
  sourceMonthKey,
  targetMonthKey,
  updatedBy,
) => {
  let copiedCount = 0

  const pershiftDoc = await getEepeManualPershiftMonthlyByMonth(projectId, sourceMonthKey)
  if (pershiftDoc) {
    const result = await saveEepeManualPershiftMonthlyByMonth(projectId, targetMonthKey, {
      aoa: pershiftDoc.aoa,
      metadata: pershiftDoc.metadata,
      savedBy: updatedBy,
    })
    if (result.error) throw new Error(result.error)
    copiedCount += 1
  }

  const tableConfigDoc = await getBsEepeTableConfig(projectId, sourceMonthKey, "eepe-manual-pershift")
  if (tableConfigDoc) {
    const result = await saveBsEepeTableConfig(projectId, {
      sourceKey: "eepe-manual-pershift",
      monthKey: targetMonthKey,
      config: tableConfigDoc.config,
      updatedBy,
    })
    if (result.error) throw new Error(result.error)
    copiedCount += 1
  }

  return copiedCount
}

const copyEepeManualPerGramasiMonth: CopyOperation = async (
  projectId,
  sourceMonthKey,
  targetMonthKey,
  updatedBy,
) => {
  let copiedCount = 0

  const ppicDoc = await getEepeManualPpicPershiftMonthlyByMonth(projectId, sourceMonthKey)
  if (ppicDoc) {
    const result = await saveEepeManualPpicPershiftMonthlyByMonth(projectId, targetMonthKey, {
      aoa: ppicDoc.aoa,
      metadata: ppicDoc.metadata,
      savedBy: updatedBy,
    })
    if (result.error) throw new Error(result.error)
    copiedCount += 1
  }

  const gramasiDoc = await getEepePerGramasiMonthlyByMonth(projectId, sourceMonthKey)
  if (gramasiDoc) {
    const result = await saveEepePerGramasiMonthlyByMonth(projectId, targetMonthKey, {
      aoa: gramasiDoc.aoa,
      metadata: gramasiDoc.metadata,
      savedBy: updatedBy,
    })
    if (result.error) throw new Error(result.error)
    copiedCount += 1
  }

  const tableConfigDoc = await getBsEepePerGramasiTableConfig(projectId, sourceMonthKey)
  if (tableConfigDoc) {
    const result = await saveBsEepePerGramasiTableConfig(projectId, {
      monthKey: targetMonthKey,
      config: tableConfigDoc.config,
      updatedBy,
    })
    if (result.error) throw new Error(result.error)
    copiedCount += 1
  }

  return copiedCount
}

const COPY_OPERATIONS: Record<BsCopyScope, CopyOperation> = {
  bp: copyBpMonth,
  "eepe-manual": copyEepeManualMonth,
  "eepe-manual-pershift": copyEepeManualPershiftMonth,
  "eepe-manual-per-gramasi": copyEepeManualPerGramasiMonth,
}

async function copyBsMonthData({
  projectId,
  scope,
  sourceMonthKey,
  targetMonthKeys,
  updatedBy,
}: CopyBsMonthDataParams): Promise<CopyBsMonthDataResult> {
  const normalizedSourceMonthKey = sanitizeMonthKey(sourceMonthKey)
  if (!normalizedSourceMonthKey) {
    throw new Error("Month sumber tidak valid.")
  }

  const normalizedTargets = Array.from(
    new Set(
      targetMonthKeys
        .map((monthKey) => sanitizeMonthKey(monthKey))
        .filter((monthKey): monthKey is string => Boolean(monthKey))
        .filter((monthKey) => monthKey !== normalizedSourceMonthKey),
    ),
  )

  if (normalizedTargets.length === 0) {
    throw new Error("Tidak ada bulan tujuan yang valid.")
  }

  const copiedMonthKeys: string[] = []
  const skippedMonthKeys: string[] = []
  let copiedDocumentCount = 0
  const copyOperation = COPY_OPERATIONS[scope]

  for (const targetMonthKey of normalizedTargets) {
    const copiedCount = await copyOperation(
      projectId,
      normalizedSourceMonthKey,
      targetMonthKey,
      updatedBy,
    )

    if (copiedCount > 0) {
      copiedMonthKeys.push(targetMonthKey)
      copiedDocumentCount += copiedCount
    } else {
      skippedMonthKeys.push(targetMonthKey)
    }
  }

  return {
    copiedMonthKeys,
    skippedMonthKeys,
    copiedDocumentCount,
  }
}

export { copyBsMonthData }
export type { BsCopyScope, BsCopyUpdatedBy, CopyBsMonthDataResult }
