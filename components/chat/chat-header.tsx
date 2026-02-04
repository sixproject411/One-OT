"use client"

import { MessageCircle, RotateCcw, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { ProviderSelector } from "./provider-selector"
import type { AIProvider } from "@/lib/ai/types"

interface ChatHeaderProps {
  provider: AIProvider
  onProviderChange: (provider: AIProvider) => void
  onClear: () => void
  hasMessages: boolean
  disabled?: boolean
}

export function ChatHeader({
  provider,
  onProviderChange,
  onClear,
  hasMessages,
  disabled,
}: ChatHeaderProps) {
  return (
    <div className="flex items-center justify-between gap-2 border-b bg-background/95 px-3 py-2 backdrop-blur supports-[backdrop-filter]:bg-background/60 sm:px-4 sm:py-3">
      <div className="flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
          <MessageCircle className="h-4 w-4 text-primary" />
        </div>
        <div className="hidden sm:block">
          <h2 className="text-sm font-semibold">AI Assistant</h2>
          <p className="text-xs text-muted-foreground">OT-UPA Insight</p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <ProviderSelector
          value={provider}
          onChange={onProviderChange}
          disabled={disabled}
        />
        <Separator orientation="vertical" className="h-6" />
        <Button
          variant="ghost"
          size="icon"
          onClick={onClear}
          disabled={!hasMessages || disabled}
          className="h-8 w-8"
          title="Clear chat"
        >
          <Trash2 className="h-4 w-4" />
          <span className="sr-only">Clear chat</span>
        </Button>
      </div>
    </div>
  )
}
