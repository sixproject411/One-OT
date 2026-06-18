"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Copy } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  normalizeLineMpCodesByLineNumber,
  normalizeMpCodeList,
  saveProductionFlowDailyReportConfigLatest,
  subscribeProductionFlowDailyReportConfigLatest,
} from "@/features/production-flow/daily-report/data/config"
import {
  saveProductionFlowDailyReportDraft,
  subscribeProductionFlowDailyReportDraft,
} from "@/features/production-flow/daily-report/data/draft"
import {
  saveProductionFlowDailyReportByDate,
  subscribeProductionFlowDailyReportsInRange,
  type ProductionFlowSavedReportListItem,
} from "@/features/production-flow/daily-report/data/reports"
import {
  computeDailyReportTotals,
  createDefaultDailyReportValues,
  type DailyReportValues,
  validateDailyReportValues,
} from "@/features/production-flow/daily-report/model/schema"
import {
  subscribeItemMappingGroups,
  type ItemMappingByLine,
} from "@/features/production-flow/data/item-mapping/item-mapping-by-line-firestore"
import { subscribeLhpInputFgByMonth, type LhpInputFgSavedDocument } from "@/features/production-flow/data/lhp/lhp-input-fg-firestore"
import { buildPlanVsActualAoa } from "@/features/production-flow/data/pva/plan-vs-actual-builder"
import { subscribeRpWaferByMonth, type RpWaferSavedDocument } from "@/features/production-flow/data/rp-wafer/rp-wafer-firestore"
import { subscribeRpWaferAwalByMonth, type RpWaferAwalSavedDocument } from "@/features/production-flow/data/rp-wafer/rp-wafer-awal-firestore"
import { subscribeBpRekapBsByMonth, type BpRekapBsSavedDocument } from "@/features/production-flow/data/bp-bs/bp-rekap-bs-firestore"
import { subscribeEepeManualMonthlyByMonth, type EepeManualSavedDocument } from "@/features/production-flow/data/eepe/eepe-manual-monthly-firestore"
import { clampDateToRange, getMonthDateKeyRange, getMonthDateRange, sanitizeMonthKey } from "@/features/production-flow/data/shared/month-key-utils"
import { injectEepeManualAllLinesTotalRows, injectEepeManualPercentRows } from "@/features/production-flow/ui/lib/eepe/eepe-manual-bs-processing"
import { useMasterLines } from "@/features/production-flow/ui/hooks/use-master-lines"
import { useMasterMesins } from "@/features/production-flow/ui/hooks/use-master-mesins"
import { useAuth } from "@/lib/firebase/auth-context"
import {
  AUTOSAVE_MS,
  UNDO_DEBOUNCE_MS,
  UNDO_LIMIT,
  buildAccumulationText,
  buildDirtyChanges,
  buildPreviewText,
  cloneDailyReportValues,
  computeRatioPercent,
  createValuesHistorySignature,
  dateKeyToDate,
  findDailyColumnPair,
  getBpDailyValue,
  getEepeManualDailyTotalRaw,
  isEditableElement,
  listDailyColumnPairsUpToDate,
  mergeLinesWithMaster,
  toDateKey,
  toDateLabel,
  toNumeric,
  type DailyReportAccumulationSummary,
  type PlanVsActualCell,
} from "@/features/production-flow/daily-report/ui/daily-report-utils"
import { useDailyReportLineIssueState } from "@/features/production-flow/daily-report/ui/hooks/use-daily-report-line-issue-state"

interface UseDailyReportTabCoreParams {
  projectId: string
  reportMonthKey: string
}

