"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useEffect } from "react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"

import { upsertPowerMonitoringTariff } from "@/features/power-monitoring/data/settings-firestore"
import { powerTariffSchema, type PowerTariffValues } from "@/features/power-monitoring/model/schema"
import { useAuth } from "@/lib/firebase/auth-context"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"

type TariffDialogProps = {
  currentTariff: number | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function TariffDialog({ currentTariff, open, onOpenChange }: TariffDialogProps) {
  const { user } = useAuth()
  const form = useForm<PowerTariffValues>({
    resolver: zodResolver(powerTariffSchema),
    defaultValues: { tariffRpPerKwh: currentTariff ?? 0 },
  })

  useEffect(() => {
    if (open) form.reset({ tariffRpPerKwh: currentTariff ?? 0 })
  }, [currentTariff, form, open])

  async function onSubmit(values: PowerTariffValues) {
    try {
      await upsertPowerMonitoringTariff(values, user?.email ?? null)
      toast.success("Tarif listrik disimpan")
      onOpenChange(false)
    } catch (error) {
      console.error("Gagal menyimpan tarif listrik:", error)
      toast.error("Gagal menyimpan tarif listrik")
    }
  }

  function onInvalid(errors: Record<string, unknown>) {
    const firstError = Object.keys(errors)[0] as keyof PowerTariffValues | undefined
    if (firstError) form.setFocus(firstError)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Ubah tarif listrik</DialogTitle>
          <DialogDescription>Tarif global Rp per kWh untuk estimasi biaya.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form className="space-y-5" onSubmit={form.handleSubmit(onSubmit, onInvalid)}>
            <FormField control={form.control} name="tariffRpPerKwh" render={({ field }) => (
              <FormItem><FormLabel>Tarif Rp/kWh</FormLabel><FormControl><Input type="number" inputMode="decimal" min={0} step="0.01" value={Number.isNaN(field.value) ? "" : field.value} onChange={(event) => field.onChange(event.target.valueAsNumber)} /></FormControl><FormMessage /></FormItem>
            )} />
<<<<<<< HEAD
            <DialogFooter><Button type="submit" disabled={form.formState.isSubmitting} aria-busy={form.formState.isSubmitting} className="min-h-11">{form.formState.isSubmitting ? "Menyimpan…" : "Simpan tarif"}</Button></DialogFooter>
=======
            <DialogFooter><Button type="submit" disabled={form.formState.isSubmitting} className="min-h-11">Simpan tarif</Button></DialogFooter>
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
