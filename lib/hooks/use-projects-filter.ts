"use client"

import { useCallback, useMemo } from "react"
import { useRouter, usePathname, useSearchParams } from "next/navigation"

import type { ProjectFirestore } from "@/lib/types/project"

interface UseProjectsFilterOptions {
  perPage?: number
}

interface UseProjectsFilterReturn {
  // Search
  searchQuery: string
  setSearchQuery: (query: string) => void

  // Pagination
  currentPage: number
  setCurrentPage: (page: number) => void
  totalPages: number

  // Results
  paginatedProjects: ProjectFirestore[]
  filteredCount: number
  totalCount: number

  // Utils
  hasActiveFilters: boolean
  clearFilters: () => void
}

export function useProjectsFilter(
  projects: ProjectFirestore[],
  options: UseProjectsFilterOptions = {}
): UseProjectsFilterReturn {
  const { perPage = 6 } = options

  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  // Read from URL
  const searchQuery = searchParams.get("q") || ""
  const currentPage = Math.max(1, Number(searchParams.get("page")) || 1)

  // URL update helper
  const updateURL = useCallback(
    (params: { q?: string; page?: number }) => {
      const newParams = new URLSearchParams(searchParams.toString())

      if (params.q !== undefined) {
        if (params.q) {
          newParams.set("q", params.q)
        } else {
          newParams.delete("q")
        }
        // Reset to page 1 when search changes
        newParams.delete("page")
      }

      if (params.page !== undefined) {
        if (params.page > 1) {
          newParams.set("page", String(params.page))
        } else {
          newParams.delete("page")
        }
      }

      const queryString = newParams.toString()
      router.push(queryString ? `${pathname}?${queryString}` : pathname, {
        scroll: false,
      })
    },
    [router, pathname, searchParams]
  )

  // Setters
  const setSearchQuery = useCallback(
    (query: string) => updateURL({ q: query }),
    [updateURL]
  )

  const setCurrentPage = useCallback(
    (page: number) => updateURL({ page }),
    [updateURL]
  )

  // Filter logic - search across all fields
  const filteredProjects = useMemo(() => {
    if (!searchQuery.trim()) return projects

    const lowerQuery = searchQuery.toLowerCase()
    return projects.filter((project) => {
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
  }, [projects, searchQuery])

  // Pagination calculations
  const totalPages = Math.max(1, Math.ceil(filteredProjects.length / perPage))
  const safePage = Math.min(currentPage, totalPages)

  const paginatedProjects = useMemo(() => {
    const startIndex = (safePage - 1) * perPage
    return filteredProjects.slice(startIndex, startIndex + perPage)
  }, [filteredProjects, safePage, perPage])

  // Utils
  const hasActiveFilters = Boolean(searchQuery)
  const clearFilters = useCallback(() => {
    router.push(pathname, { scroll: false })
  }, [router, pathname])

  return {
    searchQuery,
    setSearchQuery,
    currentPage: safePage,
    setCurrentPage,
    totalPages,
    paginatedProjects,
    filteredCount: filteredProjects.length,
    totalCount: projects.length,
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
