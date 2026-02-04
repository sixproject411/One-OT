"use client"

import { MessageCircle, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { ProviderModelSelector } from "./provider-model-selector"
import type { AIProvider } from "@/lib/ai/types"

interface ChatHeaderProps {
  provider: AIProvider
  model: string
  onProviderChange: (provider: AIProvider) => void
  onModelChange: (model: string) => void
  onClear: () => void
  hasMessages: boolean
  disabled?: boolean
}

export function ChatHeader({
  provider,
  model,
  onProviderChange,
  onModelChange,
  onClear,
  hasMessages,
  disabled,
}: ChatHeaderProps) {
  return (
    <div className="flex items-center justify-between gap-2 border-b bg-background/95 px-3 py-2 backdrop-blur supports-[backdrop-filter]:bg-background/60 sm:px-4 sm:py-3">
      <div className="flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 sm:h-8 sm:w-8">
          <MessageCircle className="h-3.5 w-3.5 text-primary sm:h-4 sm:w-4" />
        </div>
        <div className="hidden md:block">
          <h2 className="text-sm font-semibold">UPA-Bot</h2>
          <p className="text-xs text-muted-foreground">Asisten Manis OT-UPA Insight 🧇</p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2">
        <ProviderModelSelector
          provider={provider}
          model={model}
          onProviderChange={onProviderChange}
          onModelChange={onModelChange}
          disabled={disabled}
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
  )
}
