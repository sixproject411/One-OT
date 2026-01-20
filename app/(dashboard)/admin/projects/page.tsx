"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"

import { LoadingSkeleton } from "@/components/ui/loading-skeleton"
import { ProjectStatusTable } from "@/components/admin/project-status-table"
import { PROJECTS } from "@/lib/data/projects"
import { useAuth } from "@/lib/firebase/auth-context"
import { subscribeToProjects } from "@/lib/firebase/projects"
import { getProjectsSeedStats } from "@/lib/firebase/seed-projects"
import type { MergedProject } from "@/lib/types/project"
import type { SeedStats } from "@/lib/firebase/seed-projects"

export default function AdminProjectsPage() {
  const [projects, setProjects] = useState<MergedProject[]>([])
  const [loading, setLoading] = useState(true)
  const [seedStats, setSeedStats] = useState<SeedStats | null>(null)
  const { userProfile } = useAuth()

  useEffect(() => {
    let unsubscribe: (() => void) | undefined
    let isMounted = true

    async function setupProjects() {
      try {
        const stats = await getProjectsSeedStats()
        if (isMounted) {
          setSeedStats(stats)
        }

        unsubscribe = subscribeToProjects((firestoreProjects) => {
          const merged = PROJECTS.map((project) => {
            const firestoreProject = firestoreProjects.find(
              (entry) => entry.id === project.id
            )

            return {
              ...project,
              status: firestoreProject?.status || project.status,
              statusReason: firestoreProject?.statusReason || "",
              updatedAt: firestoreProject?.updatedAt,
              updatedBy: firestoreProject?.updatedBy,
            }
          })

          if (isMounted) {
            setProjects(merged)
            setLoading(false)
          }
        })
      } catch (error) {
        console.error("Admin projects setup error:", error)
        if (isMounted) {
          toast.error("Failed to load projects")
          setLoading(false)
        }
      }
    }

    setupProjects()

    return () => {
      isMounted = false
      if (unsubscribe) {
        unsubscribe()
      }
    }
  }, [])

  async function handleSeedComplete() {
    try {
      const stats = await getProjectsSeedStats()
      setSeedStats(stats)
    } catch (error) {
      console.error("Failed to refresh seed stats:", error)
    }
  }

  if (loading) {
    return <LoadingSkeleton />
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">
          Manage Project Status
        </h2>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Update status for each project and share maintenance notes. Changes
          are visible to all users in real-time.
        </p>
      </div>
      <ProjectStatusTable
        projects={projects}
        adminEmail={userProfile?.email || "unknown"}
        isEmpty={seedStats?.isEmpty ?? true}
        onSeedComplete={handleSeedComplete}
      />
    </div>
  )
}
