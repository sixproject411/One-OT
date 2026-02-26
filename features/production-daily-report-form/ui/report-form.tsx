"use client"

import * as React from "react"
import { format, startOfMonth } from "date-fns"
import { CalendarIcon, ChevronsUpDown, GripVertical, Pencil, Plus, Trash2, Upload } from "lucide-react"
import * as XLSX from "xlsx-js-style"
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  type DragEndEvent,
  useSensor,
  useSensors,
} from "@dnd-kit/core"
import { restrictToParentElement, restrictToVerticalAxis } from "@dnd-kit/modifiers"
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { useFieldArray, useFormContext, useFormState, useWatch } from "react-hook-form"
import { toast } from "sonner"

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { useIsMobile } from "@/hooks/use-mobile"
import { type ProductCatalogItem, normalizeProductLabel } from "@/features/production-daily-report-form/data/config"
import { getProductionDailyReportReportsInRange } from "@/features/production-daily-report-form/data/reports"
import { cn } from "@/lib/utils"
import {
  computeDailyTotals,
  computeDailyWasteTotalsNumeric,
  formatPercent,
  computeLossOutputCtn,
  computeOvenStopMinutes,
  createIssueEntry,
  createOvenStopEntry,
  createDefaultReportValues,
  ISSUE_CATEGORIES,
  MP_CODE_REGEX,
  createLine,
  createNoteEntry,
  createProductEntry,
  LINE_MAX,
  LINE_MIN,
  padLineNumber,
  type ReportFormValues,
} from "../model/schema"

interface LineEditorProps {
  lineIndex: number
  lineId: string
  availableMpCodes: string[]
  availableProducts: ProductCatalogItem[]
  onRemove: () => void
}

interface ProductNameSuggestInputProps {
  value: string
  onChange: (nextValue: string) => void
  disabled?: boolean
  products: ProductCatalogItem[]
  placeholder?: string
}

const DIRTY_FIELD_CLASS = "ring-1 ring-amber-500/40 bg-amber-500/10"
const DIRTY_SECTION_CLASS = "border-amber-500/50 bg-amber-500/5"
const INPUT_FG_SHEET_NAME = "Input FG"
const INPUT_FG_START_ROW_INDEX = 3
const INPUT_FG_EMPTY_STREAK_STOP = 200

interface ImportedLineRow {
  lineNumber: number
  name: string
  plan: number
  actual: number
}

interface AccumulatedProductRow {
  name: string
  plan: number
  actual: number
}

interface AccumulatedLineRow {
  lineNumber: number
  products: AccumulatedProductRow[]
}

function hasAnyDirty(value: unknown): boolean {
  if (value === true) {
    return true
  }

  if (Array.isArray(value)) {
    return value.some((item) => hasAnyDirty(item))
  }

  if (value && typeof value === "object") {
    return Object.values(value).some((item) => hasAnyDirty(item))
  }

  return false
}

function toDateKey(date: Date): string {
  return format(date, "yyyy-MM-dd")
}

function parseExcelDateKey(value: unknown, date1904 = false): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return toDateKey(value)
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    const parsed = XLSX.SSF.parse_date_code(value, {
      date1904,
    })
    if (!parsed || !parsed.y || !parsed.m || !parsed.d) {
      return null
    }
    return `${String(parsed.y).padStart(4, "0")}-${String(parsed.m).padStart(2, "0")}-${String(parsed.d).padStart(2, "0")}`
  }

  if (typeof value !== "string") {
    return null
  }

  const text = value.trim()
  if (!text) {
    return null
  }

  const isoMatch = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (isoMatch) {
    const [, year, month, day] = isoMatch
    return `${year.padStart(4, "0")}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`
  }

  const dmyMatch = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/)
  if (dmyMatch) {
    const [, dayText, monthText, yearText] = dmyMatch
    const year = yearText.length === 2 ? `20${yearText}` : yearText
    return `${year.padStart(4, "0")}-${monthText.padStart(2, "0")}-${dayText.padStart(2, "0")}`
  }

  const parsed = new Date(text)
  if (Number.isNaN(parsed.getTime())) {
    return null
  }

  return toDateKey(parsed)
}

function parseLineNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    const normalized = Math.trunc(value)
    if (normalized >= LINE_MIN && normalized <= LINE_MAX) {
      return normalized
    }
    return null
  }

  if (typeof value !== "string") {
    return null
  }

  const text = value.trim().toUpperCase()
  if (!text) {
    return null
  }

  const lineMatch = text.match(/LINE\s*0*(\d{1,2})/i)
  if (lineMatch) {
    const normalized = Number.parseInt(lineMatch[1], 10)
    if (!Number.isNaN(normalized) && normalized >= LINE_MIN && normalized <= LINE_MAX) {
      return normalized
    }
  }

  const fallbackMatch = text.match(/(\d{1,2})/)
  if (!fallbackMatch) {
    return null
  }

  const normalized = Number.parseInt(fallbackMatch[1], 10)
  if (Number.isNaN(normalized) || normalized < LINE_MIN || normalized > LINE_MAX) {
    return null
  }

  return normalized
}

function parseNumericValue(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value
  }

  if (typeof value !== "string") {
    return null
  }

  const normalized = value.trim().replace(/,/g, "")
  if (!normalized) {
    return null
  }

  const parsed = Number.parseFloat(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

function parseInputFgSheetByDate(sheet: XLSX.WorkSheet, targetDateKey: string, date1904 = false) {
  const productsByLine = new Map<number, ImportedLineRow[]>()
  let emptyStreak = 0
  let scannedRows = 0
  let matchedDateRows = 0
  let skippedRows = 0
  let fallbackPlanCount = 0

  for (let rowIndex = INPUT_FG_START_ROW_INDEX; ; rowIndex += 1) {
    const tglCell = sheet[XLSX.utils.encode_cell({ r: rowIndex, c: 0 })]
    const tglValue = tglCell?.v

    if (tglValue === undefined || tglValue === null || String(tglValue).trim() === "") {
      emptyStreak += 1
      if (emptyStreak >= INPUT_FG_EMPTY_STREAK_STOP) {
        break
      }
      continue
    }

    scannedRows += 1
    emptyStreak = 0

    const rowDateKey = parseExcelDateKey(tglValue, date1904)
    if (!rowDateKey || rowDateKey !== targetDateKey) {
      continue
    }

    matchedDateRows += 1

    const lineValue = sheet[XLSX.utils.encode_cell({ r: rowIndex, c: 1 })]?.v
    const descriptionValue = sheet[XLSX.utils.encode_cell({ r: rowIndex, c: 4 })]?.v
    const rpValue = sheet[XLSX.utils.encode_cell({ r: rowIndex, c: 5 })]?.v
    const actualValue = sheet[XLSX.utils.encode_cell({ r: rowIndex, c: 6 })]?.v

    const lineNumber = parseLineNumber(lineValue)
    const name = typeof descriptionValue === "string" ? descriptionValue.trim() : String(descriptionValue ?? "").trim()
    const parsedPlan = parseNumericValue(rpValue)
    const plan = parsedPlan ?? 0
    const actual = parseNumericValue(actualValue)

    if (lineNumber === null || !name || actual === null) {
      skippedRows += 1
      continue
    }

    if (parsedPlan === null) {
      fallbackPlanCount += 1
    }

    const bucket = productsByLine.get(lineNumber) ?? []
    bucket.push({
      lineNumber,
      name,
      plan,
      actual,
    })
    productsByLine.set(lineNumber, bucket)
  }

  return {
    productsByLine,
    scannedRows,
    matchedDateRows,
    skippedRows,
    fallbackPlanCount,
  }
}

function aggregateReportsForAccumulation(reports: Array<ReportFormValues>): {
  lines: AccumulatedLineRow[]
  totalPlan: number
  totalActual: number
} {
  const byLine = new Map<number, Map<string, { plan: number; actual: number }>>()
  let totalPlan = 0
  let totalActual = 0

  reports.forEach((report) => {
    report.lines.forEach((line) => {
      if (line.isOff) {
        return
      }

      const byProduct = byLine.get(line.lineNumber) ?? new Map<string, { plan: number; actual: number }>()

      line.entries.forEach((entry) => {
        if (entry.kind !== "product") {
          return
        }

        const productName = entry.name.trim()
        if (!productName) {
          return
        }

        const plan = typeof entry.plan === "number" && Number.isFinite(entry.plan) ? Math.max(0, entry.plan) : 0
        const actual = typeof entry.actual === "number" && Number.isFinite(entry.actual) ? Math.max(0, entry.actual) : 0

        const current = byProduct.get(productName) ?? { plan: 0, actual: 0 }
        current.plan += plan
        current.actual += actual
        byProduct.set(productName, current)

        totalPlan += plan
        totalActual += actual
      })

      byLine.set(line.lineNumber, byProduct)
    })
  })

  const lines = Array.from(byLine.entries())
    .sort((first, second) => first[0] - second[0])
    .map(([lineNumber, productsMap]) => ({
      lineNumber,
      products: Array.from(productsMap.entries())
        .map(([name, totals]) => ({
          name,
          plan: totals.plan,
          actual: totals.actual,
        }))
        .sort((first, second) => first.name.localeCompare(second.name, undefined, { sensitivity: "base" })),
    }))

  return {
    lines,
    totalPlan,
    totalActual,
  }
}

function ProductNameSuggestInput({
  value,
  onChange,
  disabled,
  products,
  placeholder,
}: ProductNameSuggestInputProps) {
  const [open, setOpen] = React.useState(false)
  const closeTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)

  const filteredProducts = React.useMemo(() => {
    const normalizedSearch = normalizeProductLabel(value).toLocaleLowerCase()
    if (!normalizedSearch) {
      return products.slice(0, 20).map((product) => ({
        product,
        matchedAlias: null as string | null,
      }))
    }

    return products
      .map((product) => {
        const canonicalMatch = product.canonicalName.toLocaleLowerCase().includes(normalizedSearch)
        if (canonicalMatch) {
          return {
            product,
            matchedAlias: null,
          }
        }

        const matchedAlias = product.aliases.find((alias) => alias.toLocaleLowerCase().includes(normalizedSearch)) ?? null
        if (!matchedAlias) {
          return null
        }

        return {
          product,
          matchedAlias,
        }
      })
      .filter((item): item is { product: ProductCatalogItem; matchedAlias: string | null } => item !== null)
      .slice(0, 20)
  }, [products, value])

  React.useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current)
      }
    }
  }, [])

  return (
    <div className="space-y-2">
      <Input
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        onFocus={() => {
          if (!disabled) {
            setOpen(true)
          }
        }}
        onBlur={() => {
          if (closeTimerRef.current) {
            clearTimeout(closeTimerRef.current)
          }

          closeTimerRef.current = setTimeout(() => {
            setOpen(false)
          }, 120)
        }}
        onChange={(event) => {
          onChange(event.target.value)
          if (!disabled) {
            setOpen(true)
          }
        }}
      />

      {open && !disabled ? (
        <div className="rounded-md border bg-background">
          <Command shouldFilter={false}>
            <CommandInput value={value} placeholder="Search products..." onValueChange={onChange} />
            <CommandList>
              <CommandEmpty>No matching products found.</CommandEmpty>
              <CommandGroup heading="Product Suggestions">
                {filteredProducts.map(({ product, matchedAlias }) => (
                  <CommandItem
                    key={product.id}
                    value={product.canonicalName}
                    onMouseDown={(event) => {
                      event.preventDefault()
                    }}
                    onSelect={() => {
                      onChange(product.canonicalName)
                      setOpen(false)
                    }}
                    className="flex flex-col items-start gap-0.5 py-2"
                  >
                    <span className="text-sm">{product.canonicalName}</span>
                    {matchedAlias ? <span className="text-xs text-muted-foreground">Alias match: {matchedAlias}</span> : null}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </div>
      ) : null}
    </div>
  )
}

function getValueAtPath(value: unknown, path: Array<string | number>): unknown {
  return path.reduce<unknown>((current, segment) => {
    if (current === null || current === undefined) {
      return undefined
    }

    if (Array.isArray(current) && typeof segment === "number") {
      return current[segment]
    }

    if (typeof current === "object") {
      return (current as Record<string, unknown>)[String(segment)]
    }

    return undefined
  }, value)
}

function hasDirtyAtPath(dirtyFields: unknown, path: Array<string | number>): boolean {
  return hasAnyDirty(getValueAtPath(dirtyFields, path))
}

function normalizeForDiff(value: unknown): unknown {
  if (value instanceof Date) {
    return value.toISOString()
  }

  if (typeof value === "number" && Number.isNaN(value)) {
    return null
  }

  if (Array.isArray(value)) {
    return value.map((item) => normalizeForDiff(item))
  }

  if (value && typeof value === "object") {
    return Object.entries(value as Record<string, unknown>).reduce<Record<string, unknown>>((accumulator, [key, nextValue]) => {
      if (key === "fieldId") {
        return accumulator
      }

      accumulator[key] = normalizeForDiff(nextValue)
      return accumulator
    }, {})
  }

  return value
}

function collectDiffPaths(
  baseline: unknown,
  current: unknown,
  basePath: Array<string | number> = []
): Array<Array<string | number>> {
  if (Object.is(baseline, current)) {
    return []
  }

  if (Array.isArray(baseline) && Array.isArray(current)) {
    const maxLength = Math.max(baseline.length, current.length)
    const paths: Array<Array<string | number>> = []

    for (let index = 0; index < maxLength; index += 1) {
      paths.push(...collectDiffPaths(baseline[index], current[index], [...basePath, index]))
    }

    return paths
  }

  if (
    baseline &&
    typeof baseline === "object" &&
    current &&
    typeof current === "object" &&
    !Array.isArray(baseline) &&
    !Array.isArray(current)
  ) {
    const baselineObject = baseline as Record<string, unknown>
    const currentObject = current as Record<string, unknown>
    const keys = new Set([...Object.keys(baselineObject), ...Object.keys(currentObject)])

    const paths: Array<Array<string | number>> = []
    keys.forEach((key) => {
      paths.push(...collectDiffPaths(baselineObject[key], currentObject[key], [...basePath, key]))
    })

    return paths
  }

  return [basePath]
}

function formatDirtyFieldName(segment: string): string {
  switch (segment) {
    case "date":
      return "Date"
    case "siteTitle":
      return "Site Title"
    case "lineNumber":
      return "Line Number"
    case "isOff":
      return "OFF Status"
    case "mpCodes":
      return "MP Codes"
    case "entries":
      return "Entries"
    case "issues":
      return "Kendala"
    case "waste":
      return "Waste"
    case "bb":
      return "BS BB"
    case "allu":
      return "BS Allu"
    case "karton":
      return "BS Karton"
    case "name":
      return "Product Name"
    case "plan":
      return "Plan"
    case "actual":
      return "Actual"
    case "text":
      return "Description"
    case "category":
      return "Category"
    case "mpCode":
      return "MP Code"
    case "ovenStops":
      return "Oven Stops"
    case "mode":
      return "Stop Mode"
    case "showStopOvenText":
      return "Stop oven text"
    case "minutes":
      return "Stop Minutes"
    case "start":
      return "Start"
    case "end":
      return "End"
    case "targetPerHourCtn":
      return "Target/hr"
    case "reason":
      return "Stop Description"
    case "ovenTextStart":
      return "Issue Awal"
    case "ovenTextEnd":
      return "Issue Akhir"
    default:
      return segment
  }
}

function formatDirtyPath(
  path: Array<string | number>,
  lines: Array<{ id: string; lineNumber: number }>
): string {
  if (path.length === 0) {
    return "Form"
  }

  const parts: string[] = []
  let index = 0

  while (index < path.length) {
    const segment = path[index]

    if (segment === "meta") {
      parts.push("Meta")
      index += 1
      continue
    }

    if (segment === "lines" && typeof path[index + 1] === "number") {
      const lineIndex = path[index + 1] as number
      const lineNumber = lines[lineIndex]?.lineNumber
      const label = typeof lineNumber === "number" ? padLineNumber(lineNumber) : (lineIndex + 1).toString().padStart(2, "0")
      parts.push(`Line ${label}`)
      index += 2
      continue
    }

    if (segment === "entries" && typeof path[index + 1] === "number") {
      parts.push(`Entry ${(path[index + 1] as number) + 1}`)
      index += 2
      continue
    }

    if (segment === "issues" && typeof path[index + 1] === "number") {
      parts.push(`Kendala ${(path[index + 1] as number) + 1}`)
      index += 2
      continue
    }

    if (segment === "ovenStops" && typeof path[index + 1] === "number") {
      parts.push(`Stop ${(path[index + 1] as number) + 1}`)
      index += 2
      continue
    }

    if (typeof segment === "string") {
      parts.push(formatDirtyFieldName(segment))
    }

    index += 1
  }

  return parts.join(" > ")
}

interface SortableIssueItemProps {
  id: string
  disabled?: boolean
  children: (props: {
    attributes: ReturnType<typeof useSortable>["attributes"]
    listeners: ReturnType<typeof useSortable>["listeners"]
    isDragging: boolean
  }) => React.ReactNode
}

function SortableIssueItem({ id, disabled = false, children }: SortableIssueItemProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
    disabled,
  })

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn("rounded-md border p-3", isDragging ? "opacity-70 ring-1 ring-border" : "")}
    >
      {children({ attributes, listeners, isDragging })}
    </div>
  )
}

