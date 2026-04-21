import { format } from "date-fns"

import {
  computeLineCounts,
  formatCategoryCount,
  splitPeopleInput,
  type ShiftOutputStyle,
  type ShiftReportFormValues,
} from "@/features/shift-report-builder/model/schema"

function formatDateLabel(value: string): string {
  if (!value) {
    return "-"
  }

  const date = new Date(`${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) {
    return value
  }

  return format(date, "dd/MM/yyyy")
}

function getLinePrefix(style: ShiftOutputStyle): string {
  switch (style) {
    case "compact":
      return "[]"
    case "minimal":
      return "-"
    case "classic":
    default:
      return "#"
  }
}

function getSectionPrefix(style: ShiftOutputStyle): string {
  switch (style) {
    case "compact":
      return "[]"
    case "minimal":
      return "-"
    case "classic":
    default:
      return "#"
  }
}

function formatAssignment(role: string, category: string, peopleText: string): string | null {
  const people = splitPeopleInput(peopleText)
  if (!role.trim() || people.length === 0) {
    return null
  }

  const baseLine = `${role.trim()}: ${people.join(", ")}`

  if (category === "HL") {
    return `*${baseLine}*`
  }

  return baseLine
}

export function buildWhatsAppMessage(values: ShiftReportFormValues): string {
  const sections: string[] = []
  const timeLabel = [values.startTime, values.endTime].filter(Boolean).join(" - ") || "-"

  sections.push("*SHIFT REPORT*")
  sections.push(`Tanggal: ${formatDateLabel(values.date)}`)
  sections.push(`Shift: ${values.shift} | Regu: ${values.crew || "-"} | Jam: ${timeLabel}`)

  const linePrefix = getLinePrefix(values.outputStyle)
  const sectionPrefix = getSectionPrefix(values.outputStyle)

  values.lines.forEach((line) => {
    const assignments = line.assignments
      .map((assignment) => formatAssignment(assignment.role, assignment.category, assignment.peopleText))
      .filter((entry): entry is string => Boolean(entry))

    if (!line.lineNumber.trim() && !line.productName.trim() && assignments.length === 0) {
      return
    }

    const counts = computeLineCounts(line)
    const countSummary = [
      formatCategoryCount("HT", counts.HT),
      formatCategoryCount("HK", counts.HK),
      formatCategoryCount("HL", counts.HL),
      formatCategoryCount("NS", counts.NS),
      `Total ${counts.total}`,
      line.stdManpower.trim() ? `Std ${line.stdManpower.trim()}` : null,
    ].filter(Boolean)

    sections.push("")
    sections.push(`${linePrefix} LINE ${line.lineNumber || "-"} | ${line.status || "-"}`)
    if (line.productName.trim()) {
      sections.push(`Produk: ${line.productName.trim()}`)
    }
    sections.push(...assignments)
    sections.push(`MP: ${countSummary.join(" | ")}`)
  })

  const allocations = values.allocations
    .map((allocation) => formatAssignment(allocation.label, allocation.category, allocation.peopleText))
    .filter((entry): entry is string => Boolean(entry))

  if (allocations.length > 0) {
    sections.push("")
    sections.push(`${sectionPrefix} NON LINE`)
    sections.push(...allocations)
  }

  const absences = values.absences.flatMap((absence) => {
    const people = splitPeopleInput(absence.peopleText)
    if (!absence.reason.trim() || people.length === 0) {
      return []
    }

    return [`${absence.reason.trim()}: ${people.join(", ")}`]
  })

  if (absences.length > 0) {
    sections.push("")
    sections.push(`${sectionPrefix} ABSENSI`)
    sections.push(...absences)
  }

  if (values.notes.trim()) {
    sections.push("")
    sections.push(`${sectionPrefix} CATATAN`)
    sections.push(values.notes.trim())
  }

  return sections.join("\n").replace(/\n{3,}/g, "\n\n").trim()
}
