import * as XLSX from "xlsx-js-style"

import { DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG, markerMatches } from "@/features/production-flow/input/config"

export function isLhpInputFgWorkbook(workbook: XLSX.WorkBook) {
  const worksheet = workbook.Sheets["Input FG"]
  if (!worksheet) {
    return false
  }

  const a1 = readString(worksheet, "A1")
  const b1 = readString(worksheet, "B1")
  const d1 = readString(worksheet, "D1")
  const e1 = readString(worksheet, "E1")
  const g1 = readString(worksheet, "G1")

  return (
    markerMatches(a1, DEFAULT_PRODUCTION_FLOW_INPUT_CONFIG.markers.tgl) &&
    b1 === "LINE" &&
    d1 === "ITEM NO" &&
    e1 === "DESCRIPTION" &&
    g1 === "ACTUAL QTY"
  )
}

function readString(worksheet: XLSX.WorkSheet, address: string) {
  const raw = worksheet[address]?.v
  if (raw === null || raw === undefined) {
    return ""
  }
  return String(raw).trim().toUpperCase()
}
