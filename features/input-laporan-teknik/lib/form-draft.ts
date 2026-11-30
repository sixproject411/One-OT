import type { LineStopInterval, SparePartUsage } from "../model/types"

export interface FormDraft<T> {
  values: T
  spareParts: SparePartUsage[]
  lineStops?: LineStopInterval[]
  savedAt: number
}

export function formDraftKey(type: string, editReportId?: string) {
  return `laporan-teknik-draft:${type}:${editReportId ?? "new"}`
}

/** Draft disimpan di sessionStorage agar tidak terbawa ke sesi browser berikutnya. */
export function readFormDraft<T>(key: string): FormDraft<T> | null {
  if (typeof window === "undefined") return null
  try {
    const raw = window.sessionStorage.getItem(key)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== "object") return null
    const draft = parsed as Partial<FormDraft<T>>
    if (!draft.values || !Array.isArray(draft.spareParts)) return null
    return draft as FormDraft<T>
  } catch (error) {
    console.error("Gagal membaca draft formulir:", error)
    return null
  }
}

export function writeFormDraft<T>(
  key: string,
  values: T,
  spareParts: SparePartUsage[],
  lineStops?: LineStopInterval[]
) {
  if (typeof window === "undefined") return
  try {
    const draft: FormDraft<T> = { values, spareParts, lineStops, savedAt: Date.now() }
    window.sessionStorage.setItem(key, JSON.stringify(draft))
  } catch (error) {
    console.error("Gagal menyimpan draft formulir:", error)
  }
}

export function clearFormDraft(key: string) {
  if (typeof window === "undefined") return
  try {
    window.sessionStorage.removeItem(key)
  } catch (error) {
    console.error("Gagal menghapus draft formulir:", error)
  }
}
