"use client"

import * as React from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm, useWatch } from "react-hook-form"
import { toast } from "sonner"

import { submitAparInspection, type AparInspectionFormValues } from "@/features/apar-management/data/events-firestore"
import { deriveInspectionResult, getFailedChecklistCategories } from "@/features/apar-management/lib/checklist"
import { APAR_CHECKLIST_KEYS, APAR_CHECKLIST_LABELS } from "@/features/apar-management/model/constants"
import { inspectionFormSchema } from "@/features/apar-management/model/schema"
import type { AparActor, AparAsset, AparChecklist } from "@/features/apar-management/model/types"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Textarea } from "@/components/ui/textarea"

type InspectionFormProps = {
  projectId: string
  actor: AparActor | null
  asset: AparAsset
  open: boolean
  onOpenChange: (open: boolean) => void
}

const allOkChecklist: AparChecklist = Object.fromEntries(APAR_CHECKLIST_KEYS.map((key) => [key, "OK"])) as AparChecklist

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Gagal menyimpan inspeksi"
}

export function InspectionForm({ projectId, actor, asset, open, onOpenChange }: InspectionFormProps) {
  const form = useForm<AparInspectionFormValues>({
    resolver: zodResolver(inspectionFormSchema),
    defaultValues: { area: asset.currentArea, location: asset.currentLocation, checklist: allOkChecklist, description: "", temporaryAction: "" },
  })
  const checklist = useWatch({ control: form.control, name: "checklist" })
  const result = deriveInspectionResult(checklist)
  const failedCategories = getFailedChecklistCategories(checklist)

  React.useEffect(() => {
    if (open) form.reset({ area: asset.currentArea, location: asset.currentLocation, checklist: allOkChecklist, description: "", temporaryAction: "" })
  }, [asset, form, open])

  async function onSubmit(values: AparInspectionFormValues) {
    if (!actor) return toast.error("Sesi pengguna belum siap")
    try {
      const response = await submitAparInspection({ projectId, aparId: asset.aparId, values, actor })
      toast.success(response.findingId ? "Inspeksi N.OK dan temuan dibuka" : "Inspeksi tersimpan")
      onOpenChange(false)
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>Inspeksi {asset.aparId}</DialogTitle><DialogDescription>{asset.currentArea} - {asset.currentLocation}</DialogDescription></DialogHeader>
        <Form {...form}>
          <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
            <div className="rounded-lg border p-4"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium">Hasil inspeksi</p><Badge variant="outline" className={result === "OK" ? "border-emerald-200 bg-emerald-500/10 text-emerald-700" : "border-rose-200 bg-rose-500/10 text-rose-700"}>Hasil: {result}</Badge></div>{failedCategories.length > 0 ? <p className="mt-2 text-sm text-rose-700">N.OK: {failedCategories.map((key) => APAR_CHECKLIST_LABELS[key]).join(", ")}</p> : <p className="mt-2 text-sm text-emerald-700">Semua pemeriksaan memenuhi kondisi OK.</p>}</div>
            <div className="space-y-3">{APAR_CHECKLIST_KEYS.map((key) => <FormField key={key} control={form.control} name={`checklist.${key}`} render={({ field }) => <FormItem className="rounded-lg border p-3"><FormLabel>{APAR_CHECKLIST_LABELS[key]}</FormLabel><FormControl><RadioGroup className="mt-2 flex gap-4" value={field.value} onValueChange={field.onChange}><div className="flex items-center gap-2"><RadioGroupItem value="OK" id={`${key}-ok`} /><label htmlFor={`${key}-ok`} className="text-sm">OK</label></div><div className="flex items-center gap-2"><RadioGroupItem value="N.OK" id={`${key}-nok`} /><label htmlFor={`${key}-nok`} className="text-sm text-rose-700">N.OK</label></div></RadioGroup></FormControl><FormMessage /></FormItem>} />)}</div>
            {result === "N.OK" ? <FormField control={form.control} name="description" render={({ field }) => <FormItem><FormLabel>Deskripsi temuan</FormLabel><FormControl><Textarea rows={3} placeholder="Jelaskan kondisi yang tidak memenuhi" {...field} /></FormControl><FormMessage /></FormItem>} /> : null}
            <FormField control={form.control} name="temporaryAction" render={({ field }) => <FormItem><FormLabel>Tindakan sementara (opsional)</FormLabel><FormControl><Textarea rows={2} placeholder="Tindakan pengamanan sementara" {...field} /></FormControl><FormMessage /></FormItem>} />
            <DialogFooter><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Batal</Button><Button type="submit" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting ? "Menyimpan..." : "Simpan inspeksi"}</Button></DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
