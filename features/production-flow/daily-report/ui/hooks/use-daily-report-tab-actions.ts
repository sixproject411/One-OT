"use client"

import { useCallback } from "react"
import { toast } from "sonner"
import * as XLSX from "xlsx-js-style"

import { createEmptyProductRow, type DailyReportValues } from "@/features/production-flow/daily-report/model/schema"
import { computeRatioPercent, getBpDailyValue, getEepeManualDailyTotalPercent, toDateLabel, toNumeric, type PlanVsActualCell } from "@/features/production-flow/daily-report/ui/daily-report-utils"
import { injectEepeManualAllLinesTotalRows, injectEepeManualPercentRows } from "@/features/production-flow/ui/lib/eepe-manual-bs-processing"

interface UseDailyReportTabActionsParams {
  values: DailyReportValues
  setValues: React.Dispatch<React.SetStateAction<DailyReportValues>>
  rekapStatus: "loading" | "missing" | "date-missing" | "ready"
  mergedAoa: PlanVsActualCell[][] | null
  dailyColumnPair: { planCol: number; actualCol: number } | null
  productNameSource: "lhp" | "rp"
  setIsLoadingProdukFromRekap: React.Dispatch<React.SetStateAction<boolean>>
  bpLoading: boolean
  eepeLoading: boolean
  hasBpData: boolean
  hasEepeData: boolean
  bpAoa: PlanVsActualCell[][]
  eepeAoa: PlanVsActualCell[][]
  setIsLoadingBsFromRekap: React.Dispatch<React.SetStateAction<boolean>>
  previewText: string
}

const AUTO_OFF_EPSILON = 0.001

function hasAnyProductData(products: DailyReportValues["lines"][number]["products"]): boolean {
  return products.some((product) => {
    if (product.name.trim()) return true
    if (Math.abs(product.plan) > AUTO_OFF_EPSILON) return true
    if (Math.abs(product.actual) > AUTO_OFF_EPSILON) return true
    return false
  })
}

function hasAnyBadstockData(badstock: DailyReportValues["lines"][number]["badstock"]): boolean {
  return (
    Math.abs(badstock.bb) > AUTO_OFF_EPSILON ||
    Math.abs(badstock.allu) > AUTO_OFF_EPSILON ||
    Math.abs(badstock.karton) > AUTO_OFF_EPSILON
  )
}