function LineEditor({ lineIndex, lineId, availableMpCodes, availableProducts, onRemove }: LineEditorProps) {
  const form = useFormContext<ReportFormValues>()
  const isMobile = useIsMobile()
  const [editingIssueId, setEditingIssueId] = React.useState<string | null>(null)
  const { dirtyFields } = useFormState({
    control: form.control,
  })

  const isOff =
    useWatch({
      control: form.control,
      name: `lines.${lineIndex}.isOff` as const,
    }) ?? false

  const lineNumber =
    useWatch({
      control: form.control,
      name: `lines.${lineIndex}.lineNumber` as const,
    }) ?? 0

  const watchedLineMpCodes = useWatch({
    control: form.control,
    name: `lines.${lineIndex}.mpCodes` as const,
  })

  const watchedLineIssues = useWatch({
    control: form.control,
    name: `lines.${lineIndex}.issues` as const,
  })

  const lineMpCodes = React.useMemo(() => watchedLineMpCodes ?? [], [watchedLineMpCodes])
  const lineIssues = React.useMemo(() => watchedLineIssues ?? [], [watchedLineIssues])

  const isLineOffDirty = hasDirtyAtPath(dirtyFields, ["lines", lineIndex, "isOff"])
  const isLineMpCodesDirty = hasDirtyAtPath(dirtyFields, ["lines", lineIndex, "mpCodes"])
  const isLineEntriesDirty = hasDirtyAtPath(dirtyFields, ["lines", lineIndex, "entries"])
  const isLineWasteDirty = hasDirtyAtPath(dirtyFields, ["lines", lineIndex, "waste"])
  const isLineIssuesDirty = hasDirtyAtPath(dirtyFields, ["lines", lineIndex, "issues"])

  const {
    fields: entryFields,
    append: appendEntry,
    remove: removeEntry,
  } = useFieldArray({
    control: form.control,
    name: `lines.${lineIndex}.entries` as const,
    keyName: "fieldId",
  })

  const lineMpCodeSet = React.useMemo(() => new Set(lineMpCodes), [lineMpCodes])

  const mpCodePickerOptions = React.useMemo(() => {
    const merged = [...lineMpCodes, ...availableMpCodes]
      .map((value) => value.trim().toUpperCase())
      .filter((value) => MP_CODE_REGEX.test(value))

    return Array.from(new Set(merged)).sort((first, second) => first.localeCompare(second))
  }, [availableMpCodes, lineMpCodes])

  const handleToggleLineMpCode = React.useCallback(
    (mpCode: string) => {
      const normalized = mpCode.trim().toUpperCase()
      if (!MP_CODE_REGEX.test(normalized)) {
        return
      }

      const currentCodes = form.getValues(`lines.${lineIndex}.mpCodes` as const)
      const isRemoving = currentCodes.includes(normalized)
      const nextCodes = isRemoving
        ? currentCodes.filter((code) => code !== normalized)
        : [...currentCodes, normalized]

      form.setValue(
        `lines.${lineIndex}.mpCodes` as const,
        nextCodes.sort((first, second) => first.localeCompare(second)),
        {
          shouldDirty: true,
          shouldTouch: true,
          shouldValidate: true,
        }
      )

      if (isRemoving) {
        const issuesPath = `lines.${lineIndex}.issues` as const
        const currentIssues = form.getValues(issuesPath) ?? []
        let clearedCount = 0

        const nextIssues = currentIssues.map((issue) => {
          if (issue.category !== "MP") {
            return issue
          }

          if (issue.mpCode?.trim().toUpperCase() !== normalized) {
            return issue
          }

          clearedCount += 1
          return {
            ...issue,
            mpCode: "",
          }
        })

        if (clearedCount > 0) {
          form.setValue(issuesPath, nextIssues, {
            shouldDirty: true,
            shouldTouch: true,
            shouldValidate: true,
          })

          toast.info(`${normalized} removed from ${clearedCount} MP issue${clearedCount > 1 ? "s" : ""}.`)
        }
      }
    },
    [form, lineIndex]
  )

  const handleAddOvenStop = React.useCallback(
    (issueIndex: number) => {
      const stopPath = `lines.${lineIndex}.issues.${issueIndex}.ovenStops` as const
      const currentStops = form.getValues(stopPath) ?? []
      form.setValue(stopPath, [...currentStops, createOvenStopEntry()], {
        shouldDirty: true,
        shouldTouch: true,
        shouldValidate: true,
      })
    },
    [form, lineIndex]
  )

  const handleRemoveOvenStop = React.useCallback(
    (issueIndex: number, stopIndex: number) => {
      const stopPath = `lines.${lineIndex}.issues.${issueIndex}.ovenStops` as const
      const currentStops = form.getValues(stopPath) ?? []
      form.setValue(
        stopPath,
        currentStops.filter((_, currentStopIndex) => currentStopIndex !== stopIndex),
        {
          shouldDirty: true,
          shouldTouch: true,
          shouldValidate: true,
        }
      )
    },
    [form, lineIndex]
  )

  const handleUpdateOvenStop = React.useCallback(
    (
      issueIndex: number,
      stopIndex: number,
      updater: (stop: ReportFormValues["lines"][number]["issues"][number]["ovenStops"][number]) => ReportFormValues["lines"][number]["issues"][number]["ovenStops"][number]
    ) => {
      const stopPath = `lines.${lineIndex}.issues.${issueIndex}.ovenStops` as const
      const currentStops = form.getValues(stopPath) ?? []
      const nextStops = currentStops.map((stop, currentStopIndex) =>
        currentStopIndex === stopIndex ? updater(stop) : stop
      )

      form.setValue(stopPath, nextStops, {
        shouldDirty: true,
        shouldTouch: true,
        shouldValidate: true,
      })
    },
    [form, lineIndex]
  )

  const {
    fields: issueFields,
    append: appendIssue,
    remove: removeIssue,
    move: moveIssue,
  } = useFieldArray({
    control: form.control,
    name: `lines.${lineIndex}.issues` as const,
    keyName: "fieldId",
  })

  const issueSensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  )

  const handleIssueDragEnd = React.useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event
      if (!over || active.id === over.id) {
        return
      }

      const oldIndex = issueFields.findIndex((issueField) => issueField.id === active.id)
      const newIndex = issueFields.findIndex((issueField) => issueField.id === over.id)

      if (oldIndex < 0 || newIndex < 0) {
        return
      }

      moveIssue(oldIndex, newIndex)
    },
    [issueFields, moveIssue]
  )

  React.useEffect(() => {
    if (!editingIssueId) {
      return
    }

    const stillExists = issueFields.some((issueField) => issueField.id === editingIssueId)
    if (!stillExists) {
      setEditingIssueId(null)
    }
  }, [editingIssueId, issueFields])

  return (
    <AccordionItem value={lineId} className="rounded-lg border border-border px-4">
      <AccordionTrigger className="py-3 hover:no-underline">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-left">
          <span className="font-semibold">LINE {padLineNumber(lineNumber)}</span>
          {isOff ? <span className="text-xs font-medium text-amber-600">OFF</span> : null}
        </div>
      </AccordionTrigger>
      <AccordionContent className="space-y-5 pb-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <FormField
            control={form.control}
            name={`lines.${lineIndex}.isOff` as const}
            render={({ field, fieldState }) => (
              <FormItem className={cn("flex flex-row items-center gap-3 space-y-0 rounded-md px-2 py-1", fieldState.isDirty || isLineOffDirty ? DIRTY_SECTION_CLASS : "")}>
                <FormControl>
                  <Switch checked={field.value} onCheckedChange={field.onChange} />
                </FormControl>
                <FormLabel className="font-medium">Mark this line as OFF</FormLabel>
              </FormItem>
            )}
          />

          <Button type="button" variant="outline" size="sm" className="w-full sm:w-auto" onClick={onRemove}>
            <Trash2 className="mr-2 h-4 w-4" />
            Remove Line
          </Button>
        </div>

        {isOff ? (
          <div className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
            Line ini OFF. Ubah ke ON untuk menampilkan dan mengedit entries, waste, dan kendala.
          </div>
        ) : (
          <div className="space-y-5">
          <div className={cn("space-y-3 rounded-md border p-3", isLineMpCodesDirty ? DIRTY_SECTION_CLASS : "")}>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <Label className="text-base">MP Codes</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button type="button" variant="outline" size="sm" className="w-full sm:w-auto">
                    <Plus className="mr-2 h-4 w-4" />
                    Add MP Code
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[min(92vw,380px)] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto p-3">
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {mpCodePickerOptions.map((mpCode) => (
                      <Button
                        key={mpCode}
                        type="button"
                        size="sm"
                        variant={lineMpCodeSet.has(mpCode) ? "secondary" : "outline"}
                        className="font-mono tabular-nums"
                        onClick={() => handleToggleLineMpCode(mpCode)}
                      >
                        {mpCode}
                      </Button>
                    ))}
                  </div>
                  {mpCodePickerOptions.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No MP codes available. Add codes in MP Management tab.</p>
                  ) : null}
                </PopoverContent>
              </Popover>
            </div>

            <div className="flex flex-wrap gap-2">
              {lineMpCodes.length > 0 ? (
                lineMpCodes.map((mpCode) => (
                  <Badge key={mpCode} variant="secondary" className="flex items-center gap-1">
                    <span className="font-mono tabular-nums">{mpCode}</span>
                    <button
                      type="button"
                      className="text-muted-foreground hover:text-foreground"
                      onClick={() => handleToggleLineMpCode(mpCode)}
                    >
                      ×
                    </button>
                  </Badge>
                ))
              ) : (
                <span className="text-sm text-muted-foreground">No MP code selected for this line.</span>
              )}
            </div>
          </div>

          <div className={cn("space-y-3 rounded-md border p-3", isLineEntriesDirty ? DIRTY_SECTION_CLASS : "")}>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <Label className="text-base">Entries</Label>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isOff}
                  onClick={() => appendEntry(createProductEntry())}
                >
                  <Plus className="mr-2 h-4 w-4" />
                  Product
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isOff}
                  onClick={() => appendEntry(createNoteEntry())}
                >
                  <Plus className="mr-2 h-4 w-4" />
                  Note
                </Button>
              </div>
            </div>

            {entryFields.map((entryField, entryIndex) => {
              const entryName = `lines.${lineIndex}.entries.${entryIndex}` as const

              if (entryField.kind === "product") {
                return (
                  <div key={entryField.fieldId} className="rounded-md border p-3">
                    <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_130px_130px_auto] md:items-start">
                      <FormField
                        control={form.control}
                        name={`${entryName}.name` as const}
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Product Name</FormLabel>
                            <FormControl>
                              <ProductNameSuggestInput
                                value={field.value ?? ""}
                                onChange={field.onChange}
                                disabled={isOff}
                                products={availableProducts}
                                placeholder="e.g. WF VA Jar 240 g PND"
                              />
                            </FormControl>
                            <div className="min-h-4">
                              <FormMessage />
                            </div>
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name={`${entryName}.plan` as const}
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Plan</FormLabel>
                            <FormControl>
                              <Input
                                type="number"
                                disabled={isOff}
                                className="[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                value={typeof field.value === "number" && !Number.isNaN(field.value) ? field.value : ""}
                                onChange={(event) => {
                                  if (event.target.value === "") {
                                    field.onChange(Number.NaN)
                                    return
                                  }

                                  field.onChange(event.target.valueAsNumber)
                                }}
                              />
                            </FormControl>
                            <div className="min-h-4">
                              <FormMessage />
                            </div>
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name={`${entryName}.actual` as const}
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Actual</FormLabel>
                            <FormControl>
                              <Input
                                type="number"
                                disabled={isOff}
                                className="[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                value={typeof field.value === "number" && !Number.isNaN(field.value) ? field.value : ""}
                                onChange={(event) => {
                                  if (event.target.value === "") {
                                    field.onChange(Number.NaN)
                                    return
                                  }

                                  field.onChange(event.target.valueAsNumber)
                                }}
                              />
                            </FormControl>
                            <div className="min-h-4">
                              <FormMessage />
                            </div>
                          </FormItem>
                        )}
                      />

                      <div className="pt-0 md:pt-7">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={isOff}
                          className="text-destructive hover:bg-destructive/10"
                          onClick={() => removeEntry(entryIndex)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                )
              }

              return (
                <div key={entryField.fieldId} className="rounded-md border p-3">
                  <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
                    <FormField
                      control={form.control}
                      name={`${entryName}.text` as const}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Note</FormLabel>
                          <FormControl>
                            <Input {...field} disabled={isOff} placeholder="Additional note for this line" />
                          </FormControl>
                          <div className="min-h-4">
                            <FormMessage />
                          </div>
                        </FormItem>
                      )}
                    />
                    <div className="pt-0 md:pt-7">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={isOff}
                        className="text-destructive hover:bg-destructive/10"
                        onClick={() => removeEntry(entryIndex)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              )
            })}

            {entryFields.length === 0 ? (
              <div className="rounded-md border border-dashed py-3 text-center text-sm text-muted-foreground">
                No entries yet.
              </div>
            ) : null}
          </div>

          <div className={cn("rounded-md border p-3", isLineWasteDirty ? DIRTY_SECTION_CLASS : "")}>
          <div className="grid gap-3 md:grid-cols-3">
            <FormField
              control={form.control}
              name={`lines.${lineIndex}.waste.bb` as const}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>BS BB (%)</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      disabled={isOff}
                      min={0}
                      max={100}
                      className="[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      value={typeof field.value === "number" && !Number.isNaN(field.value) ? field.value : ""}
                      onChange={(event) => {
                        if (event.target.value === "") {
                          field.onChange(Number.NaN)
                          return
                        }

                        field.onChange(event.target.valueAsNumber)
                      }}
                      placeholder="0"
                    />
                  </FormControl>
                  <div className="min-h-4">
                    <FormMessage />
                  </div>
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name={`lines.${lineIndex}.waste.allu` as const}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>BS Allu (%)</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      disabled={isOff}
                      min={0}
                      max={100}
                      className="[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      value={typeof field.value === "number" && !Number.isNaN(field.value) ? field.value : ""}
                      onChange={(event) => {
                        if (event.target.value === "") {
                          field.onChange(Number.NaN)
                          return
                        }

                        field.onChange(event.target.valueAsNumber)
                      }}
                      placeholder="0"
                    />
                  </FormControl>
                  <div className="min-h-4">
                    <FormMessage />
                  </div>
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name={`lines.${lineIndex}.waste.karton` as const}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>BS Karton (%)</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      disabled={isOff}
                      min={0}
                      max={100}
                      className="[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      value={typeof field.value === "number" && !Number.isNaN(field.value) ? field.value : ""}
                      onChange={(event) => {
                        if (event.target.value === "") {
                          field.onChange(Number.NaN)
                          return
                        }

                        field.onChange(event.target.valueAsNumber)
                      }}
                      placeholder="0"
                    />
                  </FormControl>
                  <div className="min-h-4">
                    <FormMessage />
                  </div>
                </FormItem>
              )}
            />
          </div>
          </div>

          <div className={cn("space-y-3 rounded-md border p-3", isLineIssuesDirty ? DIRTY_SECTION_CLASS : "")}>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <Label className="text-base">Kendala</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isOff}
                className="w-full sm:w-auto"
                onClick={() => {
                  const issueEntry = createIssueEntry()
                  appendIssue(issueEntry)
                  setEditingIssueId(issueEntry.id)
                }}
              >
                <Plus className="mr-2 h-4 w-4" />
                Add Issue
              </Button>
            </div>

            {issueFields.length > 0 ? (
              <DndContext
                sensors={issueSensors}
                collisionDetection={closestCenter}
                modifiers={[restrictToVerticalAxis, restrictToParentElement]}
                onDragEnd={handleIssueDragEnd}
              >
                <SortableContext items={issueFields.map((issueField) => issueField.id)} strategy={verticalListSortingStrategy}>
                  <div className="space-y-2">
            {issueFields.map((issueField, issueIndex) => {
              const issue = lineIssues[issueIndex]
              const ovenStartText = issue?.ovenTextStart?.trim() ?? ""
              const ovenEndText = issue?.ovenTextEnd?.trim() || issue?.text?.trim() || ""
              const stopSummary = issue?.category === "Oven"
                ? issue.ovenStops
                    .map((stop) => {
                      const minutes = computeOvenStopMinutes(stop)
                      const loss = computeLossOutputCtn(minutes, stop.targetPerHourCtn ?? Number.NaN).toFixed(2)
                      const durationText = stop.showStopOvenText !== false ? `stop oven ${minutes} menit` : `${minutes} menit`
                      return `${durationText} loss output ${loss} ctn`
                    })
                    .join(", ")
                : ""

              const summaryText =
                issue?.category === "Other"
                  ? issue.text || "(Other)"
                  : issue?.category === "MP"
                    ? `${issue.mpCode ? `[${issue.mpCode}] ` : "[MP] "}${issue.text || "(Issue)"}`
                    : issue?.category === "Oven"
                      ? [ovenStartText, stopSummary, ovenEndText].filter(Boolean).join(", ") || "[Oven]"
                      : `[${issue?.category ?? "Issue"}] ${issue?.text || "(Issue)"}`

              const editorBody = (
                <div className="space-y-3">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <FormField
                      control={form.control}
                      name={`lines.${lineIndex}.issues.${issueIndex}.category` as const}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Category</FormLabel>
                          <Select
                            value={field.value}
                            onValueChange={(nextCategory) => {
                              const issuePath = `lines.${lineIndex}.issues.${issueIndex}` as const
                              const currentIssue = form.getValues(issuePath)

                              field.onChange(nextCategory)
                              if (nextCategory !== "MP") {
                                form.setValue(`lines.${lineIndex}.issues.${issueIndex}.mpCode` as const, "", {
                                  shouldDirty: true,
                                  shouldTouch: true,
                                  shouldValidate: true,
                                })
                              }

                              if (
                                nextCategory === "Oven" &&
                                !currentIssue.ovenTextEnd?.trim() &&
                                currentIssue.text?.trim()
                              ) {
                                form.setValue(`lines.${lineIndex}.issues.${issueIndex}.ovenTextEnd` as const, currentIssue.text, {
                                  shouldDirty: true,
                                  shouldTouch: true,
                                  shouldValidate: true,
                                })
                              }

                              if (nextCategory !== "Oven") {
                                form.setValue(`lines.${lineIndex}.issues.${issueIndex}.ovenStops` as const, [], {
                                  shouldDirty: true,
                                  shouldTouch: true,
                                  shouldValidate: true,
                                })

                                form.setValue(`lines.${lineIndex}.issues.${issueIndex}.ovenTextStart` as const, "", {
                                  shouldDirty: true,
                                  shouldTouch: true,
                                  shouldValidate: true,
                                })

                                form.setValue(`lines.${lineIndex}.issues.${issueIndex}.ovenTextEnd` as const, "", {
                                  shouldDirty: true,
                                  shouldTouch: true,
                                  shouldValidate: true,
                                })
                              }
                            }}
                          >
                            <FormControl>
                              <SelectTrigger className="w-full">
                                <SelectValue placeholder="Select category" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {ISSUE_CATEGORIES.map((category) => (
                                <SelectItem key={category} value={category}>
                                  {category}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <div className="min-h-4">
                            <FormMessage />
                          </div>
                        </FormItem>
                      )}
                    />

                    {lineIssues[issueIndex]?.category === "MP" ? (
                      <FormField
                        control={form.control}
                        name={`lines.${lineIndex}.issues.${issueIndex}.mpCode` as const}
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>MP Code</FormLabel>
                            <Select
                              value={field.value || ""}
                              onValueChange={field.onChange}
                              disabled={lineMpCodes.length === 0 && !field.value}
                            >
                              <FormControl>
                                <SelectTrigger className="w-full font-mono">
                                  <SelectValue placeholder="Select MP code" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                {Array.from(
                                  new Set([
                                    ...lineMpCodes,
                                    ...(field.value ? [field.value.trim().toUpperCase()] : []),
                                  ])
                                )
                                  .filter((mpCode) => MP_CODE_REGEX.test(mpCode))
                                  .sort((first, second) => first.localeCompare(second))
                                  .map((mpCode) => (
                                  <SelectItem key={mpCode} value={mpCode} className="font-mono">
                                    {mpCode}
                                  </SelectItem>
                                  ))}
                              </SelectContent>
                            </Select>
                            {lineMpCodes.length === 0 ? (
                              <p className="text-xs text-muted-foreground">
                                Select MP codes in the MP Codes section first.
                              </p>
                            ) : null}
                            <div className="min-h-4">
                              <FormMessage />
                            </div>
                          </FormItem>
                        )}
                      />
                    ) : null}
                  </div>

                  {lineIssues[issueIndex]?.category === "Oven" ? (
                    <div className="space-y-2 rounded-md border border-dashed p-3">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <Label className="text-sm font-medium">Oven Stops</Label>
                        <Button type="button" variant="outline" size="sm" onClick={() => handleAddOvenStop(issueIndex)}>
                          <Plus className="mr-2 h-4 w-4" />
                          Add Stop
                        </Button>
                      </div>

                      {(lineIssues[issueIndex]?.ovenStops ?? []).length > 0 ? (
                        <div className="space-y-2">
                          {(lineIssues[issueIndex]?.ovenStops ?? []).map((stop, stopIndex) => (
                            <div key={stop.id} className="rounded-md border p-3">
                              <div className="space-y-3">
                                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                                  <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
                                    <div className="space-y-1">
                                      <Label className="text-xs">Mode</Label>
                                      <Select
                                        value={stop.mode}
                                        onValueChange={(nextMode) => {
                                          handleUpdateOvenStop(issueIndex, stopIndex, (currentStop) =>
                                            nextMode === "minutes"
                                                ? {
                                                    id: currentStop.id,
                                                    mode: "minutes",
                                                    showStopOvenText: currentStop.showStopOvenText,
                                                    minutes: Number.NaN,
                                                    targetPerHourCtn: currentStop.targetPerHourCtn,
                                                    reason: currentStop.reason,
                                                  }
                                                : {
                                                    id: currentStop.id,
                                                    mode: "range",
                                                    showStopOvenText: currentStop.showStopOvenText,
                                                    start: "",
                                                    end: "",
                                                    targetPerHourCtn: currentStop.targetPerHourCtn,
                                                    reason: currentStop.reason,
                                                }
                                          )
                                        }}
                                      >
                                        <SelectTrigger className="w-full">
                                          <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                          <SelectItem value="minutes">Minutes</SelectItem>
                                          <SelectItem value="range">From-To</SelectItem>
                                        </SelectContent>
                                      </Select>
                                    </div>

                                    <div className="space-y-1">
                                      <Label className="text-xs">Stop oven text</Label>
                                      <div className="flex h-10 items-center justify-between rounded-md border px-3">
                                        <span className="text-xs text-muted-foreground">Enabled</span>
                                        <Switch
                                          size="sm"
                                          checked={stop.showStopOvenText !== false}
                                          onCheckedChange={(checked) => {
                                            handleUpdateOvenStop(issueIndex, stopIndex, (currentStop) => ({
                                              ...currentStop,
                                              showStopOvenText: checked,
                                            }))
                                          }}
                                        />
                                      </div>
                                    </div>
                                  </div>

                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-lg"
                                    className="text-destructive hover:bg-destructive/10"
                                    onClick={() => handleRemoveOvenStop(issueIndex, stopIndex)}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </div>

                                {stop.mode === "minutes" ? (
                                  <div className="grid gap-3 sm:grid-cols-2">
                                    <div className="space-y-1">
                                      <Label className="text-xs">Stop Minutes</Label>
                                      <Input
                                        type="number"
                                        className="[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                        value={typeof stop.minutes === "number" && !Number.isNaN(stop.minutes) ? stop.minutes : ""}
                                        onChange={(event) => {
                                          handleUpdateOvenStop(issueIndex, stopIndex, (currentStop) => ({
                                            id: currentStop.id,
                                            mode: "minutes",
                                            showStopOvenText: currentStop.showStopOvenText,
                                            minutes: event.target.value === "" ? Number.NaN : event.target.valueAsNumber,
                                            targetPerHourCtn: currentStop.targetPerHourCtn,
                                            reason: currentStop.reason,
                                          }))
                                        }}
                                      />
                                    </div>

                                    <div className="space-y-1">
                                      <Label className="text-xs">Target/hr (ctn)</Label>
                                      <Input
                                        type="number"
                                        className="[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                        value={typeof stop.targetPerHourCtn === "number" && !Number.isNaN(stop.targetPerHourCtn) ? stop.targetPerHourCtn : ""}
                                        onChange={(event) => {
                                          handleUpdateOvenStop(issueIndex, stopIndex, (currentStop) => ({
                                            id: currentStop.id,
                                            mode: "minutes",
                                            showStopOvenText: currentStop.showStopOvenText,
                                            minutes: currentStop.mode === "minutes" ? currentStop.minutes : Number.NaN,
                                            targetPerHourCtn: event.target.value === "" ? Number.NaN : event.target.valueAsNumber,
                                            reason: currentStop.reason,
                                          }))
                                        }}
                                      />
                                    </div>

                                    <p className="sm:col-span-2 text-xs text-muted-foreground">
                                      loss output {computeLossOutputCtn(computeOvenStopMinutes(stop), stop.targetPerHourCtn ?? Number.NaN).toFixed(2)} ctn
                                    </p>
                                  </div>
                                ) : (
                                  <div className="grid gap-3 sm:grid-cols-2">
                                    <div className="space-y-1">
                                      <Label className="text-xs">Start</Label>
                                      <Input
                                        type="time"
                                        value={stop.start ?? ""}
                                        onChange={(event) => {
                                          handleUpdateOvenStop(issueIndex, stopIndex, (currentStop) => ({
                                            id: currentStop.id,
                                            mode: "range",
                                            showStopOvenText: currentStop.showStopOvenText,
                                            start: event.target.value,
                                            end: currentStop.mode === "range" ? currentStop.end : "",
                                            targetPerHourCtn: currentStop.targetPerHourCtn,
                                            reason: currentStop.reason,
                                          }))
                                        }}
                                      />
                                    </div>

                                    <div className="space-y-1">
                                      <Label className="text-xs">End</Label>
                                      <Input
                                        type="time"
                                        value={stop.end ?? ""}
                                        onChange={(event) => {
                                          handleUpdateOvenStop(issueIndex, stopIndex, (currentStop) => ({
                                            id: currentStop.id,
                                            mode: "range",
                                            showStopOvenText: currentStop.showStopOvenText,
                                            start: currentStop.mode === "range" ? currentStop.start : "",
                                            end: event.target.value,
                                            targetPerHourCtn: currentStop.targetPerHourCtn,
                                            reason: currentStop.reason,
                                          }))
                                        }}
                                      />
                                    </div>

                                    <p className="sm:col-span-2 text-xs text-muted-foreground">= {computeOvenStopMinutes(stop)} menit</p>

                                    <div className="sm:col-span-2 space-y-1">
                                      <Label className="text-xs">Target/hr (ctn)</Label>
                                      <Input
                                        type="number"
                                        className="[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                        value={typeof stop.targetPerHourCtn === "number" && !Number.isNaN(stop.targetPerHourCtn) ? stop.targetPerHourCtn : ""}
                                        onChange={(event) => {
                                          handleUpdateOvenStop(issueIndex, stopIndex, (currentStop) => ({
                                            id: currentStop.id,
                                            mode: "range",
                                            showStopOvenText: currentStop.showStopOvenText,
                                            start: currentStop.mode === "range" ? currentStop.start : "",
                                            end: currentStop.mode === "range" ? currentStop.end : "",
                                            targetPerHourCtn: event.target.value === "" ? Number.NaN : event.target.valueAsNumber,
                                            reason: currentStop.reason,
                                          }))
                                        }}
                                      />
                                    </div>

                                    <p className="sm:col-span-2 text-xs text-muted-foreground">
                                      loss output {computeLossOutputCtn(computeOvenStopMinutes(stop), stop.targetPerHourCtn ?? Number.NaN).toFixed(2)} ctn
                                    </p>
                                  </div>
                                )}

                                <div className="space-y-1">
                                  <Label className="text-xs">Stop Description</Label>
                                  <Input
                                    value={stop.reason ?? ""}
                                    placeholder="contoh: karena burner trip loss output 88 ctn"
                                    onChange={(event) => {
                                      handleUpdateOvenStop(issueIndex, stopIndex, (currentStop) => ({
                                        ...currentStop,
                                        reason: event.target.value,
                                      }))
                                    }}
                                  />
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground">No oven stop events.</p>
                      )}
                    </div>
                  ) : null}

                  {lineIssues[issueIndex]?.category === "Oven" ? (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <FormField
                        control={form.control}
                        name={`lines.${lineIndex}.issues.${issueIndex}.ovenTextStart` as const}
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Issue Awal (optional)</FormLabel>
                            <FormControl>
                              <Textarea
                                {...field}
                                placeholder="Issue di awal sebelum stop..."
                                className="min-h-[96px]"
                              />
                            </FormControl>
                            <div className="min-h-4">
                              <FormMessage />
                            </div>
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name={`lines.${lineIndex}.issues.${issueIndex}.ovenTextEnd` as const}
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Issue Akhir (optional)</FormLabel>
                            <FormControl>
                              <Textarea
                                {...field}
                                placeholder="Issue di akhir setelah stop..."
                                className="min-h-[96px]"
                              />
                            </FormControl>
                            <div className="min-h-4">
                              <FormMessage />
                            </div>
                          </FormItem>
                        )}
                      />
                    </div>
                  ) : (
                    <FormField
                      control={form.control}
                      name={`lines.${lineIndex}.issues.${issueIndex}.text` as const}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Issue Description</FormLabel>
                          <FormControl>
                            <Textarea
                              {...field}
                              placeholder="Describe the issue..."
                              className="min-h-[120px]"
                            />
                          </FormControl>
                          <div className="min-h-4">
                            <FormMessage />
                          </div>
                        </FormItem>
                      )}
                    />
                  )}
                </div>
              )

              return (
                <SortableIssueItem
                  key={issueField.fieldId}
                  id={issueField.id}
                  disabled={Boolean(isOff || editingIssueId)}
                >
                  {({ attributes, listeners }) => (
                <>
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                    <div className="min-w-0 text-sm">
                      <p className="flex items-start break-words pr-1 leading-5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="-ml-1 mr-1 h-8 w-8 shrink-0 cursor-grab touch-none text-muted-foreground hover:text-foreground active:cursor-grabbing"
                          aria-label={`Reorder issue ${issueIndex + 1}`}
                          disabled={Boolean(isOff || editingIssueId)}
                          {...attributes}
                          {...listeners}
                        >
                          <GripVertical className="h-4 w-4" />
                        </Button>
                        <span className="mr-2 mt-1 shrink-0 text-muted-foreground">{issueIndex + 1}.</span>
                        <span>{summaryText || "(Empty issue)"}</span>
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => setEditingIssueId(issueField.id)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:bg-destructive/10"
                        onClick={() => {
                          if (editingIssueId === issueField.id) {
                            setEditingIssueId(null)
                          }
                          removeIssue(issueIndex)
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  {isMobile ? (
                    <Sheet
                      open={editingIssueId === issueField.id}
                      onOpenChange={(open) => setEditingIssueId(open ? issueField.id : null)}
                    >
                      <SheetContent side="bottom" className="h-[90svh] max-h-[90svh] overflow-hidden p-0">
                        <SheetHeader className="border-b">
                          <SheetTitle>Edit Kendala Line {padLineNumber(lineNumber)}</SheetTitle>
                          <SheetDescription>Update issue category, stops, and description.</SheetDescription>
                        </SheetHeader>
                        <div className="max-h-[70svh] overflow-y-auto p-4">{editorBody}</div>
                        <SheetFooter className="border-t">
                          <Button type="button" onClick={() => setEditingIssueId(null)}>
                            Done
                          </Button>
                        </SheetFooter>
                      </SheetContent>
                    </Sheet>
                  ) : (
                    <Dialog
                      open={editingIssueId === issueField.id}
                      onOpenChange={(open) => setEditingIssueId(open ? issueField.id : null)}
                    >
                      <DialogContent className="max-h-[90svh] overflow-hidden p-0 sm:max-w-2xl">
                        <DialogHeader className="border-b p-4">
                          <DialogTitle>Edit Kendala Line {padLineNumber(lineNumber)}</DialogTitle>
                          <DialogDescription>Update issue category, stops, and description.</DialogDescription>
                        </DialogHeader>
                        <div className="max-h-[70svh] overflow-y-auto p-4">{editorBody}</div>
                        <DialogFooter className="border-t p-4">
                          <Button type="button" onClick={() => setEditingIssueId(null)}>
                            Done
                          </Button>
                        </DialogFooter>
                      </DialogContent>
                    </Dialog>
                  )}
                </>
                  )}
                </SortableIssueItem>
              )
            })}
                  </div>
                </SortableContext>
              </DndContext>
            ) : null}

            {issueFields.length === 0 ? (
              <div className="rounded-md border border-dashed py-3 text-center text-sm text-muted-foreground">
                No issues yet.
              </div>
            ) : null}
          </div>
          </div>
        )}
      </AccordionContent>
    </AccordionItem>
  )
}

