"use client"

import * as React from "react"
import { format } from "date-fns"
import { id } from "date-fns/locale"
import { CalendarIcon, ChevronLeft, ChevronRight } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import { formatMonthKeyId } from "@/features/apar-management/lib/date-input"

type AparMonthPickerProps = {
  value: string
  onChange: (monthKey: string) => void
  ariaLabel: string
  disabled?: boolean
}

export function AparMonthPicker({ value, onChange, ariaLabel, disabled }: AparMonthPickerProps) {
  const [open, setOpen] = React.useState(false)
  const parsed = /^(\d{4})-(\d{2})$/.exec(value.trim())
  const selectedYear = parsed ? Number(parsed[1]) : new Date().getFullYear()
  const [year, setYear] = React.useState(selectedYear)
  React.useEffect(() => {
    setYear(selectedYear)
  }, [selectedYear])
  const months = Array.from({ length: 12 }, (_, index) => new Date(year, index, 1))
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          aria-label={ariaLabel}
          className={cn("min-h-11 w-full justify-start text-left font-normal sm:w-44", !parsed && "text-muted-foreground")}
        >
          <CalendarIcon className="mr-2 h-4 w-4 shrink-0" />
          {parsed ? formatMonthKeyId(value) : <span>Pilih bulan</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-3" align="start">
        <div className="mb-2 flex items-center justify-between gap-2">
          <Button type="button" variant="ghost" size="icon" className="min-h-11 min-w-11" aria-label="Tahun sebelumnya" onClick={() => setYear((current) => current - 1)}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <p className="text-sm font-medium">{year}</p>
          <Button type="button" variant="ghost" size="icon" className="min-h-11 min-w-11" aria-label="Tahun berikutnya" onClick={() => setYear((current) => current + 1)}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {months.map((month) => {
            const monthKey = format(month, "yyyy-MM")
            const selected = monthKey === value.trim()
            return (
              <Button
                key={monthKey}
                type="button"
                variant={selected ? "default" : "ghost"}
                className="min-h-11"
                onClick={() => { onChange(monthKey); setOpen(false) }}
              >
                {format(month, "MMM", { locale: id })}
              </Button>
            )
          })}
        </div>
      </PopoverContent>
    </Popover>
  )
}
