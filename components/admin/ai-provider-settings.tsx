"use client"

import { useEffect, useMemo, useState } from "react"
import { Bot } from "lucide-react"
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
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { useAuth } from "@/lib/firebase/auth-context"
import { AI_PROVIDER_CONFIGS } from "@/lib/ai/providers"
import type { AIProvider } from "@/lib/ai/types"
import {
  updateAIProviderSettings,
  type AIProviderSettings,
  isModelEnabled,
} from "@/lib/firebase/ai-settings"
import { useAIProviderSettings } from "@/lib/hooks/use-ai-provider-settings"
import { useProviderModels } from "@/lib/hooks/use-provider-models"
import { getProviderModels } from "@/lib/ai/provider-models"

const providerOrder = Object.keys(AI_PROVIDER_CONFIGS) as AIProvider[]
const PAGE_SIZE = 10

export function AIProviderSettings() {
  const { user, userProfile } = useAuth()
  const { settings, loading, error } = useAIProviderSettings()
  const [localSettings, setLocalSettings] = useState<AIProviderSettings>(settings)
  const [search, setSearch] = useState("")
  const [isSaving, setIsSaving] = useState(false)
  const {
    modelsByProvider,
    loading: modelsLoading,
    error: modelsError,
  } = useProviderModels()
  const [bulkActionDialog, setBulkActionDialog] = useState<{
    open: boolean
    provider: AIProvider
    models: { id: string; name: string }[]
    action: "enable" | "disable"
  } | null>(null)

  const searchValue = search.trim().toLowerCase()

  const buildPageMap = () =>
    providerOrder.reduce<Record<AIProvider, number>>((acc, provider) => {
      acc[provider] = 1
      return acc
    }, {} as Record<AIProvider, number>)

  const [pageByProvider, setPageByProvider] = useState<Record<AIProvider, number>>(
    () => buildPageMap()
  )

  useEffect(() => {
    setLocalSettings(settings)
  }, [settings])

  useEffect(() => {
    setPageByProvider(buildPageMap())
  }, [searchValue])

  const updatedBy =
    userProfile?.fullName || user?.email || user?.uid || "unknown"

  const providerCards = useMemo(() => {
    return providerOrder.map((provider) => {
      const config = AI_PROVIDER_CONFIGS[provider]
      const providerSetting = localSettings.providers[provider]
      const providerModels = getProviderModels(provider, modelsByProvider)
      const providerEnabled = providerSetting?.enabled ?? true
      const filteredModels = providerModels.filter((model) => {
        if (!searchValue) return true
        return (
          model.name.toLowerCase().includes(searchValue) ||
          model.id.toLowerCase().includes(searchValue)
        )
      })
      const currentPage = pageByProvider[provider] ?? 1
      const totalPages = Math.max(1, Math.ceil(filteredModels.length / PAGE_SIZE))
      const page = Math.min(currentPage, totalPages)
      const startIndex = (page - 1) * PAGE_SIZE
      const pagedModels = filteredModels.slice(startIndex, startIndex + PAGE_SIZE)
      const totalModels = providerModels.length
      const enabledCount = providerModels.filter((model) =>
        isModelEnabled(localSettings, provider, model.id)
      ).length
      const allEnabled = totalModels > 0 && enabledCount === totalModels
      const allDisabled = totalModels > 0 && enabledCount === 0

      // Filtered models calculations for bulk actions
      const filteredEnabledCount = filteredModels.filter((model) =>
        isModelEnabled(localSettings, provider, model.id)
      ).length
      const filteredAllEnabled =
        filteredModels.length > 0 && filteredEnabledCount === filteredModels.length
      const filteredAllDisabled =
        filteredModels.length > 0 && filteredEnabledCount === 0

      return {
        provider,
        config,
        providerSetting,
        providerEnabled,
        providerModels,
        filteredModels,
        pagedModels,
        page,
        totalPages,
        enabledCount,
        allEnabled,
        allDisabled,
        totalModels,
        filteredEnabledCount,
        filteredAllEnabled,
        filteredAllDisabled,
      }
    })
  }, [localSettings, searchValue, modelsByProvider, pageByProvider])

  async function persistSettings(nextSettings: AIProviderSettings) {
    const previous = localSettings
    setLocalSettings(nextSettings)
    setIsSaving(true)
    const { error: updateError } = await updateAIProviderSettings(
      nextSettings,
      updatedBy
    )
    setIsSaving(false)

    if (updateError) {
      setLocalSettings(previous)
      toast.error(updateError)
    }
  }

  function handleProviderToggle(provider: AIProvider, enabled: boolean) {
    const providerSetting = localSettings.providers[provider]
    if (!providerSetting) return

    const nextSettings: AIProviderSettings = {
      ...localSettings,
      providers: {
        ...localSettings.providers,
        [provider]: {
          ...providerSetting,
          enabled,
        },
      },
    }

    persistSettings(nextSettings)
  }

  function handleModelToggle(
    provider: AIProvider,
    modelId: string,
    enabled: boolean
  ) {
    const providerSetting = localSettings.providers[provider]
    if (!providerSetting) return

    const nextSettings: AIProviderSettings = {
      ...localSettings,
      providers: {
        ...localSettings.providers,
        [provider]: {
          ...providerSetting,
          models: {
            ...providerSetting.models,
            [modelId]: { enabled },
          },
        },
      },
    }

    persistSettings(nextSettings)
  }

  function handleToggleAll(
    provider: AIProvider,
    targetModels: { id: string }[],
    enabled: boolean
  ) {
    const providerSetting = localSettings.providers[provider]
    if (!providerSetting) return

    const nextModels = { ...providerSetting.models }
    targetModels.forEach((model) => {
      nextModels[model.id] = { enabled }
    })

    const nextSettings: AIProviderSettings = {
      ...localSettings,
      providers: {
        ...localSettings.providers,
        [provider]: {
          ...providerSetting,
          models: nextModels,
        },
      },
    }

    persistSettings(nextSettings)
  }

  function handleBulkActionRequest(
    provider: AIProvider,
    models: { id: string; name: string }[],
    action: "enable" | "disable"
  ) {
    // Show confirmation for operations affecting 5+ models
    if (models.length >= 5) {
      setBulkActionDialog({
        open: true,
        provider,
        models,
        action,
      })
    } else {
      // Small batches don't need confirmation
      handleToggleAll(provider, models, action === "enable")
    }
  }

  function confirmBulkAction() {
    if (!bulkActionDialog) return

    handleToggleAll(
      bulkActionDialog.provider,
      bulkActionDialog.models,
      bulkActionDialog.action === "enable"
    )

    setBulkActionDialog(null)
  }

  if (loading || modelsLoading) {
    return (
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <Card key={`ai-settings-skeleton-${index}`}>
            <CardHeader className="space-y-3">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <Skeleton className="h-9 w-9" />
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-3 w-36" />
                  </div>
                </div>
                <Skeleton className="h-6 w-10" />
              </div>
              <div className="flex gap-2">
                <Skeleton className="h-5 w-20" />
                <Skeleton className="h-5 w-28" />
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">
                AI Settings
              </h2>
              <p className="text-sm text-muted-foreground">
                Enable providers and models for all users globally
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Badge variant="outline">Global</Badge>
            <span>Changes apply instantly to chat experiences.</span>
          </div>
          {(error || modelsError) && (
            <p className="text-xs text-destructive">
              {error ?? modelsError}
            </p>
          )}
        </div>
        <div className="w-full md:w-72">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search model or ID"
          />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {providerCards.map(
          ({
            provider,
            config,
            providerSetting,
            providerEnabled,
            providerModels,
            filteredModels,
            pagedModels,
            page,
            totalPages,
            enabledCount,
            allEnabled,
            allDisabled,
            totalModels,
            filteredEnabledCount,
            filteredAllEnabled,
            filteredAllDisabled,
          }) => (
            <Card key={provider}>
              <CardHeader className="flex flex-col gap-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-sm font-semibold text-primary">
                      {config.icon}
                    </div>
                    <div className="space-y-1">
                      <CardTitle className="text-base">
                        {config.name}
                      </CardTitle>
                      <CardDescription className="text-xs">
                        Default: {config.defaultModel}
                      </CardDescription>
                    </div>
                  </div>
                  <Switch
                    checked={providerEnabled}
                    onCheckedChange={(checked) =>
                      handleProviderToggle(provider, checked)
                    }
                    disabled={isSaving}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Badge
                    variant={providerEnabled ? "secondary" : "destructive"}
                  >
                    {providerEnabled ? "Enabled" : "Disabled"}
                  </Badge>
                  <Badge variant="outline">
                    {enabledCount}/{totalModels} models enabled
                  </Badge>
                  {provider === "openrouter" && (
                    <Badge variant="outline">Custom models disabled</Badge>
                  )}
                </div>
                <div className="flex flex-col gap-2">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:flex-wrap">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="w-full sm:w-auto"
                      disabled={
                        isSaving ||
                        filteredModels.length === 0 ||
                        filteredAllEnabled
                      }
                      onClick={() =>
                        handleBulkActionRequest(provider, filteredModels, "enable")
                      }
                    >
                      {searchValue ? "Enable filtered" : "Enable all"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="w-full sm:w-auto"
                      disabled={
                        isSaving ||
                        filteredModels.length === 0 ||
                        filteredAllDisabled
                      }
                      onClick={() =>
                        handleBulkActionRequest(
                          provider,
                          filteredModels,
                          "disable"
                        )
                      }
                    >
                      {searchValue ? "Disable filtered" : "Disable all"}
                    </Button>
                  </div>
                  {searchValue && filteredModels.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                      Applies to {filteredModels.length} filtered model
                      {filteredModels.length !== 1 ? "s" : ""} across all pages
                    </p>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <Separator />
                {filteredModels.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No models match the current search.
                  </p>
                ) : (
                  <div className="grid gap-3">
                    {pagedModels.map((model) => {
                      const isEnabled =
                        providerSetting?.models?.[model.id]?.enabled ?? true
                      return (
                        <div
                          key={model.id}
                          className="flex items-start justify-between gap-3 overflow-hidden rounded-lg border border-border/60 p-3"
                        >
                          <Popover>
                            <PopoverTrigger asChild>
                              <button
                                type="button"
                                className="flex min-w-0 flex-1 flex-col gap-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                              >
                                <div className="text-sm font-medium line-clamp-1">
                                  {model.name}
                                </div>
                                <div className="text-xs text-muted-foreground line-clamp-2">
                                  {model.description}
                                </div>
                                <div className="text-[11px] text-muted-foreground truncate">
                                  {model.id}
                                </div>
                              </button>
                            </PopoverTrigger>
                            <PopoverContent
                              align="start"
                              sideOffset={8}
                              collisionPadding={12}
                              className="w-80 max-w-[90vw] space-y-3 p-4"
                            >
                              <div className="space-y-1">
                                <div className="text-sm font-semibold">
                                  {model.name}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                  {model.description}
                                </div>
                              </div>
                              <div className="space-y-2 text-xs">
                                <div className="space-y-1">
                                  <div className="text-muted-foreground">Model ID</div>
                                  <div className="break-all font-medium">
                                    {model.id}
                                  </div>
                                </div>
                                {model.owner && (
                                  <div className="space-y-1">
                                    <div className="text-muted-foreground">Owner</div>
                                    <div className="font-medium">
                                      {model.owner}
                                    </div>
                                  </div>
                                )}
                                {model.contextWindow && (
                                  <div className="space-y-1">
                                    <div className="text-muted-foreground">
                                      Context window
                                    </div>
                                    <div className="font-medium">
                                      {model.contextWindow.toLocaleString()}
                                    </div>
                                  </div>
                                )}
                                {model.maxCompletionTokens && (
                                  <div className="space-y-1">
                                    <div className="text-muted-foreground">
                                      Max completion tokens
                                    </div>
                                    <div className="font-medium">
                                      {model.maxCompletionTokens.toLocaleString()}
                                    </div>
                                  </div>
                                )}
                              </div>
                            </PopoverContent>
                          </Popover>
                          <Switch
                            checked={isEnabled}
                            onCheckedChange={(checked) =>
                              handleModelToggle(provider, model.id, checked)
                            }
                            disabled={!providerEnabled || isSaving}
                          />
                        </div>
                      )
                    })}
                    {totalPages > 1 && (
                      <div className="flex flex-col gap-2 pt-1 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
                        <span>
                          Page {page} of {totalPages}
                        </span>
                        <Pagination className="mx-0 justify-start sm:justify-end">
                          <PaginationContent>
                            <PaginationItem>
                              <PaginationPrevious
                                href="#"
                                onClick={(event) => {
                                  event.preventDefault()
                                  if (page <= 1) return
                                  setPageByProvider((prev) => ({
                                    ...prev,
                                    [provider]: page - 1,
                                  }))
                                }}
                                className={
                                  page <= 1
                                    ? "pointer-events-none opacity-50"
                                    : ""
                                }
                              />
                            </PaginationItem>
                            <PaginationItem>
                              <PaginationNext
                                href="#"
                                onClick={(event) => {
                                  event.preventDefault()
                                  if (page >= totalPages) return
                                  setPageByProvider((prev) => ({
                                    ...prev,
                                    [provider]: page + 1,
                                  }))
                                }}
                                className={
                                  page >= totalPages
                                    ? "pointer-events-none opacity-50"
                                    : ""
                                }
                              />
                            </PaginationItem>
                          </PaginationContent>
                        </Pagination>
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          )
        )}
      </div>

      {bulkActionDialog?.open && (
        <AlertDialog
          open={bulkActionDialog.open}
          onOpenChange={(open) => !open && setBulkActionDialog(null)}
        >
          <AlertDialogContent className="max-w-[calc(100%-2rem)] sm:max-w-lg">
            <AlertDialogHeader>
              <AlertDialogTitle>
                {bulkActionDialog.action === "enable" ? "Enable" : "Disable"}{" "}
                {bulkActionDialog.models.length} Model
                {bulkActionDialog.models.length !== 1 ? "s" : ""}?
              </AlertDialogTitle>
              <AlertDialogDescription>
                This will {bulkActionDialog.action}{" "}
                {bulkActionDialog.models.length} model
                {bulkActionDialog.models.length !== 1 ? "s" : ""} in{" "}
                {AI_PROVIDER_CONFIGS[bulkActionDialog.provider].name}
                {searchValue && (
                  <>
                    {" "}
                    matching &quot;{searchValue}&quot;
                  </>
                )}
                . This action will affect all filtered models across all pages.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={confirmBulkAction}>
                Continue
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  )
}
