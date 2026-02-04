"use client"

import { useEffect, useRef, useState } from "react"

import {
  buildDefaultAIProviderSettings,
  subscribeToAIProviderSettings,
  type AIProviderSettings,
} from "@/lib/firebase/ai-settings"

export function useAIProviderSettings() {
  const [settings, setSettings] = useState<AIProviderSettings>(
    buildDefaultAIProviderSettings()
  )
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const isInitializedRef = useRef(false)

  useEffect(() => {
    const unsubscribe = subscribeToAIProviderSettings(
      (nextSettings) => {
        setSettings(nextSettings)
        if (!isInitializedRef.current) {
          isInitializedRef.current = true
          setLoading(false)
        }
      },
      () => {
        setError("Failed to load AI provider settings")
        if (!isInitializedRef.current) {
          isInitializedRef.current = true
          setLoading(false)
        }
      }
    )

    return () => unsubscribe()
  }, [])

  return { settings, loading, error }
}
