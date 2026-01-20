"use client"

import { useEffect, useState } from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { PositionsTable } from "@/components/admin/positions-table"
import { UsersTable } from "@/components/admin/users-table"
import { getPositionsSeedStats } from "@/lib/firebase/seed-positions"
import type { SeedStats } from "@/lib/firebase/seed-projects"

export default function UserManagementPage() {
  const [activeTab, setActiveTab] = useState("users")
  const [positionSeedStats, setPositionSeedStats] = useState<SeedStats | null>(
    null
  )

  useEffect(() => {
    getPositionsSeedStats()
      .then(setPositionSeedStats)
      .catch(console.error)
  }, [])

  async function handlePositionSeedComplete() {
    try {
      const stats = await getPositionsSeedStats()
      setPositionSeedStats(stats)
    } catch (error) {
      console.error("Failed to refresh position seed stats:", error)
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h2 className="text-2xl font-semibold tracking-tight">
          User Management
        </h2>
        <p className="text-sm text-muted-foreground">
          Manage users, positions, and organizational structure
        </p>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="positions">Positions</TabsTrigger>
        </TabsList>

        <TabsContent value="users" className="mt-6 space-y-4">
          <UsersTable />
        </TabsContent>

        <TabsContent value="positions" className="mt-6 space-y-4">
          <PositionsTable
            isEmpty={positionSeedStats?.isEmpty ?? true}
            onSeedComplete={handlePositionSeedComplete}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}
