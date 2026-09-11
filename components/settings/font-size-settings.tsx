"use client"

import { Type } from "lucide-react"

import { DEFAULT_FONT_SIZE, useFontSize } from "@/hooks/use-font-size"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

export function FontSizeSettings() {
  const { fontSize, setFontSize, options } = useFontSize()
  const selectedIndex = options.findIndex((option) => option.value === fontSize)
  const selectedOption =
    options[selectedIndex] ?? options.find((option) => option.value === DEFAULT_FONT_SIZE) ?? options[0]

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
            <Type className="h-4 w-4 text-primary" />
          </div>
          <div>
            <CardTitle className="text-base">Font Size</CardTitle>
            <CardDescription className="text-xs">
              Adjust the reading size across the app while keeping Geist Mono.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium">Reading scale</p>
            <div className="rounded-md border bg-muted/40 px-2 py-1 text-xs font-mono text-muted-foreground">
              {selectedOption.label} / {selectedOption.previewPx}px
            </div>
          </div>

          <input
            type="range"
            min={0}
            max={options.length - 1}
            step={1}
            value={Math.max(selectedIndex, 0)}
            onChange={(event) => {
              const nextIndex = Number(event.target.value)
              const nextOption = options[nextIndex]
              if (nextOption) {
                setFontSize(nextOption.value)
              }
            }}
            className="accent-primary h-2 w-full cursor-pointer"
            aria-label="Adjust application font size"
          />

          <div className="grid grid-cols-5 gap-2 text-center text-[11px] text-muted-foreground sm:text-xs">
            {options.map((option) => {
              const isActive = option.value === fontSize

              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setFontSize(option.value)}
                  className={[
                    "rounded-md border px-2 py-2 transition-colors",
                    isActive
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border bg-background hover:bg-muted/50",
                  ].join(" ")}
                >
                  <span className="block font-medium">{option.label}</span>
                  <span className="block font-mono text-[10px] sm:text-[11px]">
                    {option.previewPx}px
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="rounded-lg border bg-muted/30 p-4">
          <p className="text-sm font-medium text-foreground">Preview</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Machine status, production metrics, and dashboard labels will follow this
            size immediately.
          </p>
          <div className="mt-3 flex items-center justify-between gap-3 rounded-md border bg-background px-3 py-2 font-mono text-sm">
            <span>LINE 03</span>
            <span className="tabular-nums">1,248 trays</span>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
