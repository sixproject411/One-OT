import * as XLSX from "xlsx"

type EepeWorkbookKind = "daily" | "weekly"

interface NormalizeEepeWorkbookResult {
  workbook: XLSX.WorkBook
  kind: EepeWorkbookKind
}

const PERIODICALLY = "PERIODICALLY"
const PERSHIFT = "PERSHIFT"
const SHEET1 = "Sheet1"

export function normalizeEepeWorkbookStrict(workbook: XLSX.WorkBook): NormalizeEepeWorkbookResult | null {
  const periodicName = findSheetName(workbook, PERIODICALLY)
  const pershiftName = findSheetName(workbook, PERSHIFT)

  if (pershiftName) {
    if (!periodicName) {
      return null
    }

    return {
      workbook: buildWorkbook(workbook, periodicName, pershiftName),
      kind: "daily",
    }
  }

  const fallbackSheet1 = findSheetName(workbook, SHEET1)
  const weeklyPeriodicName = periodicName ?? fallbackSheet1

  if (!weeklyPeriodicName) {
    return null
  }

  return {
    workbook: buildWorkbook(workbook, weeklyPeriodicName, null),
    kind: "weekly",
  }
}

function buildWorkbook(
  sourceWorkbook: XLSX.WorkBook,
  periodicSheetName: string,
  pershiftSheetName: string | null
) {
  const nextWorkbook = XLSX.utils.book_new()

  const periodicSheet = sourceWorkbook.Sheets[periodicSheetName]
  if (!periodicSheet) {
    throw new Error("Sheet PERIODICALLY tidak ditemukan")
  }
  XLSX.utils.book_append_sheet(nextWorkbook, periodicSheet, PERIODICALLY)

  if (pershiftSheetName) {
    const pershiftSheet = sourceWorkbook.Sheets[pershiftSheetName]
    if (pershiftSheet) {
      XLSX.utils.book_append_sheet(nextWorkbook, pershiftSheet, PERSHIFT)
    }
  }

  return nextWorkbook
}

function findSheetName(workbook: XLSX.WorkBook, expectedName: string) {
  const target = expectedName.trim().toUpperCase()
  return workbook.SheetNames.find((sheetName) => sheetName.trim().toUpperCase() === target) ?? null
}
