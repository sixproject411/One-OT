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
import {
  AI_PROVIDER_CONFIGS,
  getDefaultModelForProvider,
} from "@/lib/ai/providers"
import type { AIProvider } from "@/lib/ai/types"
import { OpenRouterModelSelector } from "./openrouter-model-selector"

interface ProviderModelSelectorProps {
  provider: AIProvider
  model: string
  onProviderChange: (provider: AIProvider) => void
  onModelChange: (model: string) => void
  disabled?: boolean
}

export function ProviderModelSelector({
  provider,
  model,
  onProviderChange,
  onModelChange,
  disabled,
}: ProviderModelSelectorProps) {
  const providerConfig = AI_PROVIDER_CONFIGS[provider]
  const currentModel = providerConfig.models.find((m) => m.id === model)

  function handleProviderChange(newProvider: AIProvider) {
    onProviderChange(newProvider)
    onModelChange(getDefaultModelForProvider(newProvider))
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
          {(Object.keys(AI_PROVIDER_CONFIGS) as AIProvider[]).map((p) => {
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

      {/* Model Selector - Conditional based on allowCustomModel */}
      {providerConfig.allowCustomModel ? (
        <OpenRouterModelSelector
          value={model}
          onChange={onModelChange}
          disabled={disabled}
        />
      ) : (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              disabled={disabled}
              className="h-7 max-w-[140px] gap-1.5 px-2 text-xs sm:h-8 sm:max-w-[180px] sm:gap-2 sm:px-3 sm:text-sm"
            >
              <span className="truncate">{currentModel?.name || model}</span>
              <ChevronDown className="h-3 w-3 shrink-0 opacity-50" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56">
            <DropdownMenuLabel className="text-xs">Model</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {providerConfig.models.map((m) => (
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
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  )
}
