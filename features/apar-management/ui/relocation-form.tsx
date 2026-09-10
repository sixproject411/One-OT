"use client"

import * as React from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { toast } from "sonner"

import { useRole } from "@/lib/hooks/use-role"

import { relocateApar, type AparRelocationFormValues } from "@/features/apar-management/data/events-firestore"
import { useAparAreaConfigs } from "@/features/apar-management/hooks/use-apar-area-configs"
import { relocationFormSchema } from "@/features/apar-management/model/schema"
import type { AparActor, AparAsset } from "@/features/apar-management/model/types"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"

type RelocationFormProps = { projectId: string; actor: AparActor | null; asset: AparAsset; open: boolean; onOpenChange: (open: boolean) => void }

function errorMessage(error: unknown): string { return error instanceof Error ? error.message : "Gagal memindahkan APAR" }

export function RelocationForm({ projectId, actor, asset, open, onOpenChange }: RelocationFormProps) {
  const { isAdmin } = useRole()
  const { activeAreas } = useAparAreaConfigs(projectId)
  const form = useForm<AparRelocationFormValues>({
    resolver: zodResolver(relocationFormSchema),
    defaultValues: { locationId: asset.locationId, area: asset.currentArea, location: asset.currentLocation, reason: "" },
  })
  const previousOpen = React.useRef(false)
  const areaOptions = activeAreas.includes(asset.currentArea) ? activeAreas : [asset.currentArea, ...activeAreas]

  React.useEffect(() => {
    if (open && !previousOpen.current) {
      form.reset({ locationId: asset.locationId, area: asset.currentArea, location: asset.currentLocation, reason: "" })
    }
    previousOpen.current = open
  }, [asset.currentArea, asset.currentLocation, asset.locationId, form, open])

  async function onSubmit(values: AparRelocationFormValues) {
    if (!actor) return toast.error("Sesi pengguna belum siap")
    if (!isAdmin) return toast.error("Khusus admin")
    try {
      await relocateApar({ projectId, serialNumber: asset.serialNumber, values, actor })
      toast.success("Lokasi APAR diperbarui")
      onOpenChange(false)
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl" showCloseButton={!form.formState.isSubmitting} onInteractOutside={(event) => { if (form.formState.isSubmitting) event.preventDefault() }} onEscapeKeyDown={(event) => { if (form.formState.isSubmitting) event.preventDefault() }}>
        <DialogHeader><DialogTitle>Relokasi {asset.serialNumber}</DialogTitle><DialogDescription>Pindahkan aset tanpa mengubah nomor seri QR APAR.</DialogDescription></DialogHeader>
        <Form {...form}>
          <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
            <p className="rounded-lg border bg-muted/40 p-3 text-sm break-words">Lokasi saat ini: <span className="font-medium">{asset.locationId} · {asset.currentArea} - {asset.currentLocation}</span></p>
            <FormField control={form.control} name="locationId" render={({ field }) => <FormItem><FormLabel>ID lokasi tujuan</FormLabel><FormControl><Input autoComplete="off" placeholder="Contoh: 02.01.01" {...field} /></FormControl><FormMessage /></FormItem>} />
            <FormField control={form.control} name="area" render={({ field }) => <FormItem><FormLabel>Area tujuan</FormLabel><Select value={field.value} onValueChange={field.onChange}><FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl><SelectContent>{areaOptions.map((area) => <SelectItem key={area} value={area}>{area}</SelectItem>)}</SelectContent></Select><FormMessage /></FormItem>} />
            <FormField control={form.control} name="location" render={({ field }) => <FormItem><FormLabel>Lokasi tujuan</FormLabel><FormControl><Input autoComplete="off" placeholder="Contoh: Lab QC" {...field} /></FormControl><FormMessage /></FormItem>} />
            <FormField control={form.control} name="reason" render={({ field }) => <FormItem><FormLabel>Alasan relokasi</FormLabel><FormControl><Textarea rows={3} placeholder="Jelaskan alasan pemindahan" {...field} /></FormControl><FormMessage /></FormItem>} />
            <DialogFooter><Button className="min-h-11" type="button" variant="outline" disabled={form.formState.isSubmitting} onClick={() => onOpenChange(false)}>Tutup</Button><Button className="min-h-11" type="submit" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting ? "Menyimpan..." : "Simpan relokasi"}</Button></DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
