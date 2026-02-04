"use client"

import { Bot, MessageCircle, Sparkles } from "lucide-react"

import { cn } from "@/lib/utils"

const suggestions = [
  "Bagaimana cara menggunakan Cooler Monitor?",
  "Jelaskan fitur Energy Monitoring",
  "Apa itu Tray Watcher?",
  "Bagaimana cara melihat data real-time?",
]

interface ChatEmptyStateProps {
  onSuggestionClick: (suggestion: string) => void
}

export function ChatEmptyState({ onSuggestionClick }: ChatEmptyStateProps) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-4 py-8">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 mb-4">
        <Bot className="h-8 w-8 text-primary" />
      </div>
      <h3 className="text-lg font-semibold mb-1">AI Assistant</h3>
      <p className="text-sm text-muted-foreground text-center mb-6 max-w-sm">
        Tanyakan apapun tentang OT-UPA Insight, monitoring, atau cara
        menggunakan fitur-fitur dashboard.
      </p>
      <div className="flex flex-wrap justify-center gap-2 max-w-md">
        {suggestions.map((suggestion, index) => (
          <button
            key={index}
            onClick={() => onSuggestionClick(suggestion)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border bg-background px-3 py-1.5",
              "text-xs text-muted-foreground transition-colors",
              "hover:border-primary/50 hover:bg-primary/5 hover:text-foreground"
            )}
          >
            <Sparkles className="h-3 w-3" />
            <span className="line-clamp-1">{suggestion}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
