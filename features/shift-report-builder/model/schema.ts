import { z } from "zod"

export const shiftOptions = ["1", "2", "3", "Off"] as const
export const categoryOptions = ["HT", "HK", "HL", "NS"] as const
export const outputStyleOptions = ["classic", "compact", "minimal"] as const

export const lineStatusOptions = ["Running", "Setup", "Trial", "Stop", "Change Over", "Off"] as const

export const defaultRoles = [
  "ATM",
  "BM",
  "Oven",
  "Cutting",
  "Packing",
  "Feeder",
  "Sortir",
  "Karton",
  "Kebersihan",
  "Checker",
  "Refill",
] as const

export const defaultProducts = [
  "Malkist",
  "Marie",
  "Wafer",
  "Biscuit Sandwich",
  "Cracker",
] as const

export const defaultEmployees = [
  "Andi",
  "Budi",
  "Citra",
  "Deni",
  "Eka",
  "Fajar",
  "Gina",
  "Hani",
] as const

export const absenceReasonOptions = ["Cuti", "Izin", "Sakit", "Alpha", "HL"] as const

export const assignmentSchema = z.object({
  id: z.string(),
  role: z.string().max(80).default(""),
  category: z.enum(categoryOptions).default("HT"),
  peopleText: z.string().max(600).default(""),
})

export const lineSchema = z.object({
  id: z.string(),
  lineNumber: z.string().max(20).default(""),
  status: z.string().max(40).default("Running"),
  productName: z.string().max(120).default(""),
  stdManpower: z.string().max(20).default(""),
  assignments: z.array(assignmentSchema).default([]),
})

export const allocationSchema = z.object({
  id: z.string(),
  label: z.string().max(80).default(""),
  category: z.enum(categoryOptions).default("HK"),
  peopleText: z.string().max(600).default(""),
})

export const absenceSchema = z.object({
  id: z.string(),
  reason: z.string().max(40).default("Cuti"),
  peopleText: z.string().max(600).default(""),
})

export const shiftReportFormSchema = z.object({
  date: z.string().default(""),
  shift: z.enum(shiftOptions).default("1"),
  crew: z.string().max(50).default(""),
  startTime: z.string().default("07:00"),
  endTime: z.string().default("15:00"),
  outputStyle: z.enum(outputStyleOptions).default("classic"),
  lines: z.array(lineSchema).default([]),
  allocations: z.array(allocationSchema).default([]),
  absences: z.array(absenceSchema).default([]),
  notes: z.string().max(2000).default(""),
})

export type ShiftReportFormInput = z.input<typeof shiftReportFormSchema>
export type ShiftReportFormValues = z.output<typeof shiftReportFormSchema>
export type ShiftCategory = (typeof categoryOptions)[number]
export type ShiftOutputStyle = (typeof outputStyleOptions)[number]

export interface ShiftReportBuilderConfig {
  employees: string[]
  products: string[]
  roles: string[]
  updatedAt: Date | null
  updatedBy: {
    uid: string
    fullName?: string
  } | null
}

export interface ParsedLineCounts {
  HT: number
  HK: number
  HL: number
  NS: number
  total: number
}

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`
  }

  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`
}

export function createAssignment(category: ShiftCategory = "HT") {
  return {
    id: makeId("asg"),
    role: "",
    category,
    peopleText: "",
  }
}

export function createLine() {
  return {
    id: makeId("line"),
    lineNumber: "",
    status: "Running",
    productName: "",
    stdManpower: "",
    assignments: [createAssignment("HT")],
  }
}

export function createAllocation() {
  return {
    id: makeId("alloc"),
    label: "",
    category: "HK" as ShiftCategory,
    peopleText: "",
  }
}

export function createAbsence() {
  return {
    id: makeId("abs"),
    reason: "Cuti",
    peopleText: "",
  }
}

export function createDefaultShiftReportValues(): ShiftReportFormValues {
  const today = new Date().toISOString().slice(0, 10)

  return {
    date: today,
    shift: "1",
    crew: "",
    startTime: "07:00",
    endTime: "15:00",
    outputStyle: "classic",
    lines: [createLine()],
    allocations: [],
    absences: [],
    notes: "",
  }
}

export function createDefaultShiftReportBuilderConfig(): ShiftReportBuilderConfig {
  return {
    employees: [...defaultEmployees],
    products: [...defaultProducts],
    roles: [...defaultRoles],
    updatedAt: null,
    updatedBy: null,
  }
}

export function splitPeopleInput(value: string): string[] {
  return value
    .split(/[\n,;+]/)
    .map((item) => item.trim())
    .filter(Boolean)
}

export function formatCategoryCount(category: ShiftCategory, count: number): string {
  return `${category} ${count}`
}

export function computeLineCounts(line: Pick<ShiftReportFormValues["lines"][number], "assignments">): ParsedLineCounts {
  const counts: ParsedLineCounts = {
    HT: 0,
    HK: 0,
    HL: 0,
    NS: 0,
    total: 0,
  }

  line.assignments.forEach((assignment) => {
    const people = splitPeopleInput(assignment.peopleText)
    counts[assignment.category] += people.length
    counts.total += people.length
  })

  return counts
}
