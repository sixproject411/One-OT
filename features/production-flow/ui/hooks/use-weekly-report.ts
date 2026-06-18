"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { toast } from "sonner"

import { subscribeDowntimeByMonth, type DowntimeSavedDocument } from "@/features/production-flow/data/downtime/downtime-firestore"
import { subscribeOeeEntryByMonth, type OeeEntrySavedDocument } from "@/features/production-flow/data/oee/oee-entry-firestore"
import { saveWeeklyReport, subscribeWeeklyReport } from "@/features/production-flow/data/weekly/weekly-report-firestore"
import {
  DEFAULT_WEEKLY_OEE_LINE_ANALYSIS,
  DEFAULT_WEEKLY_REPORT_VALUES,
  type WeeklyOeeKendalaEntry,
  type WeeklyReportDocument,
  type WeeklyReportPeriodInfo,
  type WeeklyReportValues,
} from "@/features/production-flow/ui/lib/weekly/weekly-report-types"
import { buildWeeklyOeeAutoData } from "@/features/production-flow/ui/lib/weekly/weekly-report-data-builder"
import { useAuth } from "@/lib/firebase/auth-context"

function buildWeekKey(monthKey: string, periodNumber: number): string {
  return `${monthKey}-P${periodNumber}`
}

function cloneValues(values: WeeklyReportValues): WeeklyReportValues {
  return JSON.parse(JSON.stringify(values)) as WeeklyReportValues
}

function lineKey(lineNumber: number): string {
  return String(lineNumber)
}

interface UseWeeklyReportResult {
  weekKey: string | null
  values: WeeklyReportValues
  saving: boolean
  loading: boolean
  saveError: string | null
  updatedAt: Date | null
  updatedByName: string | null
  autoData: ReturnType<typeof buildWeeklyOeeAutoData>
  updateLineAnalysisField: (lineNumber: number, field: "asIs" | "polaMasalah" | "correctiveAction" | "preventiveAction", value: string) => void
  addKendala: (lineNumber: number) => void
  updateKendala: (lineNumber: number, kendalaId: string, field: keyof Omit<WeeklyOeeKendalaEntry, "id">, value: string) => void
  removeKendala: (lineNumber: number, kendalaId: string) => void
}

