"use client"

import * as React from "react"
import { Check, Pencil, Plus, Trash2, X } from "lucide-react"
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
import { useAuth } from "@/lib/firebase/auth-context"
import {
  normalizeProductNames,
  saveProductionDailyReportConfigLatest,
  subscribeProductionDailyReportConfigLatest,
} from "@/lib/firebase/production-daily-report-config"

interface ProductManagementProps {
  projectId: string
}

function createProductSignature(productNames: string[]): string {
  return JSON.stringify(normalizeProductNames(productNames))
}

export function ProductManagement({ projectId }: ProductManagementProps) {
  const { user, userProfile, loading: authLoading } = useAuth()
  const [draftStatus, setDraftStatus] = React.useState<"idle" | "syncing" | "saving" | "saved" | "error">("idle")
  const [searchValue, setSearchValue] = React.useState("")
  const [productInput, setProductInput] = React.useState("")
  const [localProductNames, setLocalProductNames] = React.useState<string[]>([])
  const [remoteUpdatedBy, setRemoteUpdatedBy] = React.useState<string | null>(null)
  const [lastSyncedSignature, setLastSyncedSignature] = React.useState(createProductSignature([]))
  const [editingName, setEditingName] = React.useState<string | null>(null)
  const [editingValue, setEditingValue] = React.useState("")
  const [deletingName, setDeletingName] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (authLoading || !user) {
      return
    }

    setDraftStatus("syncing")

    const unsubscribe = subscribeProductionDailyReportConfigLatest(
      projectId,
      (config) => {
        const nextRemoteProducts = config?.productNames ?? []
        const nextSignature = createProductSignature(nextRemoteProducts)

        setLocalProductNames(nextRemoteProducts)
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

  const hasUnsavedChanges = createProductSignature(localProductNames) !== lastSyncedSignature

  const handleAddProduct = React.useCallback(() => {
    const normalizedInput = normalizeProductNames([productInput])
    const nextName = normalizedInput[0]

    if (!nextName) {
      return
    }

    const exists = localProductNames.some((name) => name.localeCompare(nextName, undefined, { sensitivity: "base" }) === 0)
    if (exists) {
      toast.error("Product already exists")
      return
    }

    setLocalProductNames((current) => normalizeProductNames([...current, nextName]))
    setProductInput("")
  }, [localProductNames, productInput])

  const handleStartEdit = React.useCallback((name: string) => {
    setEditingName(name)
    setEditingValue(name)
  }, [])

  const handleCancelEdit = React.useCallback(() => {
    setEditingName(null)
    setEditingValue("")
  }, [])

  const handleSaveEdit = React.useCallback(() => {
    if (!editingName) {
      return
    }

    const normalizedInput = normalizeProductNames([editingValue])
    const nextName = normalizedInput[0]

    if (!nextName) {
      toast.error("Product name cannot be empty")
      return
    }

    const hasDuplicate = localProductNames.some(
      (name) =>
        name !== editingName &&
        name.localeCompare(nextName, undefined, { sensitivity: "base" }) === 0
    )

    if (hasDuplicate) {
      toast.error("Product already exists")
      return
    }

    setLocalProductNames((current) =>
      normalizeProductNames(current.map((name) => (name === editingName ? nextName : name)))
    )
    setEditingName(null)
    setEditingValue("")
  }, [editingName, editingValue, localProductNames])

  const handleConfirmDelete = React.useCallback(() => {
    if (!deletingName) {
      return
    }

    setLocalProductNames((current) => current.filter((name) => name !== deletingName))
    if (editingName === deletingName) {
      setEditingName(null)
      setEditingValue("")
    }
    setDeletingName(null)
  }, [deletingName, editingName])

  const handleSave = React.useCallback(async () => {
    if (!user) {
      toast.error("User is not authenticated")
      return
    }

    setDraftStatus("saving")

    const result = await saveProductionDailyReportConfigLatest({
      projectId,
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

    const signature = createProductSignature(localProductNames)
    setLastSyncedSignature(signature)
    setDraftStatus("saved")
    toast.success("Product master saved")
  }, [localProductNames, projectId, user, userProfile?.fullName])

  const filteredProductNames = React.useMemo(() => {
    const normalizedSearch = searchValue.trim().toLocaleLowerCase()
    if (!normalizedSearch) {
      return localProductNames
    }

    return localProductNames.filter((name) => name.toLocaleLowerCase().includes(normalizedSearch))
  }, [localProductNames, searchValue])

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center justify-between gap-2">
          <span>Product Management</span>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" className="h-8" onClick={() => void handleSave()} disabled={draftStatus === "saving"}>
              Save
            </Button>
            <Badge variant="secondary" className="h-8">
              {draftStatus === "saving" && "Saving"}
              {draftStatus === "syncing" && "Syncing"}
              {draftStatus === "saved" && "Saved"}
              {draftStatus === "error" && "Sync Error"}
              {draftStatus === "idle" && (hasUnsavedChanges ? "Unsaved" : "Up to Date")}
            </Badge>
            <Badge variant="outline" className="h-8">{localProductNames.length} Products</Badge>
            {remoteUpdatedBy ? <Badge variant="secondary" className="h-8">By {remoteUpdatedBy}</Badge> : null}
          </div>
        </CardTitle>
        <CardDescription>
          Product names are collected automatically when saving Daily Report (only from lines that are ON).
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="space-y-2">
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
            <Input
              value={productInput}
              onChange={(event) => setProductInput(event.target.value)}
              placeholder="e.g. WF VA Jar 240 g PND"
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault()
                  handleAddProduct()
                }
              }}
            />
            <Button type="button" className="w-full sm:w-auto" onClick={handleAddProduct}>
              <Plus className="mr-2 h-4 w-4" />
              Add Product
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Product names are unique (case-insensitive). Changes are local until you click Save.
          </p>
        </div>

        <div className="space-y-2">
          <Input
            value={searchValue}
            onChange={(event) => setSearchValue(event.target.value)}
            placeholder="Search product names..."
          />
          <p className="text-xs text-muted-foreground">
            Contains search, case-insensitive.
          </p>
        </div>

        <div className="max-h-[60svh] overflow-auto rounded-md border p-3">
          {filteredProductNames.length > 0 ? (
            <div className="space-y-2">
              {filteredProductNames.map((name) => (
                <div key={name} className="rounded-md border bg-muted/30 px-3 py-2">
                  {editingName === name ? (
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <Input
                        value={editingValue}
                        onChange={(event) => setEditingValue(event.target.value)}
                        className="h-9"
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault()
                            handleSaveEdit()
                          }

                          if (event.key === "Escape") {
                            event.preventDefault()
                            handleCancelEdit()
                          }
                        }}
                      />
                      <div className="flex items-center gap-2">
                        <Button type="button" size="icon" variant="secondary" className="h-9 w-9" onClick={handleSaveEdit}>
                          <Check className="h-4 w-4" />
                        </Button>
                        <Button type="button" size="icon" variant="ghost" className="h-9 w-9" onClick={handleCancelEdit}>
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <p className="min-w-0 break-words text-sm">{name}</p>
                      <div className="flex shrink-0 items-center gap-2">
                        <Button type="button" size="icon" variant="ghost" className="h-8 w-8" onClick={() => handleStartEdit(name)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-destructive hover:bg-destructive/10"
                          onClick={() => setDeletingName(name)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-md border border-dashed py-6 text-center text-sm text-muted-foreground">
              {localProductNames.length === 0 ? "No products saved yet." : "No products matched your search."}
            </div>
          )}
        </div>
      </CardContent>

      <AlertDialog
        open={deletingName !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeletingName(null)
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Product</AlertDialogTitle>
            <AlertDialogDescription>
              {deletingName
                ? `Are you sure you want to remove "${deletingName}" from product master list?`
                : "Are you sure you want to remove this product?"}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleConfirmDelete}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
