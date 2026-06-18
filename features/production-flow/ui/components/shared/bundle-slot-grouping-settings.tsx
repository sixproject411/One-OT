"use client"

import { useEffect, useMemo, useState } from "react"
import { type User } from "firebase/auth"
import {
  DndContext,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core"
import { CSS } from "@dnd-kit/utilities"
import {
  AlertTriangle,
  FolderKanban,
  GripVertical,
  Monitor,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { TabsContent } from "@/components/ui/tabs"
import {
  MAX_GROUP_NAME_LENGTH,
  type BundleSlotGroup,
  type BundleSlotGroupingConfigUser,
} from "@/features/production-flow/data/config/bundle-slot-grouping-config-firestore"
import {
  DEFAULT_PRODUCTION_FLOW_BUNDLE_SLOT_CONFIG_BY_ID,
  type ProductionFlowBundleSlotId,
} from "@/features/production-flow/input/config"
import { cn } from "@/lib/utils"

interface BundleSlotGroupingSettingsProps {
  draftGroups: BundleSlotGroup[]
  onCreateGroup: () => void
  onDeleteGroup: (groupId: string) => void
  onRenameGroup: (groupId: string, newName: string) => void
  onMoveSlot: (slotId: ProductionFlowBundleSlotId, targetGroupId: string) => void
  onSave: () => void | Promise<void>
  onReset: () => void
  isSaving: boolean
  isDirty: boolean
  updatedAt: Date | null
  updatedBy: BundleSlotGroupingConfigUser | null
  user: User | null
}

interface GroupDropZoneProps {
  group: BundleSlotGroup
  isDesktop: boolean
  activeSlotId: ProductionFlowBundleSlotId | null
  onRenameGroup: (groupId: string, newName: string) => void
  onDeleteGroup: (groupId: string) => void
  isSaving: boolean
}

interface DraggableSlotChipProps {
  slotId: ProductionFlowBundleSlotId
  groupId: string
  isDesktop: boolean
}

function useDesktopLayout(minWidth = 1024): boolean {
  const [isDesktop, setIsDesktop] = useState(false)

  useEffect(() => {
    if (typeof window === "undefined") {
      return
    }

    const mediaQuery = window.matchMedia(`(min-width: ${minWidth}px)`)
    const sync = (matches: boolean) => setIsDesktop(matches)
    sync(mediaQuery.matches)

    const handleChange = (event: MediaQueryListEvent) => sync(event.matches)
    mediaQuery.addEventListener("change", handleChange)
    return () => mediaQuery.removeEventListener("change", handleChange)
  }, [minWidth])

  return isDesktop
}

function GroupDropZone({
  group,
  isDesktop,
  activeSlotId,
  onRenameGroup,
  onDeleteGroup,
  isSaving,
}: GroupDropZoneProps) {
  const { isOver, setNodeRef } = useDroppable({
    id: group.id,
    disabled: !isDesktop || isSaving,
  })

  return (
    <Card
      ref={setNodeRef}
      className={cn(
        "border-border transition-colors",
        isDesktop && activeSlotId && "border-dashed",
        isDesktop && isOver && "border-primary bg-primary/5",
      )}
    >
      <CardHeader className="space-y-3 pb-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1 space-y-2">
            <Input
              value={group.name}
              onChange={(event) => onRenameGroup(group.id, event.target.value)}
              disabled={!isDesktop || isSaving || group.id === "default-ungrouped"}
              maxLength={MAX_GROUP_NAME_LENGTH}
              className="h-9"
              aria-label={`Nama grup ${group.name}`}
            />
            <CardDescription>
              {group.slotIds.length} slot di grup ini.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2 self-start">
            <Badge variant="secondary">{group.slotIds.length} slot</Badge>
            <Button
              type="button"
              size="icon"
              variant="outline"
              onClick={() => onDeleteGroup(group.id)}
              disabled={!isDesktop || isSaving || group.id === "default-ungrouped"}
              aria-label={`Hapus grup ${group.name}`}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
        {isDesktop && activeSlotId ? (
          <p className="text-xs text-muted-foreground">
            Lepas slot ke card ini untuk memindahkan grup.
          </p>
        ) : null}
      </CardHeader>
      <CardContent>
        <div className="flex min-h-28 flex-wrap gap-2 rounded-xl border border-dashed bg-muted/20 p-3">
          {group.slotIds.length > 0 ? (
            group.slotIds.map((slotId) => (
              <DraggableSlotChip
                key={slotId}
                slotId={slotId}
                groupId={group.id}
                isDesktop={isDesktop}
              />
            ))
          ) : (
            <p className="text-sm text-muted-foreground">Belum ada slot di grup ini.</p>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

function DraggableSlotChip({ slotId, groupId, isDesktop }: DraggableSlotChipProps) {
  const slot = DEFAULT_PRODUCTION_FLOW_BUNDLE_SLOT_CONFIG_BY_ID[slotId]
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `${groupId}::${slotId}`,
    data: { slotId, groupId },
    disabled: !isDesktop,
  })

  const style = transform
    ? { transform: CSS.Translate.toString(transform) }
    : undefined

  return (
    <button
      ref={setNodeRef}
      type="button"
      style={style}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-full border bg-background px-2.5 text-left text-xs font-medium leading-none shadow-sm transition-opacity",
        isDesktop ? "cursor-grab active:cursor-grabbing" : "cursor-default",
        isDragging && "opacity-60",
      )}
      {...attributes}
      {...listeners}
    >
      {isDesktop ? <GripVertical className="h-3.5 w-3.5 shrink-0 text-muted-foreground" /> : null}
      <span className="max-w-[180px] truncate">{slot.label}</span>
    </button>
  )
}

export function BundleSlotGroupingSettings({
  draftGroups,
  onCreateGroup,
  onDeleteGroup,
  onRenameGroup,
  onMoveSlot,
  onSave,
  onReset,
  isSaving,
  isDirty,
  updatedAt,
  updatedBy,
  user,
}: BundleSlotGroupingSettingsProps) {
  const isDesktop = useDesktopLayout()
  const isInteractive = isDesktop && !isSaving
  const [activeSlotId, setActiveSlotId] = useState<ProductionFlowBundleSlotId | null>(null)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }))

  const groupCount = draftGroups.length
  const slotCount = useMemo(
    () => draftGroups.reduce((total, group) => total + group.slotIds.length, 0),
    [draftGroups],
  )
  const updatedAtText = updatedAt
    ? new Intl.DateTimeFormat("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(updatedAt)
    : "Belum pernah disimpan"
  const updatedByText = updatedBy?.fullName ?? updatedBy?.uid ?? null

  const handleDragStart = (event: DragStartEvent) => {
    const slotId = event.active.data.current?.slotId
    setActiveSlotId(typeof slotId === "string" ? (slotId as ProductionFlowBundleSlotId) : null)
  }

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveSlotId(null)

    const slotId = event.active.data.current?.slotId
    const sourceGroupId = event.active.data.current?.groupId
    const targetGroupId = event.over?.id

    if (
      typeof slotId !== "string" ||
      typeof sourceGroupId !== "string" ||
      typeof targetGroupId !== "string" ||
      sourceGroupId === targetGroupId
    ) {
      return
    }

    onMoveSlot(slotId as ProductionFlowBundleSlotId, targetGroupId)
  }

  return (
    <TabsContent value="settings" className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <CardTitle className="text-base sm:text-lg">Grouping Bundle Upload</CardTitle>
              <CardDescription>
                Atur kelompok slot untuk tampilan bundle upload. Perubahan draft langsung memengaruhi layout bundle sebelum disimpan.
              </CardDescription>
            </div>
            <Badge variant="secondary" className="w-fit shrink-0">
              {groupCount} grup / {slotCount} slot
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <Button type="button" variant="outline" onClick={onCreateGroup} disabled={!isInteractive} className="w-full sm:w-auto">
              <Plus className="mr-2 h-4 w-4" />
              Tambah Grup
            </Button>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <FolderKanban className="h-4 w-4" />
              Laptop `1280x800` aktif drag-drop. Tablet `834x1194` dan mobile `390x844` tetap rapi, tapi mode grouping hanya baca.
            </div>
          </div>

          {!isDesktop ? (
            <Alert>
              <Monitor className="h-4 w-4" />
              <AlertTitle>Grouping interaktif hanya di laptop</AlertTitle>
              <AlertDescription>
                Layout tetap responsif di tablet dan mobile, tetapi drag-drop dipakai khusus layar laptop/desktop agar pemindahan slot tetap presisi.
              </AlertDescription>
            </Alert>
          ) : null}

          <DndContext
            sensors={sensors}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
          >
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2 2xl:grid-cols-3">
              {draftGroups.map((group) => (
                <GroupDropZone
                  key={group.id}
                  group={group}
                  isDesktop={isDesktop}
                  activeSlotId={activeSlotId}
                  onRenameGroup={onRenameGroup}
                  onDeleteGroup={onDeleteGroup}
                  isSaving={isSaving}
                />
              ))}
            </div>
          </DndContext>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5 text-sm text-muted-foreground">
              <p>
                Terakhir disimpan: <span className="font-medium text-foreground">{updatedAtText}</span>
              </p>
              {updatedByText ? (
                <p>
                  Oleh: <span className="font-medium text-foreground">{updatedByText}</span>
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                onClick={onReset}
                disabled={!isDesktop || !isDirty || isSaving}
                className="w-full sm:w-auto"
              >
                <RotateCcw className="mr-2 h-4 w-4" />
                Reset Draft
              </Button>
              <Button
                type="button"
                onClick={() => void onSave()}
                disabled={!isDesktop || !isDirty || isSaving || !user}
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
                    Simpan Grouping
                  </span>
                )}
              </Button>
            </div>
          </div>

          {!user ? (
            <p className="mt-3 text-xs text-destructive">
              Login diperlukan untuk menyimpan konfigurasi grouping.
            </p>
          ) : null}

          {!isDesktop ? (
            <div className="mt-3 flex items-start gap-2 rounded-lg border bg-muted/20 p-3 text-xs text-muted-foreground">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                Anda masih bisa melihat hasil grouping di tablet dan mobile. Untuk mengubah anggota grup, buka halaman ini di laptop atau desktop.
              </p>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </TabsContent>
  )
}
