"use client"

import { useState } from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { PositionsTable } from "@/components/admin/positions-table"
import { UsersTable } from "@/components/admin/users-table"

export default function UserManagementPage() {
  const [activeTab, setActiveTab] = useState("users")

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
          <PositionsTable />
        </TabsContent>
      </Tabs>
    </div>
  )
}
