"use client"

import * as React from "react"
import { Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useAuth } from "@/lib/firebase/auth-context"
import {
  normalizeMpCodes,
  saveProductionDailyReportConfigLatest,
  subscribeProductionDailyReportConfigLatest,
} from "@/lib/firebase/production-daily-report-config"
import { MP_CODE_REGEX } from "./schema"

interface MpManagementProps {
  projectId: string
}

function createMpSignature(mpCodes: string[]): string {
  return JSON.stringify(normalizeMpCodes(mpCodes))
}

export function MpManagement({ projectId }: MpManagementProps) {
  const { user, userProfile, loading: authLoading } = useAuth()
  const [draftStatus, setDraftStatus] = React.useState<"idle" | "syncing" | "saving" | "saved" | "error">("idle")
  const [mpInput, setMpInput] = React.useState("")
  const [localMpCodes, setLocalMpCodes] = React.useState<string[]>([])
  const [remoteUpdatedBy, setRemoteUpdatedBy] = React.useState<string | null>(null)
  const [lastSyncedSignature, setLastSyncedSignature] = React.useState(createMpSignature([]))

  React.useEffect(() => {
    if (authLoading || !user) {
      return
    }

    setDraftStatus("syncing")

    const unsubscribe = subscribeProductionDailyReportConfigLatest(
      projectId,
      (config) => {
        const nextRemoteCodes = config?.mpCodes ?? []
        const nextSignature = createMpSignature(nextRemoteCodes)

        setLocalMpCodes(nextRemoteCodes)
        setLastSyncedSignature(nextSignature)
        setRemoteUpdatedBy(config?.updatedBy?.fullName ?? config?.updatedBy?.uid ?? null)
        setDraftStatus("idle")
      },
      () => {
        setDraftStatus("error")
      }
    )

    return () => unsubscribe()
  }, [authLoading, projectId, user])

  const hasUnsavedChanges = createMpSignature(localMpCodes) !== lastSyncedSignature

  const handleAddMpCode = React.useCallback(() => {
    const normalized = mpInput.trim().toUpperCase()

    if (!normalized) {
      return
    }

    if (!MP_CODE_REGEX.test(normalized)) {
      toast.error("MP code harus format MP00")
      return
    }

    if (localMpCodes.includes(normalized)) {
      toast.error("MP code sudah ada")
      return
    }

    setLocalMpCodes((current) => normalizeMpCodes([...current, normalized]))
    setMpInput("")
  }, [localMpCodes, mpInput])

  const handleRemoveMpCode = React.useCallback((mpCode: string) => {
    setLocalMpCodes((current) => current.filter((value) => value !== mpCode))
  }, [])

  const handleGenerateReplace = React.useCallback(() => {
    const generated = Array.from({ length: 30 }, (_, index) => `MP${String(index + 1).padStart(2, "0")}`)
    setLocalMpCodes(normalizeMpCodes(generated))
    toast.success("Generated MP01-MP30. Click Save to publish.")
  }, [])

  const handleSave = React.useCallback(async () => {
    if (!user) {
      toast.error("User is not authenticated")
      return
    }

    setDraftStatus("saving")

    const result = await saveProductionDailyReportConfigLatest({
      projectId,
      mpCodes: localMpCodes,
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
    toast.success("MP config saved")
  }, [localMpCodes, projectId, user, userProfile?.fullName])

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center justify-between gap-2">
          <span>MP Management</span>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" className="h-8" onClick={handleGenerateReplace}>
              Generate MP01-MP30
            </Button>
            <Button type="button" size="sm" className="h-8" onClick={handleSave}>
              Save
            </Button>
            <Badge variant="secondary" className="h-8">
              {draftStatus === "saving" && "Saving"}
              {draftStatus === "syncing" && "Syncing"}
              {draftStatus === "saved" && "Saved"}
              {draftStatus === "error" && "Save Error"}
              {draftStatus === "idle" && (hasUnsavedChanges ? "Unsaved" : "Up to Date")}
            </Badge>
            {remoteUpdatedBy ? <Badge variant="secondary" className="h-8">By {remoteUpdatedBy}</Badge> : null}
          </div>
        </CardTitle>
        <CardDescription>Manage global MP code list for this project (format MP00).</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label>New MP Code</Label>
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
            <Input
              value={mpInput}
              placeholder="e.g. MP12"
              className="font-mono uppercase"
              onChange={(event) => setMpInput(event.target.value.toUpperCase())}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault()
                  handleAddMpCode()
                }
              }}
            />
            <Button type="button" className="w-full sm:w-auto" onClick={handleAddMpCode}>
              <Plus className="mr-2 h-4 w-4" />
              Add MP
            </Button>
          </div>
        </div>

        <div className="space-y-2">
          <Label>Registered MP Codes</Label>
          <div className="flex flex-wrap gap-2 rounded-md border p-3">
            {localMpCodes.length > 0 ? (
              localMpCodes.map((mpCode) => (
                <Badge key={mpCode} variant="secondary" className="flex items-center gap-1">
                  <span className="font-mono tabular-nums">{mpCode}</span>
                  <button
                    type="button"
                    className="text-muted-foreground hover:text-foreground"
                    onClick={() => handleRemoveMpCode(mpCode)}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </Badge>
              ))
            ) : (
              <span className="text-sm text-muted-foreground">No MP codes configured.</span>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
