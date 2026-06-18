import type { AttendanceHlIdMappingRecord } from "@/features/production-flow/data/attendance/attendance-hl-id-mapping-firestore"
import {
  normalizeAttendanceManualStatusRows,
  normalizeAttendanceSystemStatusRows,
  normalizePersonName,
  similarityRatio,
} from "@/features/production-flow/ui/lib/attendance/attendance-comparison"

export interface HlIdMappingSuggestionRow {
  systemId: string
  systemName: string
  systemWorkGroupName: string
  manualId: string
  manualName: string
  manualSection: string
  manualRegu: string
  manualLine: string
  similarityScore: number
  confidence: "high" | "medium" | "review"
}

export interface HlIdMappingRosterRow {
  employeeId: string
  employeeName: string
  metaPrimary: string
  metaSecondary: string
}

interface AliasMaps {
  manualToSystem: Map<string, string>
  systemToManual: Map<string, string>
}

interface ManualHlSuggestionEmployee {
  employeeId: string
  employeeName: string
  section: string
  regu: string
  line: string
}

function isSystemHl(systemId: string, employmentStatus: string): boolean {
  return systemId.startsWith("826") || employmentStatus.trim().toUpperCase() === "HARIAN LEPAS"
}

function isManualHl(employeeId: string): boolean {
  return employeeId.trim().startsWith("824")
}

function buildAliasMaps(mappings: AttendanceHlIdMappingRecord[]): AliasMaps {
  const manualToSystem = new Map<string, string>()
  const systemToManual = new Map<string, string>()

  for (const row of mappings) {
    const systemId = row.systemId.trim()
    const manualId = row.manualId.trim()
    if (!systemId || !manualId) continue
    systemToManual.set(systemId, manualId)
    manualToSystem.set(manualId, systemId)
  }

  return { manualToSystem, systemToManual }
}

export function resolveCanonicalEmployeeId(
  employeeId: string,
  mappings: AttendanceHlIdMappingRecord[] = [],
): string {
  const normalizedId = employeeId.trim()
  if (!normalizedId) return ""
  const aliasMaps = buildAliasMaps(mappings)
  return aliasMaps.manualToSystem.get(normalizedId) ?? normalizedId
}

export function resolveAttendanceJoinKey(
  employeeId: string,
  employeeName: string,
  mappings: AttendanceHlIdMappingRecord[] = [],
): string {
  const canonicalId = resolveCanonicalEmployeeId(employeeId, mappings)
  if (canonicalId) return canonicalId
  return `manual-name:${normalizePersonName(employeeName)}`
}

