"use client"

import { Loader2, Package } from "lucide-react"

import { Button } from "@/components/ui/button"

interface SeedEmptyStateProps {
  title: string
  description: string
  seedCount: number
  entityName: string
  onSeed: () => Promise<void>
  loading: boolean
}

export function SeedEmptyState({
  title,
  description,
  seedCount,
  entityName,
  onSeed,
  loading,
}: SeedEmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed p-8 text-center sm:p-12">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted sm:h-20 sm:w-20">
        <Package className="h-8 w-8 text-muted-foreground sm:h-10 sm:w-10" />
      </div>

      <h3 className="mt-4 text-lg font-semibold sm:text-xl">{title}</h3>
      <p className="mt-2 text-sm text-muted-foreground max-w-sm sm:text-base">
        {description}
      </p>

      <Button
        onClick={onSeed}
        disabled={loading}
        size="lg"
        className="mt-6"
      >
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Initializing...
          </>
        ) : (
          <>
            <Package className="h-4 w-4" />
            Initialize {entityName}
          </>
        )}
      </Button>

      <p className="mt-4 text-xs text-muted-foreground sm:text-sm">
        Will create {seedCount} default {entityName.toLowerCase()}
      </p>
    </div>
  )
}
