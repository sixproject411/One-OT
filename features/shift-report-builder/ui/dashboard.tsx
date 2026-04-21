"use client"

import * as React from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import {
  Clipboard,
  ClipboardList,
  Copy,
  Database,
  Loader2,
  Plus,
  Trash2,
  Users,
} from "lucide-react"
import { type UseFormReturn, useFieldArray, useForm, useWatch } from "react-hook-form"
import { toast } from "sonner"

import {
  saveShiftReportBuilderConfig,
  subscribeShiftReportBuilderConfig,
} from "@/features/shift-report-builder/data/config"
import {
  saveShiftReportBuilderDraftLatest,
  subscribeShiftReportBuilderDraftLatest,
} from "@/features/shift-report-builder/data/draft"
import { buildWhatsAppMessage } from "@/features/shift-report-builder/model/formatter"
import {
  absenceReasonOptions,
  categoryOptions,
  computeLineCounts,
  createAbsence,
  createAllocation,
  createAssignment,
  createDefaultShiftReportBuilderConfig,
  createDefaultShiftReportValues,
  createLine,
  lineStatusOptions,
  shiftOptions,
  shiftReportFormSchema,
  splitPeopleInput,
  type ShiftCategory,
  type ShiftReportBuilderConfig,
  type ShiftReportFormInput,
  type ShiftReportFormValues,
} from "@/features/shift-report-builder/model/schema"
import { ProjectDashboardHeader } from "@/components/dashboard/shared/project-dashboard-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Form } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { useAuth } from "@/lib/firebase/auth-context"
import { type AccentColor, getAccentClasses } from "@/lib/constants/project-config"
import { cn } from "@/lib/utils"

const LOCAL_STORAGE_KEY_PREFIX = "shift-report-builder-draft"

interface ShiftReportBuilderDashboardProps {
  projectId: string
  projectName: string
  projectDescription: string
  iconName: string
  accentColor: AccentColor
}

interface MasterDataFormValues {
  employeesText: string
  productsText: string
  rolesText: string
}

interface LineEditorProps {
  form: UseFormReturn<ShiftReportFormInput, unknown, ShiftReportFormValues>
  index: number
  lineId: string
  onRemove: () => void
  onDuplicateAssignment: (lineIndex: number) => void
  products: string[]
  roles: string[]
  employees: string[]
}

function listToTextarea(items: string[]): string {
  return items.join("\n")
}

function textareaToList(value: string): string[] {
  return value
    .split(/\n|,/)
    .map((item) => item.trim())
    .filter(Boolean)
}

function readLocalDraft(projectId: string): ShiftReportFormValues | null {
  if (typeof window === "undefined") {
    return null
  }

  const raw = window.localStorage.getItem(`${LOCAL_STORAGE_KEY_PREFIX}:${projectId}`)
  if (!raw) {
    return null
  }

  try {
    const parsed = JSON.parse(raw)
    const result = shiftReportFormSchema.safeParse(parsed)
    return result.success ? result.data : null
  } catch {
    return null
  }
}

function writeLocalDraft(projectId: string, values: ShiftReportFormValues) {
  if (typeof window === "undefined") {
    return
  }

  window.localStorage.setItem(`${LOCAL_STORAGE_KEY_PREFIX}:${projectId}`, JSON.stringify(values))
}

function getCategoryBadgeClass(category: ShiftCategory): string {
  switch (category) {
    case "HT":
      return "border-emerald-500/30 bg-emerald-500/10 text-emerald-600"
    case "HK":
      return "border-sky-500/30 bg-sky-500/10 text-sky-600"
    case "HL":
      return "border-amber-500/30 bg-amber-500/10 text-amber-700"
    case "NS":
      return "border-slate-500/30 bg-slate-500/10 text-slate-600"
  }
}

