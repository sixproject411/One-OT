export type AttendanceCoverageType = "shared" | "system-only" | "manual-only"
export type AttendanceMatchType = "id-exact" | "name-exact" | "possible-match" | "system-only" | "manual-only"
export type AttendanceMatchConfidence = "high" | "medium" | "review" | "none"

export interface AttendanceSystemNormalizedRow {
  source: "system"
  dateKey: string
  employeeId: string
  employeeName: string
  normalizedName: string
  firstToken: string
  initials: string
  attendanceStatus: string
  shiftName: string
  workGroupName: string
  employmentStatus: string
}

export interface AttendanceManualNormalizedRow {
  source: "manual"
  dateKey: string
  employeeId: string
  employeeName: string
  normalizedName: string
  firstToken: string
  initials: string
  section: string
  regu: string
  line: string
  statusLabel: string
  valueRaw: string
  needsReview: string
}

export interface AttendanceCompareDetailRow {
  id: string
  dateKey: string
  matchType: AttendanceMatchType
  confidence: AttendanceMatchConfidence
  reason: string
  systemId: string
  systemName: string
  systemStatus: string
  systemWorkGroupName: string
  systemShiftName: string
  manualId: string
  manualName: string
  manualStatus: string
  manualSection: string
  manualRegu: string
  manualLine: string
  manualNeedsReview: string
}

export interface AttendanceDailySummaryRow {
  dateKey: string
  coverage: AttendanceCoverageType
  systemPresentCount: number
  manualPresentCount: number
  matchedCount: number
  possibleMatchCount: number
  systemOnlyCount: number
  manualOnlyCount: number
  gapCount: number
}

export interface AttendanceComparisonResult {
  sharedDates: string[]
  systemOnlyDates: string[]
  manualOnlyDates: string[]
  summaryRows: AttendanceDailySummaryRow[]
  detailsByDate: Record<string, AttendanceCompareDetailRow[]>
}

function normalizeDateKey(value: string): string {
  const isoMatch = value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (isoMatch) return value
  const localMatch = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (localMatch) return `${localMatch[3]}-${localMatch[2]}-${localMatch[1]}`
  return value
}

