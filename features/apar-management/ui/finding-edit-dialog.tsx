"use client"

import * as React from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { toast } from "sonner"

import { updateAparFinding, type AparFindingUpdateValues } from "@/features/apar-management/data/findings-firestore"
import { APAR_FINDING_CATEGORIES, APAR_FINDING_CATEGORY_LABELS } from "@/features/apar-management/model/constants"
import { reportFormSchema } from "@/features/apar-management/model/schema"
import type { AparActor, AparFinding, AparFindingCategory } from "@/features/apar-management/model/types"
import { useAparAreaConfigs } from "@/features/apar-management/hooks/use-apar-area-configs"
import { useRole } from "@/lib/hooks/use-role"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"

type FindingEditDialogProps = { projectId: string; actor: AparActor | null; finding: AparFinding | null; open: boolean; onOpenChange: (open: boolean) => void }
function errorMessage(error: unknown): string { return error instanceof Error ? error.message : "Gagal menyimpan temuan" }

export function FindingEditDialog({ projectId, actor, finding, open, onOpenChange }: FindingEditDialogProps) {
  const { activeAreas: APAR_AREAS } = useAparAreaConfigs(projectId)
  const { isAdmin } = useRole()
  const form = useForm<AparFindingUpdateValues>({ resolver: zodResolver(reportFormSchema), defaultValues: { area: "", location: "", categories: [], description: "", temporaryAction: "" } })
  const idPrefix = React.useId()
  const previousOpen = React.useRef(false)
  const findingAreaOptions = finding && !APAR_AREAS.includes(finding.area) ? [finding.area, ...APAR_AREAS] : APAR_AREAS
  React.useEffect(() => { if (open && !previousOpen.current && finding) form.reset({ area: finding.area, location: finding.location, categories: finding.categories, description: finding.description, temporaryAction: finding.temporaryAction }); previousOpen.current = open }, [finding, form, open])
  async function onSubmit(values: AparFindingUpdateValues) {
    if (!actor || !finding) return toast.error("Sesi pengguna belum siap")
    if (!isAdmin && finding.openedBy !== actor.uid) return toast.error("Hanya pemilik atau admin")
    try { await updateAparFinding({ projectId, findingId: finding.id, values, actor }); toast.success("Temuan diperbarui"); onOpenChange(false) } catch (error) { toast.error(errorMessage(error)) }
  }
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl" showCloseButton={!form.formState.isSubmitting} onInteractOutside={(event) => { if (form.formState.isSubmitting) event.preventDefault() }} onEscapeKeyDown={(event) => { if (form.formState.isSubmitting) event.preventDefault() }}><DialogHeader><DialogTitle>Ubah temuan {finding?.findingNumber}</DialogTitle><DialogDescription>Perubahan ikut memperbarui aktivitas sumber.</DialogDescription></DialogHeader><Form {...form}><form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}><div className="grid gap-4 sm:grid-cols-2"><FormField control={form.control} name="area" render={({ field }) => <FormItem><FormLabel>Area</FormLabel><Select value={field.value} onValueChange={field.onChange}><FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl><SelectContent>{findingAreaOptions.map((area) => <SelectItem key={area} value={area}>{area}</SelectItem>)}</SelectContent></Select><FormMessage /></FormItem>} /><FormField control={form.control} name="location" render={({ field }) => <FormItem><FormLabel>Lokasi</FormLabel><FormControl><Input autoComplete="off" {...field} /></FormControl><FormMessage /></FormItem>} /></div><FormField control={form.control} name="categories" render={({ field }) => <FormItem><FormLabel>Kategori temuan</FormLabel><div className="grid gap-2 sm:grid-cols-2">{APAR_FINDING_CATEGORIES.map((key) => <label key={key} htmlFor={`${idPrefix}-${key}`} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm"><Checkbox id={`${idPrefix}-${key}`} checked={field.value.includes(key)} onCheckedChange={(checked) => field.onChange(checked ? [...field.value, key] : field.value.filter((value: AparFindingCategory) => value !== key))} />{APAR_FINDING_CATEGORY_LABELS[key]}</label>)}</div><FormMessage /></FormItem>} /><FormField control={form.control} name="description" render={({ field }) => <FormItem><FormLabel>Deskripsi temuan</FormLabel><FormControl><Textarea rows={3} maxLength={1000} {...field} /></FormControl><FormMessage /></FormItem>} /><FormField control={form.control} name="temporaryAction" render={({ field }) => <FormItem><FormLabel>Tindakan sementara</FormLabel><FormControl><Textarea rows={2} maxLength={1000} {...field} /></FormControl><FormMessage /></FormItem>} /><DialogFooter><Button className="min-h-11" type="button" variant="outline" disabled={form.formState.isSubmitting} onClick={() => onOpenChange(false)}>Batal</Button><Button className="min-h-11" type="submit" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting ? "Menyimpan..." : "Simpan perubahan"}</Button></DialogFooter></form></Form></DialogContent></Dialog>
}
