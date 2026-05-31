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

export interface AttendanceEmployeeRegistryRow {
  id: string
  systemId: string
  systemName: string
  manualId: string
  manualName: string
  matched: boolean
  possibleMatch: boolean
  matchStatus: "matched" | "possible" | "system-only" | "manual-only"
  manualSection: string
  manualRegu: string
  manualLine: string
  systemWorkGroupName: string
  systemShiftName: string
  manualNeedsReview: string
  dateCount: number
  matchedDateCount: number
  possibleDateCount: number
}

export type AttendanceBaselineStatusClass = "present" | "off" | "leave" | "excluded" | "unknown" | "none"

export type AttendanceBaselineResultType =
  | "present-both"
  | "present-system-only"
  | "present-manual-only"
  | "off-both"
  | "leave-both"
  | "status-mismatch"
  | "no-record-both"
  | "excluded"

export interface MasterEmployeeNormalizedRow {
  employeeId: string
  employeeName: string
  startDate: string
  endDate: string
  employmentStatus: string
  workGroup: string
  sourceType: string
  positionName: string
  jobLevelName: string
  organizationName: string
  locationName: string
  companyName: string
}

export interface AttendanceBaselineSystemRow {
  dateKey: string
  employeeId: string
  employeeName: string
  attendanceStatus: string
  statusClass: AttendanceBaselineStatusClass
  shiftName: string
  workGroupCode: string
  workGroupName: string
  employmentStatus: string
  totalWorkHours: string
  jobTitleName: string
}

export interface AttendanceBaselineManualRow {
  dateKey: string
  employeeId: string
  employeeName: string
  statusLabel: string
  valueRaw: string
  workHours: string
  statusClass: AttendanceBaselineStatusClass
  section: string
  regu: string
  line: string
  needsReview: string
  missingEmployeeId: string
}

export interface AttendanceBaselineDetailRow {
  id: string
  dateKey: string
  employeeId: string
  employeeName: string
  sourceType: string
  employmentStatus: string
  workGroup: string
  systemStatusRaw: string
  manualStatusRaw: string
  systemStatusClass: AttendanceBaselineStatusClass
  manualStatusClass: AttendanceBaselineStatusClass
  systemShiftName: string
  systemWorkGroupName: string
  systemWorkHours: string
  manualSection: string
  manualRegu: string
  manualLine: string
  manualWorkHours: string
  manualNeedsReview: string
  resultType: AttendanceBaselineResultType
  reason: string
}

export interface AttendanceBaselineSummaryRow {
  dateKey: string
  eligibleCount: number
  systemPresentCount: number
  manualPresentCount: number
  presentBothCount: number
  presentSystemOnlyCount: number
  presentManualOnlyCount: number
  offBothCount: number
  leaveBothCount: number
  statusMismatchCount: number
  noRecordBothCount: number
  excludedCount: number
  unknownSystemCount: number
  unknownManualCount: number
}

export interface AttendanceBaselineComparisonResult {
  allDates: string[]
  summaryRows: AttendanceBaselineSummaryRow[]
  detailsByDate: Record<string, AttendanceBaselineDetailRow[]>
}

function normalizeDateKey(value: string): string {
  const isoMatch = value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (isoMatch) return value
  const localMatch = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (localMatch) return `${localMatch[3]}-${localMatch[2]}-${localMatch[1]}`
  return value
}

