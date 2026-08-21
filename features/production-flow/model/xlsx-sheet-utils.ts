import type * as XLSX from "xlsx-js-style"

export function findSheet(workbook: XLSX.WorkBook, name: string): XLSX.WorkSheet | undefined {
  const exactSheet = workbook.Sheets[name]
  if (exactSheet) return exactSheet

  const matchingSheetName = workbook.SheetNames.find((sheetName) => sheetName.toLowerCase() === name.toLowerCase())
  return matchingSheetName ? workbook.Sheets[matchingSheetName] : undefined
}