export function useDailyReportTabCore({ projectId, reportMonthKey }: UseDailyReportTabCoreParams) {
  const { user, userProfile } = useAuth()
  const { activeLines, loading: linesLoading, error: linesError } = useMasterLines(projectId)
  const { activeMesins } = useMasterMesins(projectId)

  const [values, setValues] = useState<DailyReportValues>(createDefaultDailyReportValues)
  const [productNames, setProductNames] = useState<string[]>([])
  const [savedReports, setSavedReports] = useState<ProductionFlowSavedReportListItem[]>([])
  const [savedReportsStatus, setSavedReportsStatus] = useState<"syncing" | "idle" | "error">("syncing")
  const [savedSearch, setSavedSearch] = useState("")
  const [isLoading, setIsLoading] = useState(true)
  const [isSavingDraft, setIsSavingDraft] = useState(false)
  const [isSavingReport, setIsSavingReport] = useState(false)
  const [errors, setErrors] = useState<string[]>([])
  const [lineMpCodesByLineNumber, setLineMpCodesByLineNumber] = useState<Record<string, string[]>>({})
  const [activeTab, setActiveTab] = useState("form")
  const [formMode, setFormMode] = useState<"chooser" | "editor">("chooser")
  const [lineSearch, setLineSearch] = useState("")
  const [productNameSource, setProductNameSource] = useState<"lhp" | "rp">("lhp")
  const [rpSource, setRpSource] = useState<"update" | "awal">("update")
  const [rpUpdateData, setRpUpdateData] = useState<RpWaferSavedDocument | null>(null)
  const [rpAwalData, setRpAwalData] = useState<RpWaferAwalSavedDocument | null>(null)
  const [lhpData, setLhpData] = useState<LhpInputFgSavedDocument | null>(null)
  const [bpData, setBpData] = useState<BpRekapBsSavedDocument | null>(null)
  const [eepeData, setEepeData] = useState<EepeManualSavedDocument | null>(null)
  const [rpUpdateSnapshotKey, setRpUpdateSnapshotKey] = useState("")
  const [rpAwalSnapshotKey, setRpAwalSnapshotKey] = useState("")
  const [lhpSnapshotKey, setLhpSnapshotKey] = useState("")
  const [bpSnapshotKey, setBpSnapshotKey] = useState("")
  const [eepeSnapshotKey, setEepeSnapshotKey] = useState("")
  const [mappings, setMappings] = useState<ItemMappingByLine[]>([])
  const [mappingsSnapshotKey, setMappingsSnapshotKey] = useState("")
  const [isLoadingProdukFromRekap, setIsLoadingProdukFromRekap] = useState(false)
  const [isLoadingBsFromRekap, setIsLoadingBsFromRekap] = useState(false)
  const [isStartingNewForm, setIsStartingNewForm] = useState(false)
  const [canUndo, setCanUndo] = useState(false)
  const [canRedo, setCanRedo] = useState(false)
  const [changesOpen, setChangesOpen] = useState(false)
  const [baselineSignature, setBaselineSignature] = useState(() => createValuesHistorySignature(values))
  const [baselineValues, setBaselineValues] = useState<DailyReportValues>(() => cloneDailyReportValues(values))

  const normalizedReportMonthKey = useMemo(() => sanitizeMonthKey(reportMonthKey), [reportMonthKey])
  const activeMonthSnapshotKey = normalizedReportMonthKey ? `${projectId}:${normalizedReportMonthKey}` : ""
  const activeMappingsSnapshotKey = normalizedReportMonthKey ? `${projectId}:${normalizedReportMonthKey}` : ""
  const reportMonthDateRange = useMemo(() => getMonthDateRange(normalizedReportMonthKey ?? ""), [normalizedReportMonthKey])
  const reportMonthDateKeyRange = useMemo(() => getMonthDateKeyRange(normalizedReportMonthKey ?? ""), [normalizedReportMonthKey])

  const skipAutosaveRef = useRef(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hasHydratedDraftRef = useRef(false)
  const undoStackRef = useRef<DailyReportValues[]>([cloneDailyReportValues(values)])
  const undoIndexRef = useRef(0)
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isApplyingUndoRedoRef = useRef(false)
  const lastHistorySignatureRef = useRef(createValuesHistorySignature(values))
  const pendingHistoryResetRef = useRef(false)
  const pendingBaselineResetRef = useRef(false)
  const pendingJumpLineRef = useRef<number | null>(null)

  const refreshUndoRedoState = useCallback(() => {
    setCanUndo(undoIndexRef.current > 0)
    setCanRedo(undoIndexRef.current >= 0 && undoIndexRef.current < undoStackRef.current.length - 1)
  }, [])

  const resetUndoHistory = useCallback(
    (snapshot: DailyReportValues) => {
      const cloned = cloneDailyReportValues(snapshot)
      undoStackRef.current = [cloned]
      undoIndexRef.current = 0
      lastHistorySignatureRef.current = createValuesHistorySignature(snapshot)
      refreshUndoRedoState()
    },
    [refreshUndoRedoState],
  )

  const pushUndoSnapshot = useCallback(
    (snapshot: DailyReportValues) => {
      if (isApplyingUndoRedoRef.current) return
      const signature = createValuesHistorySignature(snapshot)
      if (signature === lastHistorySignatureRef.current) return

      const currentStack = undoStackRef.current.slice(0, undoIndexRef.current + 1)
      currentStack.push(cloneDailyReportValues(snapshot))
      if (currentStack.length > UNDO_LIMIT) {
        currentStack.splice(0, currentStack.length - UNDO_LIMIT)
      }

      undoStackRef.current = currentStack
      undoIndexRef.current = currentStack.length - 1
      lastHistorySignatureRef.current = signature
      refreshUndoRedoState()
    },
    [refreshUndoRedoState],
  )

  const flushPendingUndoSnapshot = useCallback(() => {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current)
      undoTimerRef.current = null
    }
    pushUndoSnapshot(values)
  }, [pushUndoSnapshot, values])

  const handleUndo = useCallback(() => {
    flushPendingUndoSnapshot()
    if (undoIndexRef.current <= 0) return

    const nextIndex = undoIndexRef.current - 1
    const snapshot = undoStackRef.current[nextIndex]
    if (!snapshot) return

    isApplyingUndoRedoRef.current = true
    undoIndexRef.current = nextIndex
    lastHistorySignatureRef.current = createValuesHistorySignature(snapshot)
    setValues(cloneDailyReportValues(snapshot))
    refreshUndoRedoState()
    queueMicrotask(() => {
      isApplyingUndoRedoRef.current = false
    })
  }, [flushPendingUndoSnapshot, refreshUndoRedoState])

  const handleRedo = useCallback(() => {
    flushPendingUndoSnapshot()
    if (undoIndexRef.current >= undoStackRef.current.length - 1) return

    const nextIndex = undoIndexRef.current + 1
    const snapshot = undoStackRef.current[nextIndex]
    if (!snapshot) return

    isApplyingUndoRedoRef.current = true
    undoIndexRef.current = nextIndex
    lastHistorySignatureRef.current = createValuesHistorySignature(snapshot)
    setValues(cloneDailyReportValues(snapshot))
    refreshUndoRedoState()
    queueMicrotask(() => {
      isApplyingUndoRedoRef.current = false
    })
  }, [flushPendingUndoSnapshot, refreshUndoRedoState])

  const resetDirtyBaseline = useCallback((snapshot: DailyReportValues) => {
    const cloned = cloneDailyReportValues(snapshot)
    setBaselineValues(cloned)
    setBaselineSignature(createValuesHistorySignature(cloned))
  }, [])

  // isDirty via cheap O(1) signature comparison — no full diff on every keystroke
  const currentValuesSignature = useMemo(() => createValuesHistorySignature(values), [values])
  const isDirty = currentValuesSignature !== baselineSignature

  // Full diff is computed only once and shared between dirtyChanges (dialog) and dirtyPathSet (field highlights)
  // isDirty=false → skip entirely; isDirty=true → compute once
  const fullDirtyChanges = useMemo(() => {
    if (!isDirty) return []
    return buildDirtyChanges(baselineValues, values)
  }, [isDirty, baselineValues, values])

  // Only expose the changes array when the dialog is actually open
  const dirtyChanges = useMemo(() => (changesOpen ? fullDirtyChanges : []), [changesOpen, fullDirtyChanges])

  const dirtyPathSet = useMemo(() => new Set(fullDirtyChanges.map((change) => change.rawPath)), [fullDirtyChanges])

  const isDirtyPath = useCallback((path: string) => dirtyPathSet.has(path), [dirtyPathSet])
  const hasDirtyPrefix = useCallback(
    (prefix: string) => {
      for (const rawPath of dirtyPathSet) {
        if (rawPath === prefix || rawPath.startsWith(`${prefix}.`)) return true
      }
      return false
    },
    [dirtyPathSet],
  )
  const hasDirtyLine = useCallback((lineId: string) => hasDirtyPrefix(`lines.${lineId}`), [hasDirtyPrefix])

  const handleSaveLineMpCodesConfig = useCallback(
    async (nextLineMpCodesByLineNumber: Record<string, string[]>) => {
      if (!user) {
        toast.error("Sesi user tidak ditemukan.")
        return { error: "Sesi user tidak ditemukan." }
      }

      const normalizedMap = normalizeLineMpCodesByLineNumber(nextLineMpCodesByLineNumber)
      const result = await saveProductionFlowDailyReportConfigLatest({
        projectId,
        productNames,
        lineMpCodesByLineNumber: normalizedMap,
        updatedBy: {
          uid: user.uid,
          fullName: userProfile?.fullName,
        },
      })

      if (result.error) {
        toast.error(result.error)
        return { error: result.error }
      }

      setLineMpCodesByLineNumber(normalizedMap)
      toast.success("Setting MP per LINE berhasil disimpan.")
      return { error: null }
    },
    [productNames, projectId, user, userProfile?.fullName],
  )

  const handleCopyChanges = useCallback(async () => {
    if (dirtyChanges.length === 0) {
      toast.info("Tidak ada perubahan untuk disalin.")
      return
    }
    const output = dirtyChanges.map((change, index) => `${index + 1}. ${change.label}\n   - Path: ${change.rawPath}`).join("\n")
    try {
      await navigator.clipboard.writeText(output)
      toast.success("Daftar perubahan disalin.")
    } catch {
      toast.error("Gagal menyalin perubahan.")
    }
  }, [dirtyChanges])

  const handleGoToChange = useCallback((lineNumber?: number) => {
    setActiveTab("form")
    if (typeof lineNumber === "number") {
      pendingJumpLineRef.current = lineNumber
    }
    setChangesOpen(false)
  }, [])

  const changedInputsPanelContent = useMemo(
    () => (
      <div className="space-y-3 py-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">{dirtyChanges.length} perubahan sejak terakhir simpan report.</p>
          <Button type="button" variant="outline" size="sm" onClick={() => void handleCopyChanges()} disabled={dirtyChanges.length === 0}>
            <Copy className="mr-2 h-4 w-4" /> Salin Perubahan
          </Button>
        </div>

        <ScrollArea className="h-[60vh] pr-3 sm:h-[65vh]">
          {dirtyChanges.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada perubahan.</p>
          ) : (
            <div className="space-y-2">
              {dirtyChanges.map((change, index) => (
                <div key={change.id} className="rounded-md border p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <p className="text-sm font-medium">
                        {index + 1}. {change.label}
                      </p>
                      <p className="font-mono text-xs text-muted-foreground">{change.rawPath}</p>
                    </div>
                    <Button type="button" size="sm" variant="outline" onClick={() => handleGoToChange(change.lineNumber)}>
                      Buka
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </ScrollArea>
      </div>
    ),
    [dirtyChanges, handleCopyChanges, handleGoToChange],
  )

  useEffect(() => {
    const unsubConfig = subscribeProductionFlowDailyReportConfigLatest(projectId, (config) => {
      if (!config) return
      setProductNames(config.productNames)
      setLineMpCodesByLineNumber(config.lineMpCodesByLineNumber)
    })

    const unsubDraft = normalizedReportMonthKey
      ? subscribeProductionFlowDailyReportDraft(projectId, normalizedReportMonthKey, (_draft) => {
          if (hasHydratedDraftRef.current) {
            setIsLoading(false)
            return
          }
          hasHydratedDraftRef.current = true
          setIsLoading(false)
        })
      : (() => { setIsLoading(false); return () => {} })()

    const unsubReports = reportMonthDateKeyRange
      ? subscribeProductionFlowDailyReportsInRange(
          projectId,
          reportMonthDateKeyRange.startDateKey,
          reportMonthDateKeyRange.endDateKey,
          (items) => {
            setSavedReports(items)
            setSavedReportsStatus("idle")
          },
          () => {
            setSavedReports([])
            setSavedReportsStatus("error")
          },
        )
      : () => {}

    return () => {
      unsubConfig()
      unsubDraft()
      unsubReports()
      if (debounceRef.current) clearTimeout(debounceRef.current)
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current)
    }
  }, [projectId, normalizedReportMonthKey, reportMonthDateKeyRange])

  useEffect(() => {
    if (!normalizedReportMonthKey) {
      return () => {}
    }

    const monthSnapshotKey = `${projectId}:${normalizedReportMonthKey}`

    const unsubRp = subscribeRpWaferByMonth(
      projectId,
      normalizedReportMonthKey,
      (data) => {
        setRpUpdateData(data)
        setRpUpdateSnapshotKey(monthSnapshotKey)
      },
      () => {
        setRpUpdateData(null)
        setRpUpdateSnapshotKey(monthSnapshotKey)
      },
    )

    const unsubRpAwal = subscribeRpWaferAwalByMonth(
      projectId,
      normalizedReportMonthKey,
      (data) => {
        setRpAwalData(data)
        setRpAwalSnapshotKey(monthSnapshotKey)
      },
      () => {
        setRpAwalData(null)
        setRpAwalSnapshotKey(monthSnapshotKey)
      },
    )

    const unsubLhp = subscribeLhpInputFgByMonth(
      projectId,
      normalizedReportMonthKey,
      (data) => {
        setLhpData(data)
        setLhpSnapshotKey(monthSnapshotKey)
      },
      () => {
        setLhpData(null)
        setLhpSnapshotKey(monthSnapshotKey)
      },
    )

    const unsubMappings = subscribeItemMappingGroups(projectId, normalizedReportMonthKey, (data) => {
      setMappings(data)
      setMappingsSnapshotKey(monthSnapshotKey)
    })

    const unsubBp = subscribeBpRekapBsByMonth(
      projectId,
      normalizedReportMonthKey,
      (data) => {
        setBpData(data)
        setBpSnapshotKey(monthSnapshotKey)
      },
      () => {
        setBpData(null)
        setBpSnapshotKey(monthSnapshotKey)
      },
    )

    const unsubEepe = subscribeEepeManualMonthlyByMonth(
      projectId,
      normalizedReportMonthKey,
      (data) => {
        setEepeData(data)
        setEepeSnapshotKey(monthSnapshotKey)
      },
      () => {
        setEepeData(null)
        setEepeSnapshotKey(monthSnapshotKey)
      },
    )

    return () => {
      unsubRp()
      unsubRpAwal()
      unsubLhp()
      unsubMappings()
      unsubBp()
      unsubEepe()
    }
  }, [projectId, normalizedReportMonthKey])

  const scopedSavedReports = useMemo(
    () => (reportMonthDateKeyRange ? savedReports : []),
    [reportMonthDateKeyRange, savedReports],
  )
  const scopedSavedReportsStatus = reportMonthDateKeyRange ? savedReportsStatus : "idle"
  const scopedRpUpdateData = rpUpdateSnapshotKey === activeMonthSnapshotKey ? rpUpdateData : null
  const scopedRpAwalData = rpAwalSnapshotKey === activeMonthSnapshotKey ? rpAwalData : null
  const effectiveLhpData = lhpSnapshotKey === activeMonthSnapshotKey ? lhpData : null
  const scopedBpData = bpSnapshotKey === activeMonthSnapshotKey ? bpData : null
  const scopedEepeData = eepeSnapshotKey === activeMonthSnapshotKey ? eepeData : null
  const scopedMappings = useMemo(
    () => (mappingsSnapshotKey === activeMappingsSnapshotKey ? mappings : []),
    [activeMappingsSnapshotKey, mappings, mappingsSnapshotKey],
  )

  const scopedRpUpdateLoading = Boolean(activeMonthSnapshotKey) && rpUpdateSnapshotKey !== activeMonthSnapshotKey
  const scopedRpAwalLoading = Boolean(activeMonthSnapshotKey) && rpAwalSnapshotKey !== activeMonthSnapshotKey
  const scopedLhpLoading = Boolean(activeMonthSnapshotKey) && lhpSnapshotKey !== activeMonthSnapshotKey
  const scopedBpLoading = Boolean(activeMonthSnapshotKey) && bpSnapshotKey !== activeMonthSnapshotKey
  const scopedEepeLoading = Boolean(activeMonthSnapshotKey) && eepeSnapshotKey !== activeMonthSnapshotKey
  const mappingsLoading = mappingsSnapshotKey !== activeMappingsSnapshotKey

  const rpData = rpSource === "awal" ? scopedRpAwalData : scopedRpUpdateData

  const effectiveMappings = useMemo<ItemMappingByLine[]>(() => {
    if (rpSource === "awal") {
      return scopedMappings.map((mapping) => ({
        ...mapping,
        rpItemNo: mapping.rpAwalItemNo,
        rpItemName: mapping.rpAwalItemName,
        rpLines: mapping.rpAwalLines,
      }))
    }
    return scopedMappings
  }, [scopedMappings, rpSource])

  useEffect(() => {
    if (skipAutosaveRef.current || !user) return
    if (debounceRef.current) clearTimeout(debounceRef.current)

    debounceRef.current = setTimeout(async () => {
      setIsSavingDraft(true)
      if (!normalizedReportMonthKey) return
      const result = await saveProductionFlowDailyReportDraft({
        projectId,
        monthKey: normalizedReportMonthKey,
        values,
        updatedBy: {
          uid: user.uid,
          fullName: userProfile?.fullName,
        },
      })
      setIsSavingDraft(false)
      if (result.error) toast.error(result.error)
    }, AUTOSAVE_MS)
  }, [projectId, normalizedReportMonthKey, user, userProfile?.fullName, values])

  useEffect(() => {
    if (!pendingBaselineResetRef.current) return
    pendingBaselineResetRef.current = false
    setTimeout(() => {
      resetDirtyBaseline(values)
    }, 0)
  }, [resetDirtyBaseline, values])

  useEffect(() => {
    if (pendingHistoryResetRef.current) {
      pendingHistoryResetRef.current = false
      resetUndoHistory(values)
      return
    }

    if (isApplyingUndoRedoRef.current) return

    if (undoTimerRef.current) clearTimeout(undoTimerRef.current)
    undoTimerRef.current = setTimeout(() => {
      pushUndoSnapshot(values)
      undoTimerRef.current = null
    }, UNDO_DEBOUNCE_MS)

    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current)
    }
  }, [pushUndoSnapshot, resetUndoHistory, values])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return
      if (isEditableElement(event.target)) return

      const key = event.key.toLowerCase()
      if (key === "z" && event.shiftKey) {
        event.preventDefault()
        handleRedo()
        return
      }
      if (key === "z") {
        event.preventDefault()
        handleUndo()
        return
      }
      if (key === "y") {
        event.preventDefault()
        handleRedo()
      }
    }

    window.addEventListener("keydown", onKeyDown)
    return () => {
      window.removeEventListener("keydown", onKeyDown)
    }
  }, [handleRedo, handleUndo])

  useEffect(() => {
    if (!isDirty) return

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ""
    }

    window.addEventListener("beforeunload", handleBeforeUnload)
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload)
    }
  }, [isDirty])

  useEffect(() => {
    if (linesLoading) return
    setTimeout(() => {
      setValues((prev) => {
        const mergedLines = mergeLinesWithMaster(activeLines, prev.lines)
        if (mergedLines === prev.lines) return prev
        return { ...prev, lines: mergedLines }
      })
    }, 0)
  }, [activeLines, linesLoading])

  const mergedAoa = useMemo<PlanVsActualCell[][] | null>(() => {
    if (!rpData || !effectiveLhpData) return null
    const result = buildPlanVsActualAoa(
      rpData.aoa,
      effectiveLhpData.aoa,
      effectiveMappings,
      undefined,
      normalizedReportMonthKey ?? undefined,
    )
    return result.length > 0 ? (result as PlanVsActualCell[][]) : null
  }, [effectiveLhpData, effectiveMappings, normalizedReportMonthKey, rpData])

  const dailyColumnPair = useMemo(
    () => (mergedAoa ? findDailyColumnPair(mergedAoa, values.meta.date) : null),
    [mergedAoa, values.meta.date],
  )

  const rekapStatus = useMemo<"loading" | "missing" | "date-missing" | "ready">(() => {
    if (scopedRpUpdateLoading || scopedRpAwalLoading || scopedLhpLoading || mappingsLoading) return "loading"
    if (!rpData || !effectiveLhpData) return "missing"
    if (!mergedAoa || mergedAoa.length === 0) return "missing"
    if (!dailyColumnPair) return "date-missing"
    return "ready"
  }, [dailyColumnPair, effectiveLhpData, mappingsLoading, mergedAoa, rpData, scopedLhpLoading, scopedRpAwalLoading, scopedRpUpdateLoading])

  const totals = useMemo(() => computeDailyReportTotals(values), [values])
  const lineNameMap = useMemo(() => new Map(activeLines.map((line) => [line.lineNumber, line.lineName])), [activeLines])
  const bpAoa = useMemo(() => (scopedBpData?.aoa ?? []) as PlanVsActualCell[][], [scopedBpData])
  const transformedEepeAoa = useMemo<PlanVsActualCell[][]>(
    () =>
      scopedEepeData?.aoa?.length
        ? (injectEepeManualAllLinesTotalRows(injectEepeManualPercentRows(scopedEepeData.aoa as PlanVsActualCell[][])) as PlanVsActualCell[][])
        : [],
    [scopedEepeData],
  )
  const accumulation = useMemo(() => {
    // Only compute expensive accumulation when the preview tab is actually visible
    if (activeTab !== "preview") return null
    if (!mergedAoa) return null
    const pairs = listDailyColumnPairsUpToDate(mergedAoa, values.meta.date)
    if (pairs.length === 0) return null

    const productsByLine = new Map<number, Map<string, { name: string; plan: number; actual: number }>>()

    for (const row of mergedAoa.slice(3)) {
      const lineLabel = String(row[0] ?? "").trim()
      if (!lineLabel || lineLabel.toUpperCase().startsWith("TOTAL")) continue
      const lineMatch = lineLabel.match(/(\d+)/)
      if (!lineMatch) continue
      const lineNumber = Number(lineMatch[1])
      if (!Number.isFinite(lineNumber)) continue

      const planName = String(row[2] ?? "").trim()
      const actualName = String(row[4] ?? "").trim()
      const name = productNameSource === "lhp" ? actualName || planName : planName || actualName
      if (!name) continue

      let planSum = 0
      let actualSum = 0
      for (const pair of pairs) {
        planSum += toNumeric(row[pair.planCol] ?? null)
        actualSum += toNumeric(row[pair.actualCol] ?? null)
      }
      if (actualSum <= 0) continue

      const lineMap = productsByLine.get(lineNumber) ?? new Map<string, { name: string; plan: number; actual: number }>()
      const key = name.toLowerCase()
      const existing = lineMap.get(key)
      if (existing) {
        existing.plan += planSum
        existing.actual += actualSum
      } else {
        lineMap.set(key, { name, plan: planSum, actual: actualSum })
      }
      productsByLine.set(lineNumber, lineMap)
    }

    const lines = Array.from(productsByLine.entries())
      .map(([lineNumber, itemsMap]) => ({
        lineNumber,
        items: Array.from(itemsMap.values()).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" })),
      }))
      .sort((a, b) => a.lineNumber - b.lineNumber)

    if (lines.length === 0) return null

    let totalPlan = 0
    let totalActual = 0
    for (const line of lines) {
      for (const item of line.items) {
        totalPlan += item.plan
        totalActual += item.actual
      }
    }

    const currentDate = dateKeyToDate(values.meta.date)

    let bbNumerator = 0
    let bbDenominator = 0
    let hasBbAccumulation = false
    let alluNumerator = 0
    let alluDenominator = 0
    let hasAlluAccumulation = false
    let kartonNumerator = 0
    let kartonDenominator = 0
    let hasKartonAccumulation = false

    if (reportMonthDateRange && currentDate) {
      const activeLineNumbers = values.lines.map((line) => line.lineNumber)
      const cursor = new Date(reportMonthDateRange.startDate)
      const endTime = currentDate.getTime()

      while (cursor.getTime() <= endTime) {
        const dateKey = toDateKey(cursor)

        for (const lineNumber of activeLineNumbers) {
          const eepeTotals = getEepeManualDailyTotalRaw(transformedEepeAoa, dateKey, lineNumber)
          if (eepeTotals.totalBs !== null && eepeTotals.input !== null && eepeTotals.input > 0) {
            bbNumerator += eepeTotals.totalBs
            bbDenominator += eepeTotals.input
            hasBbAccumulation = true
          }

          const pakaiAllu = getBpDailyValue(bpAoa, dateKey, lineNumber, "Total", "Pakai allu")
          const bsAllu = getBpDailyValue(bpAoa, dateKey, lineNumber, "Total", "BS allu")
          const alluSourceDenominator = (pakaiAllu ?? 0) + (bsAllu ?? 0)
          if (bsAllu !== null && alluSourceDenominator > 0) {
            alluNumerator += bsAllu
            alluDenominator += alluSourceDenominator
            hasAlluAccumulation = true
          }

          const pakaiKarton = getBpDailyValue(bpAoa, dateKey, lineNumber, "Total", "Pakai karton")
          const bsKarton = getBpDailyValue(bpAoa, dateKey, lineNumber, "Total", "BS karton")
          const kartonSourceDenominator = (pakaiKarton ?? 0) + (bsKarton ?? 0)
          if (bsKarton !== null && kartonSourceDenominator > 0) {
            kartonNumerator += bsKarton
            kartonDenominator += kartonSourceDenominator
            hasKartonAccumulation = true
          }
        }

        cursor.setDate(cursor.getDate() + 1)
      }
    }

    return {
      lines,
      totalPlan,
      totalActual,
      badstock: {
        bb: hasBbAccumulation ? computeRatioPercent(bbNumerator, bbDenominator) : null,
        allu: hasAlluAccumulation ? computeRatioPercent(alluNumerator, alluDenominator) : null,
        karton: hasKartonAccumulation ? computeRatioPercent(kartonNumerator, kartonDenominator) : null,
      },
    } satisfies DailyReportAccumulationSummary
  }, [activeTab, bpAoa, mergedAoa, productNameSource, reportMonthDateRange, transformedEepeAoa, values.lines, values.meta.date])

  const accumulationText = useMemo(() => buildAccumulationText(accumulation, values.meta.date), [accumulation, values.meta.date])
  const masterMpCodes = useMemo(() => normalizeMpCodeList(activeMesins.map((mesin) => mesin.mesinCode)), [activeMesins])
  const previewText = useMemo(() => {
    const base = buildPreviewText(values)
    return accumulationText ? `${base}\n\n${accumulationText}` : base
  }, [accumulationText, values])
  const filteredSavedReports = useMemo(() => {
    const query = savedSearch.trim().toLowerCase()
    if (!query) return scopedSavedReports
    return scopedSavedReports.filter((report) => {
      const formattedDate = toDateLabel(report.dateKey).toLowerCase()
      const updatedBy = report.updatedBy?.fullName?.toLowerCase() ?? report.updatedBy?.uid?.toLowerCase() ?? ""
      return report.dateKey.toLowerCase().includes(query) || formattedDate.includes(query) || updatedBy.includes(query)
    })
  }, [scopedSavedReports, savedSearch])
  const todayDate = useMemo(() => dateKeyToDate(toDateKey(new Date())), [])
  const effectiveMonthEndDate = useMemo(() => {
    if (!reportMonthDateRange) return todayDate
    if (!todayDate) return reportMonthDateRange.endDate
    return todayDate < reportMonthDateRange.endDate ? todayDate : reportMonthDateRange.endDate
  }, [reportMonthDateRange, todayDate])

  useEffect(() => {
    if (!reportMonthDateRange || !effectiveMonthEndDate) return
    const currentDate = dateKeyToDate(values.meta.date)
    if (!currentDate) return
    const clampedDate = clampDateToRange(currentDate, {
      startDate: reportMonthDateRange.startDate,
      endDate: effectiveMonthEndDate,
    })
    if (toDateKey(clampedDate) === values.meta.date) return
    setTimeout(() => {
      setValues((prev) => ({
        ...prev,
        meta: {
          ...prev.meta,
          date: toDateKey(clampedDate),
        },
      }))
    }, 0)
  }, [effectiveMonthEndDate, reportMonthDateRange, setValues, values.meta.date])

  const lineActiveMpCodesByLineNumber = useMemo(() => {
    const masterSet = new Set(masterMpCodes)
    const result: Record<string, string[]> = {}

    for (const line of values.lines) {
      const configured = lineMpCodesByLineNumber[String(line.lineNumber)] ?? []
      result[String(line.lineNumber)] = normalizeMpCodeList(configured.filter((code) => masterSet.has(code)))
    }

    return result
  }, [lineMpCodesByLineNumber, masterMpCodes, values.lines])
  const lineIssueState = useDailyReportLineIssueState({
    values,
    setValues,
    lineNameMap,
    lineSearch,
    setLineSearch,
    lineActiveMpCodesByLineNumber,
  })

  useEffect(() => {
    if (pendingJumpLineRef.current === null) return
    lineIssueState.setActiveLineNumber(pendingJumpLineRef.current)
    pendingJumpLineRef.current = null
  }, [lineIssueState])

  const handleSaveReport = async () => {
    const nextErrors = validateDailyReportValues(values)
    setErrors(nextErrors)
    if (nextErrors.length > 0) {
      toast.error("Periksa data form sebelum simpan report.")
      return
    }

    if (!user) {
      toast.error("Sesi user tidak ditemukan.")
      return
    }

    setIsSavingReport(true)
    const result = await saveProductionFlowDailyReportByDate({
      projectId,
      dateKey: values.meta.date,
      values,
      previewText,
      updatedBy: {
        uid: user.uid,
        fullName: userProfile?.fullName,
      },
    })
    setIsSavingReport(false)

    if (result.error) {
      toast.error(result.error)
      return
    }
    resetDirtyBaseline(values)
    resetUndoHistory(values)
    setChangesOpen(false)
    toast.success("Report harian berhasil disimpan.")
  }

  const handleStartNewForm = useCallback(async () => {
    setIsStartingNewForm(true)
    hasHydratedDraftRef.current = true
    skipAutosaveRef.current = true
    pendingHistoryResetRef.current = true
    pendingBaselineResetRef.current = true
    setErrors([])
    setChangesOpen(false)
    setActiveTab("form")
    setFormMode("editor")

    const nextValues = createDefaultDailyReportValues()
    const nextLines = mergeLinesWithMaster(activeLines, nextValues.lines)

    setValues({
      ...nextValues,
      lines: nextLines,
    })

    setTimeout(() => {
      skipAutosaveRef.current = false
      setIsStartingNewForm(false)
    }, 100)
  }, [activeLines])

  const handleBackToChooser = useCallback(() => {
    setActiveTab("form")
    setFormMode("chooser")
  }, [])

  const hydrateValuesFromExternal = useCallback((nextValues: DailyReportValues) => {
    hasHydratedDraftRef.current = true
    skipAutosaveRef.current = true
    pendingHistoryResetRef.current = true
    pendingBaselineResetRef.current = true
    setErrors([])
    setChangesOpen(false)
    setFormMode("editor")
    setValues(nextValues)
    setTimeout(() => {
      skipAutosaveRef.current = false
    }, 100)
  }, [])

  return {
    activeLines,
    linesLoading,
    linesError,
    activeTab,
    setActiveTab,
    formMode,
    setFormMode,
    values,
    setValues,
    productNames,
    savedReports: scopedSavedReports,
    savedReportsStatus: scopedSavedReportsStatus,
    savedSearch,
    setSavedSearch,
    isLoading,
    isSavingDraft,
    isSavingReport,
    errors,
    lineMpCodesByLineNumber,
    handleSaveLineMpCodesConfig,
    activeLineNumber: lineIssueState.activeLineNumber,
    lineSwitcherOpen: lineIssueState.lineSwitcherOpen,
    issueEditorOpen: lineIssueState.issueEditorOpen,
    setIssueEditorOpen: lineIssueState.setIssueEditorOpen,
    lineSearch,
    setLineSearch,
    productNameSource,
    setProductNameSource,
    rpSource,
    setRpSource,
    bpData: scopedBpData,
    eepeData: scopedEepeData,
    bpLoading: scopedBpLoading,
    eepeLoading: scopedEepeLoading,
    mergedAoa,
    dailyColumnPair,
    rekapStatus,
    totals,
    lineNameMap,
    accumulationText,
    masterMpCodes,
    previewText,
    filteredSavedReports,
    todayDate,
    reportMonthDateRange,
    reportMonthDateKeyRange,
    effectiveMonthEndDate,
    isLoadingProdukFromRekap,
    setIsLoadingProdukFromRekap,
    isLoadingBsFromRekap,
    setIsLoadingBsFromRekap,
    isStartingNewForm,
    canUndo,
    canRedo,
    handleUndo,
    handleRedo,
    changesOpen,
    setChangesOpen,
    dirtyChanges,
    dirtyChangesCount: fullDirtyChanges.length,
    isDirty,
    isDirtyPath,
    hasDirtyPrefix,
    hasDirtyLine,
    changedInputsPanelContent,
    activeLineIndex: lineIssueState.activeLineIndex,
    activeLine: lineIssueState.activeLine,
    activeIssue: lineIssueState.activeIssue,
    issueMpCodeOptions: lineIssueState.issueMpCodeOptions,
    issueSensors: lineIssueState.issueSensors,
    filteredLines: lineIssueState.filteredLines,
    setLine: lineIssueState.setLine,
    updateActiveIssue: lineIssueState.updateActiveIssue,
    handleAddIssue: lineIssueState.handleAddIssue,
    handleDeleteIssue: lineIssueState.handleDeleteIssue,
    handleEditIssue: lineIssueState.handleEditIssue,
    handleIssueDragEnd: lineIssueState.handleIssueDragEnd,
    handleIssueCategoryChange: lineIssueState.handleIssueCategoryChange,
    handleAddOvenStop: lineIssueState.handleAddOvenStop,
    handleRemoveOvenStop: lineIssueState.handleRemoveOvenStop,
    handleUpdateOvenStop: lineIssueState.handleUpdateOvenStop,
    handleLineSwitcherOpenChange: lineIssueState.handleLineSwitcherOpenChange,
    handleSelectLine: lineIssueState.handleSelectLine,
    handlePrevLine: lineIssueState.handlePrevLine,
    handleNextLine: lineIssueState.handleNextLine,
    handleStartNewForm,
    handleBackToChooser,
    handleSaveReport,
    hydrateValuesFromExternal,
  }
}
