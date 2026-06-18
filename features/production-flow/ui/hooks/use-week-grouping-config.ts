"use client"

import { useCallback, useEffect, useMemo, useState } from "react"

import { toast } from "sonner"

import {
  DEFAULT_PRODUCTION_FLOW_WEEK_GROUPING_CONFIG,
  saveProductionFlowWeekGroupingConfig,
  subscribeProductionFlowWeekGroupingConfig,
  type GlobalWeekGroupingMode,
  type ProductionFlowWeekGroupingConfig,
} from "@/features/production-flow/data/config/week-grouping-config-firestore"
import { getMonthDateKeyRange } from "@/features/production-flow/data/shared/month-key-utils"
import { parseCustomEndDaysInput } from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import type { WeeklyReportPeriodInfo } from "@/features/production-flow/ui/lib/weekly/weekly-report-types"
import { useAuth } from "@/lib/firebase/auth-context"

function padDay(value: number): string {
  return String(value).padStart(2, "0")
}

function getLastDayOfMonth(monthKey: string): number {
  const range = getMonthDateKeyRange(monthKey)
  if (!range) return 31
  return Number(range.endDateKey.slice(-2)) || 31
}

function toDateKey(monthKey: string, day: number): string {
  return `${monthKey}-${padDay(day)}`
}

function getWeekday(day: number, monthKey: string): number {
  const [yearText, monthText] = monthKey.split("-")
  const year = Number(yearText)
  const monthIndex = Number(monthText) - 1
  return new Date(year, monthIndex, day).getDay()
}

export function buildPeriodInfoFromMonthConfig(
  monthKey: string,
  mode: GlobalWeekGroupingMode,
  customEndDays: number[],
): WeeklyReportPeriodInfo[] {
  const lastDay = getLastDayOfMonth(monthKey)
  if (lastDay <= 0) return []

  const endDays = mode === "custom"
    ? Array.from(new Set(customEndDays.filter((day) => Number.isInteger(day) && day >= 1 && day <= lastDay))).sort((a, b) => a - b)
    : (() => {
        const values: number[] = []
        for (let day = 1; day <= lastDay; day += 1) {
          if (getWeekday(day, monthKey) === 0) {
            values.push(day)
          }
        }
        return values
      })()

  const normalizedEndDays = endDays.at(-1) === lastDay ? endDays : [...endDays, lastDay]
  const periods: WeeklyReportPeriodInfo[] = []
  let startDay = 1

  normalizedEndDays.forEach((endDay, index) => {
    if (endDay < startDay) return
    periods.push({
      periodNumber: index + 1,
      label: `P${index + 1}`,
      startDateKey: toDateKey(monthKey, startDay),
      endDateKey: toDateKey(monthKey, endDay),
      dayCount: endDay - startDay + 1,
    })
    startDay = endDay + 1
  })

  return periods
}

interface UseWeekGroupingConfigResult {
  config: ProductionFlowWeekGroupingConfig
  monthKey: string
  draftMode: GlobalWeekGroupingMode
  setDraftMode: (value: GlobalWeekGroupingMode) => void
  draftInput: string
  setDraftInput: (value: string) => void
  customEndDays: number[]
  isDirty: boolean
  isSaving: boolean
  periodInfo: WeeklyReportPeriodInfo[]
  save: () => Promise<boolean>
  reset: () => void
}

export function useWeekGroupingConfig(projectId: string, monthKey: string): UseWeekGroupingConfigResult {
  const { user, userProfile } = useAuth()
  const [config, setConfig] = useState<ProductionFlowWeekGroupingConfig>(DEFAULT_PRODUCTION_FLOW_WEEK_GROUPING_CONFIG)
  const [draftMode, setDraftMode] = useState<GlobalWeekGroupingMode>(DEFAULT_PRODUCTION_FLOW_WEEK_GROUPING_CONFIG.mode)
  const [draftInput, setDraftInput] = useState("")
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (!monthKey) return

    const unsubscribe = subscribeProductionFlowWeekGroupingConfig(
      projectId,
      monthKey,
      (nextConfig) => {
        setConfig(nextConfig)
        setDraftMode(nextConfig.mode)
        setDraftInput(nextConfig.mode === "custom" ? nextConfig.customEndDays.join(",") : "")
      },
      () => {
        toast.error("Gagal memuat konfigurasi week grouping")
      },
    )

    return unsubscribe
  }, [monthKey, projectId])

  const customEndDays = useMemo(() => {
    return draftMode === "custom" ? parseCustomEndDaysInput(draftInput) : []
  }, [draftInput, draftMode])

  const draftSignature = useMemo(() => {
    return `${draftMode}::${draftMode === "custom" ? customEndDays.join(",") : ""}`
  }, [customEndDays, draftMode])

  const savedSignature = useMemo(() => {
    return `${config.mode}::${config.mode === "custom" ? config.customEndDays.join(",") : ""}`
  }, [config.customEndDays, config.mode])

  const isDirty = draftSignature !== savedSignature

  const periodInfo = useMemo(() => {
    if (!monthKey) return []
    return buildPeriodInfoFromMonthConfig(monthKey, draftMode, customEndDays)
  }, [customEndDays, draftMode, monthKey])

  const reset = useCallback(() => {
    setDraftMode(config.mode)
    setDraftInput(config.mode === "custom" ? config.customEndDays.join(",") : "")
  }, [config.customEndDays, config.mode])

  const save = useCallback(async () => {
    if (!user) {
      toast.error("Login diperlukan untuk menyimpan konfigurasi week grouping")
      return false
    }

    if (!monthKey) {
      toast.error("Pilih bulan terlebih dahulu")
      return false
    }

    setIsSaving(true)
    const result = await saveProductionFlowWeekGroupingConfig(projectId, monthKey, {
      mode: draftMode,
      customEndDays,
      updatedBy: {
        uid: user.uid,
        fullName: userProfile?.fullName ?? undefined,
      },
    })
    setIsSaving(false)

    if (result.error) {
      toast.error(result.error)
      return false
    }

    toast.success("Konfigurasi week grouping berhasil disimpan")
    return true
  }, [customEndDays, draftMode, monthKey, projectId, user, userProfile?.fullName])

  return {
    config,
    monthKey,
    draftMode,
    setDraftMode,
    draftInput,
    setDraftInput,
    customEndDays,
    isDirty,
    isSaving,
    periodInfo,
    save,
    reset,
  }
}
