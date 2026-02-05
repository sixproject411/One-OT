"use client"

import { ChevronDown } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu"
import { AI_PROVIDER_CONFIGS } from "@/lib/ai/providers"
import type { AIProvider } from "@/lib/ai/types"
import {
  getFirstModelId,
  getProviderModel,
  getProviderModels,
  type ProviderModelsMap,
} from "@/lib/ai/provider-models"
import {
  getEnabledModels,
  getEnabledProviders,
  getFirstEnabledModel,
} from "@/lib/ai/availability"
import type { AIProviderSettings } from "@/lib/firebase/ai-settings"

interface ProviderModelSelectorProps {
  provider: AIProvider
  model: string
  onProviderChange: (provider: AIProvider) => void
  onModelChange: (model: string) => void
  disabled?: boolean
  settings?: AIProviderSettings
  modelsByProvider?: ProviderModelsMap
}

export function ProviderModelSelector({
  provider,
  model,
  onProviderChange,
  onModelChange,
  disabled,
  settings,
  modelsByProvider,
}: ProviderModelSelectorProps) {
  const providerConfig = AI_PROVIDER_CONFIGS[provider]
  const currentModel = getProviderModel(provider, model, modelsByProvider)
  const enabledProviders = getEnabledProviders(settings, modelsByProvider)
  const providerOptions = enabledProviders.length
    ? enabledProviders
    : (Object.keys(AI_PROVIDER_CONFIGS) as AIProvider[])
  const enabledModels = getEnabledModels(provider, settings, modelsByProvider)
  const fallbackModels = getProviderModels(provider, modelsByProvider)
  const modelOptions = enabledModels.length ? enabledModels : fallbackModels

  function handleProviderChange(newProvider: AIProvider) {
    const fallbackModel =
      getFirstEnabledModel(newProvider, settings, modelsByProvider) ??
      getFirstModelId(newProvider, modelsByProvider) ?? ""
    onProviderChange(newProvider)
    onModelChange(fallbackModel)
  }

  return (
    <div className="flex items-center gap-1.5 sm:gap-2">
      {/* Provider Dropdown */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            disabled={disabled}
            className="h-7 gap-1.5 px-2 text-xs sm:h-8 sm:gap-2 sm:px-3 sm:text-sm"
          >
            <span className="flex h-4 w-4 items-center justify-center rounded bg-primary/10 text-[10px] font-semibold text-primary sm:h-5 sm:w-5 sm:text-xs">
              {providerConfig.icon}
            </span>
            <span className="hidden sm:inline">{providerConfig.name}</span>
            <ChevronDown className="h-3 w-3 opacity-50" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-40">
          <DropdownMenuLabel className="text-xs">Provider</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {providerOptions.map((p) => {
            const config = AI_PROVIDER_CONFIGS[p]
            return (
              <DropdownMenuItem
                key={p}
                onClick={() => handleProviderChange(p)}
                className="gap-2"
              >
                <span className="flex h-5 w-5 items-center justify-center rounded bg-primary/10 text-xs font-semibold text-primary">
                  {config.icon}
                </span>
                <span>{config.name}</span>
              </DropdownMenuItem>
            )
          })}
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            disabled={disabled || modelOptions.length === 0}
            className="h-7 max-w-[140px] gap-1.5 px-2 text-xs sm:h-8 sm:max-w-[180px] sm:gap-2 sm:px-3 sm:text-sm"
          >
            <span className="truncate">
              {currentModel?.name || model || "Select model"}
            </span>
            <ChevronDown className="h-3 w-3 shrink-0 opacity-50" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          <DropdownMenuLabel className="text-xs">Model</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {modelOptions.length === 0 ? (
            <DropdownMenuItem disabled className="text-xs text-muted-foreground">
              No models enabled
            </DropdownMenuItem>
          ) : (
            modelOptions.map((m) => (
              <DropdownMenuItem
                key={m.id}
                onClick={() => onModelChange(m.id)}
                className="flex flex-col items-start gap-0.5"
              >
                <span className="text-sm font-medium">{m.name}</span>
                <span className="text-xs text-muted-foreground">
                  {m.description}
                </span>
              </DropdownMenuItem>
            ))
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
