"use client"

import { Bot } from "lucide-react"

import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Skeleton } from "@/components/ui/skeleton"

export function TypingIndicator() {
  return (
    <div className="flex w-full gap-3 bg-muted/50 px-3 py-4 sm:px-4">
      <Avatar className="h-8 w-8 shrink-0">
        <AvatarFallback className="bg-secondary text-secondary-foreground">
          <Bot className="h-4 w-4" />
        </AvatarFallback>
      </Avatar>
      <div className="flex-1 space-y-2">
        <p className="text-xs font-medium text-muted-foreground">
          AI Assistant
        </p>
        <div className="flex items-center gap-1">
          <Skeleton className="h-2 w-2 rounded-full animate-bounce [animation-delay:-0.3s]" />
          <Skeleton className="h-2 w-2 rounded-full animate-bounce [animation-delay:-0.15s]" />
          <Skeleton className="h-2 w-2 rounded-full animate-bounce" />
        </div>
      </div>
    </div>
  )
}
