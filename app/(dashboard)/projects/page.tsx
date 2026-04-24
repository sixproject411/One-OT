"use client"

import { Suspense, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import {
  Archive,
  AlertTriangle,
  Ban,
  ExternalLink,
  Info,
  Link2,
  Lock,
  MoreVertical,
  Search,
  Star,
  X,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"
import { Skeleton } from "@/components/ui/skeleton"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { subscribeToProjects } from "@/lib/firebase/projects"
import { toggleFavoriteProject } from "@/lib/firebase/firestore"
import { useAuth } from "@/lib/firebase/auth-context"
import { toast } from "sonner"
import { useRole } from "@/lib/hooks/use-role"
import {
  useProjectsFilter,
  generatePageNumbers,
} from "@/lib/hooks/use-projects-filter"
import { getIconComponent } from "@/lib/utils/icon-mapper"
import { getAccentClasses } from "@/lib/constants/project-config"
import { cn } from "@/lib/utils"
import type { ProjectFirestore, ProjectStatus } from "@/lib/types/project"

const STATUS_LABELS: Record<ProjectStatus, string> = {
  active: "Active",
  maintenance: "Maintenance",
  inactive: "Inactive",
  archived: "Archived",
}

const STATUS_VARIANTS: Record<ProjectStatus, "default" | "secondary" | "outline"> = {
  active: "default",
  maintenance: "secondary",
  inactive: "outline",
  archived: "outline",
}

const ITEMS_PER_PAGE = 6

function ProjectsLoadingFallback() {
  return (
    <div className="px-4 pb-10 pt-6 sm:px-6 lg:px-10">
      <div className="mb-6 flex flex-col gap-2">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-5 w-96 max-w-full" />
      </div>
      <Skeleton className="mb-6 h-10 w-full max-w-md" />
      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-64 w-full rounded-lg" />
        ))}
      </div>
    </div>
  )
}

