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
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { useIsMobile } from "@/hooks/use-mobile"
import { useAuth } from "@/lib/firebase/auth-context"
import {
  normalizeProductCatalog,
  normalizeProductLabel,
  resolveCanonicalProductName,
  saveProductionDailyReportConfigLatest,
  subscribeProductionDailyReportConfigLatest,
  type ProductCatalogItem,
} from "@/features/production-daily-report-form/data/config"

interface ProductManagementProps {
  projectId: string
}

interface EditingAliasState {
  productId: string
  aliasIndex: number
  value: string
}

function createCatalogSignature(products: ProductCatalogItem[]): string {
  return JSON.stringify(normalizeProductCatalog(products))
}

function hasNameConflict(products: ProductCatalogItem[], candidateName: string, ignoreProductId?: string): boolean {
  const normalized = normalizeProductLabel(candidateName)
  if (!normalized) {
    return false
  }

  const matchedCanonical = resolveCanonicalProductName(
    products.filter((product) => product.id !== ignoreProductId),
    normalized
  )
  return Boolean(matchedCanonical)
}

export function ProductManagement({ projectId }: ProductManagementProps) {
  const { user, userProfile, loading: authLoading } = useAuth()
  const isMobile = useIsMobile()

  const [draftStatus, setDraftStatus] = React.useState<"idle" | "syncing" | "saving" | "saved" | "error">("idle")
  const [searchValue, setSearchValue] = React.useState("")
  const [newCanonicalInput, setNewCanonicalInput] = React.useState("")
  const [localProducts, setLocalProducts] = React.useState<ProductCatalogItem[]>([])
  const [lastSyncedSignature, setLastSyncedSignature] = React.useState(createCatalogSignature([]))
  const [remoteUpdatedBy, setRemoteUpdatedBy] = React.useState<string | null>(null)

  const [editingProductId, setEditingProductId] = React.useState<string | null>(null)
  const [editingCanonicalValue, setEditingCanonicalValue] = React.useState("")

  const [aliasInputByProductId, setAliasInputByProductId] = React.useState<Record<string, string>>({})
  const [editingAlias, setEditingAlias] = React.useState<EditingAliasState | null>(null)

  const [deletingProductId, setDeletingProductId] = React.useState<string | null>(null)
  const [editorOpen, setEditorOpen] = React.useState(false)
  const [selectedProductId, setSelectedProductId] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (authLoading || !user) {
      return
    }

    setDraftStatus("syncing")

    const unsubscribe = subscribeProductionDailyReportConfigLatest(
      projectId,
      (config) => {
        const nextProducts = config?.products ?? []
        setLocalProducts(nextProducts)
        setLastSyncedSignature(createCatalogSignature(nextProducts))
        setRemoteUpdatedBy(config?.updatedBy?.fullName ?? config?.updatedBy?.uid ?? null)
        setDraftStatus("idle")
      },
      () => {
        setDraftStatus("error")
      }
    )

    return () => unsubscribe()
  }, [authLoading, projectId, user])

  const hasUnsavedChanges = createCatalogSignature(localProducts) !== lastSyncedSignature

  const filteredProducts = React.useMemo(() => {
    const normalizedSearch = searchValue.trim().toLocaleLowerCase()
    if (!normalizedSearch) {
      return localProducts.map((product) => ({
        product,
        matchedAlias: null as string | null,
      }))
    }

    return localProducts
      .map((product) => {
        if (product.canonicalName.toLocaleLowerCase().includes(normalizedSearch)) {
          return {
            product,
            matchedAlias: null,
          }
        }

        const matchedAlias = product.aliases.find((alias) => alias.toLocaleLowerCase().includes(normalizedSearch))
        if (!matchedAlias) {
          return null
        }

        return {
          product,
          matchedAlias,
        }
      })
      .filter((item): item is { product: ProductCatalogItem; matchedAlias: string | null } => item !== null)
  }, [localProducts, searchValue])

  const selectedProduct = React.useMemo(() => {
    if (!selectedProductId) {
      return null
    }

    return localProducts.find((product) => product.id === selectedProductId) ?? null
  }, [localProducts, selectedProductId])

  const closeEditor = React.useCallback(() => {
    setEditorOpen(false)
    setSelectedProductId(null)
    setEditingProductId(null)
    setEditingCanonicalValue("")
    setEditingAlias(null)
  }, [])

  const openEditor = React.useCallback((product: ProductCatalogItem) => {
    setSelectedProductId(product.id)
    setEditorOpen(true)
    setEditingProductId(null)
    setEditingCanonicalValue("")
    setEditingAlias(null)
  }, [])

  const handleEditorOpenChange = React.useCallback(
    (open: boolean) => {
      if (!open) {
        closeEditor()
        return
      }

      setEditorOpen(true)
    },
    [closeEditor]
  )

  const handleAddProduct = React.useCallback(() => {
    const normalizedInput = normalizeProductLabel(newCanonicalInput)
    if (!normalizedInput) {
      return
    }

    if (hasNameConflict(localProducts, normalizedInput)) {
      toast.error("Product name already exists as canonical or alias")
      return
    }

    setLocalProducts((current) =>
      normalizeProductCatalog([
        ...current,
        {
          id: "",
          canonicalName: normalizedInput,
          aliases: [],
        },
      ])
    )
    setNewCanonicalInput("")
  }, [localProducts, newCanonicalInput])

  const handleStartEditProduct = React.useCallback((product: ProductCatalogItem) => {
    setEditingProductId(product.id)
    setEditingCanonicalValue(product.canonicalName)
  }, [])

  const handleCancelEditProduct = React.useCallback(() => {
    setEditingProductId(null)
    setEditingCanonicalValue("")
  }, [])

  const handleSaveEditProduct = React.useCallback(() => {
    if (!editingProductId) {
      return
    }

    const normalizedInput = normalizeProductLabel(editingCanonicalValue)
    if (!normalizedInput) {
      toast.error("Product name cannot be empty")
      return
    }

    if (hasNameConflict(localProducts, normalizedInput, editingProductId)) {
      toast.error("Product name already exists")
      return
    }

    setLocalProducts((current) =>
      normalizeProductCatalog(
        current.map((product) =>
          product.id === editingProductId
            ? {
                ...product,
                canonicalName: normalizedInput,
              }
            : product
        )
      )
    )
    setEditingProductId(null)
    setEditingCanonicalValue("")
  }, [editingCanonicalValue, editingProductId, localProducts])

  const handleDeleteProduct = React.useCallback(() => {
    if (!deletingProductId) {
      return
    }

    setLocalProducts((current) => current.filter((product) => product.id !== deletingProductId))
    if (editingProductId === deletingProductId) {
      setEditingProductId(null)
      setEditingCanonicalValue("")
    }
    if (selectedProductId === deletingProductId) {
      closeEditor()
    }
    setDeletingProductId(null)
  }, [closeEditor, deletingProductId, editingProductId, selectedProductId])

  const handleAddAlias = React.useCallback(
    (productId: string) => {
      const inputValue = aliasInputByProductId[productId] ?? ""
      const normalizedAlias = normalizeProductLabel(inputValue)
      if (!normalizedAlias) {
        return
      }

      if (hasNameConflict(localProducts, normalizedAlias, productId)) {
        toast.error("Alias already exists in product catalog")
        return
      }

      setLocalProducts((current) =>
        normalizeProductCatalog(
          current.map((product) =>
            product.id === productId
              ? {
                  ...product,
                  aliases: [...product.aliases, normalizedAlias],
                }
              : product
          )
        )
      )

      setAliasInputByProductId((current) => ({
        ...current,
        [productId]: "",
      }))
    },
    [aliasInputByProductId, localProducts]
  )

  const handleStartEditAlias = React.useCallback((productId: string, aliasIndex: number, aliasValue: string) => {
    setEditingAlias({
      productId,
      aliasIndex,
      value: aliasValue,
    })
  }, [])

  const handleCancelEditAlias = React.useCallback(() => {
    setEditingAlias(null)
  }, [])

  const handleSaveEditAlias = React.useCallback(() => {
    if (!editingAlias) {
      return
    }

    const normalizedAlias = normalizeProductLabel(editingAlias.value)
    if (!normalizedAlias) {
      toast.error("Alias cannot be empty")
      return
    }

    if (hasNameConflict(localProducts, normalizedAlias, editingAlias.productId)) {
      toast.error("Alias already exists in product catalog")
      return
    }

    setLocalProducts((current) =>
      normalizeProductCatalog(
        current.map((product) => {
          if (product.id !== editingAlias.productId) {
            return product
          }

          return {
            ...product,
            aliases: product.aliases.map((alias, aliasIndex) =>
              aliasIndex === editingAlias.aliasIndex ? normalizedAlias : alias
            ),
          }
        })
      )
    )

    setEditingAlias(null)
  }, [editingAlias, localProducts])

  const handleDeleteAlias = React.useCallback((productId: string, aliasIndex: number) => {
    setLocalProducts((current) =>
      normalizeProductCatalog(
        current.map((product) => {
          if (product.id !== productId) {
            return product
          }

          return {
            ...product,
            aliases: product.aliases.filter((_, currentAliasIndex) => currentAliasIndex !== aliasIndex),
          }
        })
      )
    )

    setEditingAlias((current) => {
      if (!current) {
        return null
      }

      if (current.productId === productId && current.aliasIndex === aliasIndex) {
        return null
      }

      return current
    })
  }, [])

  const handleSave = React.useCallback(async () => {
    if (!user) {
      toast.error("User is not authenticated")
      return
    }

    setDraftStatus("saving")

    const result = await saveProductionDailyReportConfigLatest({
      projectId,
      products: localProducts,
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

    setLastSyncedSignature(createCatalogSignature(localProducts))
    setDraftStatus("saved")
    toast.success("Product catalog saved")
  }, [localProducts, projectId, user, userProfile?.fullName])

  const editorBody = selectedProduct ? (
    <div className="space-y-4 py-1">
      <div className="space-y-2">
        <Label className="text-xs text-muted-foreground">Canonical Name</Label>
        {editingProductId === selectedProduct.id ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Input
              value={editingCanonicalValue}
              onChange={(event) => setEditingCanonicalValue(event.target.value)}
              className="h-9"
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault()
                  handleSaveEditProduct()
                }

                if (event.key === "Escape") {
                  event.preventDefault()
                  handleCancelEditProduct()
                }
              }}
            />
            <div className="flex items-center gap-2">
              <Button type="button" size="icon" variant="secondary" className="h-9 w-9" onClick={handleSaveEditProduct}>
                <Check className="h-4 w-4" />
              </Button>
              <Button type="button" size="icon" variant="ghost" className="h-9 w-9" onClick={handleCancelEditProduct}>
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="min-w-0 break-words text-sm font-medium">{selectedProduct.canonicalName}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => handleStartEditProduct(selectedProduct)}>
              <Pencil className="mr-2 h-4 w-4" />
              Edit Canonical
            </Button>
          </div>
        )}
      </div>

      <div className="space-y-2">
        <Label className="text-xs text-muted-foreground">Alias Names</Label>
        <div className="max-h-[40svh] space-y-2 overflow-auto rounded-md border p-2">
          {selectedProduct.aliases.length > 0 ? (
            selectedProduct.aliases.map((alias, aliasIndex) => {
              const isEditingAlias =
                editingAlias?.productId === selectedProduct.id && editingAlias.aliasIndex === aliasIndex

              if (isEditingAlias) {
                return (
                  <div key={`${selectedProduct.id}-${alias}`} className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <Input
                      value={editingAlias.value}
                      onChange={(event) =>
                        setEditingAlias((current) =>
                          current
                            ? {
                                ...current,
                                value: event.target.value,
                              }
                            : current
                        )
                      }
                      className="h-9"
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault()
                          handleSaveEditAlias()
                        }

                        if (event.key === "Escape") {
                          event.preventDefault()
                          handleCancelEditAlias()
                        }
                      }}
                    />
                    <div className="flex items-center gap-2">
                      <Button type="button" size="icon" variant="secondary" className="h-8 w-8" onClick={handleSaveEditAlias}>
                        <Check className="h-4 w-4" />
                      </Button>
                      <Button type="button" size="icon" variant="ghost" className="h-8 w-8" onClick={handleCancelEditAlias}>
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )
              }

              return (
                <div
                  key={`${selectedProduct.id}-${alias}`}
                  className="flex flex-col gap-2 rounded-md border bg-background p-2 sm:flex-row sm:items-center sm:justify-between"
                >
                  <p className="min-w-0 break-words text-sm">{alias}</p>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7"
                      onClick={() => handleStartEditAlias(selectedProduct.id, aliasIndex, alias)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-destructive hover:bg-destructive/10"
                      onClick={() => handleDeleteAlias(selectedProduct.id, aliasIndex)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              )
            })
          ) : (
            <p className="px-1 py-2 text-xs text-muted-foreground">No aliases yet.</p>
          )}
        </div>

        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
          <Input
            value={aliasInputByProductId[selectedProduct.id] ?? ""}
            onChange={(event) =>
              setAliasInputByProductId((current) => ({
                ...current,
                [selectedProduct.id]: event.target.value,
              }))
            }
            placeholder="Add alias for this product"
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault()
                handleAddAlias(selectedProduct.id)
              }
            }}
          />
          <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => handleAddAlias(selectedProduct.id)}>
            <Plus className="mr-2 h-4 w-4" />
            Add Alias
          </Button>
        </div>
      </div>

      <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3">
        <p className="mb-2 text-xs text-muted-foreground">Danger Zone</p>
        <Button
          type="button"
          variant="destructive"
          className="w-full sm:w-auto"
          onClick={() => setDeletingProductId(selectedProduct.id)}
        >
          <Trash2 className="mr-2 h-4 w-4" />
          Delete Product
        </Button>
      </div>
    </div>
  ) : null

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
            <Badge variant="outline" className="h-8">{localProducts.length} Products</Badge>
            {remoteUpdatedBy ? <Badge variant="secondary" className="h-8">By {remoteUpdatedBy}</Badge> : null}
          </div>
        </CardTitle>
        <CardDescription>
          Manage canonical product names and site aliases. Click a product to edit details.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="space-y-2">
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
            <Input
              value={newCanonicalInput}
              onChange={(event) => setNewCanonicalInput(event.target.value)}
              placeholder="Add canonical product name"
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
          <p className="text-xs text-muted-foreground">Changes stay local until Save is clicked.</p>
        </div>

        <div className="space-y-2">
          <Input
            value={searchValue}
            onChange={(event) => setSearchValue(event.target.value)}
            placeholder="Search by canonical name or alias..."
          />
          <p className="text-xs text-muted-foreground">Contains search, case-insensitive. Matching aliases still show canonical product names.</p>
        </div>

        <div className="max-h-[65svh] overflow-auto rounded-md border p-3">
          {filteredProducts.length > 0 ? (
            <div className="space-y-2">
              {filteredProducts.map(({ product, matchedAlias }) => (
                <button
                  key={product.id}
                  type="button"
                  className="w-full rounded-md border bg-muted/30 p-3 text-left transition-colors hover:bg-muted/50"
                  onClick={() => openEditor(product)}
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <p className="min-w-0 break-words text-sm font-medium">{product.canonicalName}</p>
                      {matchedAlias ? (
                        <p className="text-xs text-muted-foreground">Matched alias: {matchedAlias}</p>
                      ) : null}
                    </div>
                    <Badge variant="outline" className="w-fit">{product.aliases.length} alias</Badge>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="rounded-md border border-dashed py-6 text-center text-sm text-muted-foreground">
              {localProducts.length === 0 ? "No products saved yet." : "No products matched your search."}
            </div>
          )}
        </div>
      </CardContent>

      {isMobile ? (
        <Sheet open={editorOpen} onOpenChange={handleEditorOpenChange}>
          <SheetContent side="bottom" className="h-[88svh] overflow-y-auto">
            <SheetHeader>
              <SheetTitle>Edit Product</SheetTitle>
              <SheetDescription>Manage canonical name and aliases for selected product.</SheetDescription>
            </SheetHeader>
            {editorBody}
          </SheetContent>
        </Sheet>
      ) : (
        <Dialog open={editorOpen} onOpenChange={handleEditorOpenChange}>
          <DialogContent className="max-h-[85svh] max-w-3xl overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Edit Product</DialogTitle>
              <DialogDescription>Manage canonical name and aliases for selected product.</DialogDescription>
            </DialogHeader>
            {editorBody}
          </DialogContent>
        </Dialog>
      )}

      <AlertDialog
        open={deletingProductId !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeletingProductId(null)
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Product</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to remove this product and all of its aliases from the catalog?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleDeleteProduct}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
