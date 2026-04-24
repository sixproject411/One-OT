"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter, usePathname, useSearchParams } from "next/navigation"

import type { ProjectFirestore } from "@/lib/types/project"

interface UseProjectsFilterOptions {
  perPage?: number
  favoriteProjectIds?: string[]
  separateArchived?: boolean
}

interface UseProjectsFilterReturn {
  // Search
  searchQuery: string
  setSearchQuery: (query: string) => void

  // Favorites
  showFavoritesOnly: boolean
  setShowFavoritesOnly: (show: boolean) => void

  // Pagination
  currentPage: number
  setCurrentPage: (page: number) => void
  totalPages: number
  archivedCurrentPage: number
  setArchivedCurrentPage: (page: number) => void
  archivedTotalPages: number

  // Results
  paginatedProjects: ProjectFirestore[]
  paginatedArchivedProjects: ProjectFirestore[]
  filteredCount: number
  totalCount: number
  archivedCount: number

  // Utils
  hasActiveFilters: boolean
  clearFilters: () => void
}

export function useProjectsFilter(
  projects: ProjectFirestore[],
  options: UseProjectsFilterOptions = {}
): UseProjectsFilterReturn {
  const { perPage = 6, separateArchived = false } = options

  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  // Read from URL
  const searchQuery = searchParams.get("q") || ""
  const currentPage = Math.max(1, Number(searchParams.get("page")) || 1)
  const archivedCurrentPage = Math.max(
    1,
    Number(searchParams.get("archivedPage")) || 1
  )
  const [showFavoritesOnly, setShowFavoritesOnlyState] = useState(() => {
    if (typeof window === "undefined") return false
    return localStorage.getItem("upa-insight-show-favorites-only") === "true"
  })

  // URL update helper
  const updateURL = useCallback(
    (
      params: { q?: string; page?: number; archivedPage?: number },
      mode: "push" | "replace" = "push"
    ) => {
      const newParams = new URLSearchParams(searchParams.toString())

      if (params.q !== undefined) {
        if (params.q) {
          newParams.set("q", params.q)
        } else {
          newParams.delete("q")
        }
        // Reset to page 1 when search changes
        newParams.delete("page")
        newParams.delete("archivedPage")
      }

      if (params.page !== undefined) {
        if (params.page > 1) {
          newParams.set("page", String(params.page))
        } else {
          newParams.delete("page")
        }
      }

      if (params.archivedPage !== undefined) {
        if (params.archivedPage > 1) {
          newParams.set("archivedPage", String(params.archivedPage))
        } else {
          newParams.delete("archivedPage")
        }
      }

      const queryString = newParams.toString()
      const nextUrl = queryString ? `${pathname}?${queryString}` : pathname
      const currentQueryString = searchParams.toString()
      const currentUrl = currentQueryString
        ? `${pathname}?${currentQueryString}`
        : pathname

      if (nextUrl === currentUrl) {
        return
      }

      if (mode === "replace") {
        router.replace(nextUrl, { scroll: false })
        return
      }

      router.push(nextUrl, { scroll: false })
    },
    [router, pathname, searchParams]
  )

  useEffect(() => {
    if (typeof window === "undefined") return
    localStorage.setItem(
      "upa-insight-show-favorites-only",
      String(showFavoritesOnly)
    )
  }, [showFavoritesOnly])

  // Setters
  const setSearchQuery = useCallback(
    (query: string) => updateURL({ q: query }, "replace"),
    [updateURL]
  )

  const setCurrentPage = useCallback(
    (page: number) => updateURL({ page }),
    [updateURL]
  )

  const setArchivedCurrentPage = useCallback(
    (page: number) => updateURL({ archivedPage: page }),
    [updateURL]
  )

  const setShowFavoritesOnly = useCallback(
    (show: boolean) => {
      setShowFavoritesOnlyState(show)
      updateURL({ page: 1, archivedPage: 1 }, "replace")
    },
    [updateURL]
  )

  // Filter logic - search across all fields
  const filteredProjects = useMemo(() => {
    let result = projects

    // Filter by favorites only
    if (showFavoritesOnly && options.favoriteProjectIds) {
      const favoriteSet = new Set(options.favoriteProjectIds)
      result = result.filter((project) => favoriteSet.has(project.id))
    }

    // Search filter
    if (searchQuery.trim()) {
      const lowerQuery = searchQuery.toLowerCase()
      result = result.filter((project) => {
        const searchableText = [
          project.name,
          project.description,
          project.category,
          project.status,
        ]
          .join(" ")
          .toLowerCase()

        return searchableText.includes(lowerQuery)
      })
    }

    return result
  }, [projects, searchQuery, showFavoritesOnly, options.favoriteProjectIds])

  const mainProjects = useMemo(() => {
    if (!separateArchived) {
      return filteredProjects
    }

    return filteredProjects.filter((project) => project.status !== "archived")
  }, [filteredProjects, separateArchived])

  const archivedProjects = useMemo(() => {
    if (!separateArchived) {
      return []
    }

    return filteredProjects.filter((project) => project.status === "archived")
  }, [filteredProjects, separateArchived])

  // Sort favorites first, then by order field
  const sortedProjects = useMemo(() => {
    const favoriteSet = new Set(options.favoriteProjectIds || [])
    return [...mainProjects].sort((a, b) => {
      const aIsFavorite = favoriteSet.has(a.id)
      const bIsFavorite = favoriteSet.has(b.id)

      // Favorites come first
      if (aIsFavorite && !bIsFavorite) return -1
      if (!aIsFavorite && bIsFavorite) return 1

      // Then sort by order field
      return (a.order ?? 0) - (b.order ?? 0)
    })
  }, [mainProjects, options.favoriteProjectIds])

  const sortedArchivedProjects = useMemo(
    () => [...archivedProjects].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [archivedProjects]
  )

  // Pagination calculations
  const totalPages = Math.max(1, Math.ceil(sortedProjects.length / perPage))
  const safePage = Math.min(currentPage, totalPages)
  const archivedTotalPages = Math.max(
    1,
    Math.ceil(sortedArchivedProjects.length / perPage)
  )
  const safeArchivedPage = Math.min(archivedCurrentPage, archivedTotalPages)

  const paginatedProjects = useMemo(() => {
    const startIndex = (safePage - 1) * perPage
    return sortedProjects.slice(startIndex, startIndex + perPage)
  }, [sortedProjects, safePage, perPage])

  const paginatedArchivedProjects = useMemo(() => {
    const startIndex = (safeArchivedPage - 1) * perPage
    return sortedArchivedProjects.slice(startIndex, startIndex + perPage)
  }, [sortedArchivedProjects, safeArchivedPage, perPage])

  // Utils
  const hasActiveFilters = Boolean(searchQuery || showFavoritesOnly)
  const clearFilters = useCallback(() => {
    setShowFavoritesOnlyState(false)
    router.push(pathname, { scroll: false })
  }, [router, pathname])

  return {
    searchQuery,
    setSearchQuery,
    showFavoritesOnly,
    setShowFavoritesOnly,
    currentPage: safePage,
    setCurrentPage,
    totalPages,
    archivedCurrentPage: safeArchivedPage,
    setArchivedCurrentPage,
    archivedTotalPages,
    paginatedProjects,
    paginatedArchivedProjects,
    filteredCount: sortedProjects.length,
    totalCount: projects.length,
    archivedCount: sortedArchivedProjects.length,
    hasActiveFilters,
    clearFilters,
  }
}

// Helper untuk generate page numbers dengan ellipsis
export function generatePageNumbers(
  current: number,
  total: number
): (number | "...")[] {
  if (total <= 5) {
    return Array.from({ length: total }, (_, i) => i + 1)
  }

  const pages: (number | "...")[] = []

  if (current <= 3) {
    pages.push(1, 2, 3, 4, "...", total)
  } else if (current >= total - 2) {
    pages.push(1, "...", total - 3, total - 2, total - 1, total)
  } else {
    pages.push(1, "...", current - 1, current, current + 1, "...", total)
  }

  return pages
}