function ProjectsContent() {
  const [projects, setProjects] = useState<ProjectFirestore[]>([])
  const [loading, setLoading] = useState(true)
  const { userProfile, refreshProfile } = useAuth()
  const { isAdmin } = useRole()
  const router = useRouter()
  const [localFavorites, setLocalFavorites] = useState<Set<string>>(new Set())
  const [processingFavorites, setProcessingFavorites] = useState<Set<string>>(new Set())
  const [accessDialogOpen, setAccessDialogOpen] = useState(false)
  const [dialogConfig, setDialogConfig] = useState<{
    type: "maintenance" | "inactive" | "archived" | "access"
    projectName: string
    reason?: string
  } | null>(null)

  // Sync local favorites with userProfile
  useEffect(() => {
    if (userProfile?.favoriteProjectIds) {
      setLocalFavorites(new Set(userProfile.favoriteProjectIds))
    }
  }, [userProfile?.favoriteProjectIds])

  // Handle favorite toggle with optimistic UI
  const handleFavoriteToggle = async (projectId: string) => {
    if (!userProfile || processingFavorites.has(projectId)) return

    const isCurrentlyFavorite = localFavorites.has(projectId)
    const newFavoriteState = !isCurrentlyFavorite

    // Optimistic update
    setProcessingFavorites(prev => new Set(prev).add(projectId))
    setLocalFavorites(prev => {
      const newSet = new Set(prev)
      if (newFavoriteState) {
        newSet.add(projectId)
      } else {
        newSet.delete(projectId)
      }
      return newSet
    })

    try {
      const result = await toggleFavoriteProject(userProfile.uid, projectId, newFavoriteState)
      if (result.success) {
        await refreshProfile()
        toast.success(newFavoriteState ? "Added to favorites" : "Removed from favorites")
      } else {
        // Rollback on failure
        setLocalFavorites(prev => {
          const newSet = new Set(prev)
          if (isCurrentlyFavorite) {
            newSet.add(projectId)
          } else {
            newSet.delete(projectId)
          }
          return newSet
        })
        toast.error(result.error || "Failed to update favorites")
      }
    } catch {
      // Rollback on error
      setLocalFavorites(prev => {
        const newSet = new Set(prev)
        if (isCurrentlyFavorite) {
          newSet.add(projectId)
        } else {
          newSet.delete(projectId)
        }
        return newSet
      })
      toast.error("Failed to update favorites")
    } finally {
      setProcessingFavorites(prev => {
        const newSet = new Set(prev)
        newSet.delete(projectId)
        return newSet
      })
    }
  }

  const handleCopyLink = async (projectId: string, projectName: string) => {
    if (typeof window === "undefined") return

    try {
      const url = `${window.location.origin}/projects/${projectId}`
      await navigator.clipboard.writeText(url)
      toast.success(`Link to "${projectName}" copied to clipboard`)
    } catch {
      toast.error("Failed to copy link")
    }
  }

  const handleOpenDashboard = (project: ProjectFirestore) => {
    const userId = userProfile?.uid ?? null
    const hasRestrictedAccess = Boolean(project.allowedUserIds?.length)
    const hasAccess =
      isAdmin ||
      !hasRestrictedAccess ||
      (userId ? project.allowedUserIds?.includes(userId) : false)
    const isAccessRestricted = !isAdmin && hasRestrictedAccess && !hasAccess

    if (isAccessRestricted) {
      setDialogConfig({ type: "access", projectName: project.name })
      setAccessDialogOpen(true)
      return
    }

    if (!isAdmin && project.status === "maintenance") {
      setDialogConfig({
        type: "maintenance",
        projectName: project.name,
        reason: project.statusReason || undefined,
      })
      setAccessDialogOpen(true)
      return
    }

    if (!isAdmin && project.status === "inactive") {
      setDialogConfig({
        type: "inactive",
        projectName: project.name,
        reason: project.statusReason || undefined,
      })
      setAccessDialogOpen(true)
      return
    }

    if (!isAdmin && project.status === "archived") {
      setDialogConfig({
        type: "archived",
        projectName: project.name,
        reason: project.statusReason || undefined,
      })
      setAccessDialogOpen(true)
      return
    }

    const returnPath = `${window.location.pathname}${window.location.search}`
    const query = new URLSearchParams({ from: returnPath })
    router.push(`/projects/${project.id}?${query.toString()}`)
  }

  const {
    searchQuery,
    setSearchQuery,
    showFavoritesOnly,
    setShowFavoritesOnly,
    currentPage,
    setCurrentPage,
    totalPages,
    archivedCurrentPage,
    setArchivedCurrentPage,
    archivedTotalPages,
    paginatedProjects,
    paginatedArchivedProjects,
    filteredCount,
    totalCount,
    archivedCount,
    hasActiveFilters,
    clearFilters,
  } = useProjectsFilter(projects, {
    perPage: ITEMS_PER_PAGE,
    favoriteProjectIds: userProfile?.favoriteProjectIds || [],
    separateArchived: true,
  })

  const visibleCount = filteredCount + archivedCount

  const favoriteProjects = paginatedProjects.filter((project) =>
    localFavorites.has(project.id)
  )
  const otherProjects = paginatedProjects.filter(
    (project) => !localFavorites.has(project.id)
  )

  useEffect(() => {
    const unsubscribe = subscribeToProjects((firestoreProjects) => {
      setProjects(firestoreProjects)
      setLoading(false)
    })

    return () => unsubscribe()
  }, [])

  if (loading) {
    return <ProjectsLoadingFallback />
  }

  return (
    <div className="px-4 pb-10 pt-6 sm:px-6 lg:px-10">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-2">
        <p className="text-xs font-semibold uppercase tracking-[0.4em] text-muted-foreground">
          OT-UPA Insight
        </p>
        <h1 className="text-3xl font-semibold text-foreground sm:text-4xl">
          Project Hub
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">
          Select the IoT initiative you want to monitor. Each project hosts its
          own dashboard for operational and automation insights.
        </p>
      </div>

      {/* Search Bar + Results Count */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="text"
            placeholder="Search by name, category, status..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 pr-9"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-sm text-muted-foreground transition-colors hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
            >
              <X className="h-4 w-4" />
              <span className="sr-only">Clear search</span>
            </button>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-4">
          <label
            htmlFor="favorites-toggle"
            className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <Switch
              id="favorites-toggle"
              checked={showFavoritesOnly}
              onCheckedChange={setShowFavoritesOnly}
              aria-label="Show favorites only"
            />
            <span>Favorites only</span>
          </label>

          <p className="text-sm text-muted-foreground">
            {hasActiveFilters
              ? `Showing ${visibleCount} of ${totalCount} projects`
              : `${totalCount} projects`}
          </p>
        </div>
      </div>

      {/* Empty State - No projects at all */}
      {totalCount === 0 && (
        <div className="flex min-h-[300px] items-center justify-center rounded-lg border border-dashed">
          <div className="text-center text-muted-foreground">
            <p className="mb-2 text-lg font-medium">No projects yet</p>
            <p className="text-sm">Projects will appear here once created.</p>
          </div>
        </div>
      )}

       {/* Empty State - Favorites only */}
       {totalCount > 0 && showFavoritesOnly && favoriteProjects.length === 0 && (
         <div className="flex min-h-[300px] flex-col items-center justify-center rounded-lg border border-dashed p-8">
           <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted">
             <Star className="h-8 w-8 text-muted-foreground" />
           </div>
           <h3 className="mt-4 text-lg font-semibold">No favorites yet</h3>
           <p className="mt-2 max-w-sm text-center text-sm text-muted-foreground">
             Favorite a project to see it here.
           </p>
         </div>
       )}

       {/* Empty State - Search not found */}
       {totalCount > 0 && !showFavoritesOnly && visibleCount === 0 && (
         <div className="flex min-h-[300px] flex-col items-center justify-center rounded-lg border border-dashed p-8">
           <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted">
             <Search className="h-8 w-8 text-muted-foreground" />
          </div>
          <h3 className="mt-4 text-lg font-semibold">No projects found</h3>
          <p className="mt-2 max-w-sm text-center text-sm text-muted-foreground">
            No projects match &ldquo;{searchQuery}&rdquo;. Try a different search
            term.
          </p>
          <Button variant="outline" onClick={clearFilters} className="mt-4">
            Clear search
          </Button>
        </div>
      )}

       {/* Projects Grid */}
       {(paginatedProjects.length > 0 || paginatedArchivedProjects.length > 0) && (
        <>
           {favoriteProjects.length > 0 && (
             <div className="space-y-3">
               <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                 Favorites
               </h2>
               <div className="grid gap-4 sm:gap-6 grid-cols-1 sm:grid-cols-2 xl:grid-cols-3">
                 {favoriteProjects.map((project) => {
                   const Icon = getIconComponent(project.iconName)
                   const accentClasses = getAccentClasses(project.accentColor)
                    return (
                      <Card
                        key={project.id}
                        className={cn(
                          "group flex h-full flex-col border-border/60 bg-card/80 transition hover:-translate-y-1 hover:border-primary/40 hover:shadow-lg focus-within:ring-2 focus-within:ring-primary/40"
                        )}
                      >
                       <CardContent className="flex flex-1 flex-col gap-4 p-4 sm:p-6">
                         <div className="flex items-start justify-between">
                           <div
                             className={cn(
                               "flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-xl sm:rounded-2xl",
                               accentClasses.bg
                             )}
                           >
                             <Icon
                               className={cn(
                                 "h-5 w-5 sm:h-6 sm:w-6",
                                 accentClasses.text
                               )}
                             />
                           </div>
                           <div className="flex items-center gap-2">
                             <Badge variant={STATUS_VARIANTS[project.status]}>
                               {STATUS_LABELS[project.status]}
                             </Badge>
                             <DropdownMenu>
                               <DropdownMenuTrigger asChild>
                                 <Button
                                   variant="ghost"
                                   size="icon"
                                   className="h-8 w-8"
                                   aria-label="Project actions"
                                 >
                                   <MoreVertical className="h-4 w-4" />
                                 </Button>
                               </DropdownMenuTrigger>
                               <DropdownMenuContent align="end" sideOffset={6}>
                                  <DropdownMenuItem onSelect={() => handleOpenDashboard(project)}>
                                    <ExternalLink className="mr-2 h-4 w-4" />
                                    Open Dashboard
                                  </DropdownMenuItem>
                                 <DropdownMenuItem
                                   disabled={!userProfile || processingFavorites.has(project.id)}
                                   onSelect={(event) => {
                                     event.preventDefault()
                                     handleFavoriteToggle(project.id)
                                   }}
                                 >
                                   <Star
                                     className={cn(
                                       "mr-2 h-4 w-4",
                                       localFavorites.has(project.id) &&
                                         "fill-amber-500 text-amber-500"
                                     )}
                                   />
                                   {localFavorites.has(project.id)
                                     ? "Remove from favorites"
                                     : "Add to favorites"}
                                 </DropdownMenuItem>
                                 <DropdownMenuSeparator />
                                 <DropdownMenuItem
                                   onSelect={(event) => {
                                     event.preventDefault()
                                     handleCopyLink(project.id, project.name)
                                   }}
                                 >
                                   <Link2 className="mr-2 h-4 w-4" />
                                   Copy Link
                                 </DropdownMenuItem>
                               </DropdownMenuContent>
                             </DropdownMenu>
                              {project.statusReason && (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <button
                                     type="button"
                                     className="text-muted-foreground transition hover:text-foreground"
                                   >
                                     <Info className="h-4 w-4" />
                                   </button>
                                 </TooltipTrigger>
                                 <TooltipContent className="max-w-xs">
                                   <p>{project.statusReason}</p>
                                 </TooltipContent>
                               </Tooltip>
                             )}
                           </div>
                         </div>
                         <div className="space-y-2">
                           <h3 className="text-base sm:text-lg font-semibold tracking-tight text-foreground line-clamp-1">
                             {project.name}
                           </h3>
                           <p className="text-xs sm:text-sm text-muted-foreground line-clamp-2">
                             {project.description}
                           </p>
                         </div>
                        </CardContent>
                        <CardFooter className="p-4 sm:p-6 pt-0">
                          <Button className="w-full" onClick={() => handleOpenDashboard(project)}>
                            Open Dashboard
                          </Button>
                        </CardFooter>
                      </Card>
                   )
                 })}
               </div>
             </div>
           )}

           {favoriteProjects.length > 0 && !showFavoritesOnly && (
             <Separator className="my-6" />
           )}

            {!showFavoritesOnly && otherProjects.length > 0 && (
              <div className="space-y-3">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                  All Projects
               </h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 xl:grid-cols-3">
                  {otherProjects.map((project) => {
                    const Icon = getIconComponent(project.iconName)
                    const accentClasses = getAccentClasses(project.accentColor)
              return (
                <Card
                  key={project.id}
                  className={cn(
                    "group flex h-full flex-col border-border/60 bg-card/80 transition hover:-translate-y-1 hover:border-primary/40 hover:shadow-lg focus-within:ring-2 focus-within:ring-primary/40"
                  )}
                >
                  <CardContent className="flex flex-1 flex-col gap-4 p-4 sm:p-6">
                    <div className="flex items-start justify-between">
                      <div
                        className={cn(
                          "flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-xl sm:rounded-2xl",
                          accentClasses.bg
                        )}
                      >
                        <Icon className={cn("h-5 w-5 sm:h-6 sm:w-6", accentClasses.text)} />
                      </div>
                       <div className="flex items-center gap-2">
                         <Badge variant={STATUS_VARIANTS[project.status]}>
                           {STATUS_LABELS[project.status]}
                         </Badge>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              aria-label="Project actions"
                            >
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" sideOffset={6}>
                             <DropdownMenuItem onSelect={() => handleOpenDashboard(project)}>
                               <ExternalLink className="mr-2 h-4 w-4" />
                               Open Dashboard
                             </DropdownMenuItem>
                            <DropdownMenuItem
                              disabled={!userProfile || processingFavorites.has(project.id)}
                              onSelect={(event) => {
                                event.preventDefault()
                                handleFavoriteToggle(project.id)
                              }}
                            >
                              <Star
                                className={cn(
                                  "mr-2 h-4 w-4",
                                  localFavorites.has(project.id) &&
                                    "fill-amber-500 text-amber-500"
                                )}
                              />
                              {localFavorites.has(project.id)
                                ? "Remove from favorites"
                                : "Add to favorites"}
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onSelect={(event) => {
                                event.preventDefault()
                                handleCopyLink(project.id, project.name)
                              }}
                            >
                              <Link2 className="mr-2 h-4 w-4" />
                              Copy Link
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                         {project.statusReason && (
                           <Tooltip>
                             <TooltipTrigger asChild>
                               <button
                                type="button"
                                className="text-muted-foreground transition hover:text-foreground"
                              >
                                <Info className="h-4 w-4" />
                              </button>
                            </TooltipTrigger>
                            <TooltipContent className="max-w-xs">
                              <p>{project.statusReason}</p>
                            </TooltipContent>
                          </Tooltip>
                        )}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <h3 className="text-base sm:text-lg font-semibold tracking-tight text-foreground line-clamp-1">
                        {project.name}
                      </h3>
                      <p className="text-xs sm:text-sm text-muted-foreground line-clamp-2">
                        {project.description}
                      </p>
                    </div>
                  </CardContent>
                  <CardFooter className="p-4 sm:p-6 pt-0">
                    <Button className="w-full" onClick={() => handleOpenDashboard(project)}>
                      Open Dashboard
                    </Button>
                  </CardFooter>
                </Card>
              )
                 })}
                </div>
              </div>
            )}

            {!showFavoritesOnly && paginatedArchivedProjects.length > 0 && (
              <>
                <Separator className="my-6" />
                <div className="space-y-3">
                  <div className="space-y-1">
                    <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                      Archived Projects
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      Archived dashboards stay visible for reference, but only administrators can open them.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 xl:grid-cols-3">
                    {paginatedArchivedProjects.map((project) => {
                      const Icon = getIconComponent(project.iconName)
                      const accentClasses = getAccentClasses(project.accentColor)

                      return (
                        <Card
                          key={project.id}
                          className="flex h-full flex-col border-dashed border-border/70 bg-muted/20"
                        >
                          <CardContent className="flex flex-1 flex-col gap-4 p-4 sm:p-6">
                            <div className="flex items-start justify-between">
                              <div
                                className={cn(
                                  "flex h-10 w-10 items-center justify-center rounded-xl opacity-70 sm:h-12 sm:w-12 sm:rounded-2xl",
                                  accentClasses.bg
                                )}
                              >
                                <Icon className={cn("h-5 w-5 sm:h-6 sm:w-6", accentClasses.text)} />
                              </div>
                              <div className="flex items-center gap-2">
                                <Badge variant={STATUS_VARIANTS[project.status]}>
                                  {STATUS_LABELS[project.status]}
                                </Badge>
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8"
                                      aria-label="Project actions"
                                    >
                                      <MoreVertical className="h-4 w-4" />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end" sideOffset={6}>
                                    <DropdownMenuItem
                                      disabled={!isAdmin}
                                      onSelect={(event) => {
                                        event.preventDefault()
                                        handleOpenDashboard(project)
                                      }}
                                    >
                                      <ExternalLink className="mr-2 h-4 w-4" />
                                      Open Dashboard
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      disabled={!userProfile || processingFavorites.has(project.id)}
                                      onSelect={(event) => {
                                        event.preventDefault()
                                        handleFavoriteToggle(project.id)
                                      }}
                                    >
                                      <Star
                                        className={cn(
                                          "mr-2 h-4 w-4",
                                          localFavorites.has(project.id) &&
                                            "fill-amber-500 text-amber-500"
                                        )}
                                      />
                                      {localFavorites.has(project.id)
                                        ? "Remove from favorites"
                                        : "Add to favorites"}
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      onSelect={(event) => {
                                        event.preventDefault()
                                        handleCopyLink(project.id, project.name)
                                      }}
                                    >
                                      <Link2 className="mr-2 h-4 w-4" />
                                      Copy Link
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                                {project.statusReason && (
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <button
                                        type="button"
                                        className="text-muted-foreground transition hover:text-foreground"
                                      >
                                        <Info className="h-4 w-4" />
                                      </button>
                                    </TooltipTrigger>
                                    <TooltipContent className="max-w-xs">
                                      <p>{project.statusReason}</p>
                                    </TooltipContent>
                                  </Tooltip>
                                )}
                              </div>
                            </div>
                            <div className="space-y-2">
                              <h3 className="line-clamp-1 text-base font-semibold tracking-tight text-foreground sm:text-lg">
                                {project.name}
                              </h3>
                              <p className="line-clamp-2 text-xs text-muted-foreground sm:text-sm">
                                {project.description}
                              </p>
                            </div>
                          </CardContent>
                          <CardFooter className="p-4 pt-0 sm:p-6">
                            <Button
                              className="w-full"
                              variant={isAdmin ? "default" : "outline"}
                              disabled={!isAdmin}
                              onClick={() => handleOpenDashboard(project)}
                            >
                              {isAdmin ? "Open Dashboard" : "Admin Only"}
                            </Button>
                          </CardFooter>
                        </Card>
                      )
                    })}
                  </div>
                </div>
              </>
            )}

           {/* Pagination */}
           {totalPages > 1 && (
             <div className="mt-8 flex justify-center">
               <Pagination>
                <PaginationContent>
                  <PaginationItem>
                    <PaginationPrevious
                      href="#"
                      onClick={(e) => {
                        e.preventDefault()
                        if (currentPage > 1) setCurrentPage(currentPage - 1)
                      }}
                      className={cn(
                        currentPage <= 1 && "pointer-events-none opacity-50"
                      )}
                      aria-disabled={currentPage <= 1}
                    />
                  </PaginationItem>

                  {/* Desktop: Show page numbers */}
                  <div className="hidden sm:contents">
                    {generatePageNumbers(currentPage, totalPages).map(
                      (pageNum, idx) =>
                        pageNum === "..." ? (
                          <PaginationItem key={`ellipsis-${idx}`}>
                            <PaginationEllipsis />
                          </PaginationItem>
                        ) : (
                          <PaginationItem key={pageNum}>
                            <PaginationLink
                              href="#"
                              onClick={(e) => {
                                e.preventDefault()
                                setCurrentPage(pageNum as number)
                              }}
                              isActive={currentPage === pageNum}
                            >
                              {pageNum}
                            </PaginationLink>
                          </PaginationItem>
                        )
                    )}
                  </div>

                  {/* Mobile: Show current page indicator */}
                  <div className="flex items-center px-2 text-sm text-muted-foreground sm:hidden">
                    Page {currentPage} of {totalPages}
                  </div>

                  <PaginationItem>
                    <PaginationNext
                      href="#"
                      onClick={(e) => {
                        e.preventDefault()
                        if (currentPage < totalPages)
                          setCurrentPage(currentPage + 1)
                      }}
                      className={cn(
                        currentPage >= totalPages && "pointer-events-none opacity-50"
                      )}
                      aria-disabled={currentPage >= totalPages}
                    />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            </div>
          )}
          {!showFavoritesOnly && archivedTotalPages > 1 && (
            <div className="mt-8 flex justify-center">
              <Pagination>
                <PaginationContent>
                  <PaginationItem>
                    <PaginationPrevious
                      href="#"
                      onClick={(e) => {
                        e.preventDefault()
                        if (archivedCurrentPage > 1) {
                          setArchivedCurrentPage(archivedCurrentPage - 1)
                        }
                      }}
                      className={cn(
                        archivedCurrentPage <= 1 && "pointer-events-none opacity-50"
                      )}
                      aria-disabled={archivedCurrentPage <= 1}
                    />
                  </PaginationItem>

                  <div className="hidden sm:contents">
                    {generatePageNumbers(archivedCurrentPage, archivedTotalPages).map(
                      (pageNum, idx) =>
                        pageNum === "..." ? (
                          <PaginationItem key={`archived-ellipsis-${idx}`}>
                            <PaginationEllipsis />
                          </PaginationItem>
                        ) : (
                          <PaginationItem key={`archived-${pageNum}`}>
                            <PaginationLink
                              href="#"
                              onClick={(e) => {
                                e.preventDefault()
                                setArchivedCurrentPage(pageNum as number)
                              }}
                              isActive={archivedCurrentPage === pageNum}
                            >
                              {pageNum}
                            </PaginationLink>
                          </PaginationItem>
                        )
                    )}
                  </div>

                  <div className="flex items-center px-2 text-sm text-muted-foreground sm:hidden">
                    Archived page {archivedCurrentPage} of {archivedTotalPages}
                  </div>

                  <PaginationItem>
                    <PaginationNext
                      href="#"
                      onClick={(e) => {
                        e.preventDefault()
                        if (archivedCurrentPage < archivedTotalPages) {
                          setArchivedCurrentPage(archivedCurrentPage + 1)
                        }
                      }}
                      className={cn(
                        archivedCurrentPage >= archivedTotalPages && "pointer-events-none opacity-50"
                      )}
                      aria-disabled={archivedCurrentPage >= archivedTotalPages}
                    />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            </div>
          )}
          <AlertDialog
            open={accessDialogOpen}
            onOpenChange={(open) => {
              setAccessDialogOpen(open)
              if (!open) {
                setDialogConfig(null)
              }
            }}
          >
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle className="flex items-center gap-2">
                  {dialogConfig?.type === "maintenance" && (
                    <>
                      <AlertTriangle className="h-5 w-5 text-amber-500" />
                      Under Maintenance
                    </>
                  )}
                  {dialogConfig?.type === "inactive" && (
                    <>
                      <Ban className="h-5 w-5 text-muted-foreground" />
                      Project Inactive
                    </>
                  )}
                  {dialogConfig?.type === "archived" && (
                    <>
                      <Archive className="h-5 w-5 text-muted-foreground" />
                      Project Archived
                    </>
                  )}
                  {dialogConfig?.type === "access" && (
                    <>
                      <Lock className="h-5 w-5 text-muted-foreground" />
                      Access Restricted
                    </>
                  )}
                </AlertDialogTitle>
                <AlertDialogDescription className="space-y-2">
                  <span className="block">
                    {dialogConfig?.type === "maintenance" &&
                      `"${dialogConfig.projectName}" is currently under maintenance.`}
                    {dialogConfig?.type === "inactive" &&
                      `"${dialogConfig.projectName}" is temporarily unavailable.`}
                    {dialogConfig?.type === "archived" &&
                      `"${dialogConfig.projectName}" has been archived and can only be opened by administrators.`}
                    {dialogConfig?.type === "access" &&
                      `You do not have access to "${dialogConfig.projectName}". Contact an administrator.`}
                  </span>
                  {dialogConfig?.reason && (
                    <span className="block text-xs text-muted-foreground">
                      Reason: {dialogConfig.reason}
                    </span>
                  )}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogAction onClick={() => setAccessDialogOpen(false)}>
                  Close
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      )}
    </div>
  )
}

export default function ProjectsPage() {
  return (
    <Suspense fallback={<ProjectsLoadingFallback />}>
      <ProjectsContent />
    </Suspense>
  )
}
