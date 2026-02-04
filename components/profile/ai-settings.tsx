"use client"

import { useState, useEffect } from "react"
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
  getDefaultModelForProvider,
} from "@/lib/ai/providers"
import type { AIProvider } from "@/lib/ai/types"

export function AISettings() {
  const { user, userProfile, refreshProfile } = useAuth()

  const [selectedProvider, setSelectedProvider] = useState<AIProvider>(
    userProfile?.aiPreference?.provider ?? DEFAULT_AI_PREFERENCE.provider
  )
  const [selectedModel, setSelectedModel] = useState<string>(
    userProfile?.aiPreference?.model ?? DEFAULT_AI_PREFERENCE.model
  )
  const [isSaving, setIsSaving] = useState(false)

  const providerConfig = AI_PROVIDER_CONFIGS[selectedProvider]

  const hasChanges =
    selectedProvider !== (userProfile?.aiPreference?.provider ?? DEFAULT_AI_PREFERENCE.provider) ||
    selectedModel !== (userProfile?.aiPreference?.model ?? DEFAULT_AI_PREFERENCE.model)

  function handleProviderChange(newProvider: AIProvider) {
    setSelectedProvider(newProvider)
    setSelectedModel(getDefaultModelForProvider(newProvider))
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
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select provider" />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(AI_PROVIDER_CONFIGS) as AIProvider[]).map(
                (provider) => {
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
                }
              )}
            </SelectContent>
          </Select>
        </div>

        {/* Model Selection */}
        <div className="space-y-2">
          <label className="text-sm font-medium">Model</label>
          <Select value={selectedModel} onValueChange={setSelectedModel}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Select model" />
            </SelectTrigger>
            <SelectContent>
              {providerConfig.models.map((model) => (
                <SelectItem key={model.id} value={model.id}>
                  <div className="flex flex-col">
                    <span>{model.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {model.description}
                    </span>
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Button
          onClick={handleSave}
          disabled={!hasChanges || isSaving}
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
