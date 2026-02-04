"use client"

import { memo, useEffect, useState } from "react"
import { Bot, Check, Copy, User } from "lucide-react"

import { cn } from "@/lib/utils"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { MarkdownRenderer } from "@/components/chat/markdown-renderer"

interface ChatMessageProps {
  role: "user" | "assistant"
  content: string
  isStreaming?: boolean
}

function ChatMessageBase({ role, content, isStreaming }: ChatMessageProps) {
  const isUser = role === "user"
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 1500)
    return () => window.clearTimeout(timer)
  }, [copied])

  async function handleCopy() {
    if (!content) return

    try {
      await navigator.clipboard.writeText(content)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div
      className={cn(
        "flex w-full gap-3 px-3 py-4 sm:px-4",
        isUser ? "bg-background" : "bg-muted/50"
      )}
    >
      <Avatar className="h-8 w-8 shrink-0">
        <AvatarFallback
          className={cn(
            isUser
              ? "bg-primary text-primary-foreground"
              : "bg-secondary text-secondary-foreground"
          )}
        >
          {isUser ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
        </AvatarFallback>
      </Avatar>
      <div className="flex-1 space-y-2 overflow-hidden">
        <div className="flex items-start justify-between gap-2">
          <p className="text-xs font-medium text-muted-foreground">
            {isUser ? "Kamu" : "UPA-Bot"}
          </p>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={handleCopy}
                disabled={!content}
                className="h-7 w-7 text-muted-foreground hover:text-foreground"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span className="sr-only">Copy message</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent side="left" sideOffset={6}>
              {copied ? "Copied" : "Copy"}
            </TooltipContent>
          </Tooltip>
        </div>
        {content ? (
          <MarkdownRenderer
            content={content}
            className={cn(
              "prose prose-sm dark:prose-invert break-words text-sm leading-relaxed",
              isStreaming && "animate-pulse"
            )}
          />
        ) : (
          <span
            className={cn(
              "text-muted-foreground italic",
              isStreaming && "animate-pulse"
            )}
          >
            Thinking...
          </span>
        )}
      </div>
    </div>
  )
}

const ChatMessage = memo(
  ChatMessageBase,
  (prev, next) =>
    prev.role === next.role &&
    prev.content === next.content &&
    prev.isStreaming === next.isStreaming
)

ChatMessage.displayName = "ChatMessage"

export { ChatMessage }
