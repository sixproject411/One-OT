"use client"

import * as React from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm, useWatch } from "react-hook-form"
import { toast } from "sonner"
import { z } from "zod"

import {
  createAparAreaConfig,
  subscribeAparAreaConfigs,
  updateAparAreaConfig,
} from "@/features/apar-management/data/area-config-firestore"
import { areaConfigSchema } from "@/features/apar-management/model/schema"
import type { AparActor, AparAreaConfig } from "@/features/apar-management/model/types"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { useRole } from "@/lib/hooks/use-role"
import { AdminButton } from "@/features/apar-management/ui/admin-button"

const rowSchema = areaConfigSchema.pick({ intervalDays: true, active: true, notes: true })
type RowFormValues = z.infer<typeof rowSchema>

function AreaConfigDesktopRow({
  projectId,
  config,
  actor,
}: {
  projectId: string
  config: AparAreaConfig
  actor: AparActor | null
}) {
  const { isAdmin } = useRole()
  const form = useForm<RowFormValues>({
    resolver: zodResolver(rowSchema),
    defaultValues: { intervalDays: config.intervalDays, active: config.active, notes: config.notes ?? "" },
  })

  React.useEffect(() => {
    form.reset({ intervalDays: config.intervalDays, active: config.active, notes: config.notes ?? "" })
  }, [config.active, config.intervalDays, config.notes, form])

  async function onSubmit(values: RowFormValues) {
    if (!actor) {
      toast.error("Sesi pengguna belum siap")
      return
    }
    if (!isAdmin) {
      toast.error("Khusus admin")
      return
    }
    try {
      await updateAparAreaConfig({
        projectId,
        area: config.area,
        intervalDays: values.intervalDays,
        active: values.active,
        notes: values.notes,
        actor,
      })
      toast.success(`Konfigurasi ${config.area} diperbarui`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menyimpan")
    }
  }

  const active = useWatch({ control: form.control, name: "active" })

  return (
    <TableRow>
      <TableCell className="font-medium">{config.area}</TableCell>
      <TableCell>
        <Input
          type="number"
          min={1}
          max={365}
          className="min-h-11 w-24"
          {...form.register("intervalDays", { valueAsNumber: true })}
        />
        {form.formState.errors.intervalDays ? (
          <p className="mt-1 text-xs text-destructive">{form.formState.errors.intervalDays.message}</p>
        ) : null}
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-2">
          <Switch
            className="extend-touch-target"
            checked={active}
            onCheckedChange={(checked) => form.setValue("active", checked, { shouldDirty: true })}
            aria-label={`Aktif ${config.area}`}
          />
          <span className="text-sm">{active ? "Aktif" : "Nonaktif"}</span>
        </div>
      </TableCell>
      <TableCell>
        <Textarea className="min-h-11" rows={2} placeholder="Catatan opsional" {...form.register("notes")} />
        {form.formState.errors.notes ? (
          <p className="mt-1 text-xs text-destructive">{form.formState.errors.notes.message}</p>
        ) : null}
      </TableCell>
      <TableCell className="text-right">
        <AdminButton isAdmin={isAdmin} type="button" className="min-h-11" disabled={form.formState.isSubmitting} onClick={form.handleSubmit(onSubmit)}>
          {form.formState.isSubmitting ? "Menyimpan..." : "Simpan"}
        </AdminButton>
      </TableCell>
    </TableRow>
  )
}

function AreaConfigMobileCard({
  projectId,
  config,
  actor,
}: {
  projectId: string
  config: AparAreaConfig
  actor: AparActor | null
}) {
  const { isAdmin } = useRole()
  const form = useForm<RowFormValues>({
    resolver: zodResolver(rowSchema),
    defaultValues: { intervalDays: config.intervalDays, active: config.active, notes: config.notes ?? "" },
  })

  React.useEffect(() => {
    form.reset({ intervalDays: config.intervalDays, active: config.active, notes: config.notes ?? "" })
  }, [config.active, config.intervalDays, config.notes, form])

  async function onSubmit(values: RowFormValues) {
    if (!actor) {
      toast.error("Sesi pengguna belum siap")
      return
    }
    if (!isAdmin) {
      toast.error("Khusus admin")
      return
    }
    try {
      await updateAparAreaConfig({
        projectId,
        area: config.area,
        intervalDays: values.intervalDays,
        active: values.active,
        notes: values.notes,
        actor,
      })
      toast.success(`Konfigurasi ${config.area} diperbarui`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menyimpan")
    }
  }

  const active = useWatch({ control: form.control, name: "active" })

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="rounded-lg border p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="font-medium">{config.area}</p>
        <div className="flex items-center gap-2">
          <Switch
            className="extend-touch-target"
            checked={active}
            onCheckedChange={(checked) => form.setValue("active", checked, { shouldDirty: true })}
            aria-label={`Aktif ${config.area}`}
          />
          <span className="text-sm">{active ? "Aktif" : "Nonaktif"}</span>
        </div>
      </div>
      <div className="mt-3 space-y-3">
        <div>
          <label className="text-sm font-medium">Interval hari</label>
          <Input
            type="number"
            min={1}
            max={365}
            className="mt-1 min-h-11"
            {...form.register("intervalDays", { valueAsNumber: true })}
          />
          {form.formState.errors.intervalDays ? (
            <p className="mt-1 text-xs text-destructive">{form.formState.errors.intervalDays.message}</p>
          ) : null}
        </div>
        <div>
          <label className="text-sm font-medium">Catatan</label>
          <Textarea className="mt-1 min-h-11" rows={2} placeholder="Catatan opsional" {...form.register("notes")} />
          {form.formState.errors.notes ? (
            <p className="mt-1 text-xs text-destructive">{form.formState.errors.notes.message}</p>
          ) : null}
        </div>
        <AdminButton isAdmin={isAdmin} type="submit" className="min-h-11 w-full" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? "Menyimpan..." : "Simpan"}
        </AdminButton>
      </div>
    </form>
  )
}

