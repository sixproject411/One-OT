"use client"

import * as React from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm, useWatch } from "react-hook-form"
import { toast } from "sonner"

import { createAparAsset, getNextAparSerialNumber, updateAparAsset, type AparAssetFormValues } from "@/features/apar-management/data/assets-firestore"
import { useRole } from "@/lib/hooks/use-role"
import { APAR_ASSET_STATUSES } from "@/features/apar-management/model/constants"
import { assetFormSchema } from "@/features/apar-management/model/schema"
import type { AparActor, AparAsset } from "@/features/apar-management/model/types"
import { useAparAreaConfigs } from "@/features/apar-management/hooks/use-apar-area-configs"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { AparDatePicker } from "@/features/apar-management/ui/apar-date-picker"
import { buildAparSerialNumber, getSerialCategory, parseAparSerialNumber } from "@/features/apar-management/lib/ids"

type AssetFormDialogProps = {
  projectId: string
  actor: AparActor | null
  asset: AparAsset | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

const emptyValues: AparAssetFormValues = {
  locationId: "",
  type: "CO2",
  capacity: "" as unknown as number,
  brand: "",
  serialNumber: "",
  currentArea: "",
  currentLocation: "",
  assetStatus: "active",
  emptyWeightKg: "" as unknown as number,
  expiryDate: "" as unknown as Date,
  notes: "",
}

function toFormValues(asset: AparAsset): AparAssetFormValues {
  return {
    locationId: asset.locationId,
    type: asset.type,
    capacity: (asset.capacity as unknown as number) ?? ("" as unknown as number),
    brand: asset.brand,
    serialNumber: asset.serialNumber,
    currentArea: asset.currentArea,
    currentLocation: asset.currentLocation,
    assetStatus: asset.assetStatus,
    emptyWeightKg: (asset.emptyWeightKg as unknown as number) ?? ("" as unknown as number),
    expiryDate: (asset.expiryDate?.toDate() as unknown as Date) ?? ("" as unknown as Date),
    notes: asset.notes,
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Gagal menyimpan APAR"
}

export function AssetFormDialog({ projectId, actor, asset, open, onOpenChange }: AssetFormDialogProps) {
  const { isAdmin } = useRole()
  const { activeAreas } = useAparAreaConfigs(projectId)
  const areas = [...new Set([...activeAreas, ...(asset ? [asset.currentArea] : [])])]
  const form = useForm<AparAssetFormValues>({
    resolver: zodResolver(assetFormSchema),
    defaultValues: emptyValues,
  })
  const selectedType = useWatch({ control: form.control, name: "type" })
  const selectedSerialNumber = useWatch({ control: form.control, name: "serialNumber" })
  const [minimumSerialNumber, setMinimumSerialNumber] = React.useState<number | null>(null)

  const previousOpen = React.useRef("")
  React.useEffect(() => {
    const resetKey = open ? `${asset?.serialNumber ?? "new"}:${activeAreas.length}` : "closed"
    if (resetKey !== previousOpen.current) {
      previousOpen.current = resetKey
      if (open) form.reset(asset ? toFormValues(asset) : { ...emptyValues, currentArea: activeAreas[0] ?? "" })
    }
  }, [activeAreas, activeAreas.length, asset, form, open])

  React.useEffect(() => {
    if (!open || asset) return

    const category = getSerialCategory(selectedType)
    if (!category) {
      setMinimumSerialNumber(null)
      form.setValue("serialNumber", "", { shouldValidate: true })
      return
    }

    let cancelled = false
    void getNextAparSerialNumber(projectId, selectedType)
      .then((serialNumber) => {
        if (cancelled) return
        const number = parseAparSerialNumber(serialNumber)?.number ?? null
        setMinimumSerialNumber(number)
        form.setValue("serialNumber", serialNumber, { shouldValidate: true })
      })
      .catch((error) => {
        if (cancelled) return
        setMinimumSerialNumber(null)
        form.setValue("serialNumber", "", { shouldValidate: true })
        toast.error(errorMessage(error))
      })

    return () => { cancelled = true }
  }, [asset, form, open, projectId, selectedType])

  async function onSubmit(values: AparAssetFormValues) {
    if (!actor) {
      toast.error("Sesi pengguna belum siap")
      return
    }
    if (!isAdmin) {
      toast.error("Khusus admin")
      return
    }

    try {
      if (asset) {
        const { assetStatus: _, serialNumber: __, ...assetValues } = values
        await updateAparAsset(projectId, asset.serialNumber, assetValues, actor)
      } else {
        await createAparAsset(projectId, values, actor)
      }
      toast.success("APAR disimpan")
      onOpenChange(false)
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl" showCloseButton={!form.formState.isSubmitting} onInteractOutside={(event) => { if (form.formState.isSubmitting) event.preventDefault() }} onEscapeKeyDown={(event) => { if (form.formState.isSubmitting) event.preventDefault() }}>
        <DialogHeader>
          <DialogTitle>{asset ? "Ubah APAR" : "Tambah APAR"}</DialogTitle>
          <DialogDescription>Lengkapi identitas, lokasi, dan status aset APAR.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form className="grid gap-4 sm:grid-cols-2" onSubmit={form.handleSubmit(onSubmit)}>
            {activeAreas.length === 0 && !asset ? <p className="sm:col-span-2 rounded-md border border-amber-200 bg-amber-500/10 p-3 text-sm text-amber-800">Belum ada area aktif. Tambahkan area lewat tab Konfigurasi.</p> : null}
            <FormField
              control={form.control}
              name="locationId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>ID Lokasi</FormLabel>
                  <FormControl>
                    <Input placeholder="01.01.01" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {!asset ? (
              <FormField
                control={form.control}
                name="assetStatus"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Status Aset</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {APAR_ASSET_STATUSES.map((status) => <SelectItem key={status} value={status}>{status}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ) : null}
            <FormField
              control={form.control}
              name="type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Jenis</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                    <SelectContent>
                      <SelectItem value="CO2">CO2</SelectItem>
                      <SelectItem value="Powder">Powder</SelectItem>
                      <SelectItem value="Fireball">Fireball</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="capacity"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Kapasitas (kg)</FormLabel>
                  <FormControl>
                    <Input type="number" inputMode="decimal" step="0.01" placeholder="6" {...field} onChange={(e) => field.onChange(e.target.value)} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField control={form.control} name="brand" render={({ field }) => <FormItem><FormLabel>Merek</FormLabel><FormControl><Input placeholder="Merek APAR" {...field} /></FormControl><FormMessage /></FormItem>} />
            <FormField
              control={form.control}
              name="serialNumber"
              render={({ field }) => {
                const category = getSerialCategory(selectedType)
                const serialNumber = parseAparSerialNumber(selectedSerialNumber)
                return (
                  <FormItem>
                    <FormLabel>Nomor Seri</FormLabel>
                    {asset ? (
                      <FormControl><Input disabled {...field} /></FormControl>
                    ) : (
                      <div className="grid grid-cols-[1.2fr_0.8fr_0.8fr] gap-2">
                        <Input aria-label="Prefix nomor seri" disabled value="WFPDN" />
                        <Input aria-label="Kategori nomor seri" disabled value={category ?? ""} />
                        <FormControl>
                          <Input
                            aria-label="Nomor urut seri"
                            type="number"
                            inputMode="numeric"
                            min={minimumSerialNumber ?? undefined}
                            max={999}
                            value={serialNumber?.number ?? ""}
                            onChange={(event) => {
                              const number = Number(event.target.value)
                              if (!category || !Number.isInteger(number) || number < 1 || number > 999) {
                                field.onChange("")
                                return
                              }
                              field.onChange(buildAparSerialNumber(selectedType, Math.max(minimumSerialNumber ?? 1, number)))
                            }}
                          />
                        </FormControl>
                      </div>
                    )}
                    {!asset ? <p className="text-sm text-muted-foreground">{field.value || "Pilih jenis APAR untuk membuat nomor seri."}</p> : null}
                    <FormMessage />
                  </FormItem>
                )
              }}
            />
            <FormField
              control={form.control}
              name="currentArea"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Area</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                    <SelectContent>{areas.map((area) => <SelectItem key={area} value={area}>{area}</SelectItem>)}</SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField control={form.control} name="currentLocation" render={({ field }) => <FormItem><FormLabel>Lokasi</FormLabel><FormControl><Input placeholder="Line 1" {...field} /></FormControl><FormMessage /></FormItem>} />
            <FormField
              control={form.control}
              name="emptyWeightKg"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Berat Kosong (kg)</FormLabel>
                  <FormControl>
                    <Input type="number" inputMode="decimal" step="0.01" placeholder="12.55" {...field} onChange={(e) => field.onChange(e.target.value)} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="expiryDate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tgl Exp</FormLabel>
                  <FormControl>
                    <AparDatePicker
                      ariaLabel="Tanggal expired"
                      value={field.value instanceof Date ? field.value : undefined}
                      onChange={(date) => field.onChange(date ?? "")}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="sm:col-span-2">
              <FormField control={form.control} name="notes" render={({ field }) => <FormItem><FormLabel>Catatan</FormLabel><FormControl><Textarea rows={3} placeholder="Catatan tambahan" {...field} /></FormControl><FormMessage /></FormItem>} />
            </div>
            <DialogFooter className="sm:col-span-2">
              <Button className="min-h-11" type="button" variant="outline" onClick={() => onOpenChange(false)}>Batal</Button>
              <Button className="min-h-11" type="submit" disabled={form.formState.isSubmitting || (!asset && activeAreas.length === 0)}>{form.formState.isSubmitting ? "Menyimpan..." : "Simpan APAR"}</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
