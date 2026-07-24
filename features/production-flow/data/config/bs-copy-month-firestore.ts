import { getBpBsEstimations, saveBpBsEstimations } from "@/features/production-flow/data/bp-bs/bp-bs-estimation-firestore"
import {
  getBpMetricVisibility,
  saveBpMetricVisibility,
} from "@/features/production-flow/data/config/bp-metric-visibility-firestore"
import {
  getBpRekapBsByMonth,
  saveBpRekapBsByMonth,
} from "@/features/production-flow/data/bp-bs/bp-rekap-bs-firestore"
import {
  getBsBpTableConfig,
  saveBsBpTableConfig,
} from "@/features/production-flow/data/config/bs-bp-table-config-firestore"
import {
  getBsEepePerGramasiTableConfig,
  saveBsEepePerGramasiTableConfig,
} from "@/features/production-flow/data/config/bs-eepe-per-gramasi-table-config-firestore"
import {
  getBsEepeTableConfig,
  saveBsEepeTableConfig,
} from "@/features/production-flow/data/config/bs-eepe-table-config-firestore"
import {
  getEepeManualEstimations,
  saveEepeManualEstimations,
} from "@/features/production-flow/data/eepe/eepe-manual-estimation-firestore"
import {
  getEepeManualMonthlyByMonth,
  saveEepeManualMonthlyByMonth,
} from "@/features/production-flow/data/eepe/eepe-manual-monthly-firestore"
import {
  getEepeManualPershiftMonthlyByMonth,
  saveEepeManualPershiftMonthlyByMonth,
} from "@/features/production-flow/data/eepe/eepe-manual-pershift-monthly-firestore"
import {
  getEepeManualPpicPershiftMonthlyByMonth,
  saveEepeManualPpicPershiftMonthlyByMonth,
} from "@/features/production-flow/data/eepe/eepe-manual-ppic-pershift-monthly-firestore"
import {
  getEepePerGramasiMonthlyByMonth,
  saveEepePerGramasiMonthlyByMonth,
} from "@/features/production-flow/data/eepe/eepe-per-gramasi-monthly-firestore"
import {
  getDtOvenByMonth,
  saveDtOvenByMonth,
} from "@/features/production-flow/data/downtime-oven/dt-oven-firestore"
import {
  getDtOvenEstimations,
  saveDtOvenEstimations,
} from "@/features/production-flow/data/downtime-oven/dt-oven-estimation-firestore"
import {
  getDtOvenTableConfig,
  saveDtOvenTableConfig,
} from "@/features/production-flow/data/config/dt-oven-table-config-firestore"
import { sanitizeMonthKey } from "@/features/production-flow/data/shared/month-key-utils"

type BsCopyScope =
  | "bp"
  | "eepe-manual"
  | "eepe-manual-pershift"
  | "eepe-manual-per-gramasi"
  | "dt-oven"

type BsCopyDocumentId =
  | "bp-data"
  | "bp-estimation"
  | "bp-metric-visibility"
  | "bp-table-config"
  | "eepe-manual-data"
  | "eepe-manual-estimation"
  | "eepe-manual-table-config"
  | "eepe-manual-pershift-data"
  | "eepe-manual-pershift-table-config"
  | "eepe-manual-per-gramasi-ppic-data"
  | "eepe-manual-per-gramasi-data"
  | "eepe-manual-per-gramasi-table-config"
  | "dt-oven-data"
  | "dt-oven-estimation"
  | "dt-oven-table-config"

interface BsCopyDocumentOption {
  id: BsCopyDocumentId
  label: string
}

