"use client"

import * as React from "react"

import { subscribeAparAreaConfigs } from "@/features/apar-management/data/area-config-firestore"
import type { AparAreaConfig } from "@/features/apar-management/model/types"

export function useAparAreaConfigs(projectId: string) {
  const [configs, setConfigs] = React.useState<AparAreaConfig[]>([])

  React.useEffect(() => {
    return subscribeAparAreaConfigs(projectId, setConfigs, (error) => console.error("APAR area configuration subscription error:", error))
  }, [projectId])

  const activeAreas = React.useMemo(() => configs.filter((config) => config.active).map((config) => config.area), [configs])

  return { configs, activeAreas }
}
