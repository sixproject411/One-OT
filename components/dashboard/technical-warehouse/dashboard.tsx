"use client"

import * as React from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { InventoryTable } from "./inventory-table"
import { StatsOverview } from "./stats-overview"
import { Button } from "@/components/ui/button"
import { Plus, Download } from "lucide-react"
import { Separator } from "@/components/ui/separator"

export function TechnicalWarehouseDashboard() {
  return (
    <div className="flex flex-col gap-6 p-4 md:p-8 max-w-[1920px] mx-auto">
      {/* Header Section - Responsive */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Technical Warehouse
          </h1>
          <p className="text-muted-foreground">
            Manage engineering spare parts, tools, and consumables.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="h-9">
            <Download className="mr-2 h-4 w-4" />
            Report
          </Button>
          <Button size="sm" className="h-9">
            <Plus className="mr-2 h-4 w-4" />
            New Item
          </Button>
        </div>
      </div>

      <Separator />

      {/* Tabs - Main Navigation */}
      <Tabs defaultValue="inventory" className="space-y-6">
        <div className="overflow-x-auto pb-2">
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="inventory">Inventory</TabsTrigger>
            <TabsTrigger value="operations">Operations</TabsTrigger>
            <TabsTrigger value="reports">Reports</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="overview" className="space-y-6">
          <StatsOverview />
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-7">
            {/* Chart Placeholder */}
            <div className="rounded-xl border bg-card text-card-foreground shadow col-span-4 h-[300px] p-6 flex items-center justify-center text-muted-foreground bg-muted/20 border-dashed">
              Consumption Trends Chart (Coming Soon)
            </div>
             {/* Recent Activity Placeholder */}
             <div className="rounded-xl border bg-card text-card-foreground shadow col-span-3 h-[300px] p-6 flex items-center justify-center text-muted-foreground bg-muted/20 border-dashed">
              Recent Transactions Log
            </div>
          </div>
        </TabsContent>

        <TabsContent value="inventory" className="space-y-4">
          <InventoryTable />
        </TabsContent>
        
        <TabsContent value="operations">
          <div className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">
            Check-In / Check-Out Forms under construction
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
