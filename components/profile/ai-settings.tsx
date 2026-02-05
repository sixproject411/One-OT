"use client"

import { useEffect, useMemo, useState } from "react"
import { Bot, Check, Loader2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useAuth } from "@/lib/firebase/auth-context"
import { updateUserAIPreference } from "@/lib/firebase/users"
import {
  AI_PROVIDER_CONFIGS,
  DEFAULT_AI_PREFERENCE,
} from "@/lib/ai/providers"
import {
  getEnabledModels,
  getEnabledProviders,
  getFirstEnabledModel,
  getFirstEnabledProvider,
} from "@/lib/ai/availability"
import {
  isModelEnabled,
  isProviderEnabled,
} from "@/lib/firebase/ai-settings"
import type { AIProvider } from "@/lib/ai/types"
import { useAIProviderSettings } from "@/lib/hooks/use-ai-provider-settings"
import { useProviderModels } from "@/lib/hooks/use-provider-models"
import { getFirstModelId, getProviderModels } from "@/lib/ai/provider-models"

export function AISettings() {
  const { user, userProfile, refreshProfile } = useAuth()

  const [selectedProvider, setSelectedProvider] = useState<AIProvider>(
    userProfile?.aiPreference?.provider ?? DEFAULT_AI_PREFERENCE.provider
  )
  const [selectedModel, setSelectedModel] = useState<string>(
    userProfile?.aiPreference?.model ?? DEFAULT_AI_PREFERENCE.model
  )
  const [isSaving, setIsSaving] = useState(false)
  const { settings, loading: settingsLoading } = useAIProviderSettings()
  const { modelsByProvider, loading: modelsLoading } = useProviderModels()

  const providerConfig = AI_PROVIDER_CONFIGS[selectedProvider]
  const enabledProviders = useMemo(
    () => getEnabledProviders(settings, modelsByProvider),
    [settings, modelsByProvider]
  )
  const providerOptions = enabledProviders.length
    ? enabledProviders
    : (Object.keys(AI_PROVIDER_CONFIGS) as AIProvider[])
  const enabledModels = useMemo(
    () => getEnabledModels(selectedProvider, settings, modelsByProvider),
    [selectedProvider, settings, modelsByProvider]
  )
  const fallbackModels = getProviderModels(selectedProvider, modelsByProvider)
  const modelOptions = enabledModels.length ? enabledModels : fallbackModels
  const isSelectionDisabled = isSaving || settingsLoading || modelsLoading
  const hasModelOptions = modelOptions.length > 0

  const hasChanges =
    selectedProvider !==
      (userProfile?.aiPreference?.provider ?? DEFAULT_AI_PREFERENCE.provider) ||
    selectedModel !==
      (userProfile?.aiPreference?.model ?? DEFAULT_AI_PREFERENCE.model)

  function handleProviderChange(newProvider: AIProvider) {
    setSelectedProvider(newProvider)
    const fallbackModel =
      getFirstEnabledModel(newProvider, settings, modelsByProvider) ??
      getFirstModelId(newProvider, modelsByProvider) ?? ""
    setSelectedModel(fallbackModel)
  }

  async function handleSave() {
    if (!user) return

    setIsSaving(true)
    try {
      const { error } = await updateUserAIPreference(user.uid, {
        provider: selectedProvider,
        model: selectedModel,
      })

      if (error) {
        toast.error(error)
        return
      }

      toast.success("AI settings updated successfully")
      refreshProfile?.()
    } catch {
      toast.error("Failed to update AI settings")
    } finally {
      setIsSaving(false)
    }
  }

  useEffect(() => {
    if (!settings) return

    let nextProvider = selectedProvider
    let nextModel = selectedModel

    if (!isProviderEnabled(settings, selectedProvider)) {
      nextProvider =
        getFirstEnabledProvider(settings, modelsByProvider) ??
        DEFAULT_AI_PREFERENCE.provider
      nextModel =
        getFirstEnabledModel(nextProvider, settings, modelsByProvider) ??
        getFirstModelId(nextProvider, modelsByProvider) ?? ""
    } else if (!isModelEnabled(settings, selectedProvider, selectedModel)) {
      nextModel =
        getFirstEnabledModel(selectedProvider, settings, modelsByProvider) ??
        getFirstModelId(selectedProvider, modelsByProvider) ?? ""
    }

    if (nextProvider !== selectedProvider) {
      setSelectedProvider(nextProvider)
    }
    if (nextModel !== selectedModel) {
      setSelectedModel(nextModel)
    }
  }, [settings, selectedProvider, selectedModel, modelsByProvider])

  useEffect(() => {
    if (selectedModel) return
    const firstModel = getFirstModelId(selectedProvider, modelsByProvider)
    if (!firstModel) return
    setSelectedModel(firstModel)
  }, [selectedModel, selectedProvider, modelsByProvider])

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
            <Bot className="h-4 w-4 text-primary" />
          </div>
          <div>
            <CardTitle className="text-base">AI Assistant</CardTitle>
            <CardDescription className="text-xs">
              Choose your preferred AI provider and model
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Provider Selection */}
        <div className="space-y-2">
          <label className="text-sm font-medium">Provider</label>
          <Select
            value={selectedProvider}
            onValueChange={(value) => handleProviderChange(value as AIProvider)}
            disabled={isSelectionDisabled}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select provider" />
            </SelectTrigger>
            <SelectContent>
              {providerOptions.map((provider) => {
                const config = AI_PROVIDER_CONFIGS[provider]
                return (
                  <SelectItem key={provider} value={provider}>
                    <div className="flex items-center gap-2">
                      <span className="flex h-5 w-5 items-center justify-center rounded bg-primary/10 text-xs font-semibold text-primary">
                        {config.icon}
                      </span>
                      <span>{config.name}</span>
                    </div>
                  </SelectItem>
                )
              })}
            </SelectContent>
          </Select>
        </div>

        {/* Model Selection */}
        <div className="space-y-2">
          <label className="text-sm font-medium">Model</label>
          <Select
            value={selectedModel}
            onValueChange={setSelectedModel}
            disabled={isSelectionDisabled || !hasModelOptions}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select model" />
            </SelectTrigger>
            <SelectContent>
              {modelOptions.length === 0 ? (
                <SelectItem value="none" disabled>
                  No models enabled
                </SelectItem>
              ) : (
                modelOptions.map((model) => (
                  <SelectItem key={model.id} value={model.id}>
                    <div className="flex flex-col">
                      <span>{model.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {model.description}
                      </span>
                    </div>
                  </SelectItem>
                ))
              )}
            </SelectContent>
          </Select>
        </div>

        <Button
          onClick={handleSave}
          disabled={!hasChanges || isSaving || settingsLoading}
          className="w-full sm:w-auto"
        >
          {isSaving ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Saving...
            </>
          ) : (
            <>
              <Check className="mr-2 h-4 w-4" />
              Save Changes
            </>
          )}
        </Button>
      </CardContent>
    </Card>
  )
}