export function AreaConfigTab({ projectId, actor }: { projectId: string; actor: AparActor | null }) {
  const { isAdmin } = useRole()
  const [configs, setConfigs] = React.useState<AparAreaConfig[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [retry, setRetry] = React.useState(0)
  const [newArea, setNewArea] = React.useState("")
  const [creating, setCreating] = React.useState(false)

  React.useEffect(() => {
    setLoading(true)
    setError(null)
    return subscribeAparAreaConfigs(
      projectId,
      (next) => {
        setConfigs(next)
        setLoading(false)
      },
      (e) => {
        console.error(e)
        setError("Gagal memuat konfigurasi")
        setLoading(false)
      }
    )
  }, [projectId, actor, retry])

  const sortedConfigs = React.useMemo(() => [...configs].sort((a, b) => a.area.localeCompare(b.area, "id")), [configs])

  async function createArea() {
    if (!actor) return toast.error("Sesi pengguna belum siap")
    if (!isAdmin) return toast.error("Khusus admin")
    setCreating(true)
    try {
      await createAparAreaConfig({ projectId, area: newArea.trim(), intervalDays: 30, notes: "", actor })
      setNewArea("")
      toast.success("Area ditambahkan")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menambah area")
    } finally {
      setCreating(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Konfigurasi Area</CardTitle>
        <CardDescription>Atur interval inspeksi per area. Perubahan hanya untuk inspeksi berikutnya.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input value={newArea} onChange={(event) => setNewArea(event.target.value)} placeholder="Nama area baru" aria-label="Nama area baru" />
          <AdminButton isAdmin={isAdmin} className="min-h-11 shrink-0" onClick={() => void createArea()} disabled={creating || !newArea.trim()}>{creating ? "Menambah..." : "Tambah area"}</AdminButton>
        </div>
        {error ? (
          <div className="rounded-lg border border-destructive/30 p-4">
            <p className="text-sm text-destructive">{error}</p>
            <Button className="mt-3 min-h-11" size="sm" onClick={() => setRetry((value) => value + 1)}>
              Coba lagi
            </Button>
          </div>
        ) : null}
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 5 }, (_, index) => (
              <div key={index} className="rounded-lg border p-4">
                <div className="flex justify-between gap-3">
                  <Skeleton className="h-5 w-24 motion-reduce:animate-none" />
                  <Skeleton className="h-6 w-12 motion-reduce:animate-none" />
                </div>
                <Skeleton className="mt-3 h-11 w-full motion-reduce:animate-none" />
                <Skeleton className="mt-2 h-11 w-full motion-reduce:animate-none" />
              </div>
            ))}
          </div>
        ) : null}
        {!loading && !error && sortedConfigs.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">Belum ada area. Tambahkan area pertama di atas.</p>
        ) : null}
        {!loading && !error && sortedConfigs.length > 0 ? (
          <>
            <div className="hidden overflow-x-auto md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Area</TableHead>
                    <TableHead>Interval hari</TableHead>
                    <TableHead>Aktif</TableHead>
                    <TableHead>Catatan</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedConfigs.map((config) => (
                    <AreaConfigDesktopRow key={config.area} projectId={projectId} config={config} actor={actor} />
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="space-y-3 md:hidden">
              {sortedConfigs.map((config) => (
                <AreaConfigMobileCard key={config.area} projectId={projectId} config={config} actor={actor} />
              ))}
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  )
}
