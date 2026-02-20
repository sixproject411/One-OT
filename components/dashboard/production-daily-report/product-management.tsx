"use client"

import * as React from "react"

import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { useAuth } from "@/lib/firebase/auth-context"
import { subscribeProductionDailyReportConfigLatest } from "@/lib/firebase/production-daily-report-config"

interface ProductManagementProps {
  projectId: string
}

export function ProductManagement({ projectId }: ProductManagementProps) {
  const { user, loading: authLoading } = useAuth()
  const [draftStatus, setDraftStatus] = React.useState<"idle" | "syncing" | "error">("idle")
  const [searchValue, setSearchValue] = React.useState("")
  const [productNames, setProductNames] = React.useState<string[]>([])
  const [remoteUpdatedBy, setRemoteUpdatedBy] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (authLoading || !user) {
      return
    }

    setDraftStatus("syncing")

    const unsubscribe = subscribeProductionDailyReportConfigLatest(
      projectId,
      (config) => {
        setProductNames(config?.productNames ?? [])
        setRemoteUpdatedBy(config?.updatedBy?.fullName ?? config?.updatedBy?.uid ?? null)
        setDraftStatus("idle")
      },
      () => {
        setDraftStatus("error")
      }
    )

    return () => unsubscribe()
  }, [authLoading, projectId, user])

  const filteredProductNames = React.useMemo(() => {
    const normalizedSearch = searchValue.trim().toLocaleLowerCase()
    if (!normalizedSearch) {
      return productNames
    }

    return productNames.filter((name) => name.toLocaleLowerCase().includes(normalizedSearch))
  }, [productNames, searchValue])

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center justify-between gap-2">
          <span>Product Management</span>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary" className="h-8">
              {draftStatus === "syncing" && "Syncing"}
              {draftStatus === "error" && "Sync Error"}
              {draftStatus === "idle" && "Up to Date"}
            </Badge>
            <Badge variant="outline" className="h-8">{productNames.length} Products</Badge>
            {remoteUpdatedBy ? <Badge variant="secondary" className="h-8">By {remoteUpdatedBy}</Badge> : null}
          </div>
        </CardTitle>
        <CardDescription>
          Product names are collected automatically when saving Daily Report (only from lines that are ON).
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Input
            value={searchValue}
            onChange={(event) => setSearchValue(event.target.value)}
            placeholder="Search product names..."
          />
          <p className="text-xs text-muted-foreground">
            Contains search, case-insensitive. Duplicate names are skipped automatically.
          </p>
        </div>

        <div className="max-h-[60svh] overflow-auto rounded-md border p-3">
          {filteredProductNames.length > 0 ? (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {filteredProductNames.map((name) => (
                <div key={name} className="rounded-md border bg-muted/30 px-3 py-2 text-sm">
                  {name}
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-md border border-dashed py-6 text-center text-sm text-muted-foreground">
              {productNames.length === 0 ? "No products saved yet." : "No products matched your search."}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
