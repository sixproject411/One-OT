"use client"

import { ChatInterface } from "@/components/chat"
import { useAuth } from "@/lib/firebase/auth-context"
import { DEFAULT_AI_PREFERENCE } from "@/lib/ai/providers"
import type { AIPreference } from "@/lib/ai/types"

export default function ChatPage() {
  const { userProfile } = useAuth()

  const initialPreference: AIPreference = userProfile?.aiPreference
    ? {
        provider: userProfile.aiPreference.provider,
        model: userProfile.aiPreference.model,
      }
    : DEFAULT_AI_PREFERENCE

  return (
    <div className="flex h-full flex-col p-3 sm:p-4 md:p-6">
      <div className="flex-1 min-h-0">
        <ChatInterface initialPreference={initialPreference} />
      </div>
    </div>
  )
}
