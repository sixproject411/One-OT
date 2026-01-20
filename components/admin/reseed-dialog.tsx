"use client"

import { useState } from "react"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { AlertTriangle, Plus, RefreshCw } from "lucide-react"
import type { SeedStats } from "@/lib/firebase/seed-projects"

interface ReseedDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  entityName: string
  stats: SeedStats
  onConfirm: (mode: "additive" | "replace") => Promise<void>
}

export function ReseedDialog({
  open,
  onOpenChange,
  entityName,
  stats,
  onConfirm,
}: ReseedDialogProps) {
  const [mode, setMode] = useState<"additive" | "replace">("replace")
  const [loading, setLoading] = useState(false)

  async function handleConfirm() {
    setLoading(true)
    try {
      await onConfirm(mode)
      onOpenChange(false)
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-md sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Re-seed {entityName}</DialogTitle>
          <DialogDescription>
            Current: {stats.existingCount} records | Seed data:{" "}
            {stats.seedDataCount} items
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <RadioGroup
            value={mode}
            onValueChange={(v) => setMode(v as typeof mode)}
          >
            <div className="flex items-start space-x-3 space-y-0 rounded-md border p-4 transition-colors hover:bg-accent/50">
              <RadioGroupItem value="additive" id="additive" />
              <div className="flex-1">
                <Label
                  htmlFor="additive"
                  className="font-medium cursor-pointer flex items-center gap-1.5"
                >
                  <Plus className="h-4 w-4" />
                  Add Missing Only (Safe)
                </Label>
                <p className="text-sm text-muted-foreground mt-1">
                  Only add new {entityName.toLowerCase()}, skip existing
                  records. Current data remains unchanged.
                </p>
              </div>
            </div>

            <div className="flex items-start space-x-3 space-y-0 rounded-md border border-destructive/50 p-4 transition-colors hover:bg-destructive/5">
              <RadioGroupItem value="replace" id="replace" />
              <div className="flex-1">
                <Label
                  htmlFor="replace"
                  className="font-medium cursor-pointer flex items-center gap-1.5"
                >
                  <RefreshCw className="h-4 w-4" />
                  Replace All (Destructive)
                </Label>
                <p className="text-sm text-muted-foreground mt-1">
                  Delete ALL existing {entityName.toLowerCase()} first, then
                  create from seed data. Lose all custom changes.
                </p>
              </div>
            </div>
          </RadioGroup>

          {mode === "replace" && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                This will permanently delete all {stats.existingCount} existing
                records and reset to default seed data. Type confirmation
                required.
              </AlertDescription>
            </Alert>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button onClick={handleConfirm} disabled={loading}>
            {loading ? "Processing..." : "Continue"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
