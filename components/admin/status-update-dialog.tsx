"use client"

import { useEffect, useState } from "react"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import type { ProjectFirestore, ProjectStatus } from "@/lib/types/project"

interface StatusUpdateDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  project: ProjectFirestore | null
  oldStatus?: ProjectStatus
  newStatus: ProjectStatus | null
  onConfirm: (reason: string) => Promise<void>
}

const STATUS_LABELS: Record<ProjectStatus, string> = {
  active: "Active",
  maintenance: "Maintenance",
  inactive: "Inactive",
  archived: "Archived",
}

const STATUS_VARIANTS: Record<ProjectStatus, "default" | "secondary" | "outline"> = {
  active: "default",
  maintenance: "secondary",
  inactive: "outline",
  archived: "outline",
}

export function StatusUpdateDialog({
  open,
  onOpenChange,
  project,
  oldStatus,
  newStatus,
  onConfirm,
}: StatusUpdateDialogProps) {
  const [reason, setReason] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (!open) {
      const timer = setTimeout(() => {
        setReason("")
      }, 200)
      return () => clearTimeout(timer)
    }
  }, [open])

  async function handleConfirm() {
    setIsSubmitting(true)
    await onConfirm(reason)
    setIsSubmitting(false)
    setReason("")
  }

  if (!project || !newStatus) {
    return null
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>Confirm Status Change</DialogTitle>
          <DialogDescription>
            You are about to change the status for {project.name}. This update
            will be visible to all users immediately.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex items-center gap-2 text-sm">
            <span className="font-medium text-foreground">Status:</span>
            {oldStatus && (
              <Badge variant={STATUS_VARIANTS[oldStatus]}>
                {STATUS_LABELS[oldStatus]}
              </Badge>
            )}
            <span className="text-muted-foreground">→</span>
            <Badge variant={STATUS_VARIANTS[newStatus]}>
              {STATUS_LABELS[newStatus]}
            </Badge>
          </div>

          <div className="space-y-2">
            <Label htmlFor="status-reason">Reason (optional)</Label>
            <Textarea
              id="status-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Example: Scheduled maintenance for sensor calibration"
              rows={3}
              className="resize-none"
            />
            <p className="text-xs text-muted-foreground">
              The reason will appear as a tooltip on the project card.
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button type="button" onClick={handleConfirm} disabled={isSubmitting}>
            {isSubmitting ? "Updating..." : "Confirm Change"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
