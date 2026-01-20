"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"

import { LoadingSkeleton } from "@/components/ui/loading-skeleton"
import { ProjectStatusTable } from "@/components/admin/project-status-table"
import { PROJECTS } from "@/lib/data/projects"
import { useAuth } from "@/lib/firebase/auth-context"
import {
  initializeProjects,
  subscribeToProjects,
} from "@/lib/firebase/projects"
import type { MergedProject } from "@/lib/types/project"

export default function AdminProjectsPage() {
  const [projects, setProjects] = useState<MergedProject[]>([])
  const [loading, setLoading] = useState(true)
  const { userProfile } = useAuth()

  useEffect(() => {
    let unsubscribe: (() => void) | undefined
    let isMounted = true

    async function setupProjects() {
      const { error, initialized } = await initializeProjects()

      if (!isMounted) {
        return
      }

      if (error) {
        toast.error(error)
        setLoading(false)
        return
      }

      if (initialized) {
        toast.success("Projects initialized successfully")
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
    }

    setupProjects().catch((error) => {
      console.error("Admin projects setup error:", error)
      toast.error("Failed to load projects")
      setLoading(false)
    })

    return () => {
      isMounted = false
      if (unsubscribe) {
        unsubscribe()
      }
    }
  }, [])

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
      />
    </div>
  )
}
