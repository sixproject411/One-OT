import assert from "node:assert/strict"
import test from "node:test"
import { areaConfigSchema } from "@/features/apar-management/model/schema"

test("rejects interval 0 and 366", () => {
  assert.equal(areaConfigSchema.safeParse({area:"Produksi", intervalDays:0, active:true, notes:"", effectiveFrom:new Date()}).success, false)
  assert.equal(areaConfigSchema.safeParse({area:"Produksi", intervalDays:366, active:true, notes:"", effectiveFrom:new Date()}).success, false)
})
test("accepts interval 1 and 365", () => {
  assert.equal(areaConfigSchema.safeParse({area:"Produksi", intervalDays:1, active:true, notes:"", effectiveFrom:new Date()}).success, true)
  assert.equal(areaConfigSchema.safeParse({area:"Produksi", intervalDays:365, active:false, notes:"", effectiveFrom:new Date()}).success, true)
})

test("accepts a custom area name", () => {
  assert.equal(areaConfigSchema.safeParse({area:"line 09 dan 18", intervalDays:30, active:true, notes:"", effectiveFrom:new Date()}).success, true)
})
