"use client"

import { useEffect, useMemo, useRef, useState } from "react"

import { AI_PROVIDERS, type AIProvider } from "@/lib/ai/types"
import type { ProviderModelsMap } from "@/lib/ai/provider-models"
import {
  getProviderModelsMeta,
  subscribeToProviderModels,
  syncProviderModels,
  type ProviderModelRecord,
} from "@/lib/firebase/ai-provider-models"

const SYNC_TTL_MS = 10 * 60 * 1000

const syncInFlight: Partial<Record<AIProvider, Promise<void>>> = {}

function toMillis(value: unknown): number | null {
  if (!value) return null
  if (typeof value === "number") return value
  if (value instanceof Date) return value.getTime()
  if (typeof (value as { toMillis?: () => number }).toMillis === "function") {
    return (value as { toMillis: () => number }).toMillis()
  }
  return null
}

async function ensureProviderSync(provider: AIProvider) {
  if (syncInFlight[provider]) {
    await syncInFlight[provider]
    return
  }

  const task = (async () => {
    try {
      const meta = await getProviderModelsMeta(provider)
      const lastSyncedAt = toMillis(meta?.lastSyncedAt)
      const isStale = !lastSyncedAt || Date.now() - lastSyncedAt > SYNC_TTL_MS

      if (!isStale) {
        return
      }

      const response = await fetch(`/api/ai/provider-models?provider=${provider}`)
      if (!response.ok) {
        return
      }

      const payload = (await response.json()) as {
        models?: ProviderModelRecord[]
      }
      const models = Array.isArray(payload.models) ? payload.models : []

      await syncProviderModels(provider, models)
    } catch (error) {
      console.error("Provider model sync error:", error)
    }
  })()

  syncInFlight[provider] = task
  try {
    await task
  } finally {
    syncInFlight[provider] = undefined
  }
}

export function useProviderModels() {
  const [modelsByProvider, setModelsByProvider] = useState<ProviderModelsMap>(() =>
    AI_PROVIDERS.reduce<ProviderModelsMap>((acc, provider) => {
      acc[provider] = []
      return acc
    }, {})
  )
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const pendingProviders = useRef(new Set<AIProvider>())

  useEffect(() => {
    let isMounted = true
    const unsubscribers = AI_PROVIDERS.map((provider) => {
      pendingProviders.current.add(provider)
      return subscribeToProviderModels(
        provider,
        (models) => {
          if (!isMounted) return
          setModelsByProvider((prev) => ({ ...prev, [provider]: models }))
          pendingProviders.current.delete(provider)
          if (pendingProviders.current.size === 0) {
            setLoading(false)
          }
        },
        () => {
          if (!isMounted) return
          setError("Failed to load provider models")
          pendingProviders.current.delete(provider)
          if (pendingProviders.current.size === 0) {
            setLoading(false)
          }
        }
      )
    })

    AI_PROVIDERS.forEach((provider) => {
      void ensureProviderSync(provider)
    })

    return () => {
      isMounted = false
      unsubscribers.forEach((unsubscribe) => unsubscribe())
    }
  }, [])

  const sortedModelsByProvider = useMemo(() => {
    return Object.fromEntries(
      Object.entries(modelsByProvider).map(([provider, models]) => {
        const sorted = [...models].sort((a, b) => a.name.localeCompare(b.name))
        return [provider, sorted]
      })
    ) as ProviderModelsMap
  }, [modelsByProvider])

  return { modelsByProvider: sortedModelsByProvider, loading, error }
}
