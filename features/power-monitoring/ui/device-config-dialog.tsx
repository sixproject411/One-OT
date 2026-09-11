"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useEffect } from "react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"

import { upsertPowerDeviceConfig } from "@/features/power-monitoring/data/devices-firestore"
import { POWER_CAPABILITIES, POWER_METER_FAMILIES } from "@/features/power-monitoring/model/constants"
import { powerDeviceConfigSchema, type PowerDeviceConfigValues } from "@/features/power-monitoring/model/schema"
import type { PowerDevice } from "@/features/power-monitoring/model/types"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"

type DeviceConfigDialogProps = {
  device: PowerDevice | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

const emptyValues: PowerDeviceConfigValues = {
  displayName: "",
  location: "",
  meterFamily: "pzem-004t",
  capabilities: ["voltage", "current", "power", "energy"],
  enabled: true,
}

export function DeviceConfigDialog({ device, open, onOpenChange }: DeviceConfigDialogProps) {
  const form = useForm<PowerDeviceConfigValues>({
    resolver: zodResolver(powerDeviceConfigSchema),
    defaultValues: emptyValues,
  })

  useEffect(() => {
    if (!open || !device) return
    form.reset({
      displayName: device.config?.displayName ?? device.deviceId,
      location: device.config?.location ?? "",
      meterFamily: device.config?.meterFamily ?? device.reported?.meterFamily ?? "pzem-004t",
      capabilities: device.config?.capabilities ?? device.reported?.capabilities ?? emptyValues.capabilities,
      enabled: device.config?.enabled ?? true,
    })
  }, [device, form, open])

  async function onSubmit(values: PowerDeviceConfigValues) {
    if (!device) return
    try {
      await upsertPowerDeviceConfig(device.deviceId, values)
      toast.success("Konfigurasi perangkat disimpan")
      onOpenChange(false)
    } catch (error) {
      console.error("Gagal menyimpan konfigurasi perangkat daya:", error)
      toast.error("Gagal menyimpan konfigurasi perangkat")
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overscroll-contain overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Konfigurasi perangkat</DialogTitle>
          <DialogDescription>{device?.deviceId ?? "Perangkat"}</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form className="space-y-5" onSubmit={form.handleSubmit(onSubmit)}>
            <FormField control={form.control} name="displayName" render={({ field }) => (
              <FormItem><FormLabel>Nama perangkat</FormLabel><FormControl><Input autoComplete="off" {...field} /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="location" render={({ field }) => (
              <FormItem><FormLabel>Lokasi</FormLabel><FormControl><Input autoComplete="off" {...field} /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="meterFamily" render={({ field }) => (
              <FormItem><FormLabel>Keluarga meter</FormLabel><Select value={field.value} onValueChange={field.onChange}><FormControl><SelectTrigger className="min-h-11"><SelectValue /></SelectTrigger></FormControl><SelectContent>{POWER_METER_FAMILIES.map((family) => <SelectItem key={family} value={family}>{family}</SelectItem>)}</SelectContent></Select><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="capabilities" render={({ field }) => (
              <FormItem><FormLabel>Kapabilitas</FormLabel><div className="grid grid-cols-2 gap-3">{POWER_CAPABILITIES.map((capability) => { const checked = field.value.includes(capability); return <Label key={capability} className="flex min-h-11 items-center gap-2 rounded-md border px-3 text-sm capitalize"><Checkbox checked={checked} onCheckedChange={(next) => field.onChange(next ? [...field.value, capability] : field.value.filter((value) => value !== capability))} />{capability}</Label> })}</div><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="enabled" render={({ field }) => (
              <FormItem className="flex min-h-11 items-center justify-between rounded-md border px-3"><FormLabel>Aktif untuk pemantauan</FormLabel><FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl></FormItem>
            )} />
            <DialogFooter><Button type="submit" disabled={form.formState.isSubmitting} className="min-h-11">Simpan konfigurasi</Button></DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
