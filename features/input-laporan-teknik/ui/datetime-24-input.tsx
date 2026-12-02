"use client"

import { useState } from "react"
import { Clock3 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

interface DateTime24InputProps {
  id?: string
  value: string
  onChange: (value: string) => void
  required?: boolean
  disabled?: boolean
  className?: string
}

const OUTER_HOURS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const
const INNER_HOURS = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23] as const
const MINUTE_MARKS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55] as const

const DIAL_SIZE = 224
const CENTER = DIAL_SIZE / 2
const OUTER_RADIUS = 86
const INNER_RADIUS = 54

function pad2(n: number): string {
  return String(n).padStart(2, "0")
}

function todayIsoDate(): string {
  const now = new Date()
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset())
  return now.toISOString().slice(0, 10)
}

function nowDateTime24(): string {
  const now = new Date()
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset())
  return now.toISOString().slice(0, 16)
}

function splitValue(value: string): { date: string; hour: number | null; minute: number | null } {
  const trimmed = value.trim()
  if (!trimmed) return { date: "", hour: null, minute: null }

  const match = /^(\d{4}-\d{2}-\d{2})[T\s](\d{2}):(\d{2})/.exec(trimmed)
  if (match) {
    return { date: match[1]!, hour: Number(match[2]), minute: Number(match[3]) }
  }

  const dateOnly = /^(\d{4}-\d{2}-\d{2})$/.exec(trimmed)
  if (dateOnly) {
    return { date: dateOnly[1]!, hour: 0, minute: 0 }
  }

  const parsed = new Date(trimmed)
  if (!Number.isNaN(parsed.getTime())) {
    const local = new Date(parsed.getTime() - parsed.getTimezoneOffset() * 60000)
    const iso = local.toISOString()
    return { date: iso.slice(0, 10), hour: Number(iso.slice(11, 13)), minute: Number(iso.slice(14, 16)) }
  }

  return { date: "", hour: null, minute: null }
}

function polarPoint(angleDeg: number, radius: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180
  return {
    x: CENTER + radius * Math.cos(rad),
    y: CENTER + radius * Math.sin(rad),
  }
}

/**
 * Input tanggal + jam 24-jam dengan pemilih jam analog melingkar (00–23 & 00–59),
 * sehingga selalu 24 jam tanpa AM/PM di semua browser/perangkat.
 */