export function normalizePersonName(value: string): string {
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

function parseDateKeyToEpochDay(dateKey: string): number | null {
  const normalized = normalizeDateKey(dateKey)
  const match = normalized.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return null
  const epoch = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  return Number.isNaN(epoch) ? null : Math.floor(epoch / 86400000)
}

function classifySystemAttendanceStatus(status: string): AttendanceBaselineStatusClass {
  const normalized = status.toUpperCase().trim()
  if (!normalized) return "none"
  if (normalized.includes("HDIR") || normalized.includes("TLMBT")) return "present"
  if (normalized.includes("ABOFF")) return "off"
  if (
    normalized.includes("LEAVE")
    || normalized.includes("CMLHR")
    || normalized.includes("CHAID")
    || normalized.includes("ITBYR")
    || normalized.includes("ABSTD")
    || normalized.includes("ABSKT")
  ) return "leave"
  return "unknown"
}

function classifyManualAttendanceStatus(statusLabel: string, valueRaw: string, workHours: string): AttendanceBaselineStatusClass {
  const workHoursParsed = parseWorkHours(workHours)
  if (workHoursParsed !== null && workHoursParsed > 0) return "present"

  const normalizedLabel = statusLabel.toUpperCase().trim()
  const normalizedRaw = valueRaw.toUpperCase().trim()
  const combined = `${normalizedLabel} ${normalizedRaw}`.trim()
  if (!combined) return "none"
  if (combined.includes("RESIGN") || combined.includes("PINDAH")) return "excluded"
  if (combined.includes("OFF") || normalizedRaw === "-") return "off"
  if (
    combined.includes("IJIN")
    || combined.includes("IZIN")
    || combined.includes("CUTI")
    || combined.includes("SAKIT")
    || normalizedRaw === "IJT"
    || normalizedRaw === "C"
    || normalizedRaw === "CH"
    || normalizedRaw === "S"
    || normalizedRaw === "I"
    || normalizedRaw === "CT"
  ) return "leave"
  return "unknown"
}

function resultTypePriority(resultType: AttendanceBaselineResultType): number {
  switch (resultType) {
    case "present-both": return 7
    case "present-system-only": return 6
    case "present-manual-only": return 5
    case "status-mismatch": return 4
    case "leave-both": return 3
    case "off-both": return 2
    case "excluded": return 1
    case "no-record-both": return 0
  }
}

function determineBaselineResultType(
  systemStatusClass: AttendanceBaselineStatusClass,
  manualStatusClass: AttendanceBaselineStatusClass,
): AttendanceBaselineResultType {
  if (systemStatusClass === "present" && manualStatusClass === "present") return "present-both"
  if (systemStatusClass === "present" && manualStatusClass !== "present") return "present-system-only"
  if (systemStatusClass !== "present" && manualStatusClass === "present") return "present-manual-only"
  if (systemStatusClass === "excluded" || manualStatusClass === "excluded") return "excluded"
  if (systemStatusClass === "off" && manualStatusClass === "off") return "off-both"
  if (systemStatusClass === "leave" && manualStatusClass === "leave") return "leave-both"
  if (
    systemStatusClass !== "none"
    && manualStatusClass !== "none"
    && systemStatusClass !== manualStatusClass
  ) return "status-mismatch"
  return "no-record-both"
}

function determineBaselineReason(
  systemStatusClass: AttendanceBaselineStatusClass,
  manualStatusClass: AttendanceBaselineStatusClass,
  systemStatusRaw: string,
  manualStatusRaw: string,
): string {
  const resultType = determineBaselineResultType(systemStatusClass, manualStatusClass)
  switch (resultType) {
    case "present-both":
      return "Hadir di Attendance system dan Attendance Manual."
    case "present-system-only":
      return `Hadir di system (${systemStatusRaw || "-"}) tetapi tidak tercatat hadir di manual.`
    case "present-manual-only":
      return `Hadir di manual (${manualStatusRaw || "-"}) tetapi tidak tercatat hadir di system.`
    case "off-both":
      return "Ditandai Off di kedua sumber."
    case "leave-both":
      return "Ditandai cuti/sakit/ijin di kedua sumber."
    case "excluded":
      return `Dikecualikan dari compare karena status ${manualStatusRaw || systemStatusRaw || "excluded"}.`
    case "status-mismatch":
      return `Status berbeda antara system (${systemStatusRaw || systemStatusClass}) dan manual (${manualStatusRaw || manualStatusClass}).`
    case "no-record-both":
      return "Tidak ada catatan hadir/status pada kedua sumber untuk employee ini di tanggal tersebut."
  }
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

export function similarityRatio(left: string, right: string): number {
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

export function buildAttendanceEmployeeRegistry(detailsByDate: Record<string, AttendanceCompareDetailRow[]>): AttendanceEmployeeRegistryRow[] {
  interface SystemPerson {
    id: string
    normalizedName: string
    names: Set<string>
    dates: Set<string>
    matchedDates: Set<string>
    possibleDates: Set<string>
    matched: boolean
    possible: boolean
    workGroupName: string
    shiftName: string
  }

  interface ManualPerson {
    id: string
    normalizedName: string
    names: Set<string>
    dates: Set<string>
    matchedDates: Set<string>
    possibleDates: Set<string>
    matched: boolean
    possible: boolean
    section: string
    regu: string
    line: string
    needsReview: string
  }

  const systemById = new Map<string, SystemPerson>()
  const systemByName = new Map<string, SystemPerson>()
  const manualById = new Map<string, ManualPerson>()
  const manualByName = new Map<string, ManualPerson>()

  const ensureSystem = (id: string, _name: string, normalizedName: string): SystemPerson => {
    const existing = id ? systemById.get(id) : undefined
    if (existing) return existing
    const byName = normalizedName ? systemByName.get(normalizedName) : undefined
    if (byName) return byName
    const created: SystemPerson = {
      id,
      normalizedName,
      names: new Set(),
      dates: new Set(),
      matchedDates: new Set(),
      possibleDates: new Set(),
      matched: false,
      possible: false,
      workGroupName: "",
      shiftName: "",
    }
    if (id) systemById.set(id, created)
    if (normalizedName) systemByName.set(normalizedName, created)
    return created
  }

  const ensureManual = (id: string, _name: string, normalizedName: string): ManualPerson => {
    const existing = id ? manualById.get(id) : undefined
    if (existing) return existing
    const byName = normalizedName ? manualByName.get(normalizedName) : undefined
    if (byName) return byName
    const created: ManualPerson = {
      id,
      normalizedName,
      names: new Set(),
      dates: new Set(),
      matchedDates: new Set(),
      possibleDates: new Set(),
      matched: false,
      possible: false,
      section: "",
      regu: "",
      line: "",
      needsReview: "No",
    }
    if (id) manualById.set(id, created)
    if (normalizedName) manualByName.set(normalizedName, created)
    return created
  }

  Object.values(detailsByDate).forEach((rows) => {
    rows.forEach((row) => {
      if (row.systemName) {
        const normalizedName = normalizePersonName(row.systemName)
        const person = ensureSystem(row.systemId, row.systemName, normalizedName)
        person.names.add(row.systemName)
        person.dates.add(row.dateKey)
        if (row.systemWorkGroupName && !person.workGroupName) person.workGroupName = row.systemWorkGroupName
        if (row.systemShiftName && !person.shiftName) person.shiftName = row.systemShiftName
        if (row.matchType === "id-exact" || row.matchType === "name-exact") {
          person.matched = true
          person.matchedDates.add(row.dateKey)
        }
        if (row.matchType === "possible-match") {
          person.possible = true
          person.possibleDates.add(row.dateKey)
        }
      }

      if (row.manualName) {
        const normalizedName = normalizePersonName(row.manualName)
        const person = ensureManual(row.manualId, row.manualName, normalizedName)
        person.names.add(row.manualName)
        person.dates.add(row.dateKey)
        if (row.manualSection && !person.section) person.section = row.manualSection
        if (row.manualRegu && !person.regu) person.regu = row.manualRegu
        if (row.manualLine && !person.line) person.line = row.manualLine
        if (row.manualNeedsReview === "Yes") person.needsReview = "Yes"
        if (row.matchType === "id-exact" || row.matchType === "name-exact") {
          person.matched = true
          person.matchedDates.add(row.dateKey)
        }
        if (row.matchType === "possible-match") {
          person.possible = true
          person.possibleDates.add(row.dateKey)
        }
      }
    })
  })

  const mergedRows = new Map<string, AttendanceEmployeeRegistryRow>()
  const getUniqueSystemPeople = (): SystemPerson[] => Array.from(new Set([...systemById.values(), ...systemByName.values()]))
  const getUniqueManualPeople = (): ManualPerson[] => Array.from(new Set([...manualById.values(), ...manualByName.values()]))

  const mergePair = (sys: SystemPerson, man: ManualPerson): AttendanceEmployeeRegistryRow => {
    const id = sys.id && man.id ? `merged-id:${sys.id}` : `merged-name:${sys.normalizedName || man.normalizedName}`
    const existing = mergedRows.get(id)
    if (existing) return existing

    const sysName = Array.from(sys.names).sort()[0] ?? ""
    const manName = Array.from(man.names).sort()[0] ?? ""
    const sysDates = sys.dates
    const manDates = man.dates
    const allDates = new Set([...sysDates, ...manDates])
    const allMatchedDates = new Set([...sys.matchedDates, ...man.matchedDates])
    const allPossibleDates = new Set([...sys.possibleDates, ...man.possibleDates])

    const matched = sys.matched || man.matched
    const possible = sys.possible || man.possible
    const row: AttendanceEmployeeRegistryRow = {
      id,
      systemId: sys.id || "-",
      systemName: sysName,
      manualId: man.id || "-",
      manualName: manName,
      matched,
      possibleMatch: possible,
      matchStatus: matched ? "matched" : possible ? "possible" : "system-only",
      manualSection: man.section,
      manualRegu: man.regu,
      manualLine: man.line,
      systemWorkGroupName: sys.workGroupName,
      systemShiftName: sys.shiftName,
      manualNeedsReview: man.needsReview,
      dateCount: allDates.size,
      matchedDateCount: allMatchedDates.size,
      possibleDateCount: allPossibleDates.size,
    }
    mergedRows.set(id, row)
    return row
  }

  const mergeById = () => {
    const matchedSystemIds = new Set<string>()
    const matchedManualIds = new Set<string>()

    for (const [sysId, sys] of systemById.entries()) {
      const man = manualById.get(sysId)
      if (man) {
        mergePair(sys, man)
        matchedSystemIds.add(sysId)
        matchedManualIds.add(sysId)
      }
    }

    return { matchedSystemIds, matchedManualIds }
  }

  const mergeByRemainingNames = (matchedSystemIds: Set<string>, matchedManualIds: Set<string>) => {
    const remainingSystem = getUniqueSystemPeople().filter((s) => !s.id || !matchedSystemIds.has(s.id))

    const usedManualNames = new Set<string>()

    for (const sys of remainingSystem) {
      if (sys.normalizedName && manualByName.has(sys.normalizedName)) {
        const man = manualByName.get(sys.normalizedName)!
        if ((!man.id || !matchedManualIds.has(man.id)) && !usedManualNames.has(sys.normalizedName)) {
          mergePair(sys, man)
          if (sys.id) matchedSystemIds.add(sys.id)
          if (man.id) matchedManualIds.add(man.id)
          usedManualNames.add(sys.normalizedName)
        }
      }
    }
  }

  const { matchedSystemIds, matchedManualIds } = mergeById()
  mergeByRemainingNames(matchedSystemIds, matchedManualIds)

  for (const sys of getUniqueSystemPeople()) {
    if ((!sys.id || !matchedSystemIds.has(sys.id)) && !mergedRows.has(`system-only:${sys.id || sys.normalizedName}`)) {
      const sysName = Array.from(sys.names).sort()[0] ?? ""
      const id = sys.id ? `system-only:${sys.id}` : `system-only-name:${sys.normalizedName}`
      if (mergedRows.has(id)) continue
      mergedRows.set(id, {
        id,
        systemId: sys.id || "-",
        systemName: sysName,
        manualId: "-",
        manualName: "-",
        matched: false,
        possibleMatch: sys.possible,
        matchStatus: sys.possible ? "possible" : "system-only",
        manualSection: "",
        manualRegu: "",
        manualLine: "",
        systemWorkGroupName: sys.workGroupName,
        systemShiftName: sys.shiftName,
        manualNeedsReview: "No",
        dateCount: sys.dates.size,
        matchedDateCount: sys.matchedDates.size,
        possibleDateCount: sys.possibleDates.size,
      })
    }
  }

  for (const man of getUniqueManualPeople()) {
    if (!man.id || !matchedManualIds.has(man.id)) {
      const manName = Array.from(man.names).sort()[0] ?? ""
      const id = man.id ? `manual-only:${man.id}` : `manual-only-name:${man.normalizedName}`
      if (mergedRows.has(id)) continue
      mergedRows.set(id, {
        id,
        systemId: "-",
        systemName: "-",
        manualId: man.id || "-",
        manualName: manName,
        matched: false,
        possibleMatch: man.possible,
        matchStatus: man.possible ? "possible" : "manual-only",
        manualSection: man.section,
        manualRegu: man.regu,
        manualLine: man.line,
        systemWorkGroupName: "",
        systemShiftName: "",
        manualNeedsReview: man.needsReview,
        dateCount: man.dates.size,
        matchedDateCount: man.matchedDates.size,
        possibleDateCount: man.possibleDates.size,
      })
    }
  }

  return Array.from(mergedRows.values()).sort((left, right) => {
    const leftName = left.systemName !== "-" ? left.systemName : left.manualName
    const rightName = right.systemName !== "-" ? right.systemName : right.manualName
    return leftName.localeCompare(rightName)
  })
}

export function buildFullEmployeeRegistry(
  attendanceAoa: (string | number | null)[][] | null,
  manualAoa: (string | number | null)[][] | null,
  detailsByDate: Record<string, AttendanceCompareDetailRow[]>,
): AttendanceEmployeeRegistryRow[] {
  // Step 1: Collect unique employees from attendance AOA
  const systemEmployees = new Map<string, { name: string; workGroup: string; shift: string }>()
  if (attendanceAoa && attendanceAoa.length > 1) {
    const indexMap = buildHeaderIndexMap(attendanceAoa)
    for (let r = 1; r < attendanceAoa.length; r += 1) {
      const row = attendanceAoa[r]
      const empId = getCell(row, indexMap, "Employee ID")
      const empName = getCell(row, indexMap, "Employee Name")
      const workGroup = getCell(row, indexMap, "Work Group Name")
      const shift = getCell(row, indexMap, "Shift Name")
      const key = empId ? `id:${empId}` : `name:${normalizePersonName(empName)}`
      const existing = systemEmployees.get(key)
      if (!existing) {
        systemEmployees.set(key, { name: empName, workGroup, shift })
      } else {
        if (workGroup && !existing.workGroup) existing.workGroup = workGroup
        if (shift && !existing.shift) existing.shift = shift
      }
    }
  }

  // Step 2: Collect unique employees from manual AOA
  const manualEmployees = new Map<string, { name: string; section: string; regu: string; line: string; needsReview: "Yes" | "No" }>()
  if (manualAoa && manualAoa.length > 1) {
    const indexMap = buildHeaderIndexMap(manualAoa)
    for (let r = 1; r < manualAoa.length; r += 1) {
      const row = manualAoa[r]
      const empId = getCell(row, indexMap, "Employee ID")
      const empName = getCell(row, indexMap, "Employee Name")
      const section = getCell(row, indexMap, "Section")
      const regu = getCell(row, indexMap, "Regu")
      const line = getCell(row, indexMap, "Line")
      const needsReview = getCell(row, indexMap, "Needs Review") === "Yes" ? "Yes" : "No"
      const key = empId ? `id:${empId}` : `name:${normalizePersonName(empName)}`
      const existing = manualEmployees.get(key)
      if (!existing) {
        manualEmployees.set(key, { name: empName, section, regu, line, needsReview })
      } else {
        if (section && !existing.section) existing.section = section
        if (regu && !existing.regu) existing.regu = regu
        if (line && !existing.line) existing.line = line
        if (needsReview === "Yes") existing.needsReview = "Yes"
      }
    }
  }

  // Step 3: Merge by ID first, then by name
  const mergedRows = new Map<string, AttendanceEmployeeRegistryRow>()
  const matchedSystemKeys = new Set<string>()
  const matchedManualKeys = new Set<string>()

  // Merge by exact ID key
  for (const [sysKey, sysInfo] of systemEmployees.entries()) {
    if (!sysKey.startsWith("id:")) continue
    const idPart = sysKey.slice(3)
    const manKey = `id:${idPart}`
    const manInfo = manualEmployees.get(manKey)
    if (manInfo) {
      const row: AttendanceEmployeeRegistryRow = {
        id: `merged-id:${idPart}`,
        systemId: idPart,
        systemName: sysInfo.name,
        manualId: idPart,
        manualName: manInfo.name,
        matched: false,
        possibleMatch: false,
        matchStatus: "matched",
        manualSection: manInfo.section,
        manualRegu: manInfo.regu,
        manualLine: manInfo.line,
        systemWorkGroupName: sysInfo.workGroup,
        systemShiftName: sysInfo.shift,
        manualNeedsReview: manInfo.needsReview,
        dateCount: 0,
        matchedDateCount: 0,
        possibleDateCount: 0,
      }
      mergedRows.set(row.id, row)
      matchedSystemKeys.add(sysKey)
      matchedManualKeys.add(manKey)
    }
  }

  // Merge remaining by normalized name
  const sysByName = new Map<string, string>()
  for (const [key, info] of systemEmployees.entries()) {
    if (!matchedSystemKeys.has(key)) {
      sysByName.set(normalizePersonName(info.name), key)
    }
  }
  for (const [key, info] of manualEmployees.entries()) {
    if (matchedManualKeys.has(key)) continue
    const normName = normalizePersonName(info.name)
    const sysKey = sysByName.get(normName)
    if (sysKey) {
      const sysInfo = systemEmployees.get(sysKey)!
      const id = `merged-name:${normName}`
      if (mergedRows.has(id)) continue
      mergedRows.set(id, {
        id,
        systemId: sysKey.startsWith("id:") ? sysKey.slice(3) : "-",
        systemName: sysInfo.name,
        manualId: key.startsWith("id:") ? key.slice(3) : "-",
        manualName: info.name,
        matched: false,
        possibleMatch: false,
        matchStatus: "matched",
        manualSection: info.section,
        manualRegu: info.regu,
        manualLine: info.line,
        systemWorkGroupName: sysInfo.workGroup,
        systemShiftName: sysInfo.shift,
        manualNeedsReview: info.needsReview,
        dateCount: 0,
        matchedDateCount: 0,
        possibleDateCount: 0,
      })
      matchedSystemKeys.add(sysKey)
      matchedManualKeys.add(key)
    }
  }

  // Add unmatched system employees
  for (const [key, info] of systemEmployees.entries()) {
    if (matchedSystemKeys.has(key)) continue
    const id = key.startsWith("id:") ? `system-only:${key.slice(3)}` : `system-only-name:${key.slice(5)}`
    if (mergedRows.has(id)) continue
    mergedRows.set(id, {
      id,
      systemId: key.startsWith("id:") ? key.slice(3) : "-",
      systemName: info.name,
      manualId: "-",
      manualName: "-",
      matched: false,
      possibleMatch: false,
      matchStatus: "system-only",
      manualSection: "",
      manualRegu: "",
      manualLine: "",
      systemWorkGroupName: info.workGroup,
      systemShiftName: info.shift,
      manualNeedsReview: "No",
      dateCount: 0,
      matchedDateCount: 0,
      possibleDateCount: 0,
    })
  }

  // Add unmatched manual employees
  for (const [key, info] of manualEmployees.entries()) {
    if (matchedManualKeys.has(key)) continue
    const id = key.startsWith("id:") ? `manual-only:${key.slice(3)}` : `manual-only-name:${key.slice(5)}`
    if (mergedRows.has(id)) continue
    mergedRows.set(id, {
      id,
      systemId: "-",
      systemName: "-",
      manualId: key.startsWith("id:") ? key.slice(3) : "-",
      manualName: info.name,
      matched: false,
      possibleMatch: false,
      matchStatus: "manual-only",
      manualSection: info.section,
      manualRegu: info.regu,
      manualLine: info.line,
      systemWorkGroupName: "",
      systemShiftName: "",
      manualNeedsReview: info.needsReview,
      dateCount: 0,
      matchedDateCount: 0,
      possibleDateCount: 0,
    })
  }

  // Step 4: Enrich with comparison data
  const compareData = new Map<string, { dateCount: number; matchedDateCount: number; possibleDateCount: number; matched: boolean; possibleMatch: boolean; matchStatus: AttendanceEmployeeRegistryRow["matchStatus"] }>()

  Object.values(detailsByDate).forEach((rows) => {
    rows.forEach((row) => {
      function update(id: string) {
        const existing = compareData.get(id) || { dateCount: 0, matchedDateCount: 0, possibleDateCount: 0, matched: false, possibleMatch: false, matchStatus: "system-only" as const }
        existing.dateCount += 1
        if (row.matchType === "id-exact" || row.matchType === "name-exact") {
          existing.matchedDateCount += 1
          existing.matched = true
          existing.matchStatus = "matched"
        }
        if (row.matchType === "possible-match") {
          existing.possibleDateCount += 1
          existing.possibleMatch = true
          if (existing.matchStatus !== "matched") existing.matchStatus = "possible"
        }
        compareData.set(id, existing)
      }
      if (row.systemId && row.systemId !== "-") update(row.systemId)
      if (row.manualId && row.manualId !== "-" && (!row.systemId || row.systemId === "-")) update(row.manualId)
    })
  })

  // Apply comparison data to merged rows
  for (const row of mergedRows.values()) {
    const data = compareData.get(row.systemId !== "-" ? row.systemId : row.manualId)
    if (data && data.dateCount > 0) {
      row.dateCount = data.dateCount
      row.matchedDateCount = data.matchedDateCount
      row.possibleDateCount = data.possibleDateCount
      row.matched = data.matched
      row.possibleMatch = data.possibleMatch
      row.matchStatus = data.matchStatus
    }
  }

  return Array.from(mergedRows.values()).sort((left, right) => {
    const leftName = left.systemName !== "-" ? left.systemName : left.manualName
    const rightName = right.systemName !== "-" ? right.systemName : right.manualName
    return leftName.localeCompare(rightName)
  })
}

export function normalizeMasterEmployeeRows(aoa: (string | number | null)[][]): MasterEmployeeNormalizedRow[] {
  const indexMap = buildHeaderIndexMap(aoa)
  const employees = new Map<string, MasterEmployeeNormalizedRow>()

  for (const row of aoa.slice(1)) {
    const employeeId = getCell(row, indexMap, "Employee ID")
    if (!employeeId) continue

    const existing = employees.get(employeeId)
    const next: MasterEmployeeNormalizedRow = {
      employeeId,
      employeeName: getCell(row, indexMap, "Employee Name"),
      startDate: normalizeDateKey(getCell(row, indexMap, "Start Date")),
      endDate: normalizeDateKey(getCell(row, indexMap, "End Date")),
      employmentStatus: getCell(row, indexMap, "Employment Status"),
      workGroup: getCell(row, indexMap, "Work Group"),
      sourceType: getCell(row, indexMap, "Source Type"),
      positionName: getCell(row, indexMap, "Position Name"),
      jobLevelName: getCell(row, indexMap, "Job Level Name"),
      organizationName: getCell(row, indexMap, "Organization Name"),
      locationName: getCell(row, indexMap, "Location Name"),
      companyName: getCell(row, indexMap, "Company Name"),
    }

    if (!existing) {
      employees.set(employeeId, next)
      continue
    }

    if (next.employeeName && !existing.employeeName.includes(next.employeeName)) {
      existing.employeeName = [existing.employeeName, next.employeeName].filter(Boolean).join(" | ")
    }
    if (next.workGroup && !existing.workGroup.includes(next.workGroup)) {
      existing.workGroup = [existing.workGroup, next.workGroup].filter(Boolean).join(" | ")
    }
    if (next.sourceType && !existing.sourceType.includes(next.sourceType)) {
      existing.sourceType = [existing.sourceType, next.sourceType].filter(Boolean).join(" | ")
    }
    if (next.employmentStatus && !existing.employmentStatus.includes(next.employmentStatus)) {
      existing.employmentStatus = [existing.employmentStatus, next.employmentStatus].filter(Boolean).join(" | ")
    }
    if (next.positionName && !existing.positionName.includes(next.positionName)) {
      existing.positionName = [existing.positionName, next.positionName].filter(Boolean).join(" | ")
    }
    if (next.jobLevelName && !existing.jobLevelName.includes(next.jobLevelName)) {
      existing.jobLevelName = [existing.jobLevelName, next.jobLevelName].filter(Boolean).join(" | ")
    }
    if (next.organizationName && !existing.organizationName.includes(next.organizationName)) {
      existing.organizationName = [existing.organizationName, next.organizationName].filter(Boolean).join(" | ")
    }
    if (next.locationName && !existing.locationName.includes(next.locationName)) {
      existing.locationName = [existing.locationName, next.locationName].filter(Boolean).join(" | ")
    }
    if (next.companyName && !existing.companyName.includes(next.companyName)) {
      existing.companyName = [existing.companyName, next.companyName].filter(Boolean).join(" | ")
    }
    if (!existing.startDate && next.startDate) existing.startDate = next.startDate
    if (!existing.endDate && next.endDate) existing.endDate = next.endDate
  }

  return Array.from(employees.values()).sort((a, b) => a.employeeName.localeCompare(b.employeeName) || a.employeeId.localeCompare(b.employeeId))
}

export function normalizeAttendanceSystemStatusRows(aoa: (string | number | null)[][]): AttendanceBaselineSystemRow[] {
  const indexMap = buildHeaderIndexMap(aoa)
  return aoa.slice(1).flatMap((row) => {
    const employeeId = getCell(row, indexMap, "Employee ID")
    const employeeName = getCell(row, indexMap, "Employee Name")
    const dateKey = normalizeDateKey(getCell(row, indexMap, "Attendance Date"))
    if (!employeeId || !employeeName || !dateKey) return []

    const attendanceStatus = getCell(row, indexMap, "Attendance Status")
    return [{
      dateKey,
      employeeId,
      employeeName,
      attendanceStatus,
      statusClass: classifySystemAttendanceStatus(attendanceStatus),
      shiftName: getCell(row, indexMap, "Shift Name"),
      workGroupCode: getCell(row, indexMap, "Work Group Code"),
      workGroupName: getCell(row, indexMap, "Work Group Name"),
      employmentStatus: getCell(row, indexMap, "Employment Status"),
      totalWorkHours: getCell(row, indexMap, "Total Work Hours"),
      jobTitleName: getCell(row, indexMap, "Job Title Name"),
    }]
  })
}

export function normalizeAttendanceManualStatusRows(aoa: (string | number | null)[][]): AttendanceBaselineManualRow[] {
  const indexMap = buildHeaderIndexMap(aoa)
  return aoa.slice(1).flatMap((row) => {
    const employeeName = getCell(row, indexMap, "Employee Name")
    const dateKey = normalizeDateKey(getCell(row, indexMap, "Attendance Date"))
    if (!employeeName || !dateKey) return []

    const employeeId = getCell(row, indexMap, "Employee ID")
    const statusLabel = getCell(row, indexMap, "Status Label")
    const valueRaw = getCell(row, indexMap, "Value Raw")
    const workHours = getCell(row, indexMap, "Work Hours")
    return [{
      dateKey,
      employeeId,
      employeeName,
      statusLabel,
      valueRaw,
      workHours,
      statusClass: classifyManualAttendanceStatus(statusLabel, valueRaw, workHours),
      section: getCell(row, indexMap, "Section"),
      regu: getCell(row, indexMap, "Regu"),
      line: getCell(row, indexMap, "Line"),
      needsReview: getCell(row, indexMap, "Needs Review"),
      missingEmployeeId: getCell(row, indexMap, "Missing Employee ID"),
    }]
  })
}

export function isEmployeeEligibleOnDate(employee: MasterEmployeeNormalizedRow, dateKey: string): boolean {
  const dateEpoch = parseDateKeyToEpochDay(dateKey)
  if (dateEpoch === null) return false
  const startEpoch = employee.startDate ? parseDateKeyToEpochDay(employee.startDate) : null
  const endEpoch = employee.endDate ? parseDateKeyToEpochDay(employee.endDate) : null

  if (startEpoch !== null && dateEpoch < startEpoch) return false
  if (endEpoch !== null && dateEpoch > endEpoch) return false
  return true
}

function chooseSystemRow(rows: AttendanceBaselineSystemRow[]): AttendanceBaselineSystemRow | null {
  if (rows.length === 0) return null
  return rows.slice().sort((a, b) => {
    const diff = resultTypePriority(determineBaselineResultType(a.statusClass, "none")) - resultTypePriority(determineBaselineResultType(b.statusClass, "none"))
    return diff === 0 ? a.employeeName.localeCompare(b.employeeName) : diff
  }).at(-1) ?? null
}

function chooseManualRow(rows: AttendanceBaselineManualRow[]): AttendanceBaselineManualRow | null {
  if (rows.length === 0) return null
  return rows.slice().sort((a, b) => {
    const diff = resultTypePriority(determineBaselineResultType("none", a.statusClass)) - resultTypePriority(determineBaselineResultType("none", b.statusClass))
    return diff === 0 ? a.employeeName.localeCompare(b.employeeName) : diff
  }).at(-1) ?? null
}

export function buildAttendanceBaselineComparison(params: {
  masterEmployeeAoa: (string | number | null)[][] | null
  attendanceAoa: (string | number | null)[][] | null
  manualAoa: (string | number | null)[][] | null
  hlIdMappings?: Array<{ systemId: string; manualId: string }>
}): AttendanceBaselineComparisonResult {
  const masterRows = params.masterEmployeeAoa ? normalizeMasterEmployeeRows(params.masterEmployeeAoa) : []
  const systemRows = params.attendanceAoa ? normalizeAttendanceSystemStatusRows(params.attendanceAoa) : []
  const manualRows = params.manualAoa ? normalizeAttendanceManualStatusRows(params.manualAoa) : []
  const manualToSystemId = new Map<string, string>()

  for (const mapping of params.hlIdMappings ?? []) {
    const systemId = mapping.systemId.trim()
    const manualId = mapping.manualId.trim()
    if (!systemId || !manualId) continue
    manualToSystemId.set(manualId, systemId)
  }

  const systemByDateAndId = new Map<string, Map<string, AttendanceBaselineSystemRow[]>>()
  const manualByDateAndId = new Map<string, Map<string, AttendanceBaselineManualRow[]>>()
  const allDates = Array.from(new Set([...systemRows.map((row) => row.dateKey), ...manualRows.map((row) => row.dateKey)])).sort()
  const masterIds = new Set(masterRows.map((row) => row.employeeId))

  for (const row of systemRows) {
    const byId = systemByDateAndId.get(row.dateKey) ?? new Map<string, AttendanceBaselineSystemRow[]>()
    const canonicalSystemId = manualToSystemId.get(row.employeeId) ?? row.employeeId
    const list = byId.get(canonicalSystemId) ?? []
    list.push(row)
    byId.set(canonicalSystemId, list)
    systemByDateAndId.set(row.dateKey, byId)
  }

  for (const row of manualRows) {
    if (!row.employeeId) continue
    const canonicalManualId = manualToSystemId.get(row.employeeId) ?? row.employeeId
    const byId = manualByDateAndId.get(row.dateKey) ?? new Map<string, AttendanceBaselineManualRow[]>()
    const list = byId.get(canonicalManualId) ?? []
    list.push(row)
    byId.set(canonicalManualId, list)
    manualByDateAndId.set(row.dateKey, byId)
  }

  const summaryRows: AttendanceBaselineSummaryRow[] = []
  const detailsByDate: Record<string, AttendanceBaselineDetailRow[]> = {}

  for (const dateKey of allDates) {
    const systemById = systemByDateAndId.get(dateKey) ?? new Map<string, AttendanceBaselineSystemRow[]>()
    const manualById = manualByDateAndId.get(dateKey) ?? new Map<string, AttendanceBaselineManualRow[]>()
    const eligibleEmployees = masterRows.filter((employee) => isEmployeeEligibleOnDate(employee, dateKey))
    const details: AttendanceBaselineDetailRow[] = []

    let systemPresentCount = 0
    let manualPresentCount = 0
    let presentBothCount = 0
    let presentSystemOnlyCount = 0
    let presentManualOnlyCount = 0
    let offBothCount = 0
    let leaveBothCount = 0
    let statusMismatchCount = 0
    let noRecordBothCount = 0
    let excludedCount = 0

    for (const employee of eligibleEmployees) {
      const systemRow = chooseSystemRow(systemById.get(employee.employeeId) ?? [])
      const manualRow = chooseManualRow(manualById.get(employee.employeeId) ?? [])
      const systemStatusClass = systemRow?.statusClass ?? "none"
      const manualStatusClass = manualRow?.statusClass ?? "none"
      const resultType = determineBaselineResultType(systemStatusClass, manualStatusClass)

      if (systemStatusClass === "present") systemPresentCount += 1
      if (manualStatusClass === "present") manualPresentCount += 1

      switch (resultType) {
        case "present-both": presentBothCount += 1; break
        case "present-system-only": presentSystemOnlyCount += 1; break
        case "present-manual-only": presentManualOnlyCount += 1; break
        case "off-both": offBothCount += 1; break
        case "leave-both": leaveBothCount += 1; break
        case "status-mismatch": statusMismatchCount += 1; break
        case "no-record-both": noRecordBothCount += 1; break
        case "excluded": excludedCount += 1; break
      }

      details.push({
        id: `${dateKey}:${employee.employeeId}`,
        dateKey,
        employeeId: employee.employeeId,
        employeeName: employee.employeeName,
        sourceType: employee.sourceType,
        employmentStatus: employee.employmentStatus,
        workGroup: employee.workGroup,
        systemStatusRaw: systemRow?.attendanceStatus ?? "",
        manualStatusRaw: manualRow?.statusLabel || manualRow?.valueRaw || "",
        systemStatusClass,
        manualStatusClass,
        systemShiftName: systemRow?.shiftName ?? "",
        systemWorkGroupName: systemRow?.workGroupName ?? "",
        systemWorkHours: systemRow?.totalWorkHours ?? "",
        manualSection: manualRow?.section ?? "",
        manualRegu: manualRow?.regu ?? "",
        manualLine: manualRow?.line ?? "",
        manualWorkHours: manualRow?.workHours ?? "",
        manualNeedsReview: manualRow?.needsReview ?? "No",
        resultType,
        reason: determineBaselineReason(systemStatusClass, manualStatusClass, systemRow?.attendanceStatus ?? "", manualRow?.statusLabel || manualRow?.valueRaw || ""),
      })
    }

    const unknownSystemCount = systemRows.filter((row) => row.dateKey === dateKey && !masterIds.has(row.employeeId)).length
    const unknownManualCount = manualRows.filter((row) => {
      if (row.dateKey !== dateKey) return false
      if (!row.employeeId) return true
      const canonicalManualId = manualToSystemId.get(row.employeeId) ?? row.employeeId
      return !masterIds.has(canonicalManualId)
    }).length

    summaryRows.push({
      dateKey,
      eligibleCount: eligibleEmployees.length,
      systemPresentCount,
      manualPresentCount,
      presentBothCount,
      presentSystemOnlyCount,
      presentManualOnlyCount,
      offBothCount,
      leaveBothCount,
      statusMismatchCount,
      noRecordBothCount,
      excludedCount,
      unknownSystemCount,
      unknownManualCount,
    })

    detailsByDate[dateKey] = details
  }

  return {
    allDates,
    summaryRows,
    detailsByDate,
  }
}
