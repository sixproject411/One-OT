"use client"

import * as React from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm, useWatch } from "react-hook-form"
import { toast } from "sonner"

import { submitAparInspection, type AparInspectionFormValues } from "@/features/apar-management/data/events-firestore"
import { deriveInspectionResult, getFailedChecklistCategories } from "@/features/apar-management/lib/checklist"
import { APAR_CHECKLIST_KEYS, APAR_CHECKLIST_LABELS } from "@/features/apar-management/model/constants"
import { getExpiryRemaining } from "@/features/apar-management/model/expiry"
import { inspectionFormSchema } from "@/features/apar-management/model/schema"
import type { AparActor, AparAsset, AparChecklist } from "@/features/apar-management/model/types"
import { useAparAreaConfigs } from "@/features/apar-management/hooks/use-apar-area-configs"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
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
  const { activeAreas } = useAparAreaConfigs(projectId)
  const form = useForm<AparInspectionFormValues>({
    resolver: zodResolver(inspectionFormSchema),
    defaultValues: { area: asset.currentArea, location: asset.currentLocation, checklist: allOkChecklist, description: "", temporaryAction: "", grossWeightKg: undefined, pressurePsi: undefined },
  })
  const checklist = useWatch({ control: form.control, name: "checklist" })
  const grossWeightKgInput = useWatch({ control: form.control, name: "grossWeightKg" }) as unknown as number | string | undefined
  const checklistIdPrefix = React.useId()
  const result = deriveInspectionResult(checklist)
  const failedCategories = getFailedChecklistCategories(checklist)
  const parsedGross = typeof grossWeightKgInput === "string" ? Number(grossWeightKgInput) : (grossWeightKgInput as number | undefined)
  const netWeightKg = asset.emptyWeightKg != null && parsedGross != null && Number.isFinite(parsedGross) && parsedGross > 0 ? Math.round((parsedGross - asset.emptyWeightKg) * 100) / 100 : null

  const previousOpen = React.useRef(false)
  const areaOptions = activeAreas.includes(asset.currentArea) ? activeAreas : [asset.currentArea, ...activeAreas]
  React.useEffect(() => {
    if (open && !previousOpen.current) form.reset({ area: asset.currentArea, location: asset.currentLocation, checklist: allOkChecklist, description: "", temporaryAction: "", grossWeightKg: undefined, pressurePsi: undefined })
    previousOpen.current = open
  }, [asset.currentArea, asset.currentLocation, form, open])

  async function onSubmit(values: AparInspectionFormValues) {
    if (!actor) return toast.error("Sesi pengguna belum siap")
    try {
      const response = await submitAparInspection({ projectId, serialNumber: asset.serialNumber, values, actor })
      toast.success(response.findingId ? "Inspeksi N.OK dan temuan dibuka" : "Inspeksi tersimpan")
      onOpenChange(false)
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"
        showCloseButton={!form.formState.isSubmitting}
        onInteractOutside={(event) => { if (form.formState.isSubmitting) event.preventDefault() }}
        onEscapeKeyDown={(event) => { if (form.formState.isSubmitting) event.preventDefault() }}
      >
        <DialogHeader><DialogTitle>Inspeksi {asset.serialNumber}</DialogTitle><DialogDescription>{asset.currentArea} - {asset.currentLocation}</DialogDescription></DialogHeader>
        <Form {...form}>
          <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
            <div className="rounded-lg border p-4"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium">Hasil inspeksi</p><Badge variant="outline" className={result === "OK" ? "border-emerald-200 bg-emerald-500/10 text-emerald-700" : "border-rose-200 bg-rose-500/10 text-rose-700"}>Hasil: {result}</Badge></div>{failedCategories.length > 0 ? <p className="mt-2 text-sm text-rose-700">N.OK: {failedCategories.map((key) => APAR_CHECKLIST_LABELS[key]).join(", ")}</p> : <p className="mt-2 text-sm text-emerald-700">Semua pemeriksaan memenuhi kondisi OK.</p>}</div>
            {asset.expiryDate ? (
              <div className={`rounded-md border p-3 text-sm ${getExpiryRemaining(asset.expiryDate.toDate()).status === "expired" ? "border-red-200 bg-red-500/10 text-red-700" : getExpiryRemaining(asset.expiryDate.toDate()).status === "expiring_soon" ? "border-amber-200 bg-amber-500/10 text-amber-800" : "border-emerald-200 bg-emerald-500/10 text-emerald-700"}`}>
                Tgl Exp {new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" }).format(asset.expiryDate.toDate())} · {getExpiryRemaining(asset.expiryDate.toDate()).label}
              </div>
            ) : (
              <div className="rounded-md border border-amber-200 bg-amber-500/10 p-3 text-sm text-amber-800">Tgl Exp belum diisi. Lengkapi di Detail APAR.</div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField control={form.control} name="area" render={({ field }) => <FormItem><FormLabel>Area inspeksi</FormLabel><Select value={field.value} onValueChange={field.onChange}><FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl><SelectContent>{areaOptions.map((area) => <SelectItem key={area} value={area}>{area}</SelectItem>)}</SelectContent></Select><FormMessage /></FormItem>} />
              <FormField control={form.control} name="location" render={({ field }) => <FormItem><FormLabel>Lokasi inspeksi</FormLabel><FormControl><Input autoComplete="off" placeholder="Contoh: Lab QC" {...field} /></FormControl><FormMessage /></FormItem>} />
            </div>
            <div className="space-y-3">{APAR_CHECKLIST_KEYS.map((key) => <FormField key={key} control={form.control} name={`checklist.${key}`} render={({ field }) => <FormItem className="rounded-lg border p-3"><FormLabel>{APAR_CHECKLIST_LABELS[key]}</FormLabel><FormControl><RadioGroup className="mt-2 grid grid-cols-2 gap-2" value={field.value} onValueChange={field.onChange}>{(["OK", "N.OK"] as const).map((value) => { const id = `${checklistIdPrefix}-${key}-${value}`; return <label key={value} htmlFor={id} className={value === "N.OK" ? "flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm text-rose-700" : "flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm"}><RadioGroupItem value={value} id={id} />{value}</label> })}</RadioGroup></FormControl><FormMessage /></FormItem>} />)}</div>
            {result === "N.OK" ? <FormField control={form.control} name="description" render={({ field }) => <FormItem><div className="flex items-baseline justify-between gap-2"><FormLabel>Deskripsi temuan</FormLabel><span className="text-muted-foreground text-xs">{(field.value ?? "").length}/1000</span></div><FormControl><Textarea rows={3} maxLength={1000} placeholder="Jelaskan kondisi yang tidak memenuhi" {...field} /></FormControl><FormMessage /></FormItem>} /> : null}
            <FormField control={form.control} name="temporaryAction" render={({ field }) => <FormItem><div className="flex items-baseline justify-between gap-2"><FormLabel>Tindakan sementara (opsional)</FormLabel><span className="text-muted-foreground text-xs">{field.value.length}/1000</span></div><FormControl><Textarea rows={2} maxLength={1000} placeholder="Tindakan pengamanan sementara" {...field} /></FormControl><FormMessage /></FormItem>} />
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="grossWeightKg"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Berat Brutto (kg, opsional) — timbangan</FormLabel>
                    <FormControl>
                      <Input type="number" inputMode="decimal" step="0.01" placeholder="15.77 (opsional)" {...field} value={field.value ?? ""} onChange={(e) => field.onChange(e.target.value === "" ? undefined : e.target.value)} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormItem>
                <FormLabel>Berat Netto (kg)</FormLabel>
                <FormControl>
                  <Input value={netWeightKg != null ? netWeightKg.toFixed(2) : asset.emptyWeightKg == null ? "Isi berat kosong dulu" : "—"} readOnly className="bg-muted" />
                </FormControl>
              </FormItem>
            </div>
            <FormField
              control={form.control}
              name="pressurePsi"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tekanan Tabung (PSI, opsional)</FormLabel>
                  <FormControl>
                    <Input type="number" inputMode="numeric" step="1" min="1" max="1000" placeholder="150 (opsional, kosongkan untuk CO2)" {...field} value={field.value ?? ""} onChange={(e) => field.onChange(e.target.value === "" ? undefined : e.target.value)} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {asset.emptyWeightKg == null ? <p className="rounded-md border border-amber-200 bg-amber-500/10 p-3 text-sm text-amber-800">Berat kosong belum diisi. Lengkapi di Detail APAR untuk hitung netto.</p> : netWeightKg != null && netWeightKg <= 0 ? <p className="rounded-md border border-red-200 bg-red-500/10 p-3 text-sm text-red-700">Brutto harus lebih besar dari kosong ({asset.emptyWeightKg.toFixed(2)} kg).</p> : null}
            <DialogFooter><Button className="min-h-11" type="button" variant="outline" disabled={form.formState.isSubmitting} onClick={() => onOpenChange(false)}>Batal</Button><Button className="min-h-11" type="submit" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting ? "Menyimpan..." : "Simpan inspeksi"}</Button></DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
