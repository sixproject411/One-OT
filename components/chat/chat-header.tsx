"use client"

import { MessageCircle, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { ProviderModelSelector } from "./provider-model-selector"
import type { AIProvider } from "@/lib/ai/types"
import type { AIProviderSettings } from "@/lib/firebase/ai-settings"
import {
  getContextLimit,
  formatTokenCount,
  getUsagePercent,
  getUsageColor,
} from "@/lib/ai/limits"
import { cn } from "@/lib/utils"
import { getProviderModel, type ProviderModelsMap } from "@/lib/ai/provider-models"

interface TokenUsage {
  input: number
  output: number
  total: number
}

interface ChatHeaderProps {
  provider: AIProvider
  model: string
  tokenUsage: TokenUsage | null
  onProviderChange: (provider: AIProvider) => void
  onModelChange: (model: string) => void
  onClear: () => void
  hasMessages: boolean
  disabled?: boolean
  settings?: AIProviderSettings
  modelsByProvider?: ProviderModelsMap
}

export function ChatHeader({
  provider,
  model,
  tokenUsage,
  onProviderChange,
  onModelChange,
  onClear,
  hasMessages,
  disabled,
  settings,
  modelsByProvider,
}: ChatHeaderProps) {
  const selectedModel = getProviderModel(provider, model, modelsByProvider)
  const contextLimit = getContextLimit(
    provider,
    model,
    selectedModel?.contextWindow
  )
  const usagePercent = tokenUsage ? getUsagePercent(tokenUsage.total, contextLimit) : 0

  return (
    <div className="border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="flex items-center justify-between gap-2 px-3 py-2 sm:px-4 sm:py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 sm:h-8 sm:w-8">
            <MessageCircle className="h-3.5 w-3.5 text-primary sm:h-4 sm:w-4" />
          </div>
          <div className="hidden md:block">
            <h2 className="text-sm font-semibold">UPA-Bot</h2>
            <p className="text-xs text-muted-foreground">
              Asisten Manis OT-UPA Insight 🧇
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {tokenUsage && (
            <>
              <div
                className={cn(
                  "flex items-center gap-1 text-[10px] font-mono sm:text-xs",
                  getUsageColor(usagePercent)
                )}
              >
                <span className="hidden sm:inline">🎫</span>
                <span className="font-semibold">
                  {formatTokenCount(tokenUsage.total)}
                </span>
                <span className="text-muted-foreground">/</span>
                <span>{formatTokenCount(contextLimit)}</span>
                <span className="hidden text-muted-foreground sm:inline">
                  ({usagePercent.toFixed(1)}%)
                </span>
              </div>
              <Separator orientation="vertical" className="h-5 sm:h-6" />
            </>
          )}
          <ProviderModelSelector
            provider={provider}
            model={model}
            onProviderChange={onProviderChange}
            onModelChange={onModelChange}
            disabled={disabled}
            settings={settings}
            modelsByProvider={modelsByProvider}
          />
          <Separator orientation="vertical" className="h-5 sm:h-6" />
          <Button
            variant="ghost"
            size="icon"
            onClick={onClear}
            disabled={!hasMessages || disabled}
            className="h-7 w-7 sm:h-8 sm:w-8"
            title="Hapus percakapan"
          >
            <Trash2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span className="sr-only">Clear chat</span>
          </Button>
        </div>
      </div>
    </div>
  )
}
