"use client"

import * as React from "react"
import { Plus, Trash2 } from "lucide-react"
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
  const [remoteMpCodes, setRemoteMpCodes] = React.useState<string[] | null>(null)
  const [remoteUpdatedBy, setRemoteUpdatedBy] = React.useState<string | null>(null)
  const [appliedSignature, setAppliedSignature] = React.useState(createMpSignature([]))
  const [remoteSignature, setRemoteSignature] = React.useState<string | null>(null)
  const [confirmLoadOpen, setConfirmLoadOpen] = React.useState(false)

  React.useEffect(() => {
    if (authLoading || !user) {
      return
    }

    setDraftStatus("syncing")

    const unsubscribe = subscribeProductionDailyReportConfigLatest(
      projectId,
      (config) => {
        const nextRemoteCodes = config?.mpCodes ?? []
        const nextRemoteSignature = createMpSignature(nextRemoteCodes)

        setRemoteMpCodes(nextRemoteCodes)
        setRemoteSignature(nextRemoteSignature)
        setRemoteUpdatedBy(config?.updatedBy?.fullName ?? config?.updatedBy?.uid ?? null)
        setDraftStatus("idle")
      },
      () => {
        setDraftStatus("error")
      }
    )

    return () => unsubscribe()
  }, [authLoading, projectId, user])

  const hasUnsavedChanges = createMpSignature(localMpCodes) !== appliedSignature
  const hasRemoteUpdate = remoteSignature !== null && remoteSignature !== appliedSignature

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

  const handleLoadRemote = React.useCallback(() => {
    if (!remoteMpCodes) {
      return
    }

    if (hasUnsavedChanges) {
      setConfirmLoadOpen(true)
      return
    }

    const normalized = normalizeMpCodes(remoteMpCodes)
    setLocalMpCodes(normalized)
    setAppliedSignature(createMpSignature(normalized))
    setDraftStatus("idle")
    toast.success("MP config loaded")
  }, [hasUnsavedChanges, remoteMpCodes])

  const handleConfirmLoadRemote = React.useCallback(() => {
    if (!remoteMpCodes) {
      setConfirmLoadOpen(false)
      return
    }

    const normalized = normalizeMpCodes(remoteMpCodes)
    setLocalMpCodes(normalized)
    setAppliedSignature(createMpSignature(normalized))
    setDraftStatus("idle")
    setConfirmLoadOpen(false)
    toast.success("MP config loaded")
  }, [remoteMpCodes])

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
    setAppliedSignature(signature)
    setRemoteSignature(signature)
    setDraftStatus("saved")
    toast.success("MP config saved")
  }, [localMpCodes, projectId, user, userProfile?.fullName])

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center justify-between gap-2">
          <span>MP Management</span>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" className="h-8" disabled={!remoteMpCodes} onClick={handleLoadRemote}>
              Load
            </Button>
            <Button type="button" size="sm" className="h-8" onClick={handleSave}>
              Save
            </Button>
            <Badge variant="secondary" className="h-8">
              {draftStatus === "saving" && "Saving"}
              {draftStatus === "syncing" && "Syncing"}
              {draftStatus === "saved" && "Saved"}
              {draftStatus === "error" && "Save Error"}
              {draftStatus === "idle" && (hasRemoteUpdate ? "Remote Update" : "Up to Date")}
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

      <AlertDialog open={confirmLoadOpen} onOpenChange={setConfirmLoadOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Load latest MP config?</AlertDialogTitle>
            <AlertDialogDescription>
              Unsaved local MP code changes will be overwritten by the latest shared config.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmLoadRemote}>Load</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
