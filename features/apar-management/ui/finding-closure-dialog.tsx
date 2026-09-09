"use client"

import * as React from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { toast } from "sonner"

import { useRole } from "@/lib/hooks/use-role"

import { closeAparFinding, type AparFindingClosureValues } from "@/features/apar-management/data/findings-firestore"
import { findingClosureSchema } from "@/features/apar-management/model/schema"
import type { AparActor, AparFinding } from "@/features/apar-management/model/types"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Textarea } from "@/components/ui/textarea"

type FindingClosureDialogProps = { projectId: string; actor: AparActor | null; finding: AparFinding | null; open: boolean; onOpenChange: (open: boolean) => void }
function errorMessage(error: unknown): string { return error instanceof Error ? error.message : "Gagal menutup temuan" }

export function FindingClosureDialog({ projectId, actor, finding, open, onOpenChange }: FindingClosureDialogProps) {
  const { isAdmin } = useRole()
  const form = useForm<AparFindingClosureValues>({ resolver: zodResolver(findingClosureSchema), defaultValues: { correctiveAction: "", closureNotes: "" } })
  React.useEffect(() => { if (open) form.reset({ correctiveAction: "", closureNotes: "" }) }, [form, open])
  async function onSubmit(values: AparFindingClosureValues) {
    if (!finding || !actor) return toast.error("Sesi pengguna belum siap")
    if (!isAdmin) return toast.error("Khusus admin")
    try { await closeAparFinding({ projectId, findingId: finding.id, values, actor }); toast.success("Temuan ditutup"); onOpenChange(false) } catch (error) { toast.error(errorMessage(error)) }
  }
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="sm:max-w-lg"><DialogHeader><DialogTitle>Tutup temuan {finding?.findingNumber}</DialogTitle><DialogDescription>Tindakan perbaikan dan catatan penutupan disimpan sebagai riwayat baru.</DialogDescription></DialogHeader><Form {...form}><form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}><FormField control={form.control} name="correctiveAction" render={({ field }) => <FormItem><FormLabel>Tindakan perbaikan</FormLabel><FormControl><Textarea rows={3} placeholder="Jelaskan tindakan yang sudah dilakukan" {...field} /></FormControl><FormMessage /></FormItem>} /><FormField control={form.control} name="closureNotes" render={({ field }) => <FormItem><FormLabel>Catatan penutupan</FormLabel><FormControl><Textarea rows={3} placeholder="Hasil verifikasi atau catatan lain" {...field} /></FormControl><FormMessage /></FormItem>} /><DialogFooter><Button className="min-h-11" type="button" variant="outline" onClick={() => onOpenChange(false)}>Batal</Button><Button className="min-h-11" type="submit" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting ? "Menyimpan..." : "Tutup temuan"}</Button></DialogFooter></form></Form></DialogContent></Dialog>
}
