"use client"

import * as React from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { toast } from "sonner"

import { updateAparEvent, type AparInspectionFormValues, type AparReportFormValues } from "@/features/apar-management/data/events-firestore"
import { APAR_CHECKLIST_KEYS, APAR_CHECKLIST_LABELS, APAR_FINDING_CATEGORIES, APAR_FINDING_CATEGORY_LABELS } from "@/features/apar-management/model/constants"
import { inspectionFormSchema, reportFormSchema } from "@/features/apar-management/model/schema"
import type { AparActor, AparChecklist, AparEvent, AparFindingCategory } from "@/features/apar-management/model/types"
import { useAparAreaConfigs } from "@/features/apar-management/hooks/use-apar-area-configs"
import { useRole } from "@/lib/hooks/use-role"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"

type EventEditDialogProps = { projectId: string; actor: AparActor | null; event: AparEvent | null; open: boolean; onOpenChange: (open: boolean) => void }

const allOkChecklist: AparChecklist = Object.fromEntries(APAR_CHECKLIST_KEYS.map((key) => [key, "OK"])) as AparChecklist

function errorMessage(error: unknown): string { return error instanceof Error ? error.message : "Gagal menyimpan aktivitas" }

async function saveEvent(projectId: string, actor: AparActor | null, isAdmin: boolean, event: AparEvent, values: AparInspectionFormValues | AparReportFormValues, onOpenChange: (open: boolean) => void) {
  if (!actor || !event.id) return toast.error("Sesi pengguna belum siap")
  if (!isAdmin && event.actor.uid !== actor.uid) return toast.error("Hanya pemilik atau admin")
  try {
    await updateAparEvent({ projectId, eventId: event.id, values, actor })
    toast.success("Aktivitas diperbarui")
    onOpenChange(false)
  } catch (error) {
    toast.error(errorMessage(error))
  }
}

function InspectionEventEditDialog({ projectId, actor, event, open, onOpenChange }: EventEditDialogProps & { event: AparEvent }) {
  const { isAdmin } = useRole()
  const { activeAreas: APAR_AREAS } = useAparAreaConfigs(projectId)
  const form = useForm<AparInspectionFormValues>({ resolver: zodResolver(inspectionFormSchema), defaultValues: { area: "", location: "", checklist: allOkChecklist, description: "", temporaryAction: "", grossWeightKg: undefined, pressurePsi: undefined } })
  const idPrefix = React.useId()
  const previousOpen = React.useRef(false)
  const eventAreaOptions = APAR_AREAS.includes(event.area) ? APAR_AREAS : [event.area, ...APAR_AREAS]
  React.useEffect(() => {
    if (open && !previousOpen.current) form.reset({ area: event.area, location: event.location, checklist: event.checklist ?? allOkChecklist, description: event.description ?? "", temporaryAction: event.temporaryAction ?? "", grossWeightKg: event.grossWeightKg ?? ("" as unknown as number), pressurePsi: event.pressurePsi ?? undefined })
    previousOpen.current = open
  }, [event, form, open])
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl" showCloseButton={!form.formState.isSubmitting} onInteractOutside={(event) => { if (form.formState.isSubmitting) event.preventDefault() }} onEscapeKeyDown={(event) => { if (form.formState.isSubmitting) event.preventDefault() }}><DialogHeader><DialogTitle>Ubah inspeksi {event.serialNumber}</DialogTitle><DialogDescription>Perbarui hasil dan detail inspeksi.</DialogDescription></DialogHeader><Form {...form}><form className="space-y-4" onSubmit={form.handleSubmit((values) => saveEvent(projectId, actor, isAdmin, event, values, onOpenChange))}><div className="grid gap-4 sm:grid-cols-2"><FormField control={form.control} name="area" render={({ field }) => <FormItem><FormLabel>Area</FormLabel><Select value={field.value} onValueChange={field.onChange}><FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl><SelectContent>{eventAreaOptions.map((area) => <SelectItem key={area} value={area}>{area}</SelectItem>)}</SelectContent></Select><FormMessage /></FormItem>} /><FormField control={form.control} name="location" render={({ field }) => <FormItem><FormLabel>Lokasi</FormLabel><FormControl><Input autoComplete="off" {...field} /></FormControl><FormMessage /></FormItem>} /></div>{APAR_CHECKLIST_KEYS.map((key) => <FormField key={key} control={form.control} name={`checklist.${key}`} render={({ field }) => <FormItem className="rounded-lg border p-3"><FormLabel>{APAR_CHECKLIST_LABELS[key]}</FormLabel><FormControl><RadioGroup className="mt-2 grid grid-cols-2 gap-2" value={field.value} onValueChange={field.onChange}>{(["OK", "N.OK"] as const).map((value) => <label key={value} htmlFor={`${idPrefix}-${key}-${value}`} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm"><RadioGroupItem value={value} id={`${idPrefix}-${key}-${value}`} />{value}</label>)}</RadioGroup></FormControl><FormMessage /></FormItem>} />)}<FormField control={form.control} name="description" render={({ field }) => <FormItem><FormLabel>Deskripsi temuan</FormLabel><FormControl><Textarea rows={3} maxLength={1000} {...field} value={field.value ?? ""} /></FormControl><FormMessage /></FormItem>} /><FormField control={form.control} name="temporaryAction" render={({ field }) => <FormItem><FormLabel>Tindakan sementara</FormLabel><FormControl><Textarea rows={2} maxLength={1000} {...field} /></FormControl><FormMessage /></FormItem>} /><div className="grid gap-4 sm:grid-cols-2"><FormField control={form.control} name="grossWeightKg" render={({ field }) => <FormItem><FormLabel>Berat Brutto (kg, opsional)</FormLabel><FormControl><Input type="number" inputMode="decimal" step="0.01" {...field} value={field.value ?? ""} onChange={(input) => field.onChange(input.target.value === "" ? undefined : input.target.value)} /></FormControl><FormMessage /></FormItem>} /><FormField control={form.control} name="pressurePsi" render={({ field }) => <FormItem><FormLabel>Tekanan Tabung (PSI)</FormLabel><FormControl><Input type="number" inputMode="numeric" min="1" max="1000" {...field} value={field.value ?? ""} onChange={(input) => field.onChange(input.target.value === "" ? undefined : input.target.value)} /></FormControl><FormMessage /></FormItem>} /></div><DialogFooter><DialogButtons submitting={form.formState.isSubmitting} onCancel={() => onOpenChange(false)} /></DialogFooter></form></Form></DialogContent></Dialog>
}