function normalizePersonName(value: string): string {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

function getNameTokens(name: string): string[] {
  return normalizePersonName(name).split(" ").filter(Boolean)
}

function getFirstToken(name: string): string {
  return getNameTokens(name)[0] ?? ""
}

function getInitials(name: string): string {
  return getNameTokens(name).map((token) => token[0] ?? "").join("")
}

function buildHeaderIndexMap(aoa: (string | number | null)[][]): Map<string, number> {
  const map = new Map<string, number>()
  const header = aoa[0] ?? []
  header.forEach((value, index) => {
    if (typeof value === "string") {
      map.set(value, index)
    }
  })
  return map
}

function getCell(row: (string | number | null)[], indexMap: Map<string, number>, columnName: string): string {
  const index = indexMap.get(columnName)
  if (index === undefined) return ""
  const value = row[index]
  if (value === null || value === undefined) return ""
  return String(value).trim()
}

function parseWorkHours(value: string): number | null {
  if (!value) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function isSystemPresent(status: string): boolean {
  const normalized = status.toUpperCase()
  return normalized.includes("HDIR") || normalized.includes("TLMBT")
}

function isManualPresent(workHours: string): boolean {
  const parsed = parseWorkHours(workHours)
  return parsed !== null && parsed > 0
}

export function normalizeAttendanceSystemRows(aoa: (string | number | null)[][]): AttendanceSystemNormalizedRow[] {
  const indexMap = buildHeaderIndexMap(aoa)
  return aoa.slice(1).flatMap((row) => {
    const attendanceStatus = getCell(row, indexMap, "Attendance Status")
    if (!isSystemPresent(attendanceStatus)) return []

    const employeeName = getCell(row, indexMap, "Employee Name")
    const dateKey = normalizeDateKey(getCell(row, indexMap, "Attendance Date"))
    if (!employeeName || !dateKey) return []

    return [{
      source: "system" as const,
      dateKey,
      employeeId: getCell(row, indexMap, "Employee ID"),
      employeeName,
      normalizedName: normalizePersonName(employeeName),
      firstToken: getFirstToken(employeeName),
      initials: getInitials(employeeName),
      attendanceStatus,
      shiftName: getCell(row, indexMap, "Shift Name"),
      workGroupName: getCell(row, indexMap, "Work Group Name"),
      employmentStatus: getCell(row, indexMap, "Employment Status"),
    }]
  })
}

export function normalizeAttendanceManualRows(aoa: (string | number | null)[][]): AttendanceManualNormalizedRow[] {
  const indexMap = buildHeaderIndexMap(aoa)
  return aoa.slice(1).flatMap((row) => {
    const workHours = getCell(row, indexMap, "Work Hours")
    if (!isManualPresent(workHours)) return []

    const employeeName = getCell(row, indexMap, "Employee Name")
    const dateKey = normalizeDateKey(getCell(row, indexMap, "Attendance Date"))
    if (!employeeName || !dateKey) return []

    return [{
      source: "manual" as const,
      dateKey,
      employeeId: getCell(row, indexMap, "Employee ID"),
      employeeName,
      normalizedName: normalizePersonName(employeeName),
      firstToken: getFirstToken(employeeName),
      initials: getInitials(employeeName),
      section: getCell(row, indexMap, "Section"),
      regu: getCell(row, indexMap, "Regu"),
      line: getCell(row, indexMap, "Line"),
      statusLabel: getCell(row, indexMap, "Status Label"),
      valueRaw: getCell(row, indexMap, "Value Raw"),
      needsReview: getCell(row, indexMap, "Needs Review"),
    }]
  })
}

function levenshteinDistance(left: string, right: string): number {
  const rows = left.length + 1
  const cols = right.length + 1
  const dp = Array.from({ length: rows }, () => Array<number>(cols).fill(0))

  for (let i = 0; i < rows; i += 1) dp[i][0] = i
  for (let j = 0; j < cols; j += 1) dp[0][j] = j

  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      )
    }
  }

  return dp[left.length][right.length]
}

function similarityRatio(left: string, right: string): number {
  if (!left && !right) return 1
  const maxLength = Math.max(left.length, right.length)
  if (maxLength === 0) return 1
  return 1 - levenshteinDistance(left, right) / maxLength
}

function areTokensInitialCompatible(systemTokens: string[], manualTokens: string[]): boolean {
  if (systemTokens.length === 0 || manualTokens.length === 0) return false
  if (systemTokens[0] !== manualTokens[0]) return false

  const tailLength = Math.min(systemTokens.length, manualTokens.length)
  let compared = 0
  for (let index = 1; index < tailLength; index += 1) {
    const systemToken = systemTokens[index]
    const manualToken = manualTokens[index]
    if (!systemToken || !manualToken) continue
    compared += 1
    if (systemToken === manualToken) continue
    if (manualToken.length === 1 && systemToken.startsWith(manualToken)) continue
    if (systemToken.length === 1 && manualToken.startsWith(systemToken)) continue
    return false
  }

  return compared > 0
}

