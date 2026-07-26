export const DT_OVEN_EXCEL_FONT_OPTIONS = [
  { value: "Calibri", label: "Calibri (Default)" },
  { value: "Arial", label: "Arial" },
  { value: "Segoe UI", label: "Segoe UI" },
] as const

export type DtOvenExcelFont = (typeof DT_OVEN_EXCEL_FONT_OPTIONS)[number]["value"]

export const DEFAULT_DT_OVEN_EXCEL_FONT: DtOvenExcelFont = "Calibri"

export function isDtOvenExcelFont(value: unknown): value is DtOvenExcelFont {
  return DT_OVEN_EXCEL_FONT_OPTIONS.some((option) => option.value === value)
}