export function useWeeklyReport(
  projectId: string,
  monthKey: string,
  activePeriod: WeeklyReportPeriodInfo | null,
): UseWeeklyReportResult {
  const { user, userProfile } = useAuth()
  const [oeeDocument, setOeeDocument] = useState<OeeEntrySavedDocument | null>(null)
  const [oeeSnapshotKey, setOeeSnapshotKey] = useState("")
  const [downtimeDocuments, setDowntimeDocuments] = useState<DowntimeSavedDocument[]>([])
  const [downtimeSnapshotKey, setDowntimeSnapshotKey] = useState("")
  const [weeklyDocument, setWeeklyDocument] = useState<WeeklyReportDocument | null>(null)
  const [weeklySnapshotKey, setWeeklySnapshotKey] = useState("")
  const [values, setValues] = useState<WeeklyReportValues>(DEFAULT_WEEKLY_REPORT_VALUES)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const baselineSignatureRef = useRef(JSON.stringify(DEFAULT_WEEKLY_REPORT_VALUES))
  const isHydratingRef = useRef(false)

  const monthSnapshotKey = `${projectId}:${monthKey}`
  const weekKey = activePeriod ? buildWeekKey(monthKey, activePeriod.periodNumber) : null
  const weekSnapshotKey = `${projectId}:${weekKey ?? ""}`

  useEffect(() => {
    if (!monthKey) return () => undefined

    const unsubscribe = subscribeOeeEntryByMonth(
      projectId,
      monthKey,
      (doc) => {
        setOeeDocument(doc)
        setOeeSnapshotKey(monthSnapshotKey)
      },
    )

    return unsubscribe
  }, [monthKey, monthSnapshotKey, projectId])

  useEffect(() => {
    if (!monthKey) return () => undefined

    const unsubscribe = subscribeDowntimeByMonth(
      projectId,
      monthKey,
      (docs) => {
        setDowntimeDocuments(docs)
        setDowntimeSnapshotKey(monthSnapshotKey)
      },
      () => {
        setDowntimeDocuments([])
        setDowntimeSnapshotKey(monthSnapshotKey)
      },
    )

    return unsubscribe
  }, [monthKey, monthSnapshotKey, projectId])

  useEffect(() => {
    if (!weekKey) {
      setWeeklyDocument(null)
      setWeeklySnapshotKey(weekSnapshotKey)
      setValues(DEFAULT_WEEKLY_REPORT_VALUES)
      baselineSignatureRef.current = JSON.stringify(DEFAULT_WEEKLY_REPORT_VALUES)
      return () => undefined
    }

    const unsubscribe = subscribeWeeklyReport(
      projectId,
      weekKey,
      (doc) => {
        isHydratingRef.current = true
        const nextValues = cloneValues(doc?.values ?? DEFAULT_WEEKLY_REPORT_VALUES)
        setWeeklyDocument(doc)
        setWeeklySnapshotKey(weekSnapshotKey)
        setValues(nextValues)
        baselineSignatureRef.current = JSON.stringify(nextValues)
        queueMicrotask(() => {
          isHydratingRef.current = false
        })
      },
      () => {
        setWeeklyDocument(null)
        setWeeklySnapshotKey(weekSnapshotKey)
      },
    )

    return unsubscribe
  }, [projectId, weekKey, weekSnapshotKey])

  const scopedOeeDocument = oeeSnapshotKey === monthSnapshotKey ? oeeDocument : null
  const scopedDowntimeDocuments = useMemo(
    () => (downtimeSnapshotKey === monthSnapshotKey ? downtimeDocuments : []),
    [downtimeDocuments, downtimeSnapshotKey, monthSnapshotKey],
  )
  const loading = Boolean(monthKey) && (
    oeeSnapshotKey !== monthSnapshotKey
    || downtimeSnapshotKey !== monthSnapshotKey
    || (weekKey !== null && weeklySnapshotKey !== weekSnapshotKey)
  )

  const autoData = useMemo(() => {
    if (!activePeriod) {
      return { summaryByLine: [], downtimeReferenceRows: [] }
    }

    return buildWeeklyOeeAutoData(
      scopedOeeDocument,
      scopedDowntimeDocuments,
      activePeriod.startDateKey,
      activePeriod.endDateKey,
    )
  }, [activePeriod, scopedDowntimeDocuments, scopedOeeDocument])

  useEffect(() => {
    if (!weekKey || !activePeriod) return
    if (isHydratingRef.current) return
    const signature = JSON.stringify(values)
    if (signature === baselineSignatureRef.current) return

    const timeoutId = window.setTimeout(async () => {
      if (!user) return
      setSaving(true)
      setSaveError(null)

      const result = await saveWeeklyReport(projectId, {
        weekKey,
        monthKey,
        periodNumber: activePeriod.periodNumber,
        startDateKey: activePeriod.startDateKey,
        endDateKey: activePeriod.endDateKey,
        values,
        updatedBy: {
          uid: user.uid,
          fullName: userProfile?.fullName ?? undefined,
        },
      })

      setSaving(false)
      if (result.error) {
        setSaveError(result.error)
        toast.error(result.error)
        return
      }

      baselineSignatureRef.current = JSON.stringify(values)
    }, 700)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [activePeriod, monthKey, projectId, user, userProfile?.fullName, values, weekKey])

  const ensureLineAnalysis = useCallback((draft: WeeklyReportValues, lineNumber: number) => {
    const key = lineKey(lineNumber)
    draft.analisaOee.perLine[key] ??= { ...DEFAULT_WEEKLY_OEE_LINE_ANALYSIS, kendala: [] }
    return draft.analisaOee.perLine[key]
  }, [])

  const updateLineAnalysisField = useCallback<UseWeeklyReportResult["updateLineAnalysisField"]>((lineNumber, field, value) => {
    setValues((prev) => {
      const next = cloneValues(prev)
      ensureLineAnalysis(next, lineNumber)[field] = value
      return next
    })
  }, [ensureLineAnalysis])

  const addKendala = useCallback<UseWeeklyReportResult["addKendala"]>((lineNumber) => {
    setValues((prev) => {
      const next = cloneValues(prev)
      ensureLineAnalysis(next, lineNumber).kendala.push({
        id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        tanggal: "",
        stopOven: "",
        areaMesin: "",
        kendala: "",
        lossOutput: "",
      })
      return next
    })
  }, [ensureLineAnalysis])

  const updateKendala = useCallback<UseWeeklyReportResult["updateKendala"]>((lineNumber, kendalaId, field, value) => {
    setValues((prev) => {
      const next = cloneValues(prev)
      const target = ensureLineAnalysis(next, lineNumber).kendala.find((item) => item.id === kendalaId)
      if (target) {
        target[field] = value
      }
      return next
    })
  }, [ensureLineAnalysis])

  const removeKendala = useCallback<UseWeeklyReportResult["removeKendala"]>((lineNumber, kendalaId) => {
    setValues((prev) => {
      const next = cloneValues(prev)
      const lineAnalysis = ensureLineAnalysis(next, lineNumber)
      lineAnalysis.kendala = lineAnalysis.kendala.filter((item) => item.id !== kendalaId)
      return next
    })
  }, [ensureLineAnalysis])

  return {
    weekKey,
    values,
    saving,
    loading,
    saveError,
    updatedAt: weeklyDocument?.updatedAt ?? null,
    updatedByName: weeklyDocument?.updatedBy?.fullName ?? null,
    autoData,
    updateLineAnalysisField,
    addKendala,
    updateKendala,
    removeKendala,
  }
}