export function DateTime24Input({
  id,
  value,
  onChange,
  required,
  disabled,
  className,
}: DateTime24InputProps) {
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<"hour" | "minute">("hour")
  const { date, hour, minute } = splitValue(value)

  const activeHour = hour ?? 0
  const activeMinute = minute ?? 0

  function emit(nextDate: string, nextHour: number, nextMinute: number) {
    const safeDate = nextDate || todayIsoDate()
    onChange(`${safeDate}T${pad2(nextHour)}:${pad2(nextMinute)}`)
  }

  function handleDateChange(nextDate: string) {
    if (!nextDate) {
      onChange("")
      return
    }
    emit(nextDate, activeHour, activeMinute)
  }

  function handleSelectHour(nextHour: number) {
    emit(date, nextHour, activeMinute)
    setMode("minute")
  }

  function handleSelectMinute(nextMinute: number) {
    const normalized = ((nextMinute % 60) + 60) % 60
    emit(date, activeHour, normalized)
  }

  function handleNow() {
    onChange(nowDateTime24())
    setOpen(false)
  }

  function handleClear() {
    onChange("")
    setOpen(false)
  }

  const handAngle = mode === "hour" ? (activeHour % 12) * 30 : activeMinute * 6
  const handRadius = mode === "hour" ? (activeHour >= 12 ? INNER_RADIUS : OUTER_RADIUS) : OUTER_RADIUS
  const handTip = polarPoint(handAngle, handRadius)

  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      <Input
        id={id}
        type="date"
        value={date}
        onChange={(event) => handleDateChange(event.target.value)}
        required={required}
        disabled={disabled}
        className="min-w-0 flex-1"
      />
      <Popover
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen)
          if (nextOpen) setMode("hour")
        }}
      >
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            disabled={disabled}
            aria-label="Pilih jam 24-jam"
            className="h-9 shrink-0 gap-1.5 px-2.5 font-mono text-sm tabular-nums"
          >
            <Clock3 className="h-3.5 w-3.5 text-muted-foreground" />
            {hour !== null && minute !== null ? `${pad2(hour)}:${pad2(minute)}` : "--:--"}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-[264px] p-4">
          <div className="space-y-3">
            {/* Digital header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setMode("hour")}
                  className={cn(
                    "rounded-md px-2.5 py-1 font-mono text-2xl font-semibold tabular-nums transition-colors",
                    mode === "hour"
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground hover:text-foreground"
                  )}
                >
                  {pad2(activeHour)}
                </button>
                <span className="font-mono text-2xl font-semibold text-muted-foreground">:</span>
                <button
                  type="button"
                  onClick={() => setMode("minute")}
                  className={cn(
                    "rounded-md px-2.5 py-1 font-mono text-2xl font-semibold tabular-nums transition-colors",
                    mode === "minute"
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground hover:text-foreground"
                  )}
                >
                  {pad2(activeMinute)}
                </button>
              </div>
              <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                24 Jam
              </span>
            </div>

            {/* Circular analog dial */}
            <div className="flex justify-center">
              <div
                className="relative select-none rounded-full bg-muted/50"
                style={{ width: DIAL_SIZE, height: DIAL_SIZE }}
              >
                <svg
                  width={DIAL_SIZE}
                  height={DIAL_SIZE}
                  className="pointer-events-none absolute inset-0"
                >
                  <line
                    x1={CENTER}
                    y1={CENTER}
                    x2={handTip.x}
                    y2={handTip.y}
                    className="stroke-primary"
                    strokeWidth={2}
                    strokeLinecap="round"
                  />
                  <circle cx={CENTER} cy={CENTER} r={3.5} className="fill-primary" />
                  <circle cx={handTip.x} cy={handTip.y} r={16} className="fill-primary/15" />
                </svg>

                {mode === "hour" ? (
                  <>
                    {OUTER_HOURS.map((h) => {
                      const pos = polarPoint(h * 30, OUTER_RADIUS)
                      const selected = activeHour === h
                      return (
                        <button
                          key={h}
                          type="button"
                          onClick={() => handleSelectHour(h)}
                          style={{ left: pos.x, top: pos.y }}
                          className={cn(
                            "absolute flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full font-mono text-xs font-medium tabular-nums transition-colors",
                            selected
                              ? "bg-primary text-primary-foreground shadow-sm"
                              : "text-foreground hover:bg-primary/15"
                          )}
                        >
                          {pad2(h)}
                        </button>
                      )
                    })}
                    {INNER_HOURS.map((h) => {
                      const pos = polarPoint((h - 12) * 30, INNER_RADIUS)
                      const selected = activeHour === h
                      return (
                        <button
                          key={h}
                          type="button"
                          onClick={() => handleSelectHour(h)}
                          style={{ left: pos.x, top: pos.y }}
                          className={cn(
                            "absolute flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full font-mono text-[11px] font-medium tabular-nums transition-colors",
                            selected
                              ? "bg-primary text-primary-foreground shadow-sm"
                              : "text-muted-foreground hover:bg-primary/15 hover:text-foreground"
                          )}
                        >
                          {pad2(h)}
                        </button>
                      )
                    })}
                  </>
                ) : (
                  MINUTE_MARKS.map((m) => {
                    const pos = polarPoint(m * 6, OUTER_RADIUS)
                    const selected = activeMinute === m
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => handleSelectMinute(m)}
                        style={{ left: pos.x, top: pos.y }}
                        className={cn(
                          "absolute flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full font-mono text-xs font-medium tabular-nums transition-colors",
                          selected
                            ? "bg-primary text-primary-foreground shadow-sm"
                            : "text-foreground hover:bg-primary/15"
                        )}
                      >
                        {pad2(m)}
                      </button>
                    )
                  })
                )}
              </div>
            </div>

            {mode === "minute" && (
              <div className="flex items-center justify-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2.5 font-mono text-xs"
                  onClick={() => handleSelectMinute(activeMinute - 1)}
                >
                  -1 mnt
                </Button>
                <span className="font-mono text-xs text-muted-foreground">
                  Menit: <b className="text-foreground">{pad2(activeMinute)}</b>
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2.5 font-mono text-xs"
                  onClick={() => handleSelectMinute(activeMinute + 1)}
                >
                  +1 mnt
                </Button>
              </div>
            )}

            {/* Footer actions */}
            <div className="flex items-center justify-between border-t pt-2.5">
              <div className="flex items-center gap-1">
                {!required && (
                  <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={handleClear}>
                    Hapus
                  </Button>
                )}
                <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={handleNow}>
                  Sekarang
                </Button>
              </div>
              <Button type="button" size="sm" className="h-7 px-3 text-xs" onClick={() => setOpen(false)}>
                OK
              </Button>
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  )
}
