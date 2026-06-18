const MONTH_KEY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/

function isValidMonthKey(monthKey: string): boolean {
  return MONTH_KEY_PATTERN.test(monthKey)
}

function sanitizeMonthKey(monthKey: string | null | undefined): string | null {
  if (typeof monthKey !== "string") return null
  const trimmed = monthKey.trim()
  if (!trimmed) return null
  return isValidMonthKey(trimmed) ? trimmed : null
}

function sortMonthKeysDesc(monthKeys: string[]): string[] {
  return [...monthKeys].sort((left, right) => right.localeCompare(left))
}

function getMonthDateRange(monthKey: string): { startDate: Date; endDate: Date } | null {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) return null

  const [yearText, monthText] = normalizedMonthKey.split("-")
  const year = Number(yearText)
  const monthIndex = Number(monthText) - 1
  if (!Number.isInteger(year) || !Number.isInteger(monthIndex)) return null

  return {
    startDate: new Date(year, monthIndex, 1),
    endDate: new Date(year, monthIndex + 1, 0),
  }
}

function getMonthDateKeyRange(monthKey: string): { startDateKey: string; endDateKey: string } | null {
  const normalizedMonthKey = sanitizeMonthKey(monthKey)
  if (!normalizedMonthKey) return null

  const dateRange = getMonthDateRange(normalizedMonthKey)
  if (!dateRange) return null

  const endDay = String(dateRange.endDate.getDate()).padStart(2, "0")
  return {
    startDateKey: `${normalizedMonthKey}-01`,
    endDateKey: `${normalizedMonthKey}-${endDay}`,
  }
}

function clampDateToRange(date: Date, range: { startDate: Date; endDate: Date }): Date {
  const value = date.getTime()
  const min = range.startDate.getTime()
  const max = range.endDate.getTime()
  if (value < min) return new Date(range.startDate)
  if (value > max) return new Date(range.endDate)
  return new Date(date)
}

export { isValidMonthKey, sanitizeMonthKey, sortMonthKeysDesc, getMonthDateRange, getMonthDateKeyRange, clampDateToRange }
