"use client"

import { useEffect } from "react"

import { useLocalStorage } from "@/hooks/use-local-storage"

export const FONT_SIZE_STORAGE_KEY = "ot-upa-font-size"

export const FONT_SIZE_OPTIONS = [
  { label: "XS", value: "75%", previewPx: 12 },
  { label: "S", value: "81.25%", previewPx: 13 },
  { label: "M", value: "87.5%", previewPx: 14 },
  { label: "L", value: "93.75%", previewPx: 15 },
  { label: "XL", value: "100%", previewPx: 16 },
] as const

export type FontSizeValue = (typeof FONT_SIZE_OPTIONS)[number]["value"]

export const DEFAULT_FONT_SIZE = FONT_SIZE_OPTIONS[2].value

function isFontSizeValue(value: unknown): value is FontSizeValue {
  return FONT_SIZE_OPTIONS.some((option) => option.value === value)
}

function applyFontSize(value: FontSizeValue): void {
  document.documentElement.style.setProperty("--font-size-scale", value)
}

export function useFontSize() {
  const [storedFontSize, setStoredFontSize] = useLocalStorage<FontSizeValue>(
    FONT_SIZE_STORAGE_KEY,
    DEFAULT_FONT_SIZE
  )

  const fontSize = isFontSizeValue(storedFontSize) ? storedFontSize : DEFAULT_FONT_SIZE

  useEffect(() => {
    applyFontSize(fontSize)
  }, [fontSize])

  const setFontSize = (value: FontSizeValue) => {
    setStoredFontSize(value)
    applyFontSize(value)
  }

  return {
    fontSize,
    setFontSize,
    options: FONT_SIZE_OPTIONS,
  }
}
