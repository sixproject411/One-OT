"use client"

import { useState } from "react"
import { MapPin, Save } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useRole } from "@/lib/hooks/use-role"
import {
  updateTrayWatcherInfo,
  type TrayWatcherDeviceInfo,
  type TrayWatcherNodeSnapshot,
} from "@/features/tray-watcher/data/realtime"

interface TrayWatcherSettingsTabProps {
  node: TrayWatcherNodeSnapshot
  nodeId: string
}

export function TrayWatcherSettingsTab({ node, nodeId }: TrayWatcherSettingsTabProps) {
  const [location, setLocation] = useState(node.info?.location ?? "")
  const [saving, setSaving] = useState(false)
  const { isAdmin } = useRole()

  async function handleSave() {
    setSaving(true)
    try {
      const info: TrayWatcherDeviceInfo = { location }
      await updateTrayWatcherInfo(nodeId, info)
      toast.success("Device info saved")
    } catch (err) {
      toast.error("Failed to save device info")
      console.error(err)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <Card className="border-border/60">
        <CardContent className="space-y-5 p-5 sm:p-6">
          <div className="flex items-center gap-2 text-foreground">
            <MapPin className="h-4 w-4 text-primary" />
            <p className="font-medium">Device Location</p>
          </div>

          <div className="grid max-w-sm gap-2.5">
            <Label htmlFor="location" className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
              Location
            </Label>
            <Input
              id="location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Line A - Rack 3"
              disabled={!isAdmin}
              className="h-10"
            />
            <p className="text-xs text-muted-foreground">
              Nama atau posisi tempat device ini dipasang.
            </p>
          </div>

          <Button
            onClick={handleSave}
            disabled={saving || !isAdmin}
            className="h-10"
          >
            <Save className="mr-2 h-4 w-4" />
            {saving ? "Saving..." : "Save"}
          </Button>

          {!isAdmin && (
            <p className="text-xs text-muted-foreground">
              Hanya admin yang bisa mengubah lokasi device.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
