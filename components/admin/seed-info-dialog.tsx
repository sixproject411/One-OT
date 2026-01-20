"use client"

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import type { SeedStats } from "@/lib/firebase/seed-projects"

interface SeedInfoDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  entityName: string
  stats: SeedStats
}

export function SeedInfoDialog({
  open,
  onOpenChange,
  entityName,
  stats,
}: SeedInfoDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-md sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>📊 {entityName} Seed Information</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">Current Database</p>
              <p className="text-2xl font-bold">{stats.existingCount}</p>
              <p className="text-xs text-muted-foreground">records</p>
            </div>

            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">Seed Data Available</p>
              <p className="text-2xl font-bold">{stats.seedDataCount}</p>
              <p className="text-xs text-muted-foreground">items</p>
            </div>
          </div>

          <div className="rounded-md bg-muted p-3">
            <p className="text-sm font-medium">
              Status: {stats.isEmpty ? "⚠️ Empty" : "✅ Populated"}
            </p>
          </div>
        </div>

        <Button onClick={() => onOpenChange(false)} className="w-full">
          Close
        </Button>
      </DialogContent>
    </Dialog>
  )
}
