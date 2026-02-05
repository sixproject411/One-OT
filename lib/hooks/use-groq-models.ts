"use client"

import { useEffect, useState } from "react"

import type { AIModel } from "@/lib/ai/types"

interface UseGroqModelsResult {
  models: AIModel[]
  loading: boolean
  error: string | null
}

export function useGroqModels(): UseGroqModelsResult {
  const [models, setModels] = useState<AIModel[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let isMounted = true

    async function loadModels() {
      try {
        const response = await fetch("/api/ai/groq-models")
        if (!response.ok) {
          throw new Error("Failed to fetch Groq models")
        }
        const payload = (await response.json()) as { models?: AIModel[] }
        if (!isMounted) return
        setModels(Array.isArray(payload.models) ? payload.models : [])
      } catch {
        if (!isMounted) return
        setError("Failed to load Groq models")
      } finally {
        if (!isMounted) return
        setLoading(false)
      }
    }

    loadModels()

    return () => {
      isMounted = false
    }
  }, [])

  return { models, loading, error }
}
