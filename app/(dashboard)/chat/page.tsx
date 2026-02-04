"use client"

import { ChatInterface } from "@/components/chat"
import { useAuth } from "@/lib/firebase/auth-context"
import { DEFAULT_AI_PROVIDER } from "@/lib/ai/providers"
import type { AIProvider } from "@/lib/ai/types"

export default function ChatPage() {
  const { userProfile } = useAuth()
  const initialProvider = (userProfile?.aiProvider as AIProvider) || DEFAULT_AI_PROVIDER

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col p-3 sm:p-4 md:p-6">
      <div className="mb-4 hidden sm:block">
        <h1 className="text-xl font-bold sm:text-2xl">AI Chat</h1>
        <p className="text-sm text-muted-foreground">
          Tanyakan apapun tentang OT-UPA Insight
        </p>
      </div>
      <div className="flex-1 min-h-0">
        <ChatInterface initialProvider={initialProvider} />
      </div>
    </div>
  )
}
