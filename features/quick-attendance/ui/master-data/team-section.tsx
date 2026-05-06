"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { AlertCircle, Edit, Loader2, PackagePlus, Search, Trash2 } from "lucide-react"
import { toast } from "sonner"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  deleteAttendanceTeam,
  saveAttendanceTeam,
  subscribeAttendanceTeams,
  type AttendanceTeam,
  type AttendanceTeamFormData,
} from "@/features/quick-attendance/data/attendance-team-firestore"
import { cn } from "@/lib/utils"

interface TeamSectionProps {
  projectId: string
}

const INITIAL_FORM: AttendanceTeamFormData = {
  teamCode: "",
  teamName: "",
  isActive: true,
}

function formatReferenceBadgeTone(isActive: boolean): "secondary" | "outline" {
  return isActive ? "secondary" : "outline"
}

function matchesTeamSearch(query: string, team: AttendanceTeam): boolean {
  if (!query) return true
  const lower = query.toLowerCase()
  return [team.teamCode, team.teamName].some((value) => value.toLowerCase().includes(lower))
}

export function TeamSection({ projectId }: TeamSectionProps) {
  const [teams, setTeams] = useState<AttendanceTeam[]>([])
  const [teamsLoading, setTeamsLoading] = useState(true)
  const [teamsError, setTeamsError] = useState<string | null>(null)

  const [searchQuery, setSearchQuery] = useState("")
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingTeam, setEditingTeam] = useState<AttendanceTeam | null>(null)
  const [form, setForm] = useState<AttendanceTeamFormData>(INITIAL_FORM)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState<AttendanceTeam | null>(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    const unsubscribe = subscribeAttendanceTeams(
      projectId,
      (nextTeams) => {
        setTeams(nextTeams)
        setTeamsLoading(false)
        setTeamsError(null)
      },
      (error) => {
        setTeamsError(error.message || "Gagal memuat master regu.")
        setTeamsLoading(false)
      },
    )

    return unsubscribe
  }, [projectId])

  const filteredTeams = useMemo(
    () => teams.filter((team) => matchesTeamSearch(searchQuery, team)),
    [teams, searchQuery],
  )

  const totalActiveTeams = useMemo(
    () => teams.filter((team) => team.isActive).length,
    [teams],
  )

  const openAddDialog = useCallback(() => {
    setEditingTeam(null)
    setForm(INITIAL_FORM)
    setFormError(null)
    setDialogOpen(true)
  }, [])

  const openEditDialog = useCallback((team: AttendanceTeam) => {
    setEditingTeam(team)
    setForm({
      teamCode: team.teamCode,
      teamName: team.teamName,
      isActive: team.isActive,
    })
    setFormError(null)
    setDialogOpen(true)
  }, [])

  const handleSave = useCallback(async () => {
    if (!form.teamCode.trim()) {
      setFormError("Kode regu wajib diisi.")
      return
    }

    if (!form.teamName.trim()) {
      setFormError("Nama regu wajib diisi.")
      return
    }

    setSaving(true)
    setFormError(null)

    const result = await saveAttendanceTeam(projectId, {
      ...form,
      teamCode: form.teamCode.trim().toUpperCase(),
      teamName: form.teamName.trim(),
    })

    if (result.error) {
      setFormError(result.error)
      setSaving(false)
      return
    }

    toast.success(
      editingTeam
        ? `Regu ${form.teamCode.trim().toUpperCase()} berhasil diperbarui.`
        : `Regu ${form.teamCode.trim().toUpperCase()} berhasil ditambahkan.`,
    )
    setSaving(false)
    setDialogOpen(false)
  }, [editingTeam, form, projectId])

  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return

    setDeleting(true)
    const result = await deleteAttendanceTeam(projectId, deleteTarget.teamCode)

    if (result.error) {
      toast.error(result.error)
    } else {
      toast.success(`Regu ${deleteTarget.teamCode} berhasil dihapus.`)
    }

    setDeleting(false)
    setDeleteTarget(null)
  }, [deleteTarget, projectId])

  if (teamsLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-muted-foreground" />
        <span className="text-sm text-muted-foreground">Memuat master regu...</span>
      </div>
    )
  }

  if (teamsError) {
    return (
      <Card>
        <CardContent className="flex items-center gap-3 py-8">
          <AlertCircle className="h-5 w-5 text-destructive" />
          <p className="text-sm text-destructive">{teamsError}</p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-px rounded-lg border bg-border sm:hidden">
        {[
          { label: "Total Regu", value: teams.length },
          { label: "Regu Active", value: totalActiveTeams },
        ].map((item) => (
          <div key={item.label} className="flex flex-col gap-0.5 bg-card px-2.5 py-2">
            <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
              {item.label}
            </span>
            <span className="text-sm font-semibold tabular-nums">{item.value}</span>
          </div>
        ))}
      </div>
      <div className="hidden gap-3 sm:grid sm:grid-cols-2">
        <Card className="gap-3 py-4">
          <CardHeader className="px-4 pb-0 sm:px-6">
            <CardDescription>Total Regu</CardDescription>
            <CardTitle className="text-2xl">{teams.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="gap-3 py-4">
          <CardHeader className="px-4 pb-0 sm:px-6">
            <CardDescription>Regu Active</CardDescription>
            <CardTitle className="text-2xl">{totalActiveTeams}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="text-base sm:text-lg">Master Regu</CardTitle>
            <CardDescription>
              Kelola regu produksi yang dipakai pada assignment Quick Attendance.
            </CardDescription>
          </div>
          <Button type="button" onClick={openAddDialog} className="w-full sm:w-auto">
            <PackagePlus className="mr-1.5 h-4 w-4" />
            Tambah Regu
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Cari kode atau nama regu..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              className="pl-9 text-sm"
            />
          </div>

          {filteredTeams.length === 0 ? (
            <div className="rounded-lg border border-dashed px-4 py-10 text-center">
              <p className="text-sm font-medium">Belum ada data regu yang cocok</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Ubah pencarian atau tambahkan regu baru.
              </p>
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto rounded-lg border sm:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Kode</TableHead>
                      <TableHead>Nama Regu</TableHead>
                      <TableHead>Aktif</TableHead>
                      <TableHead className="w-[120px] text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredTeams.map((team) => (
                      <TableRow key={team.id}>
                        <TableCell className="font-medium">{team.teamCode}</TableCell>
                        <TableCell>{team.teamName}</TableCell>
                        <TableCell>
                          <Badge variant={formatReferenceBadgeTone(team.isActive)}>
                            {team.isActive ? "Active" : "Inactive"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => openEditDialog(team)}
                            >
                              <Edit className="h-4 w-4" />
                              <span className="sr-only">Edit regu</span>
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="text-destructive hover:text-destructive"
                              onClick={() => setDeleteTarget(team)}
                            >
                              <Trash2 className="h-4 w-4" />
                              <span className="sr-only">Hapus regu</span>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="flex flex-col gap-2 sm:hidden">
                {filteredTeams.map((team) => (
                  <div key={team.id} className="rounded-lg border p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-semibold">{team.teamName}</p>
                        <p className="text-xs text-muted-foreground">{team.teamCode}</p>
                      </div>
                      <Badge variant={formatReferenceBadgeTone(team.isActive)}>
                        {team.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11 flex-1"
                        onClick={() => openEditDialog(team)}
                      >
                        <Edit className="mr-1.5 h-4 w-4" />
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11 flex-1 text-destructive hover:text-destructive"
                        onClick={() => setDeleteTarget(team)}
                      >
                        <Trash2 className="mr-1.5 h-4 w-4" />
                        Hapus
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent onOpenAutoFocus={(event) => event.preventDefault()}>
          <DialogHeader>
            <DialogTitle>{editingTeam ? "Edit Master Regu" : "Tambah Master Regu"}</DialogTitle>
            <DialogDescription>
              Lengkapi data regu yang akan dipakai pada assignment Quick Attendance.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid gap-2">
              <Label htmlFor="qa-team-code">Kode Regu</Label>
              <Input
                id="qa-team-code"
                value={form.teamCode}
                disabled={Boolean(editingTeam)}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    teamCode: event.target.value.toUpperCase(),
                  }))
                }
                placeholder="Contoh: RG4"
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="qa-team-name">Nama Regu</Label>
              <Input
                id="qa-team-name"
                value={form.teamName}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    teamName: event.target.value,
                  }))
                }
                placeholder="Nama regu"
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border px-3 py-2">
              <div>
                <p className="text-sm font-medium">Aktif</p>
                <p className="text-xs text-muted-foreground">Dipakai pada assignment TK.</p>
              </div>
              <Switch
                checked={form.isActive}
                onCheckedChange={(checked) =>
                  setForm((current) => ({
                    ...current,
                    isActive: checked,
                  }))
                }
              />
            </div>

            {formError ? (
              <div className={cn("rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive")}>
                {formError}
              </div>
            ) : null}
          </div>

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={saving}>
                Batal
              </Button>
            </DialogClose>
            <Button type="button" onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {editingTeam ? "Simpan Perubahan" : "Tambah Regu"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus master regu?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget
                ? `Data ${deleteTarget.teamCode} - ${deleteTarget.teamName} akan dihapus dari Quick Attendance.`
                : "Data regu akan dihapus."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Batal</AlertDialogCancel>
            <AlertDialogAction
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
