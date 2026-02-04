"use client"

import { Bot, MessageCircle, Sparkles } from "lucide-react"

import { cn } from "@/lib/utils"

const suggestions = [
  "Ceritain tentang Cooler Monitor dong!",
  "Gimana cara monitoring energi?",
  "UPA-Bot bisa bantu apa aja?",
  "Apa itu Tray Watcher?",
]

interface ChatEmptyStateProps {
  onSuggestionClick: (suggestion: string) => void
}

export function ChatEmptyState({ onSuggestionClick }: ChatEmptyStateProps) {
  return (
    <div className="flex flex-col items-center px-4 py-6 text-center sm:py-8">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 mb-4 sm:h-16 sm:w-16">
        <Bot className="h-7 w-7 text-primary sm:h-8 sm:w-8" />
      </div>
      <h3 className="text-base font-semibold mb-1 sm:text-lg">Halo! Saya UPA-Bot 🧇</h3>
      <p className="text-xs text-muted-foreground text-center mb-4 max-w-xs sm:text-sm sm:mb-6 sm:max-w-sm">
        Asisten AI yang siap bantu kamu memahami monitoring pabrik dengan cara yang menyenangkan!
        Tanya apa aja tentang OT-UPA Insight.
      </p>
      <div className="flex flex-wrap justify-center gap-1.5 max-w-sm sm:gap-2 sm:max-w-md">
        {suggestions.map((suggestion, index) => (
          <button
            key={index}
            onClick={() => onSuggestionClick(suggestion)}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border bg-background px-2.5 py-1 sm:gap-1.5 sm:px-3 sm:py-1.5",
              "text-[10px] text-muted-foreground transition-colors sm:text-xs",
              "hover:border-primary/50 hover:bg-primary/5 hover:text-foreground"
            )}
          >
            <Sparkles className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
            <span className="line-clamp-1">{suggestion}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
