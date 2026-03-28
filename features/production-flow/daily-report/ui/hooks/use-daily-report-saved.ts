"use client"

import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"

import {
  deleteProductionFlowDailyReportByDate,
  deleteProductionFlowDailyReportReportsInRange,
  getProductionFlowDailyReportByDate,
  type ProductionFlowSavedReportItem,
} from "@/features/production-flow/daily-report/data/reports"
import { buildPreviewText } from "@/features/production-flow/daily-report/ui/daily-report-utils"
import type { DailyReportValues } from "@/features/production-flow/daily-report/model/schema"

interface UseDailyReportSavedParams {
  projectId: string
  reportMonthKey: string
  reportMonthDateKeyRange: { startDateKey: string; endDateKey: string } | null
  hydrateValuesFromExternal: (nextValues: DailyReportValues) => void
  setActiveTab: (tab: string) => void
}

export function useDailyReportSaved({
  projectId,
  reportMonthKey,
  reportMonthDateKeyRange,
  hydrateValuesFromExternal,
  setActiveTab,
}: UseDailyReportSavedParams) {
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null)
  const [selectedReport, setSelectedReport] = useState<ProductionFlowSavedReportItem | null>(null)
  const [isLoadingDetail, setIsLoadingDetail] = useState(false)
  const [isLoadingToForm, setIsLoadingToForm] = useState(false)
  const [isDeletingSingle, setIsDeletingSingle] = useState(false)
  const [isDeletingAll, setIsDeletingAll] = useState(false)
  const [deleteSingleOpen, setDeleteSingleOpen] = useState(false)
  const [deleteAllOpen, setDeleteAllOpen] = useState(false)
  const [deleteAllConfirmText, setDeleteAllConfirmText] = useState("")

  useEffect(() => {
    if (!selectedDateKey) return

    getProductionFlowDailyReportByDate(projectId, selectedDateKey)
      .then((item) => {
        if (!item) {
          setSelectedReport(null)
          toast.error("Data report tidak ditemukan.")
          return
        }
        setSelectedReport(item)
      })
      .finally(() => setIsLoadingDetail(false))
  }, [projectId, selectedDateKey])

  const selectedPreviewText = useMemo(() => {
    if (!selectedReport) return ""
    return selectedReport.previewText ?? buildPreviewText(selectedReport.values)
  }, [selectedReport])

  const handleLoadSelected = async () => {
    if (!selectedReport) return
    setIsLoadingToForm(true)
    try {
      hydrateValuesFromExternal(selectedReport.values)
      setActiveTab("form")
      toast.success(`Report ${selectedReport.dateKey} dimuat ke form.`)
    } finally {
      setIsLoadingToForm(false)
    }
  }

  const handleDeleteSelected = async () => {
    if (!selectedReport) return
    setIsDeletingSingle(true)
    const result = await deleteProductionFlowDailyReportByDate(projectId, selectedReport.dateKey)
    setIsDeletingSingle(false)
    if (result.error) {
      toast.error(result.error)
      return
    }
    setSelectedDateKey(null)
    setSelectedReport(null)
    toast.success(`Report ${selectedReport.dateKey} dihapus.`)
  }

  const handleDeleteAll = async () => {
    if (!reportMonthDateKeyRange) {
      toast.error("Bulan laporan belum dipilih.")
      return
    }
    setIsDeletingAll(true)
    const result = await deleteProductionFlowDailyReportReportsInRange(
      projectId,
      reportMonthDateKeyRange.startDateKey,
      reportMonthDateKeyRange.endDateKey,
    )
    setIsDeletingAll(false)
    if (result.error) {
      toast.error(result.error)
      return
    }
    setSelectedDateKey(null)
    setSelectedReport(null)
    setDeleteAllConfirmText("")
    setDeleteAllOpen(false)
    toast.success(`Berhasil menghapus ${result.deletedCount} report bulan ${reportMonthKey}.`)
  }

  return {
    selectedDateKey,
    setSelectedDateKey,
    selectedReport,
    isLoadingDetail,
    isLoadingToForm,
    isDeletingSingle,
    isDeletingAll,
    deleteSingleOpen,
    setDeleteSingleOpen,
    deleteAllOpen,
    setDeleteAllOpen,
    deleteAllConfirmText,
    setDeleteAllConfirmText,
    selectedPreviewText,
    handleLoadSelected,
    handleDeleteSelected,
    handleDeleteAll,
  }
}