export function buildHlIdMappingSuggestions(
  attendanceAoa: (string | number | null)[][] | null,
  manualAoa: (string | number | null)[][] | null,
  existingMappings: AttendanceHlIdMappingRecord[],
  minScore = 0.7,
): HlIdMappingSuggestionRow[] {
  const systemRows = attendanceAoa ? normalizeAttendanceSystemStatusRows(attendanceAoa) : []
  const manualRows = manualAoa ? normalizeAttendanceManualStatusRows(manualAoa) : []
  const aliasMaps = buildAliasMaps(existingMappings)

  const systemEmployees = new Map<string, HlIdMappingRosterRow>()
  const manualEmployees = new Map<string, ManualHlSuggestionEmployee>()

  for (const row of systemRows) {
    if (!isSystemHl(row.employeeId, row.employmentStatus)) continue
    if (aliasMaps.systemToManual.has(row.employeeId)) continue
    if (!systemEmployees.has(row.employeeId)) {
      systemEmployees.set(row.employeeId, {
        employeeId: row.employeeId,
        employeeName: row.employeeName,
        metaPrimary: row.workGroupName,
        metaSecondary: row.employmentStatus,
      })
    }
  }

  for (const row of manualRows) {
    if (!isManualHl(row.employeeId)) continue
    if (aliasMaps.manualToSystem.has(row.employeeId)) continue
    if (!manualEmployees.has(row.employeeId)) {
      manualEmployees.set(row.employeeId, {
        employeeId: row.employeeId,
        employeeName: row.employeeName,
        section: row.section,
        regu: row.regu,
        line: row.line,
      })
    }
  }

  const manualList = Array.from(manualEmployees.values())
  const systemBest = new Map<string, { manualId: string; score: number }>()
  const manualBest = new Map<string, { systemId: string; score: number }>()

  for (const systemEmployee of systemEmployees.values()) {
    const normalizedSystemName = normalizePersonName(systemEmployee.employeeName)
    for (const manualEmployee of manualList) {
      const normalizedManualName = normalizePersonName(manualEmployee.employeeName)
      const score = similarityRatio(normalizedSystemName, normalizedManualName)
      if (score < minScore) continue

      const currentSystemBest = systemBest.get(systemEmployee.employeeId)
      if (!currentSystemBest || score > currentSystemBest.score) {
        systemBest.set(systemEmployee.employeeId, { manualId: manualEmployee.employeeId, score })
      }

      const currentManualBest = manualBest.get(manualEmployee.employeeId)
      if (!currentManualBest || score > currentManualBest.score) {
        manualBest.set(manualEmployee.employeeId, { systemId: systemEmployee.employeeId, score })
      }
    }
  }

  const suggestions: HlIdMappingSuggestionRow[] = []
  for (const [systemId, bestManual] of systemBest.entries()) {
    const reverse = manualBest.get(bestManual.manualId)
    if (!reverse || reverse.systemId !== systemId) continue

    const systemEmployee = systemEmployees.get(systemId)
    const manualEmployee = manualEmployees.get(bestManual.manualId)
    if (!systemEmployee || !manualEmployee) continue

    const confidence = bestManual.score >= 0.92 ? "high" : bestManual.score >= 0.82 ? "medium" : "review"
    suggestions.push({
      systemId: systemEmployee.employeeId,
      systemName: systemEmployee.employeeName,
      systemWorkGroupName: systemEmployee.metaPrimary,
      manualId: manualEmployee.employeeId,
      manualName: manualEmployee.employeeName,
      manualSection: manualEmployee.section,
      manualRegu: manualEmployee.regu,
      manualLine: manualEmployee.line,
      similarityScore: Number(bestManual.score.toFixed(4)),
      confidence,
    })
  }

  return suggestions.sort((left, right) => {
    if (right.similarityScore !== left.similarityScore) return right.similarityScore - left.similarityScore
    return left.systemName.localeCompare(right.systemName, "id-ID")
  })
}

export function buildHlIdMappingRosters(
  attendanceAoa: (string | number | null)[][] | null,
  manualAoa: (string | number | null)[][] | null,
): {
  systemEmployees: HlIdMappingRosterRow[]
  manualEmployees: HlIdMappingRosterRow[]
} {
  const systemRows = attendanceAoa ? normalizeAttendanceSystemStatusRows(attendanceAoa) : []
  const manualRows = manualAoa ? normalizeAttendanceManualStatusRows(manualAoa) : []

  const systemEmployees = new Map<string, HlIdMappingRosterRow>()
  const manualEmployees = new Map<string, HlIdMappingRosterRow>()

  for (const row of systemRows) {
    if (!isSystemHl(row.employeeId, row.employmentStatus)) continue
    if (!systemEmployees.has(row.employeeId)) {
      systemEmployees.set(row.employeeId, {
        employeeId: row.employeeId,
        employeeName: row.employeeName,
        metaPrimary: row.workGroupName,
        metaSecondary: row.employmentStatus,
      })
    }
  }

  for (const row of manualRows) {
    if (!isManualHl(row.employeeId)) continue
    if (!manualEmployees.has(row.employeeId)) {
      manualEmployees.set(row.employeeId, {
        employeeId: row.employeeId,
        employeeName: row.employeeName,
        metaPrimary: row.section,
        metaSecondary: [row.regu ? `Regu ${row.regu}` : "", row.line ? `Line ${row.line}` : ""].filter(Boolean).join(" • "),
      })
    }
  }

  return {
    systemEmployees: Array.from(systemEmployees.values()).sort((a, b) => a.employeeName.localeCompare(b.employeeName, "id-ID")),
    manualEmployees: Array.from(manualEmployees.values()).sort((a, b) => a.employeeName.localeCompare(b.employeeName, "id-ID")),
  }
}