interface ProductionReportFormProps {
  projectId: string
  availableMpCodes: string[]
  availableProducts: ProductCatalogItem[]
}

export function ProductionReportForm({ projectId, availableMpCodes, availableProducts }: ProductionReportFormProps) {
  const form = useFormContext<ReportFormValues>()
  const { isDirty } = useFormState({ control: form.control })
  const isMobile = useIsMobile()
  const [datePickerOpen, setDatePickerOpen] = React.useState(false)
  const [accumulationStartPickerOpen, setAccumulationStartPickerOpen] = React.useState(false)
  const [accumulationEndPickerOpen, setAccumulationEndPickerOpen] = React.useState(false)
  const [linePickerOpen, setLinePickerOpen] = React.useState(false)
  const [changesOpen, setChangesOpen] = React.useState(false)
  const [openLineItems, setOpenLineItems] = React.useState<string[]>([])
  const [isFocusMode, setIsFocusMode] = React.useState(true)
  const [activeLineId, setActiveLineId] = React.useState<string | null>(null)
  const [lineSwitcherOpen, setLineSwitcherOpen] = React.useState(false)
  const [lineSearch, setLineSearch] = React.useState("")
  const [lineRenderVersion, setLineRenderVersion] = React.useState(0)
  const [importDragActive, setImportDragActive] = React.useState(false)
  const [isImporting, setIsImporting] = React.useState(false)
  const [isGeneratingAccumulation, setIsGeneratingAccumulation] = React.useState(false)
  const [lastImportedFileName, setLastImportedFileName] = React.useState<string | null>(null)
  const importInputRef = React.useRef<HTMLInputElement | null>(null)
  const selectedReportDate = useWatch({
    control: form.control,
    name: "meta.date",
  })
  const linesForSummary = useWatch({
    control: form.control,
    name: "lines",
  })
  const summaryOverrides = useWatch({
    control: form.control,
    name: "summaryOverrides",
  })
  const accumulation = useWatch({
    control: form.control,
    name: "accumulation",
  })

  const autoDailyTotals = React.useMemo(() => computeDailyTotals(linesForSummary ?? []), [linesForSummary])
  const autoWasteTotals = React.useMemo(() => computeDailyWasteTotalsNumeric(linesForSummary ?? []), [linesForSummary])

  const {
    fields: lineFields,
    append: appendLine,
    remove: removeLine,
    replace: replaceLines,
  } = useFieldArray({
    control: form.control,
    name: "lines",
    keyName: "fieldId",
  })

  React.useEffect(() => {
    if (lineFields.length === 0) {
      setActiveLineId(null)
      return
    }

    setActiveLineId((current) => {
      if (current && lineFields.some((line) => line.id === current)) {
        return current
      }

      return lineFields[0].id
    })
  }, [lineFields])

  React.useEffect(() => {
    if (!lineFields.length) {
      setOpenLineItems([])
      return
    }

    setOpenLineItems((current) => {
      const availableIds = new Set(lineFields.map((line) => line.id))
      const filtered = current.filter((id) => availableIds.has(id))
      return filtered.length > 0 ? filtered : [lineFields[0].id]
    })
  }, [lineFields])

  const sortedLines = React.useMemo(
    () =>
      lineFields
        .map((lineField, index) => ({
          lineField,
          index,
        }))
        .sort((first, second) => first.lineField.lineNumber - second.lineField.lineNumber),
    [lineFields]
  )

  const lineNumbers = React.useMemo(
    () => Array.from({ length: LINE_MAX - LINE_MIN + 1 }, (_, index) => LINE_MIN + index),
    []
  )

  const lineIdByNumber = React.useMemo(
    () => new Map(lineFields.map((line) => [line.lineNumber, line.id])),
    [lineFields]
  )

  const activeLineIndex = React.useMemo(
    () => sortedLines.findIndex(({ lineField }) => lineField.id === activeLineId),
    [activeLineId, sortedLines]
  )

  const activeLine = activeLineIndex >= 0 ? sortedLines[activeLineIndex] : null

  const filteredSortedLines = React.useMemo(() => {
    const normalizedSearch = lineSearch.trim().toLowerCase()
    if (!normalizedSearch) {
      return sortedLines
    }

    return sortedLines.filter(({ lineField }) => {
      const lineLabel = padLineNumber(lineField.lineNumber)
      return lineLabel.includes(normalizedSearch)
    })
  }, [lineSearch, sortedLines])

  const handleSelectLine = React.useCallback(
    (lineNumber: number) => {
      const currentLines = form.getValues("lines")
      const existingLineIndex = currentLines.findIndex((line) => line.lineNumber === lineNumber)

      if (existingLineIndex !== -1) {
        if (lineFields.length <= 1) {
          toast.error("At least one line is required")
          return
        }

        removeLine(existingLineIndex)
        return
      }

      const newLine = createLine(lineNumber)
      appendLine(newLine)
      setOpenLineItems((current) => Array.from(new Set([...current, newLine.id])))
      setActiveLineId(newLine.id)
    },
    [appendLine, form, lineFields.length, removeLine]
  )

  const handleRemoveLine = React.useCallback(
    (lineIndex: number) => {
      if (lineFields.length <= 1) {
        toast.error("At least one line is required")
        return
      }

      const removingLineId = lineFields[lineIndex]?.id
      removeLine(lineIndex)

      if (removingLineId && removingLineId === activeLineId) {
        const fallbackLine = lineFields.find((_, index) => index !== lineIndex)
        setActiveLineId(fallbackLine?.id ?? null)
      }
    },
    [activeLineId, lineFields, removeLine]
  )

  const handleSelectActiveLine = React.useCallback((lineId: string) => {
    setActiveLineId(lineId)
    setOpenLineItems([lineId])
  }, [])

  const handleSelectPreviousLine = React.useCallback(() => {
    if (activeLineIndex <= 0) {
      return
    }

    handleSelectActiveLine(sortedLines[activeLineIndex - 1].lineField.id)
  }, [activeLineIndex, handleSelectActiveLine, sortedLines])

  const handleSelectNextLine = React.useCallback(() => {
    if (activeLineIndex < 0 || activeLineIndex >= sortedLines.length - 1) {
      return
    }

    handleSelectActiveLine(sortedLines[activeLineIndex + 1].lineField.id)
  }, [activeLineIndex, handleSelectActiveLine, sortedLines])

  const accordionValue = isFocusMode
    ? (activeLineId ? [activeLineId] : [])
    : openLineItems

  const visibleSortedLines = isFocusMode
    ? sortedLines.filter(({ lineField }) => lineField.id === activeLineId)
    : sortedLines

  const dirtyChanges = React.useMemo(() => {
    if (!changesOpen) {
      return []
    }

    const baselineValues = normalizeForDiff(form.formState.defaultValues ?? createDefaultReportValues())
    const currentValues = normalizeForDiff(form.getValues())
    const diffPaths = collectDiffPaths(baselineValues, currentValues)

    return diffPaths.map((path, index) => {
      const rawPath = path.map((segment) => String(segment)).join(".")
      const lineIndexSegment = path[1]
      const lineId = path[0] === "lines" && typeof lineIndexSegment === "number" ? lineFields[lineIndexSegment]?.id ?? null : null

      return {
        id: `${rawPath || "root"}-${index}`,
        path,
        rawPath: rawPath || "root",
        label: formatDirtyPath(path, lineFields),
        lineId,
      }
    })
  }, [changesOpen, form, lineFields])

  const handleGoToChange = React.useCallback(
    (lineId: string | null) => {
      if (!lineId) {
        setChangesOpen(false)
        return
      }

      setIsFocusMode(true)
      handleSelectActiveLine(lineId)
      setChangesOpen(false)
    },
    [handleSelectActiveLine]
  )

  const handleCopyChanges = React.useCallback(async () => {
    if (dirtyChanges.length === 0) {
      return
    }

    const output = dirtyChanges
      .map((change, index) => `${index + 1}. ${change.label}\n   - Path: ${change.rawPath}`)
      .join("\n")

    try {
      await navigator.clipboard.writeText(output)
      toast.success("Changes copied")
    } catch {
      toast.error("Failed to copy changes")
    }
  }, [dirtyChanges])

  const handleImportFile = React.useCallback(
    async (file: File) => {
      if (!file.name.toLowerCase().endsWith(".xlsx")) {
        toast.error("Please upload an .xlsx file")
        return
      }

      const selectedDate = form.getValues("meta.date")
      if (!(selectedDate instanceof Date) || Number.isNaN(selectedDate.getTime())) {
        toast.error("Please select a valid date first")
        return
      }

      setIsImporting(true)

      try {
        const workbookBytes = await file.arrayBuffer()
        const workbook = XLSX.read(workbookBytes, {
          type: "array",
          cellDates: false,
        })

        const inputFgSheet = workbook.Sheets[INPUT_FG_SHEET_NAME]
        if (!inputFgSheet) {
          toast.error("Sheet 'Input FG' not found in the uploaded file")
          return
        }

        const targetDateKey = toDateKey(selectedDate)
        const usesDate1904 = workbook.Workbook?.WBProps?.date1904 === true
        const parsedResult = parseInputFgSheetByDate(inputFgSheet, targetDateKey, usesDate1904)
        const importedLineNumbers = new Set(parsedResult.productsByLine.keys())

        if (parsedResult.matchedDateRows === 0) {
          toast.warning(`No rows found for ${format(selectedDate, "PP")} in Input FG`)
          return
        }

        if (importedLineNumbers.size === 0) {
          toast.warning(
            [
              `Rows for ${format(selectedDate, "PP")} were found but could not be imported`,
              parsedResult.skippedRows > 0 ? `${parsedResult.skippedRows} rows skipped` : null,
            ]
              .filter(Boolean)
              .join(" | ")
          )
          return
        }

        const currentLines = form.getValues("lines")
        const existingByLineNumber = new Map(currentLines.map((line) => [line.lineNumber, line]))

        let updatedLinesCount = 0
        let createdLinesCount = 0
        let turnedOffLinesCount = 0

        const nextLines = currentLines.map((line) => {
          const importedRows = parsedResult.productsByLine.get(line.lineNumber)

          if (!importedRows) {
            if (!line.isOff) {
              turnedOffLinesCount += 1
            }

            return {
              ...line,
              isOff: true,
            }
          }

          const preservedNotes = line.entries.filter((entry) => entry.kind === "note")
          const importedEntries = importedRows.map((row) => ({
            ...createProductEntry(),
            name: row.name,
            plan: row.plan,
            actual: row.actual,
          }))

          updatedLinesCount += 1

          return {
            ...line,
            isOff: false,
            entries: [...importedEntries, ...preservedNotes],
          }
        })

        importedLineNumbers.forEach((lineNumber) => {
          if (existingByLineNumber.has(lineNumber)) {
            return
          }

          const importedRows = parsedResult.productsByLine.get(lineNumber)
          if (!importedRows || importedRows.length === 0) {
            return
          }

          const newLine = createLine(lineNumber)
          newLine.isOff = false
          newLine.entries = importedRows.map((row) => ({
            ...createProductEntry(),
            name: row.name,
            plan: row.plan,
            actual: row.actual,
          }))

          nextLines.push(newLine)
          createdLinesCount += 1
          updatedLinesCount += 1
        })

        replaceLines(nextLines)
        await form.trigger("lines")
        setLineRenderVersion((prev) => prev + 1)

        setLastImportedFileName(file.name)

        toast.success(
          [
            `Imported ${parsedResult.matchedDateRows - parsedResult.skippedRows} rows for ${format(selectedDate, "PP")}`,
            `${updatedLinesCount} lines updated`,
            `${createdLinesCount} lines created`,
            `${turnedOffLinesCount} lines set OFF`,
            parsedResult.fallbackPlanCount > 0 ? `${parsedResult.fallbackPlanCount} rows used Plan=0 fallback` : null,
            parsedResult.skippedRows > 0 ? `${parsedResult.skippedRows} rows skipped` : null,
          ]
            .filter(Boolean)
            .join(" | ")
        )
      } catch (error) {
        void error
        toast.error("Failed to import Excel file")
      } finally {
        setIsImporting(false)
      }
    },
    [form, replaceLines]
  )

  const handleImportFiles = React.useCallback(
    async (files: FileList | File[]) => {
      const nextFiles = Array.from(files)
      const firstFile = nextFiles.at(0)
      if (!firstFile) {
        return
      }

      await handleImportFile(firstFile)
    },
    [handleImportFile]
  )

  const handleImportDrop = React.useCallback(
    async (event: React.DragEvent<HTMLDivElement>) => {
      event.preventDefault()
      event.stopPropagation()
      setImportDragActive(false)

      if (isImporting) {
        return
      }

      await handleImportFiles(event.dataTransfer.files)
    },
    [handleImportFiles, isImporting]
  )

  const autoWasteBbText = autoWasteTotals.bb === null ? "- %" : `${formatPercent(autoWasteTotals.bb)}%`
  const autoWasteAlluText = autoWasteTotals.allu === null ? "- %" : `${formatPercent(autoWasteTotals.allu)}%`
  const autoWasteKartonText = autoWasteTotals.karton === null ? "- %" : `${formatPercent(autoWasteTotals.karton)}%`

  const accumulationStartDate = accumulation?.startDate instanceof Date ? accumulation.startDate : startOfMonth(selectedReportDate ?? new Date())
  const accumulationEndDate = accumulation?.endDate instanceof Date ? accumulation.endDate : (selectedReportDate ?? new Date())

  const handleGenerateAccumulation = React.useCallback(async () => {
    const startDate = form.getValues("accumulation.startDate")
    const endDate = form.getValues("accumulation.endDate")

    if (!(startDate instanceof Date) || Number.isNaN(startDate.getTime()) || !(endDate instanceof Date) || Number.isNaN(endDate.getTime())) {
      toast.error("Please select a valid accumulation date range")
      return
    }

    if (startDate > endDate) {
      toast.error("Accumulation start date must be before end date")
      return
    }

    setIsGeneratingAccumulation(true)

    try {
      const startKey = format(startDate, "yyyy-MM-dd")
      const endKey = format(endDate, "yyyy-MM-dd")
      const result = await getProductionDailyReportReportsInRange(projectId, startKey, endKey)

      if (result.error) {
        toast.error(result.error)
        return
      }

      const aggregated = aggregateReportsForAccumulation(result.reports.map((report) => report.data))

      form.setValue(
        "accumulation",
        {
          enabled: form.getValues("accumulation.enabled"),
          startDate,
          endDate,
          generatedAt: new Date(),
          sourceCount: result.reports.length,
          totalPlan: aggregated.totalPlan,
          totalActual: aggregated.totalActual,
          lines: aggregated.lines,
        },
        {
          shouldDirty: true,
          shouldTouch: true,
          shouldValidate: true,
        }
      )

      toast.success(`Accumulation generated from ${result.reports.length} saved report${result.reports.length === 1 ? "" : "s"}`)
    } catch (error) {
      void error
      toast.error("Failed to generate accumulation")
    } finally {
      setIsGeneratingAccumulation(false)
    }
  }, [form, projectId])

  const handleClearAccumulation = React.useCallback(() => {
    const current = form.getValues("accumulation")
    form.setValue(
      "accumulation",
      {
        ...current,
        generatedAt: null,
        sourceCount: 0,
        totalPlan: 0,
        totalActual: 0,
        lines: [],
      },
      {
        shouldDirty: true,
        shouldTouch: true,
        shouldValidate: true,
      }
    )
  }, [form])

  return (
    <form className="space-y-6">
      <FormField
        control={form.control}
        name="meta.date"
        render={({ field, fieldState }) => (
          <FormItem>
            <FormLabel>Date</FormLabel>
            {isMobile ? (
              <>
                <FormControl>
                  <Button
                    type="button"
                    variant="outline"
                    className={cn(
                      "h-9 w-full justify-between px-3 text-left font-normal",
                      !field.value && "text-muted-foreground",
                      fieldState.isDirty ? DIRTY_FIELD_CLASS : ""
                    )}
                    onClick={() => setDatePickerOpen(true)}
                  >
                    {field.value ? format(field.value, "PP") : <span>Pick a date</span>}
                    <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                  </Button>
                </FormControl>

                <Sheet open={datePickerOpen} onOpenChange={setDatePickerOpen}>
                  <SheetContent side="bottom" className="h-[88svh] p-0">
                    <SheetHeader className="border-b px-4 py-3 text-left">
                      <SheetTitle>Select Date</SheetTitle>
                      <SheetDescription>Pick a report date.</SheetDescription>
                    </SheetHeader>

                    <div className="flex h-[calc(88svh-124px)] flex-col gap-3 px-4 py-3">
                      <div className="min-h-0 flex-1 overflow-auto rounded-md border p-2">
                        <Calendar
                          mode="single"
                          selected={field.value}
                          onSelect={(date) => {
                            field.onChange(date)
                            setDatePickerOpen(false)
                          }}
                          disabled={(date) => date > new Date() || date < new Date("1900-01-01")}
                          initialFocus
                        />
                      </div>

                      <div className="flex justify-end">
                        <Button type="button" onClick={() => setDatePickerOpen(false)}>
                          Done
                        </Button>
                      </div>
                    </div>
                  </SheetContent>
                </Sheet>
              </>
            ) : (
              <Popover>
                <PopoverTrigger asChild>
                  <FormControl>
                    <Button
                      variant="outline"
                      className={cn(
                        "h-9 w-full justify-between px-3 text-left font-normal",
                        !field.value && "text-muted-foreground",
                        fieldState.isDirty ? DIRTY_FIELD_CLASS : ""
                      )}
                    >
                      {field.value ? format(field.value, "PP") : <span>Pick a date</span>}
                      <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                    </Button>
                  </FormControl>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={field.value}
                    onSelect={field.onChange}
                    disabled={(date) => date > new Date() || date < new Date("1900-01-01")}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            )}
            <div className="min-h-4">
              <FormMessage />
            </div>
          </FormItem>
        )}
      />

      <div className="space-y-3 rounded-lg border p-4">
        <Label className="text-base">Line Management</Label>
        {isMobile ? (
          <>
            <Button
              type="button"
              variant="outline"
              role="combobox"
              aria-expanded={linePickerOpen}
              className="w-full justify-between"
              onClick={() => setLinePickerOpen(true)}
            >
              Pick Line 00-25
              <ChevronsUpDown className="h-4 w-4 opacity-60" />
            </Button>

            <Sheet open={linePickerOpen} onOpenChange={setLinePickerOpen}>
              <SheetContent side="bottom" className="h-[88svh] p-0">
                <SheetHeader className="border-b px-4 py-3 text-left">
                  <SheetTitle>Line Management</SheetTitle>
                  <SheetDescription>Tap to add or remove lines 00-25.</SheetDescription>
                </SheetHeader>

                <div className="flex h-[calc(88svh-124px)] flex-col gap-3 px-4 py-3">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Tap to add or remove</span>
                    <span>{lineFields.length} selected</span>
                  </div>

                  <div className="min-h-0 flex-1 overflow-auto rounded-md border p-2">
                    <div className="grid grid-cols-6 gap-2 sm:grid-cols-8">
                      {lineNumbers.map((lineNumber) => {
                        const existingLineId = lineIdByNumber.get(lineNumber)
                        const alreadyAdded = Boolean(existingLineId)

                        return (
                          <Button
                            key={lineNumber}
                            type="button"
                            size="sm"
                            variant={alreadyAdded ? "secondary" : "outline"}
                            className="h-9 font-mono tabular-nums"
                            onClick={() => handleSelectLine(lineNumber)}
                          >
                            {padLineNumber(lineNumber)}
                          </Button>
                        )
                      })}
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <Button type="button" onClick={() => setLinePickerOpen(false)}>
                      Done
                    </Button>
                  </div>
                </div>
              </SheetContent>
            </Sheet>
          </>
        ) : (
          <Popover open={linePickerOpen} onOpenChange={setLinePickerOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                role="combobox"
                aria-expanded={linePickerOpen}
                className="w-full justify-between"
              >
                Pick Line 00-25
                <ChevronsUpDown className="h-4 w-4 opacity-60" />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="center"
              className="w-[min(92vw,420px)] max-h-[var(--radix-popover-content-available-height)] space-y-3 overflow-y-auto p-3"
            >
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Tap to add or remove</span>
                <span>{lineFields.length} selected</span>
              </div>
              <div className="grid grid-cols-6 gap-2 sm:grid-cols-8">
                {lineNumbers.map((lineNumber) => {
                  const existingLineId = lineIdByNumber.get(lineNumber)
                  const alreadyAdded = Boolean(existingLineId)

                  return (
                    <Button
                      key={lineNumber}
                      type="button"
                      size="sm"
                      variant={alreadyAdded ? "secondary" : "outline"}
                      className="h-9 font-mono tabular-nums"
                      onClick={() => handleSelectLine(lineNumber)}
                    >
                      {padLineNumber(lineNumber)}
                    </Button>
                  )
                })}
              </div>
              <div className="flex justify-end">
                <Button type="button" size="sm" onClick={() => setLinePickerOpen(false)}>
                  Done
                </Button>
              </div>
            </PopoverContent>
          </Popover>
        )}
      </div>

      <div className="space-y-3 rounded-lg border p-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <Label className="text-base">Import from Excel</Label>
          <span className="text-xs text-muted-foreground">Sheet: {INPUT_FG_SHEET_NAME} - filter by selected Date</span>
        </div>

        <div
          className={cn(
            "rounded-lg border-2 border-dashed bg-muted/20 p-4 transition-colors",
            importDragActive ? "border-primary bg-primary/5" : "border-border/70"
          )}
          onDragOver={(event) => {
            event.preventDefault()
            if (!isImporting) {
              setImportDragActive(true)
            }
          }}
          onDragLeave={(event) => {
            event.preventDefault()
            setImportDragActive(false)
          }}
          onDrop={(event) => {
            void handleImportDrop(event)
          }}
        >
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1">
              <p className="text-sm font-medium">Drag and drop your LHP Oracle .xlsx file</p>
              <p className="text-xs text-muted-foreground">
                Matching rows will fill Product Name, Plan, and Actual for {selectedReportDate ? format(selectedReportDate, "PP") : "selected date"}.
              </p>
              {lastImportedFileName ? (
                <p className="text-xs text-muted-foreground">Last imported: {lastImportedFileName}</p>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => importInputRef.current?.click()}
                disabled={isImporting}
              >
                <Upload className="mr-2 h-4 w-4" />
                {isImporting ? "Importing..." : "Browse .xlsx"}
              </Button>
              {lastImportedFileName ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setLastImportedFileName(null)}
                  disabled={isImporting}
                >
                  Clear Info
                </Button>
              ) : null}
            </div>
          </div>

          <input
            ref={importInputRef}
            type="file"
            accept=".xlsx"
            className="hidden"
            onChange={(event) => {
              const files = event.currentTarget.files
              if (!files) {
                return
              }

              void handleImportFiles(files)
              event.currentTarget.value = ""
            }}
          />
        </div>
      </div>

      <div className="space-y-3 rounded-lg border bg-muted/20 p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <Label className="text-base">Line Workspace</Label>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant={isDirty ? "secondary" : "outline"}
              onClick={() => setChangesOpen(true)}
              disabled={!isDirty}
            >
              Changes
              {isDirty ? <span className="ml-2 inline-block h-2 w-2 rounded-full bg-amber-500" /> : null}
            </Button>
            <Button
              type="button"
              size="sm"
              variant={isFocusMode ? "default" : "outline"}
              onClick={() => setIsFocusMode(true)}
            >
              Focus Mode
            </Button>
            <Button
              type="button"
              size="sm"
              variant={isFocusMode ? "outline" : "default"}
              onClick={() => setIsFocusMode(false)}
            >
              All Lines
            </Button>
          </div>
        </div>

        {isFocusMode ? (
          <div className="space-y-3 rounded-md border bg-background p-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="font-mono">{activeLine ? `LINE ${padLineNumber(activeLine.lineField.lineNumber)}` : "NO LINE"}</Badge>
                <span className="text-xs text-muted-foreground">
                  {sortedLines.length} line{sortedLines.length > 1 ? "s" : ""} total
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleSelectPreviousLine}
                  disabled={activeLineIndex <= 0}
                >
                  Prev
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleSelectNextLine}
                  disabled={activeLineIndex < 0 || activeLineIndex >= sortedLines.length - 1}
                >
                  Next
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setLineSwitcherOpen(true)}
                >
                  Switch Line
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      <Accordion
        type="multiple"
        value={accordionValue}
        onValueChange={(nextValue) => {
          if (isFocusMode) {
            const nextActiveLineId = nextValue.at(0)
            if (nextActiveLineId) {
              handleSelectActiveLine(nextActiveLineId)
            }
            return
          }

          setOpenLineItems(nextValue)
        }}
        className="space-y-3"
      >
        {visibleSortedLines.map(({ lineField, index }) => (
          <LineEditor
            key={`${lineField.fieldId}-${lineRenderVersion}`}
            lineIndex={index}
            lineId={lineField.id}
            availableMpCodes={availableMpCodes}
            availableProducts={availableProducts}
            onRemove={() => handleRemoveLine(index)}
          />
        ))}
      </Accordion>

      <div className="space-y-3 rounded-lg border p-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <Label className="text-base">Daily Summary Override</Label>
          <span className="text-xs text-muted-foreground">Set empty value to keep auto calculation.</span>
        </div>

        <FormField
          control={form.control}
          name="summaryOverrides.totalEnabled"
          render={({ field }) => (
            <FormItem className="flex items-center justify-between rounded-md border p-3">
              <div className="space-y-1">
                <FormLabel>Override Total Harian</FormLabel>
                <p className="text-xs text-muted-foreground">
                  Auto: {autoDailyTotals.totalPlan}/{autoDailyTotals.totalActual} ({autoDailyTotals.totalPercent})
                </p>
              </div>
              <FormControl>
                <Switch checked={field.value} onCheckedChange={field.onChange} />
              </FormControl>
            </FormItem>
          )}
        />

        {summaryOverrides?.totalEnabled ? (
          <div className="grid gap-3 md:grid-cols-2">
            <FormField
              control={form.control}
              name="summaryOverrides.totalPlan"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Total Plan (Override)</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      min={0}
                      className="[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      value={typeof field.value === "number" && !Number.isNaN(field.value) ? field.value : ""}
                      onChange={(event) => {
                        if (event.target.value === "") {
                          field.onChange(Number.NaN)
                          return
                        }
                        field.onChange(event.target.valueAsNumber)
                      }}
                      placeholder={`${autoDailyTotals.totalPlan}`}
                    />
                  </FormControl>
                  <div className="min-h-4">
                    <FormMessage />
                  </div>
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="summaryOverrides.totalActual"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Total Actual (Override)</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      min={0}
                      className="[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      value={typeof field.value === "number" && !Number.isNaN(field.value) ? field.value : ""}
                      onChange={(event) => {
                        if (event.target.value === "") {
                          field.onChange(Number.NaN)
                          return
                        }
                        field.onChange(event.target.valueAsNumber)
                      }}
                      placeholder={`${autoDailyTotals.totalActual}`}
                    />
                  </FormControl>
                  <div className="min-h-4">
                    <FormMessage />
                  </div>
                </FormItem>
              )}
            />
          </div>
        ) : null}

        <div className="grid gap-3 md:grid-cols-3">
          <FormField
            control={form.control}
            name="summaryOverrides.wasteBb"
            render={({ field }) => (
              <FormItem>
                <FormLabel>BS BB Override (%)</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    className="[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    value={typeof field.value === "number" && !Number.isNaN(field.value) ? field.value : ""}
                    onChange={(event) => {
                      if (event.target.value === "") {
                        field.onChange(Number.NaN)
                        return
                      }
                      field.onChange(event.target.valueAsNumber)
                    }}
                    placeholder={autoWasteBbText.replace("%", "").trim()}
                  />
                </FormControl>
                <p className="text-xs text-muted-foreground">Auto: {autoWasteBbText}</p>
                <div className="min-h-4">
                  <FormMessage />
                </div>
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="summaryOverrides.wasteAllu"
            render={({ field }) => (
              <FormItem>
                <FormLabel>BS allu Override (%)</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    className="[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    value={typeof field.value === "number" && !Number.isNaN(field.value) ? field.value : ""}
                    onChange={(event) => {
                      if (event.target.value === "") {
                        field.onChange(Number.NaN)
                        return
                      }
                      field.onChange(event.target.valueAsNumber)
                    }}
                    placeholder={autoWasteAlluText.replace("%", "").trim()}
                  />
                </FormControl>
                <p className="text-xs text-muted-foreground">Auto: {autoWasteAlluText}</p>
                <div className="min-h-4">
                  <FormMessage />
                </div>
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="summaryOverrides.wasteKarton"
            render={({ field }) => (
              <FormItem>
                <FormLabel>BS Karton Override (%)</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    className="[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    value={typeof field.value === "number" && !Number.isNaN(field.value) ? field.value : ""}
                    onChange={(event) => {
                      if (event.target.value === "") {
                        field.onChange(Number.NaN)
                        return
                      }
                      field.onChange(event.target.valueAsNumber)
                    }}
                    placeholder={autoWasteKartonText.replace("%", "").trim()}
                  />
                </FormControl>
                <p className="text-xs text-muted-foreground">Auto: {autoWasteKartonText}</p>
                <div className="min-h-4">
                  <FormMessage />
                </div>
              </FormItem>
            )}
          />
        </div>
      </div>

      <div className="space-y-3 rounded-lg border p-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <Label className="text-base">Akumulasi (Saved Reports)</Label>
          <span className="text-xs text-muted-foreground">Month-to-date by default. Generates full line and product accumulation.</span>
        </div>

        <FormField
          control={form.control}
          name="accumulation.enabled"
          render={({ field }) => (
            <FormItem className="flex items-center justify-between rounded-md border p-3">
              <div className="space-y-1">
                <FormLabel>Enable Akumulasi in Preview</FormLabel>
                <p className="text-xs text-muted-foreground">When enabled, accumulated breakdown appears below daily totals.</p>
              </div>
              <FormControl>
                <Switch checked={field.value} onCheckedChange={field.onChange} />
              </FormControl>
            </FormItem>
          )}
        />

        <div className="grid gap-3 md:grid-cols-2">
          <FormField
            control={form.control}
            name="accumulation.startDate"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Start Date</FormLabel>
                {isMobile ? (
                  <>
                    <FormControl>
                      <Button
                        type="button"
                        variant="outline"
                        className="h-9 w-full justify-between px-3 text-left font-normal"
                        onClick={() => setAccumulationStartPickerOpen(true)}
                      >
                        {field.value ? format(field.value, "PP") : <span>Pick start date</span>}
                        <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                      </Button>
                    </FormControl>

                    <Sheet open={accumulationStartPickerOpen} onOpenChange={setAccumulationStartPickerOpen}>
                      <SheetContent side="bottom" className="h-[88svh] p-0">
                        <SheetHeader className="border-b px-4 py-3 text-left">
                          <SheetTitle>Select Start Date</SheetTitle>
                          <SheetDescription>Pick accumulation start date.</SheetDescription>
                        </SheetHeader>

                        <div className="flex h-[calc(88svh-124px)] flex-col gap-3 px-4 py-3">
                          <div className="min-h-0 flex-1 overflow-auto rounded-md border p-2">
                            <Calendar
                              mode="single"
                              selected={field.value}
                              onSelect={(date) => {
                                if (!date) {
                                  return
                                }
                                field.onChange(date)
                                setAccumulationStartPickerOpen(false)
                              }}
                              disabled={(date) => date > accumulationEndDate || date < new Date("1900-01-01")}
                              initialFocus
                            />
                          </div>

                          <div className="flex justify-end">
                            <Button type="button" onClick={() => setAccumulationStartPickerOpen(false)}>
                              Done
                            </Button>
                          </div>
                        </div>
                      </SheetContent>
                    </Sheet>
                  </>
                ) : (
                  <Popover>
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          type="button"
                          variant="outline"
                          className="h-9 w-full justify-between px-3 text-left font-normal"
                        >
                          {field.value ? format(field.value, "PP") : <span>Pick start date</span>}
                          <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                        </Button>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={field.value}
                        onSelect={(date) => {
                          if (!date) {
                            return
                          }
                          field.onChange(date)
                        }}
                        disabled={(date) => date > accumulationEndDate || date < new Date("1900-01-01")}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                )}
                <div className="min-h-4">
                  <FormMessage />
                </div>
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="accumulation.endDate"
            render={({ field }) => (
              <FormItem>
                <FormLabel>End Date</FormLabel>
                {isMobile ? (
                  <>
                    <FormControl>
                      <Button
                        type="button"
                        variant="outline"
                        className="h-9 w-full justify-between px-3 text-left font-normal"
                        onClick={() => setAccumulationEndPickerOpen(true)}
                      >
                        {field.value ? format(field.value, "PP") : <span>Pick end date</span>}
                        <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                      </Button>
                    </FormControl>

                    <Sheet open={accumulationEndPickerOpen} onOpenChange={setAccumulationEndPickerOpen}>
                      <SheetContent side="bottom" className="h-[88svh] p-0">
                        <SheetHeader className="border-b px-4 py-3 text-left">
                          <SheetTitle>Select End Date</SheetTitle>
                          <SheetDescription>Pick accumulation end date.</SheetDescription>
                        </SheetHeader>

                        <div className="flex h-[calc(88svh-124px)] flex-col gap-3 px-4 py-3">
                          <div className="min-h-0 flex-1 overflow-auto rounded-md border p-2">
                            <Calendar
                              mode="single"
                              selected={field.value}
                              onSelect={(date) => {
                                if (!date) {
                                  return
                                }
                                field.onChange(date)
                                setAccumulationEndPickerOpen(false)
                              }}
                              disabled={(date) => date < accumulationStartDate || date > new Date()}
                              initialFocus
                            />
                          </div>

                          <div className="flex justify-end">
                            <Button type="button" onClick={() => setAccumulationEndPickerOpen(false)}>
                              Done
                            </Button>
                          </div>
                        </div>
                      </SheetContent>
                    </Sheet>
                  </>
                ) : (
                  <Popover>
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          type="button"
                          variant="outline"
                          className="h-9 w-full justify-between px-3 text-left font-normal"
                        >
                          {field.value ? format(field.value, "PP") : <span>Pick end date</span>}
                          <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                        </Button>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={field.value}
                        onSelect={(date) => {
                          if (!date) {
                            return
                          }
                          field.onChange(date)
                        }}
                        disabled={(date) => date < accumulationStartDate || date > new Date()}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                )}
                <div className="min-h-4">
                  <FormMessage />
                </div>
              </FormItem>
            )}
          />
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Button type="button" onClick={() => void handleGenerateAccumulation()} disabled={isGeneratingAccumulation} className="w-full sm:w-auto">
            {isGeneratingAccumulation ? "Generating..." : "Generate Akumulasi"}
          </Button>
          <Button type="button" variant="outline" onClick={handleClearAccumulation} className="w-full sm:w-auto">
            Clear Akumulasi
          </Button>
        </div>

        <div className="rounded-md border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
          <p>Loaded saved reports: {accumulation?.sourceCount ?? 0}</p>
          <p>
            Total Akumulasi: {accumulation?.totalPlan ?? 0}/{accumulation?.totalActual ?? 0} (
            {(accumulation?.totalPlan ?? 0) > 0
              ? `${formatPercent(((accumulation?.totalActual ?? 0) / (accumulation?.totalPlan ?? 1)) * 100)}%`
              : "0%"}
            )
          </p>
        </div>
      </div>

      <div className="space-y-3 rounded-lg border p-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <Label className="text-base">Additional Notes</Label>
          <span className="text-xs text-muted-foreground">Optional note shown below daily totals in preview.</span>
        </div>

        <FormField
          control={form.control}
          name="additionalNotes"
          render={({ field }) => (
            <FormItem>
              <FormControl>
                <Textarea
                  {...field}
                  value={field.value ?? ""}
                  placeholder="Add additional notes for today's report..."
                  className="min-h-[120px] resize-y"
                  maxLength={3000}
                />
              </FormControl>
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>Character limit: 3000</span>
                <span>{(field.value ?? "").length}/3000</span>
              </div>
              <div className="min-h-4">
                <FormMessage />
              </div>
            </FormItem>
          )}
        />
      </div>

      {isMobile ? (
        <Sheet open={changesOpen} onOpenChange={setChangesOpen}>
          <SheetContent side="bottom" className="h-[90svh] p-0">
            <SheetHeader className="border-b px-4 py-3 text-left">
              <SheetTitle>Changed Inputs</SheetTitle>
              <SheetDescription>
                {dirtyChanges.length} field{dirtyChanges.length !== 1 ? "s" : ""} changed since last save.
              </SheetDescription>
            </SheetHeader>

            <div className="flex h-[calc(90svh-124px)] flex-col gap-3 px-4 py-3">
              <Button type="button" variant="outline" onClick={handleCopyChanges} disabled={dirtyChanges.length === 0}>
                Copy Changes
              </Button>

              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
                {dirtyChanges.map((change, index) => (
                  <div key={change.id} className="rounded-md border bg-muted/40 p-3">
                    <p className="text-xs font-medium text-muted-foreground">#{index + 1} - {change.label}</p>
                    <p className="mt-1 break-all text-xs text-muted-foreground">Path: {change.rawPath}</p>
                    <div className="mt-2 flex justify-end">
                      <Button type="button" size="sm" variant="outline" onClick={() => handleGoToChange(change.lineId)}>
                        Go to
                      </Button>
                    </div>
                  </div>
                ))}

                {dirtyChanges.length === 0 ? (
                  <div className="rounded-md border border-dashed py-3 text-center text-sm text-muted-foreground">
                    No changes detected.
                  </div>
                ) : null}
              </div>
            </div>
          </SheetContent>
        </Sheet>
      ) : (
        <Dialog open={changesOpen} onOpenChange={setChangesOpen}>
          <DialogContent className="max-h-[90svh] overflow-hidden sm:max-w-3xl">
            <DialogHeader>
              <DialogTitle>Changed Inputs</DialogTitle>
              <DialogDescription>
                {dirtyChanges.length} field{dirtyChanges.length !== 1 ? "s" : ""} changed since last save.
              </DialogDescription>
            </DialogHeader>

            <div className="flex max-h-[65svh] flex-col gap-3 overflow-hidden">
              <div className="flex justify-end">
                <Button type="button" variant="outline" onClick={handleCopyChanges} disabled={dirtyChanges.length === 0}>
                  Copy Changes
                </Button>
              </div>

              <div className="space-y-2 overflow-y-auto pr-1">
                {dirtyChanges.map((change, index) => (
                  <div key={change.id} className="rounded-md border bg-muted/40 p-3">
                    <p className="text-xs font-medium text-muted-foreground">#{index + 1} - {change.label}</p>
                    <p className="mt-1 break-all text-xs text-muted-foreground">Path: {change.rawPath}</p>
                    <div className="mt-2 flex justify-end">
                      <Button type="button" size="sm" variant="outline" onClick={() => handleGoToChange(change.lineId)}>
                        Go to
                      </Button>
                    </div>
                  </div>
                ))}

                {dirtyChanges.length === 0 ? (
                  <div className="rounded-md border border-dashed py-3 text-center text-sm text-muted-foreground">
                    No changes detected.
                  </div>
                ) : null}
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {isMobile ? (
        <Sheet
          open={lineSwitcherOpen}
          onOpenChange={(open) => {
            setLineSwitcherOpen(open)
            if (!open) {
              setLineSearch("")
            }
          }}
        >
          <SheetContent side="bottom" className="h-[90svh] p-0">
            <SheetHeader className="border-b px-4 py-3 text-left">
              <SheetTitle>Switch Line</SheetTitle>
              <SheetDescription>Quickly jump to a line while staying in focus mode.</SheetDescription>
            </SheetHeader>

            <div className="flex h-[calc(90svh-124px)] flex-col gap-3 px-4 py-3">
              <Input
                value={lineSearch}
                onChange={(event) => setLineSearch(event.target.value)}
                placeholder="Search line (00-25)..."
                className="font-mono"
              />

              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
                {filteredSortedLines.map(({ lineField }) => {
                  const isActive = lineField.id === activeLineId

                  return (
                    <Button
                      key={lineField.fieldId}
                      type="button"
                      variant={isActive ? "default" : "outline"}
                      className="h-auto w-full justify-between px-3 py-2 font-mono"
                      onClick={() => {
                        handleSelectActiveLine(lineField.id)
                        setLineSwitcherOpen(false)
                        setLineSearch("")
                      }}
                    >
                      <span>LINE {padLineNumber(lineField.lineNumber)}</span>
                      {lineField.isOff ? <span className="text-[11px]">OFF</span> : null}
                    </Button>
                  )
                })}

                {filteredSortedLines.length === 0 ? (
                  <div className="rounded-md border border-dashed py-3 text-center text-sm text-muted-foreground">
                    No line matched your search.
                  </div>
                ) : null}
              </div>
            </div>
          </SheetContent>
        </Sheet>
      ) : (
        <Dialog
          open={lineSwitcherOpen}
          onOpenChange={(open) => {
            setLineSwitcherOpen(open)
            if (!open) {
              setLineSearch("")
            }
          }}
        >
          <DialogContent className="max-h-[90svh] overflow-hidden sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Switch Line</DialogTitle>
              <DialogDescription>Quickly jump to a line while staying in focus mode.</DialogDescription>
            </DialogHeader>

            <div className="flex max-h-[65svh] flex-col gap-3 overflow-hidden">
              <Input
                value={lineSearch}
                onChange={(event) => setLineSearch(event.target.value)}
                placeholder="Search line (00-25)..."
                className="font-mono"
              />

              <div className="space-y-2 overflow-y-auto pr-1">
                {filteredSortedLines.map(({ lineField }) => {
                  const isActive = lineField.id === activeLineId

                  return (
                    <Button
                      key={lineField.fieldId}
                      type="button"
                      variant={isActive ? "default" : "outline"}
                      className="h-auto w-full justify-between px-3 py-2 font-mono"
                      onClick={() => {
                        handleSelectActiveLine(lineField.id)
                        setLineSwitcherOpen(false)
                        setLineSearch("")
                      }}
                    >
                      <span>LINE {padLineNumber(lineField.lineNumber)}</span>
                      {lineField.isOff ? <span className="text-[11px]">OFF</span> : null}
                    </Button>
                  )
                })}

                {filteredSortedLines.length === 0 ? (
                  <div className="rounded-md border border-dashed py-3 text-center text-sm text-muted-foreground">
                    No line matched your search.
                  </div>
                ) : null}
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </form>
  )
}