const BS_COPY_DOCUMENT_OPTIONS: Record<BsCopyScope, BsCopyDocumentOption[]> = {
  bp: [
    { id: "bp-data", label: "Data BP Rekap BS" },
    { id: "bp-estimation", label: "Estimasi BP" },
    { id: "bp-metric-visibility", label: "Visibility metric BP" },
    { id: "bp-table-config", label: "Konfigurasi tabel BP" },
  ],
  "eepe-manual": [
    { id: "eepe-manual-data", label: "Data EEPE Manual" },
    { id: "eepe-manual-estimation", label: "Estimasi EEPE Manual" },
    { id: "eepe-manual-table-config", label: "Konfigurasi tabel EEPE Manual" },
  ],
  "eepe-manual-pershift": [
    { id: "eepe-manual-pershift-data", label: "Data EEPE Manual Pershift" },
    {
      id: "eepe-manual-pershift-table-config",
      label: "Konfigurasi tabel EEPE Manual Pershift",
    },
  ],
  "eepe-manual-per-gramasi": [
    { id: "eepe-manual-per-gramasi-ppic-data", label: "Data PPIC Pershift" },
    { id: "eepe-manual-per-gramasi-data", label: "Data EEPE Per Gramasi" },
    {
      id: "eepe-manual-per-gramasi-table-config",
      label: "Konfigurasi tabel Per Gramasi",
    },
  ],
  "dt-oven": [
    { id: "dt-oven-data", label: "Data Downtime Oven" },
    { id: "dt-oven-estimation", label: "Estimasi Downtime Oven" },
    { id: "dt-oven-table-config", label: "Konfigurasi tabel Downtime Oven" },
  ],
}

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
  selectedDocumentIds?: BsCopyDocumentId[]
}

interface CopyBsMonthDataResult {
  copiedMonthKeys: string[]
  skippedMonthKeys: string[]
  copiedDocumentCount: number
}

type CopyDocumentSelection = ReadonlySet<BsCopyDocumentId> | null

type CopyOperation = (
  projectId: string,
  sourceMonthKey: string,
  targetMonthKey: string,
  updatedBy: BsCopyUpdatedBy,
  selectedDocumentIds: CopyDocumentSelection,
) => Promise<number>

function shouldCopyDocument(
  selectedDocumentIds: CopyDocumentSelection,
  documentId: BsCopyDocumentId,
): boolean {
  return !selectedDocumentIds || selectedDocumentIds.has(documentId)
}

