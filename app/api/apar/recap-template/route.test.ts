import assert from "node:assert/strict"
import test from "node:test"

import { GET } from "@/app/api/apar/recap-template/route"

test("serves a loadable APAR recap workbook", async () => {
  const response = await GET()

  assert.equal(response.status, 200)
  assert.equal(response.headers.get("Content-Type"), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")

  const { default: ExcelJS } = await import("exceljs")
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(await response.arrayBuffer())
  assert.ok(workbook.getWorksheet("nomor apar"))
})
