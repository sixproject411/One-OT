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

export { isValidMonthKey, sanitizeMonthKey, sortMonthKeysDesc }
