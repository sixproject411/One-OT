import { useEffect, useState } from "react"

function toMonthKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  return `${year}-${month}`
}

function getStoredMonth(storageKey: string): string {
  const defaultMonth = toMonthKey(new Date())
  if (typeof window === "undefined") return defaultMonth
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved && saved.match(/^\d{4}-\d{2}$/)) {
      return saved
    }
  } catch {
    // ignore
  }
  return defaultMonth
}

export function useSharedMonth(projectId: string) {
  const storageKey = `selected_month_${projectId}`
  const [month, setMonth] = useState(() => getStoredMonth(storageKey))

  useEffect(() => {
    if (typeof window === "undefined") return
    try {
      localStorage.setItem(storageKey, month)
    } catch {
      // ignore
    }
  }, [storageKey, month])

  return { month, setMonth }
}
