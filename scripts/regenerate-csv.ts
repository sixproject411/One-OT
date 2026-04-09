import * as XLSX from "xlsx-js-style"
import { buildEmployeeDatabaseAoA } from "../features/production-flow/model/presets/employee-database-preset.ts"
import { writeFileSync } from "fs"

const workbooks = [
  { workbook: XLSX.readFile("features/production-flow/input/Work Group Members HKHT.xlsx"), fileName: "Work Group Members HKHT.xlsx" },
  { workbook: XLSX.readFile("features/production-flow/input/Work Group Members HL.xlsx"), fileName: "Work Group Members HL.xlsx" },
]

const aoa = buildEmployeeDatabaseAoA(workbooks)

const toCsvCell = (v: string | number | null) => {
  if (v === null || v === undefined) return ""
  const str = String(v)
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return '"' + str.replace(/"/g, '""') + '"'
  }
  return str
}

const csv = aoa.map(row => row.map(toCsvCell).join(",")).join("\n")
writeFileSync("features/production-flow/output/Work Group Members HKHT.xlsx, Work Group Members HL__EMPLOYEE_DATABASE__sanitized.csv", csv, "utf-8")

console.log("Written", aoa.length - 1, "rows")
console.log("Sample:")
for (let i = 1; i <= 3; i++) {
  console.log(`  ${aoa[i][0]} | ${aoa[i][1]} | Start: ${aoa[i][2]} | Source: ${aoa[i][18]}`)
}
