"use client"

import { useEffect, useMemo, useState } from "react"
import { Search, Users } from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { updateProjectAccess } from "@/lib/firebase/projects"
import { subscribeToUsers } from "@/lib/firebase/users"
import { cn } from "@/lib/utils"
import type { ProjectFirestore } from "@/lib/types/project"
import type { UserProfile } from "@/lib/types/user"

interface ProjectAccessDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  project: ProjectFirestore | null
  adminEmail: string
  onSuccess?: () => void
}

export function ProjectAccessDialog({
  open,
  onOpenChange,
  project,
  adminEmail,
  onSuccess,
}: ProjectAccessDialogProps) {
  const [users, setUsers] = useState<UserProfile[]>([])
  const [hasLoaded, setHasLoaded] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const hasInitialRestrictedAccess = Boolean(project?.allowedUserIds?.length)
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>(
    hasInitialRestrictedAccess ? project?.allowedUserIds ?? [] : []
  )
  const [allowAll, setAllowAll] = useState(!hasInitialRestrictedAccess)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (!open) return

    const unsubscribe = subscribeToUsers((data) => {
      setUsers(data)
      setHasLoaded(true)
    })

    return () => unsubscribe()
  }, [open])

  const eligibleUsers = useMemo(
    () => users.filter((user) => user.role !== "admin"),
    [users]
  )
  const eligibleUserIds = useMemo(
    () => new Set(eligibleUsers.map((user) => user.uid)),
    [eligibleUsers]
  )

  const filteredUsers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    const sorted = [...eligibleUsers].sort((a, b) =>
      a.fullName.localeCompare(b.fullName)
    )

    if (!query) {
      return sorted
    }

    return sorted.filter((user) => {
      const searchable = [
        user.fullName,
        user.email,
        user.idNumber,
        user.position,
        user.role,
      ]
        .join(" ")
        .toLowerCase()

      return searchable.includes(query)
    })
  }, [eligibleUsers, searchQuery])

  const selectedEligibleCount = useMemo(
    () => selectedUserIds.filter((id) => eligibleUserIds.has(id)).length,
    [selectedUserIds, eligibleUserIds]
  )
  const selectionCount = allowAll ? eligibleUsers.length : selectedEligibleCount
  const isLoading = open && !hasLoaded
  const hasRestrictedAccess = !allowAll

  const toggleUser = (uid: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    )
  }

  const handleSave = async () => {
    if (!project) {
      return
    }

    if (!allowAll && selectedUserIds.length === 0) {
      toast.error("Select at least one user or allow all users")
      return
    }

    setIsSaving(true)
    const nextSelectedIds = selectedUserIds.filter((id) =>
      eligibleUserIds.has(id)
    )
    const { error } = await updateProjectAccess(
      project.id,
      allowAll ? [] : nextSelectedIds,
      adminEmail
    )

    if (error) {
      toast.error(error)
      setIsSaving(false)
      return
    }

    toast.success("Project access updated")
    setIsSaving(false)
    onOpenChange(false)
    onSuccess?.()
  }

  if (!project) {
    return null
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] sm:max-w-[720px] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Project Access</DialogTitle>
          <DialogDescription>
            Control which users can access this project. Admins always have access.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">{project.name}</p>
              <p className="text-xs text-muted-foreground">
                {project.description}
              </p>
            </div>
            <Badge variant="outline">
              {allowAll
                ? "All users"
                : `${selectionCount} user${selectionCount === 1 ? "" : "s"}`}
            </Badge>
          </div>

          <label className="flex items-start gap-3 rounded-lg border border-border/60 bg-muted/30 p-3">
            <Checkbox
              id="allow-all"
              checked={allowAll}
              onCheckedChange={(checked) => setAllowAll(checked === true)}
            />
            <div className="space-y-1">
              <p className="text-sm font-medium">Allow all users</p>
              <p className="text-xs text-muted-foreground">
                Disable restrictions so any authenticated user can access this
                project.
              </p>
            </div>
          </label>

          <div className="space-y-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search users by name, email, role, or position..."
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                className="pl-9"
                disabled={allowAll}
              />
            </div>

            <div
              className={cn(
                "rounded-lg border border-border/60",
                allowAll && "pointer-events-none opacity-60"
              )}
            >
              {isLoading ? (
                <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
                  <Users className="h-4 w-4" /> Loading users...
                </div>
              ) : filteredUsers.length === 0 ? (
                <div className="flex flex-col items-center gap-2 py-8 text-sm text-muted-foreground">
                  <Users className="h-4 w-4" />
                  <p>No users found.</p>
                </div>
              ) : (
                <div className="max-h-[320px] divide-y overflow-y-auto">
                  {filteredUsers.map((user) => {
                    const isChecked = selectedUserIds.includes(user.uid)
                    const checkboxId = `user-${user.uid}`

                    return (
                      <label
                        key={user.uid}
                        htmlFor={checkboxId}
                        className="flex w-full items-start gap-3 px-4 py-3 transition-colors hover:bg-muted/50"
                      >
                        <Checkbox
                          id={checkboxId}
                          checked={isChecked}
                          onCheckedChange={() => toggleUser(user.uid)}
                        />
                        <div className="flex flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                          <div>
                            <p className="text-sm font-medium text-foreground">
                              {user.fullName}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {user.email}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <Badge variant="secondary" className="capitalize">
                              {user.role}
                            </Badge>
                            <Badge variant="outline" className="capitalize">
                              {user.position}
                            </Badge>
                          </div>
                        </div>
                      </label>
                    )
                  })}
                </div>
              )}
            </div>

            {!allowAll && filteredUsers.length > 0 && (
              <p className="text-xs text-muted-foreground">
                {selectionCount} user{selectionCount === 1 ? "" : "s"} selected
              </p>
            )}
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSaving}
          >
            Cancel
          </Button>
          <Button type="button" onClick={handleSave} disabled={isSaving}>
            {isSaving ? "Saving..." : hasRestrictedAccess ? "Save Access" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
