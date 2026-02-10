"use client"

import { useEffect, useMemo, useRef, useState } from "react"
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
import {
  getFirstEnabledModel,
  getFirstEnabledProvider,
} from "@/lib/ai/availability"
import {
  isModelEnabled,
  isProviderEnabled,
} from "@/lib/firebase/ai-settings"
import { useAIProviderSettings } from "@/lib/hooks/use-ai-provider-settings"
import { useProviderModels } from "@/lib/hooks/use-provider-models"
import { getFirstModelId } from "@/lib/ai/provider-models"

interface ChatInterfaceProps {
  initialPreference?: AIPreference
  onPreferenceChange?: (preference: AIPreference) => void
}

interface TokenUsage {
  input: number
  output: number
  total: number
}

interface TokenUsageMetadata {
  inputTokens?: number
  promptTokens?: number
  outputTokens?: number
  completionTokens?: number
  totalTokens?: number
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
  const [tokenUsage, setTokenUsage] = useState<TokenUsage | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const lastPreferenceRef = useRef<AIPreference | null>(null)
  const { settings, loading: settingsLoading } = useAIProviderSettings()
  const { modelsByProvider, loading: modelsLoading } = useProviderModels()

  // Use static transport config - dynamic values passed via sendMessage
  const { messages, sendMessage, status, stop, setMessages, error } = useChat({
    transport: new DefaultChatTransport({
      api: "/api/chat",
    }),
    experimental_throttle: 50,
    // Track token usage from message metadata
    onFinish: ({ message }) => {
      console.log("Client metadata:", message.metadata)

      const usage = (message.metadata as { totalUsage?: TokenUsageMetadata })
        ?.totalUsage
      if (usage) {
        // Normalize different provider field names:
        // - OpenAI/Anthropic: promptTokens, completionTokens, totalTokens
        // - Google Gemini: inputTokens, outputTokens, totalTokens
        const inputTokens = usage.inputTokens ?? usage.promptTokens ?? 0
        const outputTokens = usage.outputTokens ?? usage.completionTokens ?? 0
        const totalTokens = usage.totalTokens ?? 0

        console.log("Parsed usage:", { inputTokens, outputTokens, totalTokens })

        setTokenUsage((prev) => ({
          input: (prev?.input ?? 0) + inputTokens,
          output: (prev?.output ?? 0) + outputTokens,
          total: (prev?.total ?? 0) + totalTokens,
        }))
      } else {
        console.warn("No usage data in metadata")
      }
    },
  })

  const resolvedProvider = useMemo(() => {
    if (!settings) return provider
    if (isProviderEnabled(settings, provider)) return provider
    return (
      getFirstEnabledProvider(settings, modelsByProvider) ??
      DEFAULT_AI_PREFERENCE.provider
    )
  }, [settings, provider, modelsByProvider])

  const resolvedModel = useMemo(() => {
    let nextModel = model
    const providerForModel = resolvedProvider

    if (!nextModel) {
      nextModel = getFirstModelId(providerForModel, modelsByProvider) ?? ""
    }

    if (!settings) return nextModel

    if (!isProviderEnabled(settings, provider)) {
      return (
        getFirstEnabledModel(providerForModel, settings, modelsByProvider) ??
        getFirstModelId(providerForModel, modelsByProvider) ??
        ""
      )
    }

    if (nextModel && !isModelEnabled(settings, provider, nextModel)) {
      return (
        getFirstEnabledModel(provider, settings, modelsByProvider) ??
        getFirstModelId(provider, modelsByProvider) ??
        ""
      )
    }

    return nextModel
  }, [model, settings, provider, resolvedProvider, modelsByProvider])

  const isLoading = status === "submitted" || status === "streaming"
  const isSelectorDisabled = isLoading || settingsLoading || modelsLoading
  const hasModelSelected = Boolean(resolvedModel)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages, isLoading])

  useEffect(() => {
    if (!onPreferenceChange) return
    const nextPreference = { provider: resolvedProvider, model: resolvedModel }
    const lastPreference = lastPreferenceRef.current
    if (
      !lastPreference ||
      lastPreference.provider !== nextPreference.provider ||
      lastPreference.model !== nextPreference.model
    ) {
      lastPreferenceRef.current = nextPreference
      if (nextPreference.model) {
        onPreferenceChange(nextPreference)
      }
    }
  }, [resolvedProvider, resolvedModel, onPreferenceChange])

  function handleProviderChange(newProvider: AIProvider) {
    const fallbackModel =
      getFirstEnabledModel(newProvider, settings, modelsByProvider) ??
      getFirstModelId(newProvider, modelsByProvider) ?? ""

    setProvider(newProvider)
    setModel(fallbackModel)
    setMessages([]) // Reset conversation on provider change
    setTokenUsage(null) // Reset token counter
  }

  function handleModelChange(newModel: string) {
    if (provider !== resolvedProvider) {
      setProvider(resolvedProvider)
    }
    setModel(newModel)
    setMessages([]) // Reset conversation on model change
    setTokenUsage(null) // Reset token counter
  }

  function handleClear() {
    setMessages([])
    setTokenUsage(null) // Reset token counter
  }

  function handleSuggestionClick(suggestion: string) {
    setInput(suggestion)
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (input.trim() && status === "ready" && hasModelSelected) {
      // Pass dynamic provider/model values at request time (AI SDK 5.0 pattern)
      sendMessage(
        { text: input },
        {
          body: {
            provider: resolvedProvider,
            model: resolvedModel,
          },
        }
      )
      setInput("")
    }
  }

  const messageList = useMemo(() => {
    if (messages.length === 0) return null

    const lastMessage = messages[messages.length - 1]
    const getMessageContent = (message: (typeof messages)[number]): string => {
      return message.parts
        .map((part) => (part.type === "text" ? part.text : ""))
        .join("")
    }

    return (
      <div className="divide-y">
        {messages.map((message) => (
          <ChatMessage
            key={message.id}
            role={message.role as "user" | "assistant"}
            content={getMessageContent(message)}
            isStreaming={
              status === "streaming" &&
              message.id === lastMessage?.id &&
              message.role === "assistant"
            }
          />
        ))}
        {status === "submitted" && lastMessage?.role === "user" && (
          <TypingIndicator />
        )}
        <div ref={bottomRef} />
      </div>
    )
  }, [messages, status])

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-lg border bg-background shadow-sm">
      <ChatHeader
        provider={resolvedProvider}
        model={resolvedModel}
        tokenUsage={tokenUsage}
        onProviderChange={handleProviderChange}
        onModelChange={handleModelChange}
        onClear={handleClear}
        hasMessages={messages.length > 0}
        disabled={isSelectorDisabled}
        settings={settings}
        modelsByProvider={modelsByProvider}
      />

      <ScrollArea className="flex-1 [&>div]:h-full" ref={scrollRef}>
        {messages.length === 0 ? (
          <div className="grid h-full place-items-center p-4">
            <ChatEmptyState onSuggestionClick={handleSuggestionClick} />
          </div>
        ) : (
          messageList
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
          disabled={!hasModelSelected || (status !== "ready" && !isLoading)}
        />
        <p className="mt-2 text-center text-[10px] text-muted-foreground sm:text-xs">
          UPA-Bot bisa saja salah. Verifikasi info penting dengan supervisor ya! 🧇
        </p>
      </div>
    </div>
  )
}
