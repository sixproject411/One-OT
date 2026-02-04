"use client"

import { useRef, useEffect, useState } from "react"
import { useChat } from "@ai-sdk/react"
import { DefaultChatTransport } from "ai"

import { ScrollArea } from "@/components/ui/scroll-area"
import { ChatHeader } from "./chat-header"
import { ChatMessage } from "./chat-message"
import { ChatInput } from "./chat-input"
import { ChatEmptyState } from "./chat-empty-state"
import { TypingIndicator } from "./typing-indicator"
import { DEFAULT_AI_PREFERENCE } from "@/lib/ai/providers"
import type { AIProvider, AIPreference } from "@/lib/ai/types"

interface ChatInterfaceProps {
  initialPreference?: AIPreference
  onPreferenceChange?: (preference: AIPreference) => void
}

export function ChatInterface({
  initialPreference,
  onPreferenceChange,
}: ChatInterfaceProps) {
  const [provider, setProvider] = useState<AIProvider>(
    initialPreference?.provider ?? DEFAULT_AI_PREFERENCE.provider
  )
  const [model, setModel] = useState<string>(
    initialPreference?.model ?? DEFAULT_AI_PREFERENCE.model
  )
  const [input, setInput] = useState("")
  const scrollRef = useRef<HTMLDivElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)

  // Use static transport config - dynamic values passed via sendMessage
  const { messages, sendMessage, status, stop, setMessages, error } = useChat({
    transport: new DefaultChatTransport({
      api: "/api/chat",
    }),
  })

  const isLoading = status === "submitted" || status === "streaming"

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages, isLoading])

  function handleProviderChange(newProvider: AIProvider) {
    setProvider(newProvider)
    setMessages([]) // Reset conversation on provider change
    onPreferenceChange?.({ provider: newProvider, model })
  }

  function handleModelChange(newModel: string) {
    setModel(newModel)
    setMessages([]) // Reset conversation on model change
    onPreferenceChange?.({ provider, model: newModel })
  }

  function handleClear() {
    setMessages([])
  }

  function handleSuggestionClick(suggestion: string) {
    setInput(suggestion)
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (input.trim() && status === "ready") {
      // Pass dynamic provider/model values at request time (AI SDK 5.0 pattern)
      sendMessage(
        { text: input },
        {
          body: {
            provider,
            model,
          },
        }
      )
      setInput("")
    }
  }

  function getMessageContent(message: (typeof messages)[number]): string {
    return message.parts
      .map((part) => (part.type === "text" ? part.text : ""))
      .join("")
  }

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-lg border bg-background shadow-sm">
      <ChatHeader
        provider={provider}
        model={model}
        onProviderChange={handleProviderChange}
        onModelChange={handleModelChange}
        onClear={handleClear}
        hasMessages={messages.length > 0}
        disabled={isLoading}
      />

      <ScrollArea className="flex-1 [&>div]:h-full" ref={scrollRef}>
        {messages.length === 0 ? (
          <div className="grid h-full place-items-center p-4">
            <ChatEmptyState onSuggestionClick={handleSuggestionClick} />
          </div>
        ) : (
          <div className="divide-y">
            {messages.map((message) => (
              <ChatMessage
                key={message.id}
                role={message.role as "user" | "assistant"}
                content={getMessageContent(message)}
                isStreaming={
                  status === "streaming" &&
                  message.id === messages[messages.length - 1]?.id &&
                  message.role === "assistant"
                }
              />
            ))}
            {status === "submitted" &&
              messages[messages.length - 1]?.role === "user" && (
                <TypingIndicator />
              )}
            <div ref={bottomRef} />
          </div>
        )}
      </ScrollArea>

      {error && (
        <div className="border-t bg-destructive/10 px-4 py-2 text-sm text-destructive">
          Error: {error.message || "Something went wrong. Please try again."}
        </div>
      )}

      <div className="border-t bg-background p-3 sm:p-4">
        <ChatInput
          value={input}
          onChange={setInput}
          onSubmit={handleSubmit}
          onStop={stop}
          isLoading={isLoading}
          disabled={status !== "ready" && !isLoading}
        />
        <p className="mt-2 text-center text-[10px] text-muted-foreground sm:text-xs">
          UPA-Bot bisa saja salah. Verifikasi info penting dengan supervisor ya! 🧇
        </p>
      </div>
    </div>
  )
}
