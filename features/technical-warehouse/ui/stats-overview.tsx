"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { AlertTriangle, Package, Wrench, AlertCircle } from "lucide-react"

interface StatsOverviewProps {
  totalInventory: number
  aisleCount: number
  lowStockCount: number
  toolsCheckedOut: number
  criticalStockouts: number
  isLoading: boolean
}

export function StatsOverview({
  totalInventory,
  aisleCount,
  lowStockCount,
  toolsCheckedOut,
  criticalStockouts,
  isLoading,
}: StatsOverviewProps) {
  const totalInventoryText = isLoading ? "..." : totalInventory.toLocaleString("id-ID")
  const lowStockText = isLoading ? "..." : lowStockCount.toLocaleString("id-ID")
  const toolsCheckedOutText = isLoading ? "..." : toolsCheckedOut.toLocaleString("id-ID")
  const criticalStockoutsText = isLoading ? "..." : criticalStockouts.toLocaleString("id-ID")

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Total Inventaris</CardTitle>
          <Package className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{totalInventoryText}</div>
          <p className="text-xs text-muted-foreground">
            SKU di {isLoading ? "..." : aisleCount} lorong
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Peringatan Stok Rendah</CardTitle>
          <AlertTriangle className="h-4 w-4 text-orange-500" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-orange-600">{lowStockText}</div>
          <p className="text-xs text-muted-foreground">
            Barang di bawah stok minimum
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Alat Sedang Dipinjam</CardTitle>
          <Wrench className="h-4 w-4 text-blue-500" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{toolsCheckedOutText}</div>
          <p className="text-xs text-muted-foreground">
            Peminjaman aktif ke teknisi
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-sm font-medium">Stok Kritis Habis</CardTitle>
          <AlertCircle className="h-4 w-4 text-red-500" />
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-red-600">{criticalStockoutsText}</div>
          <p className="text-xs text-muted-foreground">
            Spare part vital dengan stok 0
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