function InlineSuggestions({
  items,
  onPick,
}: {
  items: string[]
  onPick: (value: string) => void
}) {
  if (items.length === 0) {
    return null
  }

  return (
    <div className="flex flex-wrap gap-2">
      {items.slice(0, 6).map((item) => (
        <button
          key={item}
          type="button"
          onClick={() => onPick(item)}
          className="rounded-full border border-border bg-background px-3 py-1 text-xs text-muted-foreground transition hover:border-primary/30 hover:text-foreground"
        >
          {item}
        </button>
      ))}
    </div>
  )
}

function PeopleTokens({ value }: { value: string }) {
  const tokens = splitPeopleInput(value)
  if (tokens.length === 0) {
    return null
  }

  return (
    <div className="flex flex-wrap gap-2">
      {tokens.map((token) => (
        <Badge key={token} variant="secondary" className="rounded-full">
          {token}
        </Badge>
      ))}
    </div>
  )
}

function LineEditor({
  form,
  index,
  lineId,
  onRemove,
  onDuplicateAssignment,
  products,
  roles,
  employees,
}: LineEditorProps) {
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: `lines.${index}.assignments`,
  })
  const line = useWatch({ control: form.control, name: `lines.${index}` })
  const counts = computeLineCounts({
    assignments: (line?.assignments ?? []).map((assignment) => ({
      id: assignment.id,
      role: assignment.role ?? "",
      category: assignment.category ?? "HT",
      peopleText: assignment.peopleText ?? "",
    })),
  })

  return (
    <Card className="border-border/70 bg-card/90 py-0 shadow-sm gap-0">
      <CardHeader className="gap-4 p-4 pb-4 sm:p-6 sm:pb-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle className="text-base sm:text-lg">Line {line?.lineNumber || index + 1}</CardTitle>
          </div>
          <div className="flex items-center gap-2 self-start">
            <Badge variant="outline" className="rounded-full">
              Total {counts.total}
            </Badge>
            <Button type="button" variant="ghost" size="icon" onClick={onRemove} aria-label="Remove line">
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <div className="space-y-2">
            <Label htmlFor={`${lineId}-line-number`}>Line</Label>
            <Input id={`${lineId}-line-number`} placeholder="1" {...form.register(`lines.${index}.lineNumber`)} />
          </div>
          <div className="space-y-2">
            <Label>Status</Label>
            <Select
              value={line?.status || "Running"}
              onValueChange={(value) => form.setValue(`lines.${index}.status`, value, { shouldDirty: true })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Pilih status" />
              </SelectTrigger>
              <SelectContent>
                {lineStatusOptions.map((status) => (
                  <SelectItem key={status} value={status}>
                    {status}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="col-span-2 space-y-2 md:col-span-2">
            <Label htmlFor={`${lineId}-product`}>Product</Label>
            <Input id={`${lineId}-product`} placeholder="Nama produk" {...form.register(`lines.${index}.productName`)} />
            <InlineSuggestions
              items={products}
              onPick={(value) => form.setValue(`lines.${index}.productName`, value, { shouldDirty: true })}
            />
          </div>
        </div>

        <div className="grid items-start grid-cols-3 gap-2 sm:grid-cols-5">
          {(["HT", "HK", "HL", "NS"] as const).map((category) => (
            <div key={category} className={cn("rounded-2xl border px-3 py-2 text-sm", getCategoryBadgeClass(category))}>
              <div className="font-medium">{category}</div>
              <div className="text-xs opacity-80">{counts[category]} orang</div>
            </div>
          ))}
          <div className="self-start space-y-2 rounded-2xl border border-border bg-background px-3 py-2 text-sm">
            <Label htmlFor={`${lineId}-std`} className="text-xs text-muted-foreground">
              Std MP
            </Label>
            <Input id={`${lineId}-std`} placeholder="4" {...form.register(`lines.${index}.stdManpower`)} />
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 p-4 sm:p-6">
        {fields.map((field, assignmentIndex) => {
          const assignment = line?.assignments?.[assignmentIndex]

          return (
            <div key={field.id} className="rounded-2xl border border-border/70 bg-background p-3">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-medium">Assignment {assignmentIndex + 1}</p>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => remove(assignmentIndex)}
                  aria-label="Remove assignment"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_140px]">
                <div className="space-y-2">
                  <Label htmlFor={`${field.id}-role`}>Role</Label>
                  <Input id={`${field.id}-role`} placeholder="ATM / BM / Packing" {...form.register(`lines.${index}.assignments.${assignmentIndex}.role`)} />
                  <InlineSuggestions
                    items={roles}
                    onPick={(value) =>
                      form.setValue(`lines.${index}.assignments.${assignmentIndex}.role`, value, { shouldDirty: true })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label>Category</Label>
                  <Select
                    value={assignment?.category || "HT"}
                    onValueChange={(value) =>
                      form.setValue(`lines.${index}.assignments.${assignmentIndex}.category`, value as ShiftCategory, {
                        shouldDirty: true,
                      })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Category" />
                    </SelectTrigger>
                    <SelectContent>
                      {categoryOptions.map((category) => (
                        <SelectItem key={category} value={category}>
                          {category}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="mt-3 space-y-2">
                <Label htmlFor={`${field.id}-people`}>People</Label>
                <Textarea
                  id={`${field.id}-people`}
                  rows={2}
                  placeholder="Pisahkan nama dengan koma, tanda +, atau baris baru"
                  {...form.register(`lines.${index}.assignments.${assignmentIndex}.peopleText`)}
                />
                <InlineSuggestions
                  items={employees}
                  onPick={(value) => {
                    const current = assignment?.peopleText?.trim() ?? ""
                    const next = current ? `${current}, ${value}` : value
                    form.setValue(`lines.${index}.assignments.${assignmentIndex}.peopleText`, next, { shouldDirty: true })
                  }}
                />
                <PeopleTokens value={assignment?.peopleText ?? ""} />
              </div>
            </div>
          )
        })}

        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => append(createAssignment("HT"))}>
            <Plus className="mr-2 h-4 w-4" />
            Add Assignment
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => onDuplicateAssignment(index)}>
            <Users className="mr-2 h-4 w-4" />
            Quick Row
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function PreviewPanel({
  preview,
  values,
  draftState,
}: {
  preview: string
  values: ShiftReportFormValues
  draftState: string
}) {
  const lineCount = values.lines.filter((line) => line.lineNumber || line.productName || line.assignments.some((item) => item.peopleText || item.role)).length

  return (
    <Card className="border-border/70 bg-card/95 py-0 shadow-sm gap-0 xl:sticky xl:top-6">
      <CardHeader className="space-y-3 p-4 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base sm:text-lg">WhatsApp Preview</CardTitle>
            <CardDescription>Output live sesuai data form saat ini.</CardDescription>
          </div>
          <Badge variant="outline" className="rounded-full capitalize">
            {draftState}
          </Badge>
        </div>
        <div className="grid grid-cols-3 gap-2 text-xs text-muted-foreground">
          <div className="rounded-xl border border-border bg-background px-3 py-2">
            <div className="font-medium text-foreground">{lineCount}</div>
            <div>Line aktif</div>
          </div>
          <div className="rounded-xl border border-border bg-background px-3 py-2">
            <div className="font-medium text-foreground">{values.allocations.length}</div>
            <div>Non line</div>
          </div>
          <div className="rounded-xl border border-border bg-background px-3 py-2">
            <div className="font-medium text-foreground">{values.absences.length}</div>
            <div>Absensi</div>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
        <pre className="max-h-[70svh] overflow-auto rounded-2xl border border-border bg-muted/30 p-4 text-[12px] leading-6 whitespace-pre-wrap sm:text-[13px]">
          {preview || "Preview akan muncul di sini."}
        </pre>
      </CardContent>
    </Card>
  )
}

export function ShiftReportBuilderDashboard({
  projectId,
  projectName,
  projectDescription,
  iconName: _iconName,
  accentColor,
}: ShiftReportBuilderDashboardProps) {
  const { user, userProfile } = useAuth()
  const accent = getAccentClasses(accentColor)
  const form = useForm<ShiftReportFormInput, unknown, ShiftReportFormValues>({
    resolver: zodResolver(shiftReportFormSchema),
    defaultValues: createDefaultShiftReportValues(),
    mode: "onChange",
  })
  const watchedValues = useWatch({ control: form.control })
  const values = React.useMemo(
    () => shiftReportFormSchema.parse(watchedValues ?? createDefaultShiftReportValues()),
    [watchedValues]
  )
  const linesFieldArray = useFieldArray({ control: form.control, name: "lines" })
  const allocationsFieldArray = useFieldArray({ control: form.control, name: "allocations" })
  const absencesFieldArray = useFieldArray({ control: form.control, name: "absences" })
  const [config, setConfig] = React.useState<ShiftReportBuilderConfig>(createDefaultShiftReportBuilderConfig())
  const [previewOpen, setPreviewOpen] = React.useState(false)
  const [masterDataOpen, setMasterDataOpen] = React.useState(false)
  const [configForm, setConfigForm] = React.useState<MasterDataFormValues>({
    employeesText: listToTextarea(createDefaultShiftReportBuilderConfig().employees),
    productsText: listToTextarea(createDefaultShiftReportBuilderConfig().products),
    rolesText: listToTextarea(createDefaultShiftReportBuilderConfig().roles),
  })
  const [draftState, setDraftState] = React.useState<"loading" | "saved" | "syncing" | "error">("loading")
  const [remoteLoaded, setRemoteLoaded] = React.useState(false)
  const [savingConfig, setSavingConfig] = React.useState(false)
  const hasLocalHydratedRef = React.useRef(false)

  const preview = React.useMemo(() => buildWhatsAppMessage(values), [values])

  React.useEffect(() => {
    const localDraft = readLocalDraft(projectId)
    if (localDraft) {
      form.reset(localDraft)
      hasLocalHydratedRef.current = true
      setDraftState("saved")
    }
  }, [form, projectId])

  React.useEffect(() => {
    const unsubscribe = subscribeShiftReportBuilderConfig(
      projectId,
      (nextConfig) => {
        const resolved = {
          ...createDefaultShiftReportBuilderConfig(),
          ...nextConfig,
          employees: nextConfig.employees.length > 0 ? nextConfig.employees : createDefaultShiftReportBuilderConfig().employees,
          products: nextConfig.products.length > 0 ? nextConfig.products : createDefaultShiftReportBuilderConfig().products,
          roles: nextConfig.roles.length > 0 ? nextConfig.roles : createDefaultShiftReportBuilderConfig().roles,
        }

        setConfig(resolved)
        setConfigForm({
          employeesText: listToTextarea(resolved.employees),
          productsText: listToTextarea(resolved.products),
          rolesText: listToTextarea(resolved.roles),
        })
      },
      () => {
        toast.error("Failed to load master data")
      }
    )

    return () => unsubscribe()
  }, [projectId])

  React.useEffect(() => {
    const unsubscribe = subscribeShiftReportBuilderDraftLatest(
      projectId,
      (draft) => {
        if (!draft) {
          setRemoteLoaded(true)
          if (!hasLocalHydratedRef.current) {
            setDraftState("saved")
          }
          return
        }

        if (!hasLocalHydratedRef.current) {
          form.reset(draft.data)
          setDraftState("saved")
        }

        setRemoteLoaded(true)
      },
      () => {
        setDraftState("error")
      }
    )

    return () => unsubscribe()
  }, [form, projectId])

  React.useEffect(() => {
    if (!remoteLoaded) {
      return
    }

    writeLocalDraft(projectId, values)
    setDraftState("syncing")

    const timer = window.setTimeout(async () => {
      if (!user) {
        setDraftState("saved")
        return
      }

      try {
        await saveShiftReportBuilderDraftLatest({
          projectId,
          values,
          updatedBy: {
            uid: user.uid,
            fullName: userProfile?.fullName,
          },
        })
        setDraftState("saved")
      } catch (error) {
        console.error(error)
        setDraftState("error")
      }
    }, 900)

    return () => window.clearTimeout(timer)
  }, [projectId, remoteLoaded, user, userProfile?.fullName, values])

  const handleCopyPreview = React.useCallback(async () => {
    try {
      await navigator.clipboard.writeText(preview)
      toast.success("WhatsApp text copied")
    } catch {
      toast.error("Failed to copy preview")
    }
  }, [preview])

  const handleSaveMasterData = React.useCallback(async () => {
    if (!user) {
      toast.error("Please sign in to save master data")
      return
    }

    setSavingConfig(true)

    try {
      await saveShiftReportBuilderConfig({
        projectId,
        config: {
          employees: textareaToList(configForm.employeesText),
          products: textareaToList(configForm.productsText),
          roles: textareaToList(configForm.rolesText),
        },
        updatedBy: {
          uid: user.uid,
          fullName: userProfile?.fullName,
        },
      })
      toast.success("Master data updated")
      setMasterDataOpen(false)
    } catch (error) {
      console.error(error)
      toast.error("Failed to save master data")
    } finally {
      setSavingConfig(false)
    }
  }, [configForm.employeesText, configForm.productsText, configForm.rolesText, projectId, user, userProfile?.fullName])

  const totalAssignedPeople = React.useMemo(
    () => values.lines.reduce((sum, line) => sum + computeLineCounts(line).total, 0),
    [values.lines]
  )

  return (
    <div className="px-4 pb-20 pt-6 sm:px-6 lg:px-10 xl:pb-10">
      <ProjectDashboardHeader
        projectName={projectName}
        projectDescription={projectDescription}
        eyebrow="Reporting Workspace"
        iconElement={<ClipboardList className={cn("h-6 w-6", accent.text)} />}
        iconContainerClassName={cn(accent.bg, accent.border, "border")}
        rightContent={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="rounded-full capitalize">
              {draftState}
            </Badge>
            <Button variant="outline" onClick={() => setMasterDataOpen(true)}>
              <Database className="mr-2 h-4 w-4" />
              Master Data
            </Button>
            <Button variant="outline" className="hidden sm:flex xl:hidden" onClick={() => setPreviewOpen(true)}>
              <Clipboard className="mr-2 h-4 w-4" />
              Preview
            </Button>
            <Button className="hidden sm:inline-flex" onClick={handleCopyPreview}>
              <Copy className="mr-2 h-4 w-4" />
              Copy WA
            </Button>
          </div>
        }
      />

      <div className="mt-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Card className="border-border/70 py-0 gap-0">
          <CardContent className="p-3">
            <p className="text-xs text-muted-foreground">Total line</p>
            <p className="text-xl font-semibold">{values.lines.length}</p>
          </CardContent>
        </Card>
        <Card className="border-border/70 py-0 gap-0">
          <CardContent className="p-3">
            <p className="text-xs text-muted-foreground">Assigned people</p>
            <p className="text-xl font-semibold">{totalAssignedPeople}</p>
          </CardContent>
        </Card>
        <Card className="border-border/70 py-0 gap-0">
          <CardContent className="p-3">
            <p className="text-xs text-muted-foreground">Non-line</p>
            <p className="text-xl font-semibold">{values.allocations.length}</p>
          </CardContent>
        </Card>
        <Card className="border-border/70 py-0 gap-0">
          <CardContent className="p-3">
            <p className="text-xs text-muted-foreground">Absences</p>
            <p className="text-xl font-semibold">{values.absences.length}</p>
          </CardContent>
        </Card>
      </div>

      <Form {...form}>
        <form className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px] 2xl:grid-cols-[minmax(0,1fr)_440px]">
          <div className="space-y-6">
            <Card className="border-border/70 py-0 shadow-sm gap-0">
              <CardHeader className="p-4 sm:p-6">
                <CardTitle className="text-base sm:text-lg">Shift Header</CardTitle>
                <CardDescription>Isi identitas laporan sebelum menambah line.</CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-4 p-4 pt-0 sm:p-6 sm:pt-0 md:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="report-date">Tanggal</Label>
                  <Input id="report-date" type="date" {...form.register("date")} />
                </div>
                <div className="space-y-2">
                  <Label>Shift</Label>
                  <Select value={values.shift} onValueChange={(value) => form.setValue("shift", value as ShiftReportFormValues["shift"], { shouldDirty: true })}>
                    <SelectTrigger>
                      <SelectValue placeholder="Shift" />
                    </SelectTrigger>
                    <SelectContent>
                      {shiftOptions.map((shift) => (
                        <SelectItem key={shift} value={shift}>
                          {shift}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="crew">Crew / Regu</Label>
                  <Input id="crew" placeholder="A / B / C" {...form.register("crew")} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="start-time">Jam mulai</Label>
                  <Input id="start-time" type="time" {...form.register("startTime")} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="end-time">Jam selesai</Label>
                  <Input id="end-time" type="time" {...form.register("endTime")} />
                </div>
                <div className="space-y-2">
                  <Label>Format output</Label>
                  <Select value={values.outputStyle} onValueChange={(value) => form.setValue("outputStyle", value as ShiftReportFormValues["outputStyle"], { shouldDirty: true })}>
                    <SelectTrigger>
                      <SelectValue placeholder="Pilih format" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="classic">Classic</SelectItem>
                      <SelectItem value="compact">Compact</SelectItem>
                      <SelectItem value="minimal">Minimal</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            <div className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-lg font-semibold">Line Blocks</h2>
                  <p className="text-sm text-muted-foreground">Tambah line sebanyak yang dibutuhkan untuk satu shift.</p>
                </div>
                <Button type="button" className="hidden sm:inline-flex" onClick={() => linesFieldArray.append(createLine())}>
                  <Plus className="mr-2 h-4 w-4" />
                  Add Line
                </Button>
              </div>

              {linesFieldArray.fields.map((field, index) => (
                <LineEditor
                  key={field.id}
                  form={form}
                  index={index}
                  lineId={field.id}
                  onRemove={() => linesFieldArray.remove(index)}
                   onDuplicateAssignment={(lineIndex) => {
                     const currentAssignments = form.getValues(`lines.${lineIndex}.assignments`) ?? []
                     const lastCategory = currentAssignments[currentAssignments.length - 1]?.category ?? "HT"
                     const nextAssignments = [...currentAssignments, createAssignment(lastCategory)]
                     form.setValue(`lines.${lineIndex}.assignments`, nextAssignments, { shouldDirty: true })
                   }}
                  products={config.products}
                  roles={config.roles}
                  employees={config.employees}
                />
              ))}
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <Card className="border-border/70 py-0 shadow-sm gap-0">
                <CardHeader className="p-4 sm:p-6">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <CardTitle className="text-base sm:text-lg">Non-Line Allocation</CardTitle>
                      <CardDescription>Untuk checker, refill, tempel sticker, dan tugas non-line lainnya.</CardDescription>
                    </div>
                    <Button type="button" variant="outline" size="sm" onClick={() => allocationsFieldArray.append(createAllocation())}>
                      <Plus className="mr-2 h-4 w-4" />
                      Add
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 p-4 pt-0 sm:p-6 sm:pt-0">
                  {allocationsFieldArray.fields.length === 0 && (
                    <div className="rounded-2xl border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
                      Belum ada alokasi non-line.
                    </div>
                  )}
                  {allocationsFieldArray.fields.map((field, index) => {
                    const allocation = values.allocations[index]
                    return (
                      <div key={field.id} className="rounded-2xl border border-border/70 bg-background p-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-medium">Allocation {index + 1}</p>
                          <Button type="button" variant="ghost" size="icon" onClick={() => allocationsFieldArray.remove(index)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                        <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_140px]">
                          <div className="space-y-2">
                            <Label htmlFor={`${field.id}-label`}>Task / Role</Label>
                            <Input id={`${field.id}-label`} placeholder="Checker / Refill / Tempel Sticker" {...form.register(`allocations.${index}.label`)} />
                          </div>
                          <div className="space-y-2">
                            <Label>Category</Label>
                            <Select value={allocation?.category || "HK"} onValueChange={(value) => form.setValue(`allocations.${index}.category`, value as ShiftCategory, { shouldDirty: true })}>
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {categoryOptions.map((category) => (
                                  <SelectItem key={category} value={category}>
                                    {category}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                        <div className="mt-3 space-y-2">
                          <Label htmlFor={`${field.id}-people`}>People</Label>
                           <Textarea id={`${field.id}-people`} rows={2} placeholder="Nama dipisah koma atau baris baru" {...form.register(`allocations.${index}.peopleText`)} />
                          <InlineSuggestions
                            items={config.employees}
                            onPick={(value) => {
                              const current = allocation?.peopleText?.trim() ?? ""
                              form.setValue(`allocations.${index}.peopleText`, current ? `${current}, ${value}` : value, { shouldDirty: true })
                            }}
                          />
                          <PeopleTokens value={allocation?.peopleText ?? ""} />
                        </div>
                      </div>
                    )
                  })}
                </CardContent>
              </Card>

              <Card className="border-border/70 py-0 shadow-sm gap-0">
                <CardHeader className="p-4 sm:p-6">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <CardTitle className="text-base sm:text-lg">Absences</CardTitle>
                      <CardDescription>Catat cuti, izin, sakit, atau HL rolling off.</CardDescription>
                    </div>
                    <Button type="button" variant="outline" size="sm" onClick={() => absencesFieldArray.append(createAbsence())}>
                      <Plus className="mr-2 h-4 w-4" />
                      Add
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 p-4 pt-0 sm:p-6 sm:pt-0">
                  {absencesFieldArray.fields.length === 0 && (
                    <div className="rounded-2xl border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
                      Belum ada data absensi.
                    </div>
                  )}
                  {absencesFieldArray.fields.map((field, index) => {
                    const absence = values.absences[index]
                    return (
                      <div key={field.id} className="rounded-2xl border border-border/70 bg-background p-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-medium">Absence {index + 1}</p>
                          <Button type="button" variant="ghost" size="icon" onClick={() => absencesFieldArray.remove(index)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                        <div className="mt-3 grid gap-3 sm:grid-cols-[140px_minmax(0,1fr)]">
                          <div className="space-y-2">
                            <Label>Reason</Label>
                            <Select value={absence?.reason || "Cuti"} onValueChange={(value) => form.setValue(`absences.${index}.reason`, value, { shouldDirty: true })}>
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {absenceReasonOptions.map((reason) => (
                                  <SelectItem key={reason} value={reason}>
                                    {reason}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor={`${field.id}-people`}>People</Label>
                             <Textarea id={`${field.id}-people`} rows={2} placeholder="Nama dipisah koma atau baris baru" {...form.register(`absences.${index}.peopleText`)} />
                            <InlineSuggestions
                              items={config.employees}
                              onPick={(value) => {
                                const current = absence?.peopleText?.trim() ?? ""
                                form.setValue(`absences.${index}.peopleText`, current ? `${current}, ${value}` : value, { shouldDirty: true })
                              }}
                            />
                            <PeopleTokens value={absence?.peopleText ?? ""} />
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </CardContent>
              </Card>
            </div>

              <Card className="border-border/70 py-0 shadow-sm gap-0">
              <CardHeader className="p-4 sm:p-6">
                <CardTitle className="text-base sm:text-lg">Catatan Shift</CardTitle>
                <CardDescription>Gunakan untuk kendala umum, follow up, atau handover notes.</CardDescription>
              </CardHeader>
              <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
                <Textarea rows={6} placeholder="Tambahkan catatan akhir shift..." {...form.register("notes")} />
              </CardContent>
            </Card>
          </div>

          <div className="hidden xl:block">
            <PreviewPanel preview={preview} values={values} draftState={draftState} />
          </div>
        </form>
      </Form>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/80 xl:hidden">
        <div className="mx-auto flex max-w-4xl items-center gap-2">
          <Button type="button" variant="outline" className="h-11 flex-1" onClick={() => setPreviewOpen(true)}>
            <Clipboard className="mr-2 h-4 w-4" />
            Preview
          </Button>
          <Button type="button" variant="outline" className="h-11 flex-1" onClick={() => linesFieldArray.append(createLine())}>
            <Plus className="mr-2 h-4 w-4" />
            Add Line
          </Button>
          <Button type="button" className="h-11 flex-1" onClick={handleCopyPreview}>
            <Copy className="mr-2 h-4 w-4" />
            Copy WA
          </Button>
        </div>
      </div>

      <Sheet open={previewOpen} onOpenChange={setPreviewOpen}>
        <SheetContent side="bottom" className="h-[88svh] overflow-y-auto rounded-t-3xl px-0">
          <SheetHeader className="px-4 text-left sm:px-6">
            <SheetTitle>WhatsApp Preview</SheetTitle>
            <SheetDescription>Preview penuh untuk cek sebelum copy.</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-24 sm:px-6">
            <PreviewPanel preview={preview} values={values} draftState={draftState} />
          </div>
          <SheetFooter className="sticky bottom-0 border-t border-border bg-background/95 px-4 py-3 sm:px-6">
            <Button onClick={handleCopyPreview}>
              <Copy className="mr-2 h-4 w-4" />
              Copy WhatsApp Text
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Sheet open={masterDataOpen} onOpenChange={setMasterDataOpen}>
        <SheetContent side="bottom" className="h-[90svh] overflow-y-auto rounded-t-3xl px-0 md:mx-auto md:max-w-3xl">
          <SheetHeader className="px-4 text-left sm:px-6">
            <SheetTitle>Master Data</SheetTitle>
            <SheetDescription>
              Simpan daftar employee, product, dan role agar input mobile lebih cepat.
            </SheetDescription>
          </SheetHeader>
          <div className="space-y-5 px-4 pb-24 sm:px-6">
            <Card className="border-border/70 py-0 gap-0">
              <CardHeader className="p-4 sm:p-6">
                <CardTitle className="text-base">Employees</CardTitle>
                <CardDescription>Satu nama per baris atau pisahkan dengan koma.</CardDescription>
              </CardHeader>
              <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
                <Textarea
                  rows={8}
                  value={configForm.employeesText}
                  onChange={(event) => setConfigForm((current) => ({ ...current, employeesText: event.target.value }))}
                />
              </CardContent>
            </Card>
            <Card className="border-border/70 py-0 gap-0">
              <CardHeader className="p-4 sm:p-6">
                <CardTitle className="text-base">Products</CardTitle>
                <CardDescription>Dipakai sebagai quick-pick saat mengisi line.</CardDescription>
              </CardHeader>
              <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
                <Textarea
                  rows={6}
                  value={configForm.productsText}
                  onChange={(event) => setConfigForm((current) => ({ ...current, productsText: event.target.value }))}
                />
              </CardContent>
            </Card>
            <Card className="border-border/70 py-0 gap-0">
              <CardHeader className="p-4 sm:p-6">
                <CardTitle className="text-base">Roles</CardTitle>
                <CardDescription>Tambahkan role gabungan seperti Feeder + Sortir jika perlu.</CardDescription>
              </CardHeader>
              <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
                <Textarea
                  rows={6}
                  value={configForm.rolesText}
                  onChange={(event) => setConfigForm((current) => ({ ...current, rolesText: event.target.value }))}
                />
              </CardContent>
            </Card>
          </div>
          <SheetFooter className="border-t border-border bg-background/95 px-4 py-3 sm:px-6">
            <Button variant="outline" onClick={() => setMasterDataOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveMasterData} disabled={savingConfig}>
              {savingConfig ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Database className="mr-2 h-4 w-4" />}
              Save Master Data
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  )
}
