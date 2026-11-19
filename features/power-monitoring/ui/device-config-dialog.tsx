"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useEffect } from "react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"

import { upsertPowerDeviceConfig } from "@/features/power-monitoring/data/devices-firestore"
import { POWER_CAPABILITIES, POWER_METER_FAMILIES } from "@/features/power-monitoring/model/constants"
import { powerDeviceConfigSchema, type PowerDeviceConfigValues } from "@/features/power-monitoring/model/schema"
import type { PowerDevice } from "@/features/power-monitoring/model/types"
import { useAuth } from "@/lib/firebase/auth-context"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"

type DeviceConfigDialogProps = {
  device: PowerDevice | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

const emptyValues: PowerDeviceConfigValues = {
  displayName: "",
  location: "",
  meterFamily: "UNKNOWN",
  meterModel: "",
  description: "",
  capabilities: ["voltage", "current", "power", "energy"],
  enabled: true,
}

export function DeviceConfigDialog({ device, open, onOpenChange }: DeviceConfigDialogProps) {
  const { user } = useAuth()
  const form = useForm<PowerDeviceConfigValues>({
    resolver: zodResolver(powerDeviceConfigSchema),
    defaultValues: emptyValues,
  })

  useEffect(() => {
    if (!open || !device) return
    form.reset({
      displayName: device.config?.displayName ?? device.deviceId,
      location: device.config?.location ?? "",
      meterFamily: device.config?.meterFamily ?? device.reported?.meterFamily ?? "UNKNOWN",
      meterModel: device.config?.meterModel ?? "",
      description: device.config?.description ?? "",
      capabilities: device.config?.capabilities ?? device.reported?.capabilities ?? emptyValues.capabilities,
      enabled: device.config?.enabled ?? true,
    })
  }, [device, form, open])

  async function onSubmit(values: PowerDeviceConfigValues) {
    if (!device) return
    try {
      await upsertPowerDeviceConfig(device.deviceId, values, user?.email ?? null)
      toast.success("Konfigurasi perangkat disimpan")
      onOpenChange(false)
    } catch (error) {
      console.error("Gagal menyimpan konfigurasi perangkat daya:", error)
      toast.error("Gagal menyimpan konfigurasi perangkat")
    }
  }

  function onInvalid(errors: Record<string, unknown>) {
    const firstError = Object.keys(errors)[0] as keyof PowerDeviceConfigValues | undefined
    if (firstError) form.setFocus(firstError)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overscroll-contain overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Konfigurasi perangkat</DialogTitle>
          <DialogDescription>{device?.deviceId ?? "Perangkat"}</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form className="space-y-5" onSubmit={form.handleSubmit(onSubmit, onInvalid)}>
            <FormItem><FormLabel>Device ID</FormLabel><FormControl><Input value={device?.deviceId ?? ""} readOnly disabled className="font-mono" /></FormControl></FormItem>
            <FormField control={form.control} name="displayName" render={({ field }) => (
              <FormItem><FormLabel>Nama perangkat</FormLabel><FormControl><Input autoComplete="off" {...field} /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="location" render={({ field }) => (
              <FormItem><FormLabel>Lokasi</FormLabel><FormControl><Input autoComplete="off" {...field} /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="meterFamily" render={({ field }) => (
              <FormItem><FormLabel>Keluarga meter</FormLabel><Select value={field.value} onValueChange={field.onChange}><FormControl><SelectTrigger className="min-h-11"><SelectValue /></SelectTrigger></FormControl><SelectContent>{POWER_METER_FAMILIES.map((family) => <SelectItem key={family} value={family}>{family}</SelectItem>)}</SelectContent></Select><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="meterModel" render={({ field }) => (
              <FormItem><FormLabel>Model meter</FormLabel><FormControl><Input autoComplete="off" placeholder="PM5330" {...field} /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="description" render={({ field }) => (
              <FormItem><FormLabel>Deskripsi</FormLabel><FormControl><Textarea rows={3} {...field} /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="capabilities" render={({ field }) => (
              <FormItem><FormLabel>Kapabilitas</FormLabel><div className="grid grid-cols-2 gap-3">{POWER_CAPABILITIES.map((capability) => { const checked = field.value.includes(capability); const id = `capability-${capability}`; return <Label key={capability} htmlFor={id} className="flex min-h-11 items-center gap-2 rounded-md border px-3 text-sm capitalize"><Checkbox id={id} checked={checked} onCheckedChange={(next) => field.onChange(next ? [...field.value, capability] : field.value.filter((value) => value !== capability))} />{capability}</Label> })}</div><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="enabled" render={({ field }) => (
              <FormItem className="flex min-h-11 items-center justify-between rounded-md border px-3"><FormLabel>Aktif untuk pemantauan</FormLabel><FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl></FormItem>
            )} />
<<<<<<< HEAD
            <DialogFooter><Button type="submit" disabled={form.formState.isSubmitting} aria-busy={form.formState.isSubmitting} className="min-h-11">{form.formState.isSubmitting ? "Menyimpan…" : "Simpan konfigurasi"}</Button></DialogFooter>
=======
            <DialogFooter><Button type="submit" disabled={form.formState.isSubmitting} className="min-h-11">Simpan konfigurasi</Button></DialogFooter>
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