export function useDailyReportTabActions({
  values,
  setValues,
  rekapStatus,
  mergedAoa,
  dailyColumnPair,
  productNameSource,
  setIsLoadingProdukFromRekap,
  bpLoading,
  eepeLoading,
  hasBpData,
  hasEepeData,
  bpAoa,
  eepeAoa,
  setIsLoadingBsFromRekap,
  previewText,
}: UseDailyReportTabActionsParams) {
  const handleLoadProdukFromRekap = useCallback(async () => {
    if (rekapStatus !== "ready" || !mergedAoa || !dailyColumnPair) {
      toast.error("Rekap Data belum siap untuk tanggal ini.")
      return
    }

    setIsLoadingProdukFromRekap(true)
    try {
      const { planCol, actualCol } = dailyColumnPair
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

        const plan = toNumeric(row[planCol] ?? null)
        const actual = toNumeric(row[actualCol] ?? null)

        const lineMap = productsByLine.get(lineNumber) ?? new Map<string, { name: string; plan: number; actual: number }>()
        const key = name.toLowerCase()
        const existing = lineMap.get(key)
        if (existing) {
          existing.plan += plan
          existing.actual += actual
        } else {
          lineMap.set(key, { name, plan, actual })
        }
        productsByLine.set(lineNumber, lineMap)
      }

      setValues((prev) => ({
        ...prev,
        lines: prev.lines.map((line) => {
          const items = Array.from(productsByLine.get(line.lineNumber)?.values() ?? []).filter((item) =>
            productNameSource === "lhp" ? item.actual > 0 : item.plan > 0,
          )
          const rows = items.length
            ? items.map((item) => {
                const row = createEmptyProductRow()
                return { ...row, name: item.name, plan: item.plan, actual: item.actual }
              })
            : [createEmptyProductRow()]

          const nextLine = { ...line, products: rows }
          const shouldAutoOff = !hasAnyProductData(nextLine.products) && !hasAnyBadstockData(nextLine.badstock)
          return {
            ...nextLine,
            isOff: shouldAutoOff,
          }
        }),
      }))
      toast.success(`Produk dimuat untuk ${toDateLabel(values.meta.date)}.`)
    } catch (_error) {
      toast.error("Gagal memuat produk.")
    } finally {
      setIsLoadingProdukFromRekap(false)
    }
  }, [dailyColumnPair, mergedAoa, productNameSource, rekapStatus, setIsLoadingProdukFromRekap, setValues, values.meta.date])

  const handleLoadBsFromRekap = useCallback(async () => {
    if (bpLoading || eepeLoading) {
      toast.error("Data BS masih dimuat. Coba lagi sebentar.")
      return
    }
    if (!hasBpData && !hasEepeData) {
      toast.error("Data BS belum tersedia. Simpan EEPE Manual/BP ke Rekap Data terlebih dahulu.")
      return
    }

    setIsLoadingBsFromRekap(true)
    try {
      const dateKey = values.meta.date
      const transformedEepeAoa: PlanVsActualCell[][] =
        eepeAoa.length > 0
          ? (injectEepeManualAllLinesTotalRows(injectEepeManualPercentRows(eepeAoa)) as PlanVsActualCell[][])
          : eepeAoa

      let hasChange = false
      let bbResolvedCount = 0
      let alluResolvedCount = 0
      let kartonResolvedCount = 0
      const bbMissingLines: number[] = []

      const nextLines = values.lines.map((line) => {
        const current = line.badstock
        let nextBb = current.bb
        let nextAllu = current.allu
        let nextKarton = current.karton

        if (transformedEepeAoa.length > 0) {
          const bb = getEepeManualDailyTotalPercent(transformedEepeAoa, dateKey, line.lineNumber)
          if (bb !== null) {
            bbResolvedCount += 1
            if (Math.abs(bb - current.bb) > AUTO_OFF_EPSILON) {
              nextBb = bb
            }
          } else {
            bbMissingLines.push(line.lineNumber)
          }
        } else {
          bbMissingLines.push(line.lineNumber)
        }

        if (bpAoa.length > 0) {
          const pakaiAllu = getBpDailyValue(bpAoa, dateKey, line.lineNumber, "Total", "Pakai allu")
          const bsAllu = getBpDailyValue(bpAoa, dateKey, line.lineNumber, "Total", "BS allu")
          const alluDenom = (pakaiAllu ?? 0) + (bsAllu ?? 0)
          const allu = computeRatioPercent(bsAllu, alluDenom)
          if (allu !== null) {
            alluResolvedCount += 1
            if (Math.abs(allu - current.allu) > AUTO_OFF_EPSILON) {
              nextAllu = allu
            }
          }

          const pakaiKarton = getBpDailyValue(bpAoa, dateKey, line.lineNumber, "Total", "Pakai karton")
          const bsKarton = getBpDailyValue(bpAoa, dateKey, line.lineNumber, "Total", "BS karton")
          const kartonDenom = (pakaiKarton ?? 0) + (bsKarton ?? 0)
          const karton = computeRatioPercent(bsKarton, kartonDenom)
          if (karton !== null) {
            kartonResolvedCount += 1
            if (Math.abs(karton - current.karton) > AUTO_OFF_EPSILON) {
              nextKarton = karton
            }
          }
        }

        const nextBadstock = {
          bb: nextBb,
          allu: nextAllu,
          karton: nextKarton,
        }
        const shouldAutoOff = !hasAnyProductData(line.products) && !hasAnyBadstockData(nextBadstock)

        if (
          nextBb !== current.bb ||
          nextAllu !== current.allu ||
          nextKarton !== current.karton ||
          line.isOff !== shouldAutoOff
        ) {
          hasChange = true
          return {
            ...line,
            isOff: shouldAutoOff,
            badstock: nextBadstock,
          }
        }

        return line
      })

      if (hasChange) {
        setValues({ ...values, lines: nextLines })
      }

      const dateLabel = toDateLabel(values.meta.date)
      const bpLoaded = alluResolvedCount > 0 || kartonResolvedCount > 0
      if (bbResolvedCount === 0) {
        if (bpLoaded) {
          toast.warning(`BS Allu/Karton dimuat, tapi BS BB dari EEPE Manual tidak ditemukan untuk ${dateLabel}.`)
        } else {
          toast.error(`BS BB dari EEPE Manual tidak ditemukan untuk ${dateLabel}.`)
        }
      } else if (bbMissingLines.length > 0) {
        const uniqueLines = Array.from(new Set(bbMissingLines)).sort((a, b) => a - b)
        const lineText = uniqueLines.slice(0, 6).map((lineNumber) => `Line ${lineNumber}`).join(", ")
        const suffix = uniqueLines.length > 6 ? ", ..." : ""
        toast.warning(`Sebagian BS BB tidak ditemukan dari EEPE Manual (${lineText}${suffix}).`)
      } else {
        toast.success(`BS dimuat untuk ${dateLabel}.`)
      }
    } catch (_error) {
      toast.error("Gagal memuat BS.")
    } finally {
      setIsLoadingBsFromRekap(false)
    }
  }, [bpAoa, bpLoading, eepeAoa, eepeLoading, hasBpData, hasEepeData, setIsLoadingBsFromRekap, setValues, values])

  const exportPreviewXlsx = useCallback(() => {
    const workbook = XLSX.utils.book_new()
    const rows = previewText.split("\n").map((line) => [line])
    const sheet = XLSX.utils.aoa_to_sheet(rows)
    XLSX.utils.book_append_sheet(workbook, sheet, "Daily Report")
    XLSX.writeFile(workbook, `daily-report-${values.meta.date}.xlsx`)
  }, [previewText, values.meta.date])

  return {
    handleLoadProdukFromRekap,
    handleLoadBsFromRekap,
    exportPreviewXlsx,
  }
}
