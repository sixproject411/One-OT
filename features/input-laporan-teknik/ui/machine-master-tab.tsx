"use client"

import { useState } from "react"
import { Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { useRole } from "@/lib/hooks/use-role"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { createMachine, deleteMachine, updateMachine } from "../data/machines-firestore"
import type { Machine } from "../model/types"

export function MachineMasterTab({ machines, loading }: { machines: Machine[]; loading: boolean }) {
  const { isAdmin } = useRole()
  const [form, setForm] = useState({ code: "", name: "", line: "", area: "", active: true })
  const [saving, setSaving] = useState(false)

  async function addMachine() {
    if (!form.code.trim() || !form.name.trim() || !form.line.trim()) {
      toast.error("Kode, nama, dan line mesin wajib diisi.")
      return
    }
    setSaving(true)
    try {
      await createMachine({
        code: form.code.trim().toUpperCase(),
        name: form.name.trim(),
        line: form.line.trim(),
        area: form.area.trim(),
        active: form.active,
      })
      setForm({ code: "", name: "", line: "", area: "", active: true })
      toast.success("Master mesin berhasil ditambahkan.")
    } catch (error) {
      console.error(error)
      toast.error("Gagal menambah mesin.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      {isAdmin ? (
        <div className="grid gap-3 rounded-xl border p-4 md:grid-cols-5">
          <Input placeholder="Kode mesin" value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} />
          <Input placeholder="Nama mesin" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          <Input placeholder="Line" value={form.line} onChange={(event) => setForm({ ...form, line: event.target.value })} />
          <Input placeholder="Area" value={form.area} onChange={(event) => setForm({ ...form, area: event.target.value })} />
          <Button onClick={addMachine} disabled={saving}><Plus className="mr-2 h-4 w-4" />Tambah</Button>
        </div>
      ) : (
        <p className="rounded-xl border p-4 text-sm text-muted-foreground">
          Master mesin hanya dapat ditambahkan atau diubah oleh admin.
        </p>
      )}

      <div className="overflow-x-auto rounded-xl border">
        <Table>
          <TableHeader><TableRow><TableHead>Kode</TableHead><TableHead>Nama</TableHead><TableHead>Line</TableHead><TableHead>Area</TableHead><TableHead>Aktif</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={6} className="py-8 text-center text-muted-foreground">Memuat master mesin...</TableCell></TableRow>
            ) : machines.map((machine) => (
              <TableRow key={machine.id}>
                <TableCell className="font-medium">{machine.code}</TableCell>
                <TableCell>
                  {isAdmin
                    ? <Input defaultValue={machine.name} onBlur={(event) => updateMachine(machine.id, { name: event.target.value }).catch(() => toast.error("Gagal mengubah mesin."))} />
                    : machine.name}
                </TableCell>
                <TableCell>{machine.line}</TableCell>
                <TableCell>{machine.area || "-"}</TableCell>
                <TableCell>
                  {isAdmin
                    ? <Switch checked={machine.active} onCheckedChange={(active) => updateMachine(machine.id, { active }).catch(() => toast.error("Gagal mengubah status mesin."))} />
                    : (machine.active ? "Aktif" : "Nonaktif")}
                </TableCell>
                <TableCell>
                  {isAdmin && (
                    <Button variant="ghost" size="icon" onClick={() => deleteMachine(machine.id).then(() => toast.success("Mesin dihapus.")).catch(() => toast.error("Gagal menghapus mesin."))}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
