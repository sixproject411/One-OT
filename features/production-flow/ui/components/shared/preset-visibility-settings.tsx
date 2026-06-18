"use client"

import { AlertTriangle, RotateCcw, Save } from "lucide-react"
import type { User } from "firebase/auth"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { TabsContent } from "@/components/ui/tabs"
import {
  ORDERED_PRESET_IDS,
  PRESET_DISPLAY_CONFIG,
  type ProductionFlowPresetId,
} from "@/features/production-flow/input/config"
import type { PresetVisibilityConfigUser } from "@/features/production-flow/data/config/preset-visibility-config-firestore"
import { cn } from "@/lib/utils"

interface PresetVisibilitySettingsProps {
  draftEnabledPresets: Set<ProductionFlowPresetId>
  onToggle: (presetId: ProductionFlowPresetId) => void
  onSelectAll: () => void
  onDeselectAll: () => void
  onSave: () => void | Promise<void>
  onReset: () => void
  isSaving: boolean
  isDirty: boolean
  updatedAt: Date | null
  updatedBy: PresetVisibilityConfigUser | null
  user: User | null
}

export function PresetVisibilitySettings({
  draftEnabledPresets,
  onToggle,
  onSelectAll,
  onDeselectAll,
  onSave,
  onReset,
  isSaving,
  isDirty,
  updatedAt,
  updatedBy,
  user,
}: PresetVisibilitySettingsProps) {
  const enabledCount = draftEnabledPresets.size
  const totalCount = ORDERED_PRESET_IDS.length
  const allSelected = enabledCount === totalCount
  const noneSelected = enabledCount === 0

  const updatedAtText = updatedAt
    ? new Intl.DateTimeFormat("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(updatedAt)
    : "Belum pernah disimpan"

  const updatedByText = updatedBy?.fullName ?? updatedBy?.uid ?? null

  return (
    <TabsContent value="settings" className="space-y-4">
      {/* Header card */}
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <CardTitle className="text-base sm:text-lg">Pengaturan Preset</CardTitle>
              <CardDescription>
                Aktifkan atau nonaktifkan preset yang akan muncul di Single Input dan Bundle Input.
                Preset yang dinonaktifkan tidak akan tersedia untuk upload.
              </CardDescription>
            </div>
            <Badge
              variant={enabledCount === 0 ? "destructive" : "secondary"}
              className="w-fit shrink-0"
            >
              {enabledCount} / {totalCount} aktif
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Quick actions */}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onSelectAll}
              disabled={allSelected || isSaving}
            >
              Aktifkan Semua
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onDeselectAll}
              disabled={noneSelected || isSaving}
            >
              Nonaktifkan Semua
            </Button>
          </div>

          {/* Warning if none enabled */}
          {noneSelected ? (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Tidak ada preset aktif</AlertTitle>
              <AlertDescription>
                Semua preset dinonaktifkan. Upload file tidak akan tersedia sampai minimal satu
                preset diaktifkan.
              </AlertDescription>
            </Alert>
          ) : null}

          {/* Preset list */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {ORDERED_PRESET_IDS.map((presetId) => {
              const info = PRESET_DISPLAY_CONFIG[presetId]
              const isEnabled = draftEnabledPresets.has(presetId)

              return (
                <div
                  key={presetId}
                  className={cn(
                    "flex items-start gap-3 rounded-xl border p-4 transition-colors",
                    isEnabled
                      ? "border-primary/30 bg-primary/5"
                      : "border-border bg-muted/20 opacity-60",
                  )}
                >
                  <Switch
                    id={`preset-switch-${presetId}`}
                    checked={isEnabled}
                    onCheckedChange={() => onToggle(presetId)}
                    disabled={isSaving}
                    className="mt-0.5 shrink-0"
                    aria-label={`${isEnabled ? "Nonaktifkan" : "Aktifkan"} preset ${info.label}`}
                  />
                  <label
                    htmlFor={`preset-switch-${presetId}`}
                    className={cn(
                      "flex cursor-pointer flex-col gap-0.5",
                      isSaving && "cursor-not-allowed",
                    )}
                  >
                    <span className="text-sm font-medium leading-tight">{info.label}</span>
                    <span className="text-xs text-muted-foreground">{info.description}</span>
                  </label>
                </div>
              )
            })}
          </div>
        </CardContent>
      </Card>

      {/* Save / reset card */}
      <Card>
        <CardContent className="pt-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5 text-sm text-muted-foreground">
              <p>
                Terakhir disimpan:{" "}
                <span className="font-medium text-foreground">{updatedAtText}</span>
              </p>
              {updatedByText ? (
                <p>
                  Oleh:{" "}
                  <span className="font-medium text-foreground">{updatedByText}</span>
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                onClick={onReset}
                disabled={!isDirty || isSaving}
                className="w-full sm:w-auto"
              >
                <RotateCcw className="mr-2 h-4 w-4" />
                Reset Draft
              </Button>
              <Button
                type="button"
                onClick={() => void onSave()}
                disabled={!isDirty || isSaving || !user}
                className="w-full sm:w-auto"
              >
                {isSaving ? (
                  <span className="inline-flex items-center gap-2">
                    <Save className="h-4 w-4 animate-pulse" />
                    Menyimpan...
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-2">
                    <Save className="h-4 w-4" />
                    Simpan Konfigurasi
                  </span>
                )}
              </Button>
            </div>
          </div>

          {!user ? (
            <p className="mt-3 text-xs text-destructive">
              Login diperlukan untuk menyimpan konfigurasi.
            </p>
          ) : null}
        </CardContent>
      </Card>
    </TabsContent>
  )
}
