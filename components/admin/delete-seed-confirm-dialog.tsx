"use client"

import { useState } from "react"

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
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AlertTriangle } from "lucide-react"

interface DeleteSeedConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  entityName: string
  count: number
  onConfirm: () => Promise<void>
}

export function DeleteSeedConfirmDialog({
  open,
  onOpenChange,
  entityName,
  count,
  onConfirm,
}: DeleteSeedConfirmDialogProps) {
  const [confirmText, setConfirmText] = useState("")
  const [loading, setLoading] = useState(false)

  const isValid = confirmText === "DELETE"

  async function handleConfirm() {
    if (!isValid) return

    setLoading(true)
    try {
      await onConfirm()
      onOpenChange(false)
      setConfirmText("")
    } finally {
      setLoading(false)
    }
  }

  function handleOpenChange(open: boolean) {
    if (!open) {
      setConfirmText("")
    }
    onOpenChange(open)
  }

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent className="w-[calc(100%-2rem)] max-w-md">
        <AlertDialogHeader>
          <div className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="h-5 w-5" />
            <AlertDialogTitle>DANGER: Destructive Action</AlertDialogTitle>
          </div>
          <AlertDialogDescription className="space-y-3 pt-2">
            <p>
              You are about to{" "}
              <strong className="text-destructive">DELETE all {count}</strong>{" "}
              {entityName.toLowerCase()} and reset to default seed data.
            </p>

            <div className="rounded-md bg-destructive/10 p-3 text-sm">
              <p className="font-medium text-destructive mb-2">
                This will PERMANENTLY REMOVE:
              </p>
              <ul className="space-y-1 text-destructive/90">
                <li>✗ All custom status changes</li>
                <li>✗ All notes and reasons</li>
                <li>✗ All update history</li>
              </ul>
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirm-delete" className="text-foreground">
                Type <strong className="font-mono">DELETE</strong> to confirm:
              </Label>
              <Input
                id="confirm-delete"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder="DELETE"
                className="font-mono"
                disabled={loading}
              />
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>

        <AlertDialogFooter className="gap-2 sm:gap-0">
          <AlertDialogCancel disabled={loading}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleConfirm}
            disabled={!isValid || loading}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {loading ? "Deleting..." : "Delete & Re-seed"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