function getPossibleMatchReason(systemRow: AttendanceSystemNormalizedRow, manualRow: AttendanceManualNormalizedRow): { score: number; reason: string } | null {
  if (!systemRow.firstToken || systemRow.firstToken !== manualRow.firstToken) {
    return null
  }

  const systemTokens = getNameTokens(systemRow.employeeName)
  const manualTokens = getNameTokens(manualRow.employeeName)
  if (areTokensInitialCompatible(systemTokens, manualTokens)) {
    return { score: 0.94, reason: "Nama depan sama dan token berikutnya cocok sebagai initial." }
  }

  const systemTail = systemTokens.slice(1).join(" ")
  const manualTail = manualTokens.slice(1).join(" ")
  const tailSimilarity = similarityRatio(systemTail, manualTail)
  if (tailSimilarity >= 0.82 && systemTail && manualTail) {
    return { score: tailSimilarity, reason: "Nama depan sama dan sisa nama sangat mirip." }
  }

  const fullSimilarity = similarityRatio(systemRow.normalizedName, manualRow.normalizedName)
  if (fullSimilarity >= 0.88) {
    return { score: fullSimilarity, reason: "Nama lengkap mirip dengan typo ringan atau variasi penulisan." }
  }

  return null
}

function buildExactMatchedRows(
  dateKey: string,
  systemRows: AttendanceSystemNormalizedRow[],
  manualRows: AttendanceManualNormalizedRow[],
): {
  details: AttendanceCompareDetailRow[]
  matchedSystemIndexes: Set<number>
  matchedManualIndexes: Set<number>
} {
  const details: AttendanceCompareDetailRow[] = []
  const matchedSystemIndexes = new Set<number>()
  const matchedManualIndexes = new Set<number>()

  const manualById = new Map<string, number[]>()
  manualRows.forEach((row, index) => {
    if (!row.employeeId) return
    const list = manualById.get(row.employeeId) ?? []
    list.push(index)
    manualById.set(row.employeeId, list)
  })

  systemRows.forEach((systemRow, systemIndex) => {
    if (!systemRow.employeeId) return
    const candidateIndexes = manualById.get(systemRow.employeeId) ?? []
    const manualIndex = candidateIndexes.find((candidate) => !matchedManualIndexes.has(candidate))
    if (manualIndex === undefined) return
    matchedSystemIndexes.add(systemIndex)
    matchedManualIndexes.add(manualIndex)
    const manualRow = manualRows[manualIndex]
    details.push({
      id: `${dateKey}:id:${systemIndex}:${manualIndex}`,
      dateKey,
      matchType: "id-exact",
      confidence: "high",
      reason: "Employee ID sama.",
      systemId: systemRow.employeeId,
      systemName: systemRow.employeeName,
      systemStatus: systemRow.attendanceStatus,
      systemWorkGroupName: systemRow.workGroupName,
      systemShiftName: systemRow.shiftName,
      manualId: manualRow.employeeId,
      manualName: manualRow.employeeName,
      manualStatus: manualRow.statusLabel,
      manualSection: manualRow.section,
      manualRegu: manualRow.regu,
      manualLine: manualRow.line,
      manualNeedsReview: manualRow.needsReview,
    })
  })

  const manualByName = new Map<string, number[]>()
  manualRows.forEach((row, index) => {
    if (matchedManualIndexes.has(index)) return
    const list = manualByName.get(row.normalizedName) ?? []
    list.push(index)
    manualByName.set(row.normalizedName, list)
  })

  systemRows.forEach((systemRow, systemIndex) => {
    if (matchedSystemIndexes.has(systemIndex)) return
    const candidateIndexes = manualByName.get(systemRow.normalizedName) ?? []
    const manualIndex = candidateIndexes.find((candidate) => !matchedManualIndexes.has(candidate))
    if (manualIndex === undefined) return
    matchedSystemIndexes.add(systemIndex)
    matchedManualIndexes.add(manualIndex)
    const manualRow = manualRows[manualIndex]
    details.push({
      id: `${dateKey}:name:${systemIndex}:${manualIndex}`,
      dateKey,
      matchType: "name-exact",
      confidence: "high",
      reason: "Nama ter-normalisasi sama.",
      systemId: systemRow.employeeId,
      systemName: systemRow.employeeName,
      systemStatus: systemRow.attendanceStatus,
      systemWorkGroupName: systemRow.workGroupName,
      systemShiftName: systemRow.shiftName,
      manualId: manualRow.employeeId,
      manualName: manualRow.employeeName,
      manualStatus: manualRow.statusLabel,
      manualSection: manualRow.section,
      manualRegu: manualRow.regu,
      manualLine: manualRow.line,
      manualNeedsReview: manualRow.needsReview,
    })
  })

  return { details, matchedSystemIndexes, matchedManualIndexes }
}