function ReportEventEditDialog({ projectId, actor, event, open, onOpenChange }: EventEditDialogProps & { event: AparEvent }) {
  const { isAdmin } = useRole()
  const { activeAreas: APAR_AREAS } = useAparAreaConfigs(projectId)
  const form = useForm<AparReportFormValues>({ resolver: zodResolver(reportFormSchema), defaultValues: { area: "", location: "", categories: [], description: "", temporaryAction: "" } })
  const idPrefix = React.useId()
  const previousOpen = React.useRef(false)
  const eventAreaOptions = APAR_AREAS.includes(event.area) ? APAR_AREAS : [event.area, ...APAR_AREAS]
  React.useEffect(() => { if (open && !previousOpen.current) form.reset({ area: event.area, location: event.location, categories: event.categories ?? [], description: event.description ?? "", temporaryAction: event.temporaryAction ?? "" }); previousOpen.current = open }, [event, form, open])
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl" showCloseButton={!form.formState.isSubmitting} onInteractOutside={(event) => { if (form.formState.isSubmitting) event.preventDefault() }} onEscapeKeyDown={(event) => { if (form.formState.isSubmitting) event.preventDefault() }}><DialogHeader><DialogTitle>Ubah laporan {event.serialNumber}</DialogTitle><DialogDescription>Perbarui detail temuan lapangan.</DialogDescription></DialogHeader><Form {...form}><form className="space-y-4" onSubmit={form.handleSubmit((values) => saveEvent(projectId, actor, isAdmin, event, values, onOpenChange))}><div className="grid gap-4 sm:grid-cols-2"><FormField control={form.control} name="area" render={({ field }) => <FormItem><FormLabel>Area</FormLabel><Select value={field.value} onValueChange={field.onChange}><FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl><SelectContent>{eventAreaOptions.map((area) => <SelectItem key={area} value={area}>{area}</SelectItem>)}</SelectContent></Select><FormMessage /></FormItem>} /><FormField control={form.control} name="location" render={({ field }) => <FormItem><FormLabel>Lokasi</FormLabel><FormControl><Input autoComplete="off" {...field} /></FormControl><FormMessage /></FormItem>} /></div><FormField control={form.control} name="categories" render={({ field }) => <FormItem><FormLabel>Kategori temuan</FormLabel><div className="grid gap-2 sm:grid-cols-2">{APAR_FINDING_CATEGORIES.map((key) => <label key={key} htmlFor={`${idPrefix}-${key}`} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm"><Checkbox id={`${idPrefix}-${key}`} checked={field.value.includes(key)} onCheckedChange={(checked) => field.onChange(checked ? [...field.value, key] : field.value.filter((value: AparFindingCategory) => value !== key))} />{APAR_FINDING_CATEGORY_LABELS[key]}</label>)}</div><FormMessage /></FormItem>} /><FormField control={form.control} name="description" render={({ field }) => <FormItem><FormLabel>Deskripsi temuan</FormLabel><FormControl><Textarea rows={3} maxLength={1000} {...field} /></FormControl><FormMessage /></FormItem>} /><FormField control={form.control} name="temporaryAction" render={({ field }) => <FormItem><FormLabel>Tindakan sementara</FormLabel><FormControl><Textarea rows={2} maxLength={1000} {...field} /></FormControl><FormMessage /></FormItem>} /><DialogFooter><DialogButtons submitting={form.formState.isSubmitting} onCancel={() => onOpenChange(false)} /></DialogFooter></form></Form></DialogContent></Dialog>
}

function DialogButtons({ submitting, onCancel }: { submitting: boolean; onCancel: () => void }) { return <><Button className="min-h-11" type="button" variant="outline" disabled={submitting} onClick={onCancel}>Batal</Button><Button className="min-h-11" type="submit" disabled={submitting}>{submitting ? "Menyimpan..." : "Simpan perubahan"}</Button></> }

export function EventEditDialog(props: EventEditDialogProps) {
  if (!props.event || (props.event.type !== "inspection" && props.event.type !== "report")) return null
  return props.event.type === "inspection" ? <InspectionEventEditDialog {...props} event={props.event} /> : <ReportEventEditDialog {...props} event={props.event} />
}