const copyBpMonth: CopyOperation = async (
  projectId,
  sourceMonthKey,
  targetMonthKey,
  updatedBy,
  selectedDocumentIds,
) => {
  let copiedCount = 0

  const bpDoc = shouldCopyDocument(selectedDocumentIds, "bp-data")
    ? await getBpRekapBsByMonth(projectId, sourceMonthKey)
    : null
  if (bpDoc) {
    const result = await saveBpRekapBsByMonth(projectId, targetMonthKey, {
      aoa: bpDoc.aoa,
      metadata: bpDoc.metadata,
      savedBy: updatedBy,
    })
    if (result.error) throw new Error(result.error)
    copiedCount += 1
  }

  const estimationDoc = shouldCopyDocument(selectedDocumentIds, "bp-estimation")
    ? await getBpBsEstimations(projectId, sourceMonthKey)
    : null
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

  const metricVisibilityDoc = shouldCopyDocument(selectedDocumentIds, "bp-metric-visibility")
    ? await getBpMetricVisibility(projectId, sourceMonthKey)
    : null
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

  const tableConfigDoc = shouldCopyDocument(selectedDocumentIds, "bp-table-config")
    ? await getBsBpTableConfig(projectId, sourceMonthKey)
    : null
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
  selectedDocumentIds,
) => {
  let copiedCount = 0

  const manualDoc = shouldCopyDocument(selectedDocumentIds, "eepe-manual-data")
    ? await getEepeManualMonthlyByMonth(projectId, sourceMonthKey)
    : null
  if (manualDoc) {
    const result = await saveEepeManualMonthlyByMonth(projectId, targetMonthKey, {
      aoa: manualDoc.aoa,
      metadata: manualDoc.metadata,
      savedBy: updatedBy,
    })
    if (result.error) throw new Error(result.error)
    copiedCount += 1
  }

  const estimationDoc = shouldCopyDocument(selectedDocumentIds, "eepe-manual-estimation")
    ? await getEepeManualEstimations(projectId, sourceMonthKey)
    : null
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

  const tableConfigDoc = shouldCopyDocument(selectedDocumentIds, "eepe-manual-table-config")
    ? await getBsEepeTableConfig(projectId, sourceMonthKey, "eepe-manual")
    : null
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
  selectedDocumentIds,
) => {
  let copiedCount = 0

  const pershiftDoc = shouldCopyDocument(selectedDocumentIds, "eepe-manual-pershift-data")
    ? await getEepeManualPershiftMonthlyByMonth(projectId, sourceMonthKey)
    : null
  if (pershiftDoc) {
    const result = await saveEepeManualPershiftMonthlyByMonth(projectId, targetMonthKey, {
      aoa: pershiftDoc.aoa,
      metadata: pershiftDoc.metadata,
      savedBy: updatedBy,
    })
    if (result.error) throw new Error(result.error)
    copiedCount += 1
  }

  const tableConfigDoc = shouldCopyDocument(selectedDocumentIds, "eepe-manual-pershift-table-config")
    ? await getBsEepeTableConfig(projectId, sourceMonthKey, "eepe-manual-pershift")
    : null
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
  selectedDocumentIds,
) => {
  let copiedCount = 0

  const ppicDoc = shouldCopyDocument(selectedDocumentIds, "eepe-manual-per-gramasi-ppic-data")
    ? await getEepeManualPpicPershiftMonthlyByMonth(projectId, sourceMonthKey)
    : null
  if (ppicDoc) {
    const result = await saveEepeManualPpicPershiftMonthlyByMonth(projectId, targetMonthKey, {
      aoa: ppicDoc.aoa,
      metadata: ppicDoc.metadata,
      savedBy: updatedBy,
    })
    if (result.error) throw new Error(result.error)
    copiedCount += 1
  }

  const gramasiDoc = shouldCopyDocument(selectedDocumentIds, "eepe-manual-per-gramasi-data")
    ? await getEepePerGramasiMonthlyByMonth(projectId, sourceMonthKey)
    : null
  if (gramasiDoc) {
    const result = await saveEepePerGramasiMonthlyByMonth(projectId, targetMonthKey, {
      aoa: gramasiDoc.aoa,
      metadata: gramasiDoc.metadata,
      savedBy: updatedBy,
    })
    if (result.error) throw new Error(result.error)
    copiedCount += 1
  }

  const tableConfigDoc = shouldCopyDocument(selectedDocumentIds, "eepe-manual-per-gramasi-table-config")
    ? await getBsEepePerGramasiTableConfig(projectId, sourceMonthKey)
    : null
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

const copyDtOvenMonth: CopyOperation = async (
  projectId,
  sourceMonthKey,
  targetMonthKey,
  updatedBy,
  selectedDocumentIds,
) => {
  let copiedCount = 0

  const downtimeOvenDoc = shouldCopyDocument(selectedDocumentIds, "dt-oven-data")
    ? await getDtOvenByMonth(projectId, sourceMonthKey)
    : null
  if (downtimeOvenDoc) {
    const result = await saveDtOvenByMonth(projectId, targetMonthKey, {
      aoa: downtimeOvenDoc.aoa,
      metadata: downtimeOvenDoc.metadata,
      savedBy: updatedBy,
    })
    if (result.error) throw new Error(result.error)
    copiedCount += 1
  }

  const estimationDoc = shouldCopyDocument(selectedDocumentIds, "dt-oven-estimation")
    ? await getDtOvenEstimations(projectId, sourceMonthKey)
    : null
  if (estimationDoc) {
    const result = await saveDtOvenEstimations(
      projectId,
      targetMonthKey,
      estimationDoc.targetsByLine,
      estimationDoc.totalTarget,
      updatedBy,
    )
    if (result.error) throw new Error(result.error)
    copiedCount += 1
  }

  const tableConfigDoc = shouldCopyDocument(selectedDocumentIds, "dt-oven-table-config")
    ? await getDtOvenTableConfig(projectId, sourceMonthKey)
    : null
  if (tableConfigDoc) {
    const result = await saveDtOvenTableConfig(projectId, {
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
  "dt-oven": copyDtOvenMonth,
}

async function copyBsMonthData({
  projectId,
  scope,
  sourceMonthKey,
  targetMonthKeys,
  updatedBy,
  selectedDocumentIds,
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
  const validDocumentIds = new Set(
    BS_COPY_DOCUMENT_OPTIONS[scope].map((option) => option.id),
  )
  const documentSelection = selectedDocumentIds
    ? new Set(
        selectedDocumentIds.filter((documentId) => validDocumentIds.has(documentId)),
      )
    : null

  if (documentSelection && documentSelection.size === 0) {
    throw new Error("Pilih minimal satu dokumen untuk disalin.")
  }

  for (const targetMonthKey of normalizedTargets) {
    const copiedCount = await copyOperation(
      projectId,
      normalizedSourceMonthKey,
      targetMonthKey,
      updatedBy,
      documentSelection,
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

export { BS_COPY_DOCUMENT_OPTIONS, copyBsMonthData }
export type {
  BsCopyDocumentId,
  BsCopyDocumentOption,
  BsCopyScope,
  BsCopyUpdatedBy,
  CopyBsMonthDataResult,
}