function buildPossibleMatchRows(
  dateKey: string,
  systemRows: AttendanceSystemNormalizedRow[],
  manualRows: AttendanceManualNormalizedRow[],
  matchedSystemIndexes: Set<number>,
  matchedManualIndexes: Set<number>,
): AttendanceCompareDetailRow[] {
  const candidates: Array<{ systemIndex: number; manualIndex: number; score: number; reason: string }> = []

  systemRows.forEach((systemRow, systemIndex) => {
    if (matchedSystemIndexes.has(systemIndex)) return
    manualRows.forEach((manualRow, manualIndex) => {
      if (matchedManualIndexes.has(manualIndex)) return
      const possible = getPossibleMatchReason(systemRow, manualRow)
      if (!possible) return
      candidates.push({
        systemIndex,
        manualIndex,
        score: possible.score,
        reason: possible.reason,
      })
    })
  })

  candidates.sort((left, right) => right.score - left.score)
  const usedSystemIndexes = new Set<number>()
  const usedManualIndexes = new Set<number>()
  const details: AttendanceCompareDetailRow[] = []

  for (const candidate of candidates) {
    if (usedSystemIndexes.has(candidate.systemIndex) || usedManualIndexes.has(candidate.manualIndex)) continue
    usedSystemIndexes.add(candidate.systemIndex)
    usedManualIndexes.add(candidate.manualIndex)
    const systemRow = systemRows[candidate.systemIndex]
    const manualRow = manualRows[candidate.manualIndex]
    details.push({
      id: `${dateKey}:possible:${candidate.systemIndex}:${candidate.manualIndex}`,
      dateKey,
      matchType: "possible-match",
      confidence: candidate.score >= 0.9 ? "medium" : "review",
      reason: candidate.reason,
      systemId: systemRow.employeeId,
      systemName: systemRow.employeeName,
      systemStatus: systemRow.attendanceStatus,
      systemWorkGroupName: systemRow.workGroupName,
      systemShiftName: systemRow.shiftName,
      manualId: manualRow.employeeId,
      manualName: manualRow.employeeName,
      manualStatus: manualRow.statusLabel,
      manualSection: manualRow.section,
      manualRegu: manualRow.regu,
      manualLine: manualRow.line,
      manualNeedsReview: manualRow.needsReview,
    })
  }

  return details
}

function buildUnmatchedRows(
  dateKey: string,
  systemRows: AttendanceSystemNormalizedRow[],
  manualRows: AttendanceManualNormalizedRow[],
  matchedSystemIndexes: Set<number>,
  matchedManualIndexes: Set<number>,
): AttendanceCompareDetailRow[] {
  const details: AttendanceCompareDetailRow[] = []

  systemRows.forEach((systemRow, systemIndex) => {
    if (matchedSystemIndexes.has(systemIndex)) return
    details.push({
      id: `${dateKey}:system-only:${systemIndex}`,
      dateKey,
      matchType: "system-only",
      confidence: "none",
      reason: "Tidak ditemukan pasangan pasti di manual attendance.",
      systemId: systemRow.employeeId,
      systemName: systemRow.employeeName,
      systemStatus: systemRow.attendanceStatus,
      systemWorkGroupName: systemRow.workGroupName,
      systemShiftName: systemRow.shiftName,
      manualId: "",
      manualName: "",
      manualStatus: "",
      manualSection: "",
      manualRegu: "",
      manualLine: "",
      manualNeedsReview: "",
    })
  })

  manualRows.forEach((manualRow, manualIndex) => {
    if (matchedManualIndexes.has(manualIndex)) return
    details.push({
      id: `${dateKey}:manual-only:${manualIndex}`,
      dateKey,
      matchType: "manual-only",
      confidence: "none",
      reason: "Tidak ditemukan pasangan pasti di attendance system.",
      systemId: "",
      systemName: "",
      systemStatus: "",
      systemWorkGroupName: "",
      systemShiftName: "",
      manualId: manualRow.employeeId,
      manualName: manualRow.employeeName,
      manualStatus: manualRow.statusLabel,
      manualSection: manualRow.section,
      manualRegu: manualRow.regu,
      manualLine: manualRow.line,
      manualNeedsReview: manualRow.needsReview,
    })
  })

  return details
}

