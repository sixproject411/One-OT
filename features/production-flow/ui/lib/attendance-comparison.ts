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

function dedupeSystemRowsByNameAndDate(rows: AttendanceBaselineSystemRow[]): AttendanceBaselineSystemRow[] {
  const deduped = new Map<string, AttendanceBaselineSystemRow>()

  for (const row of rows) {
    const dedupeKey = `${normalizePersonName(row.employeeName)}::${row.dateKey}`
    const existing = deduped.get(dedupeKey)
    if (!existing) {
      deduped.set(dedupeKey, row)
      continue
    }

    if (row.employeeId.localeCompare(existing.employeeId, "id-ID", { numeric: true }) > 0) {
      deduped.set(dedupeKey, row)
    }
  }

  return Array.from(deduped.values())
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
  const rows = aoa.slice(1).flatMap((row) => {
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

  return dedupeSystemRowsByNameAndDate(rows)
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
