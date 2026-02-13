"use client"

import * as React from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { InventoryTable } from "./inventory-table"
import { StatsOverview } from "./stats-overview"
import { Button } from "@/components/ui/button"
import { Plus, Download } from "lucide-react"
import { Separator } from "@/components/ui/separator"
import { subscribeToInventory } from "@/lib/firebase/technical-warehouse"
import type { WarehouseItem } from "@/lib/types/technical-warehouse"

export function TechnicalWarehouseDashboard() {
  const [inventory, setInventory] = React.useState<WarehouseItem[]>([])
  const [isLoading, setIsLoading] = React.useState(true)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)

  React.useEffect(() => {
    const unsubscribe = subscribeToInventory(
      (items) => {
        setInventory(items)
        setErrorMessage(null)
        setIsLoading(false)
      },
      () => {
        setIsLoading(false)
        setErrorMessage("Failed to load inventory data. Please try again.")
      }
    )

    return () => {
      unsubscribe()
    }
  }, [])

  const stats = React.useMemo(() => {
    const totalInventory = inventory.length
    const aisleCount = new Set(inventory.map((item) => item.location.aisle)).size
    const lowStockCount = inventory.filter(
      (item) => item.stockLevel.current > 0 && item.stockLevel.current <= item.stockLevel.minimum
    ).length
    const toolsCheckedOut = inventory.filter(
      (item) => item.category === "tool" && item.stockLevel.current < item.stockLevel.maximum
    ).length
    const criticalStockouts = inventory.filter(
      (item) => item.criticality === "vital" && item.stockLevel.current === 0
    ).length

    return {
      totalInventory,
      aisleCount,
      lowStockCount,
      toolsCheckedOut,
      criticalStockouts,
    }
  }, [inventory])

  return (
    <div className="flex flex-col gap-6 p-4 md:p-8 max-w-[1920px] mx-auto">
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
          <StatsOverview
            totalInventory={stats.totalInventory}
            aisleCount={stats.aisleCount}
            lowStockCount={stats.lowStockCount}
            toolsCheckedOut={stats.toolsCheckedOut}
            criticalStockouts={stats.criticalStockouts}
            isLoading={isLoading}
          />
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-7">
            <div className="rounded-xl border bg-card text-card-foreground shadow col-span-4 h-[300px] p-6 flex items-center justify-center text-muted-foreground bg-muted/20 border-dashed">
              Consumption Trends Chart (Coming Soon)
            </div>
            <div className="rounded-xl border bg-card text-card-foreground shadow col-span-3 h-[300px] p-6 flex items-center justify-center text-muted-foreground bg-muted/20 border-dashed">
              Recent Transactions Log
            </div>
          </div>
        </TabsContent>

        <TabsContent value="inventory" className="space-y-4">
          <InventoryTable
            data={inventory}
            isLoading={isLoading}
            errorMessage={errorMessage}
          />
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