export function buildAttendanceComparison(params: {
  attendanceAoa: (string | number | null)[][] | null
  manualAoa: (string | number | null)[][] | null
}): AttendanceComparisonResult {
  const systemRows = params.attendanceAoa ? normalizeAttendanceSystemRows(params.attendanceAoa) : []
  const manualRows = params.manualAoa ? normalizeAttendanceManualRows(params.manualAoa) : []

  const systemByDate = new Map<string, AttendanceSystemNormalizedRow[]>()
  const manualByDate = new Map<string, AttendanceManualNormalizedRow[]>()

  for (const row of systemRows) {
    const list = systemByDate.get(row.dateKey) ?? []
    list.push(row)
    systemByDate.set(row.dateKey, list)
  }
  for (const row of manualRows) {
    const list = manualByDate.get(row.dateKey) ?? []
    list.push(row)
    manualByDate.set(row.dateKey, list)
  }

  const allDates = Array.from(new Set([...systemByDate.keys(), ...manualByDate.keys()])).sort()
  const sharedDates = allDates.filter((dateKey) => systemByDate.has(dateKey) && manualByDate.has(dateKey))
  const systemOnlyDates = allDates.filter((dateKey) => systemByDate.has(dateKey) && !manualByDate.has(dateKey))
  const manualOnlyDates = allDates.filter((dateKey) => !systemByDate.has(dateKey) && manualByDate.has(dateKey))

  const summaryRows: AttendanceDailySummaryRow[] = []
  const detailsByDate: Record<string, AttendanceCompareDetailRow[]> = {}

  for (const dateKey of allDates) {
    const dailySystemRows = systemByDate.get(dateKey) ?? []
    const dailyManualRows = manualByDate.get(dateKey) ?? []
    const coverage: AttendanceCoverageType = dailySystemRows.length > 0 && dailyManualRows.length > 0
      ? "shared"
      : dailySystemRows.length > 0
        ? "system-only"
        : "manual-only"

    const { details: exactMatches, matchedSystemIndexes, matchedManualIndexes } = buildExactMatchedRows(dateKey, dailySystemRows, dailyManualRows)
    const possibleMatches = buildPossibleMatchRows(dateKey, dailySystemRows, dailyManualRows, matchedSystemIndexes, matchedManualIndexes)
    const unmatched = buildUnmatchedRows(dateKey, dailySystemRows, dailyManualRows, matchedSystemIndexes, matchedManualIndexes)
    const details = [...exactMatches, ...possibleMatches, ...unmatched]
    detailsByDate[dateKey] = details

    summaryRows.push({
      dateKey,
      coverage,
      systemPresentCount: dailySystemRows.length,
      manualPresentCount: dailyManualRows.length,
      matchedCount: exactMatches.length,
      possibleMatchCount: possibleMatches.length,
      systemOnlyCount: unmatched.filter((row) => row.matchType === "system-only").length,
      manualOnlyCount: unmatched.filter((row) => row.matchType === "manual-only").length,
      gapCount: dailyManualRows.length - dailySystemRows.length,
    })
  }

  return {
    sharedDates,
    systemOnlyDates,
    manualOnlyDates,
    summaryRows,
    detailsByDate,
  }
}
