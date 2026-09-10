"use client"

import * as React from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { toast } from "sonner"

import { submitAparReport, type AparReportFormValues } from "@/features/apar-management/data/events-firestore"
import { useAparAreaConfigs } from "@/features/apar-management/hooks/use-apar-area-configs"
import { APAR_FINDING_CATEGORIES, APAR_FINDING_CATEGORY_LABELS } from "@/features/apar-management/model/constants"
import { reportFormSchema } from "@/features/apar-management/model/schema"
import type { AparActor, AparAsset, AparFindingCategory } from "@/features/apar-management/model/types"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"

type ReportFormProps = { projectId: string; actor: AparActor | null; asset: AparAsset; open: boolean; onOpenChange: (open: boolean) => void }

function errorMessage(error: unknown): string { return error instanceof Error ? error.message : "Gagal mengirim laporan" }

export function ReportForm({ projectId, actor, asset, open, onOpenChange }: ReportFormProps) {
  const { activeAreas } = useAparAreaConfigs(projectId)
  const form = useForm<AparReportFormValues>({ resolver: zodResolver(reportFormSchema), defaultValues: { area: asset.currentArea, location: asset.currentLocation, categories: [], description: "", temporaryAction: "" } })
  const categoryIdPrefix = React.useId()
  const previousOpen = React.useRef(false)
  const areaOptions = activeAreas.includes(asset.currentArea) ? activeAreas : [asset.currentArea, ...activeAreas]

  React.useEffect(() => {
    if (open && !previousOpen.current) form.reset({ area: asset.currentArea, location: asset.currentLocation, categories: [], description: "", temporaryAction: "" })
    previousOpen.current = open
  }, [asset.currentArea, asset.currentLocation, form, open])

  async function onSubmit(values: AparReportFormValues) {
    if (!actor) return toast.error("Sesi pengguna belum siap")
    try {
      await submitAparReport({ projectId, serialNumber: asset.serialNumber, values, actor })
      toast.success("Laporan dan temuan tersimpan")
      onOpenChange(false)
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl" showCloseButton={!form.formState.isSubmitting} onInteractOutside={(event) => { if (form.formState.isSubmitting) event.preventDefault() }} onEscapeKeyDown={(event) => { if (form.formState.isSubmitting) event.preventDefault() }}>
        <DialogHeader><DialogTitle>Laporkan temuan {asset.serialNumber}</DialogTitle><DialogDescription>{asset.currentArea} - {asset.currentLocation}</DialogDescription></DialogHeader>
        <Form {...form}>
          <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
            <div className="rounded-lg border border-amber-200 bg-amber-500/5 p-3 text-sm text-amber-800">Laporan ini tidak mengubah jadwal inspeksi berkala.</div>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField control={form.control} name="area" render={({ field }) => <FormItem><FormLabel>Area temuan</FormLabel><Select value={field.value} onValueChange={field.onChange}><FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl><SelectContent>{areaOptions.map((area) => <SelectItem key={area} value={area}>{area}</SelectItem>)}</SelectContent></Select><FormMessage /></FormItem>} />
              <FormField control={form.control} name="location" render={({ field }) => <FormItem><FormLabel>Lokasi temuan</FormLabel><FormControl><Input autoComplete="off" placeholder="Contoh: Lab QC" {...field} /></FormControl><FormMessage /></FormItem>} />
            </div>
            <FormField control={form.control} name="categories" render={({ field }) => <FormItem><FormLabel>Kategori temuan</FormLabel><div className="grid gap-2 sm:grid-cols-2">{APAR_FINDING_CATEGORIES.map((key) => { const id = `${categoryIdPrefix}-${key}`; return <label key={key} htmlFor={id} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm"><Checkbox id={id} checked={field.value.includes(key)} onCheckedChange={(checked) => field.onChange(checked ? [...field.value, key] : field.value.filter((value: AparFindingCategory) => value !== key))} />{APAR_FINDING_CATEGORY_LABELS[key]}</label> })}</div><FormMessage /></FormItem>} />
            <FormField control={form.control} name="description" render={({ field }) => <FormItem><div className="flex items-baseline justify-between gap-2"><FormLabel>Deskripsi</FormLabel><span className="text-muted-foreground text-xs">{field.value.length}/1000</span></div><FormControl><Textarea rows={3} maxLength={1000} placeholder="Jelaskan temuan" {...field} /></FormControl><FormMessage /></FormItem>} />
            <FormField control={form.control} name="temporaryAction" render={({ field }) => <FormItem><div className="flex items-baseline justify-between gap-2"><FormLabel>Tindakan sementara</FormLabel><span className="text-muted-foreground text-xs">{field.value.length}/1000</span></div><FormControl><Textarea rows={2} maxLength={1000} placeholder="Tindakan pengamanan sementara" {...field} /></FormControl><FormMessage /></FormItem>} />
            <DialogFooter><Button className="min-h-11" type="button" variant="outline" disabled={form.formState.isSubmitting} onClick={() => onOpenChange(false)}>Batal</Button><Button className="min-h-11" type="submit" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting ? "Mengirim..." : "Kirim laporan"}</Button></DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
