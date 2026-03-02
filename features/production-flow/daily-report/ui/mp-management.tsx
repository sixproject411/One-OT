"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  normalizeMpCodeList,
  saveProductionFlowDailyReportConfigLatest,
  subscribeProductionFlowDailyReportConfigLatest,
} from "@/features/production-flow/daily-report/data/config"
import { MP_CODE_REGEX } from "@/features/production-flow/daily-report/model/schema"
import { useAuth } from "@/lib/firebase/auth-context"

interface MpManagementProps {
  projectId: string
}

function createMpSignature(mpCodes: string[]): string {
  return JSON.stringify(normalizeMpCodeList(mpCodes))
}

export function MpManagement({ projectId }: MpManagementProps) {
  const { user, userProfile, loading: authLoading } = useAuth()

  const [draftStatus, setDraftStatus] = useState<"idle" | "syncing" | "saving" | "saved" | "error">("syncing")
  const [mpInput, setMpInput] = useState("")
  const [rangeStart, setRangeStart] = useState("00")
  const [rangeEnd, setRangeEnd] = useState("30")
  const [localMpCodes, setLocalMpCodes] = useState<string[]>([])
  const [localProductNames, setLocalProductNames] = useState<string[]>([])
  const [remoteUpdatedBy, setRemoteUpdatedBy] = useState<string | null>(null)
  const [lastSyncedSignature, setLastSyncedSignature] = useState(createMpSignature([]))

  useEffect(() => {
    if (authLoading || !user) return

    const unsub = subscribeProductionFlowDailyReportConfigLatest(
      projectId,
      (config) => {
        const nextCodes = config?.mpCodes ?? []
        const nextSignature = createMpSignature(nextCodes)
        setLocalMpCodes(nextCodes)
        setLocalProductNames(config?.productNames ?? [])
        setLastSyncedSignature(nextSignature)
        setRemoteUpdatedBy(config?.updatedBy?.fullName ?? config?.updatedBy?.uid ?? null)
        setDraftStatus("idle")
      },
      () => {
        setDraftStatus("error")
      },
    )

    return () => unsub()
  }, [authLoading, projectId, user])

  const hasUnsavedChanges = useMemo(
    () => createMpSignature(localMpCodes) !== lastSyncedSignature,
    [lastSyncedSignature, localMpCodes],
  )

  const handleAddMpCode = useCallback(() => {
    const normalized = mpInput.trim().toUpperCase()
    if (!normalized) return

    if (!MP_CODE_REGEX.test(normalized)) {
      toast.error("MP code harus format MP00")
      return
    }

    if (localMpCodes.includes(normalized)) {
      toast.error("MP code sudah ada")
      return
    }

    setLocalMpCodes((prev) => normalizeMpCodeList([...prev, normalized]))
    setMpInput("")
  }, [localMpCodes, mpInput])

  const handleRemoveMpCode = useCallback((mpCode: string) => {
    setLocalMpCodes((prev) => prev.filter((item) => item !== mpCode))
  }, [])

  const handleGenerateReplace = useCallback(() => {
    const start = Number.parseInt(rangeStart, 10)
    const end = Number.parseInt(rangeEnd, 10)

    if (!Number.isInteger(start) || !Number.isInteger(end)) {
      toast.error("Range harus berupa angka")
      return
    }

    if (start < 0 || end < 0 || start > 99 || end > 99) {
      toast.error("Range MP harus di antara 00 sampai 99")
      return
    }

    if (start > end) {
      toast.error("Start tidak boleh lebih besar dari End")
      return
    }

    const generated = Array.from({ length: end - start + 1 }, (_, index) => `MP${String(start + index).padStart(2, "0")}`)
    setLocalMpCodes(normalizeMpCodeList(generated))
    toast.success(`Generated MP${String(start).padStart(2, "0")}-MP${String(end).padStart(2, "0")}. Klik Save untuk publish.`)
  }, [rangeEnd, rangeStart])

  const handleSave = useCallback(async () => {
    if (!user) {
      toast.error("Sesi user tidak ditemukan")
      return
    }

    setDraftStatus("saving")

    const result = await saveProductionFlowDailyReportConfigLatest({
      projectId,
      mpCodes: localMpCodes,
      productNames: localProductNames,
      updatedBy: {
        uid: user.uid,
        fullName: userProfile?.fullName ?? user.displayName ?? user.email ?? undefined,
      },
    })

    if (result.error) {
      setDraftStatus("error")
      toast.error(result.error)
      return
    }

    const signature = createMpSignature(localMpCodes)
    setLastSyncedSignature(signature)
    setDraftStatus("saved")
    toast.success("MP config tersimpan")
  }, [localMpCodes, localProductNames, projectId, user, userProfile?.fullName])

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center justify-between gap-2">
          <span>MP Management</span>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" className="h-8" onClick={handleSave}>
              Simpan
            </Button>
            <Badge variant="secondary" className="h-8">
              {draftStatus === "saving" && "Menyimpan"}
              {draftStatus === "syncing" && "Sinkronisasi"}
              {draftStatus === "saved" && "Tersimpan"}
              {draftStatus === "error" && "Gagal Simpan"}
              {draftStatus === "idle" && (hasUnsavedChanges ? "Belum Disimpan" : "Terbaru")}
            </Badge>
            {remoteUpdatedBy ? <Badge variant="secondary" className="h-8">Oleh {remoteUpdatedBy}</Badge> : null}
          </div>
        </CardTitle>
        <CardDescription>Kelola daftar MP code global untuk project ini (format MP00).</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label>MP Code Baru</Label>
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
            <Input
              value={mpInput}
              placeholder="contoh MP12"
              className="font-mono uppercase"
              onChange={(event) => setMpInput(event.target.value.toUpperCase())}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return
                event.preventDefault()
                handleAddMpCode()
              }}
            />
            <Button type="button" className="w-full sm:w-auto" onClick={handleAddMpCode}>
              <Plus className="mr-2 h-4 w-4" />
              Tambah MP
            </Button>
          </div>
        </div>

        <div className="space-y-2">
          <Label>Generate Rentang MP (Ganti)</Label>
          <div className="grid gap-2 sm:grid-cols-[120px_120px_auto]">
            <Input
              value={rangeStart}
              type="number"
              min={0}
              max={99}
              className="font-mono tabular-nums"
              placeholder="00"
              onChange={(event) => setRangeStart(event.target.value)}
            />
            <Input
              value={rangeEnd}
              type="number"
              min={0}
              max={99}
              className="font-mono tabular-nums"
              placeholder="30"
              onChange={(event) => setRangeEnd(event.target.value)}
            />
            <Button type="button" variant="outline" onClick={handleGenerateReplace}>
              Generate (Ganti)
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">Range memakai format dua digit MP00-MP99.</p>
        </div>

        <div className="space-y-2">
          <Label>MP Code Terdaftar</Label>
          <div className="flex min-h-16 flex-wrap gap-2 rounded-md border p-3">
            {localMpCodes.length > 0 ? (
              localMpCodes.map((mpCode) => (
                <Badge key={mpCode} variant="secondary" className="flex items-center gap-1">
                  <span className="font-mono tabular-nums">{mpCode}</span>
                  <button
                    type="button"
                    className="text-muted-foreground transition hover:text-foreground"
                    onClick={() => handleRemoveMpCode(mpCode)}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </Badge>
              ))
            ) : (
              <span className="text-sm text-muted-foreground">Belum ada MP code terdaftar.</span>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
