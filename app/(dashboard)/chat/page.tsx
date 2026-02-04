"use client"

import { ChatInterface } from "@/components/chat"
import { useAuth } from "@/lib/firebase/auth-context"
import { DEFAULT_AI_PROVIDER } from "@/lib/ai/providers"
import type { AIProvider } from "@/lib/ai/types"

export default function ChatPage() {
  const { userProfile } = useAuth()
  const initialProvider = (userProfile?.aiProvider as AIProvider) || DEFAULT_AI_PROVIDER

  return (
    <div className="flex h-full flex-col p-3 sm:p-4 md:p-6">
      <div className="flex-1 min-h-0">
        <ChatInterface initialProvider={initialProvider} />
      </div>
    </div>
  )
}
