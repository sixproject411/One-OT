"use client"

import * as React from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import {
  Download,
  PackagePlus,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  ScanLine,
  Trash2,
  Wrench,
} from "lucide-react"
import * as RechartsPrimitive from "recharts"
import { useForm } from "react-hook-form"
import { toast } from "sonner"
import { z } from "zod"

import { useAuth } from "@/lib/firebase/auth-context"
import {
  addWarehouseItem,
  deleteWarehouseItem,
  processStockTransaction,
  subscribeToInventory,
  subscribeToWarehouseTransactions,
  updateWarehouseItem,
} from "@/lib/firebase/technical-warehouse"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  STOCK_TRANSACTION_TYPES,
  type ItemCategory,
  type StockTransactionType,
  type Transaction,
  type WarehouseItem,
} from "@/lib/types/technical-warehouse"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { InventoryTable } from "./inventory-table"
import { StatsOverview } from "./stats-overview"

const ITEM_CATEGORIES = ["spare_part", "tool", "consumable", "safety_gear"] as const
const CRITICALITY_OPTIONS = ["vital", "essential", "consumable"] as const
const OPERATION_LABELS: Record<StockTransactionType, string> = {
  check_out: "Check Out",
  check_in: "Check In",
  restock: "Restock",
  adjustment: "Stock Adjustment",
}

const operationFormSchema = z.object({
  type: z.enum(STOCK_TRANSACTION_TYPES),
  itemId: z.string().min(1, "Select an item"),
  quantity: z.number().min(0, "Quantity cannot be negative"),
  referenceId: z.string().max(60, "Reference ID max 60 characters").optional(),
  notes: z.string().max(250, "Notes max 250 characters").optional(),
})

const itemFormSchema = z
  .object({
    sku: z.string().min(2, "SKU is required"),
    name: z.string().min(2, "Item name is required"),
    description: z.string().min(5, "Description is required"),
    category: z.enum(ITEM_CATEGORIES),
    criticality: z.enum(CRITICALITY_OPTIONS),
    aisle: z.string().min(1, "Aisle is required"),
    shelf: z.string().min(1, "Shelf is required"),
    bin: z.string().min(1, "Bin is required"),
    currentStock: z.number().min(0, "Current stock cannot be negative"),
    minimumStock: z.number().min(0, "Minimum stock cannot be negative"),
    maximumStock: z.number().min(1, "Maximum stock must be at least 1"),
    unit: z.string().min(1, "Unit is required"),
    specificationsText: z.string().optional(),
  })
  .refine((value) => value.maximumStock >= value.minimumStock, {
    message: "Maximum stock must be greater than or equal to minimum stock",
    path: ["maximumStock"],
  })
  .refine((value) => value.currentStock <= value.maximumStock, {
    message: "Current stock cannot exceed maximum stock",
    path: ["currentStock"],
  })

type OperationFormValues = z.infer<typeof operationFormSchema>
type ItemFormValues = z.infer<typeof itemFormSchema>

function parseSpecifications(input: string | undefined): Record<string, string> {
  if (!input?.trim()) {
    return {}
  }

  return input
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && line.includes(":"))
    .reduce<Record<string, string>>((acc, line) => {
      const [rawKey, ...rest] = line.split(":")
      const key = rawKey.trim()
      const value = rest.join(":").trim()

      if (key && value) {
        acc[key] = value
      }

      return acc
    }, {})
}

function warehouseItemToFormValues(item: WarehouseItem): ItemFormValues {
  const specificationsText = Object.entries(item.specifications)
    .map(([key, value]) => `${key}: ${value}`)
    .join("\n")

  return {
    sku: item.sku,
    name: item.name,
    description: item.description,
    category: item.category,
    criticality: item.criticality,
    aisle: item.location.aisle,
    shelf: item.location.shelf,
    bin: item.location.bin,
    currentStock: item.stockLevel.current,
    minimumStock: item.stockLevel.minimum,
    maximumStock: item.stockLevel.maximum,
    unit: item.stockLevel.unit,
    specificationsText,
  }
}

function formatTransactionType(type: StockTransactionType): string {
  return OPERATION_LABELS[type]
}

function formatCategory(category: ItemCategory): string {
  if (category === "safety_gear") {
    return "Safety Gear"
  }

  return category.replace("_", " ").replace(/\b\w/g, (char) => char.toUpperCase())
}

function formatDateLabel(date: Date): string {
  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
  })
}

function formatTimestampLabel(date: Date): string {
  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  })
}

function safeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;")
}

function toMovementKey(type: StockTransactionType): "checkOut" | "checkIn" | "restock" | "adjustment" {
  if (type === "check_out") {
    return "checkOut"
  }

  if (type === "check_in") {
    return "checkIn"
  }

  return type
}

const movementChartConfig = {
  checkOut: { label: "Check Out", color: "hsl(var(--chart-1))" },
  checkIn: { label: "Check In", color: "hsl(var(--chart-2))" },
  restock: { label: "Restock", color: "hsl(var(--chart-3))" },
  adjustment: { label: "Adjustment", color: "hsl(var(--chart-4))" },
} satisfies ChartConfig

const categoryChartConfig = {
  spare_part: { label: "Spare Part", color: "hsl(var(--chart-1))" },
  tool: { label: "Tool", color: "hsl(var(--chart-2))" },
  consumable: { label: "Consumable", color: "hsl(var(--chart-3))" },
  safety_gear: { label: "Safety Gear", color: "hsl(var(--chart-4))" },
} satisfies ChartConfig

export function TechnicalWarehouseDashboard() {
  const { user, userProfile, loading: authLoading } = useAuth()

  const [activeTab, setActiveTab] = React.useState("inventory")
  const [inventory, setInventory] = React.useState<WarehouseItem[]>([])
  const [transactions, setTransactions] = React.useState<Transaction[]>([])
  const [inventoryLoading, setInventoryLoading] = React.useState(true)
  const [transactionsLoading, setTransactionsLoading] = React.useState(true)
  const [inventoryError, setInventoryError] = React.useState<string | null>(null)
  const [transactionsError, setTransactionsError] = React.useState<string | null>(null)
  const [selectedItem, setSelectedItem] = React.useState<WarehouseItem | null>(null)
  const [itemDetailOpen, setItemDetailOpen] = React.useState(false)
  const [newItemDialogOpen, setNewItemDialogOpen] = React.useState(false)
  const [editItemDialogOpen, setEditItemDialogOpen] = React.useState(false)
  const [deleteItemDialogOpen, setDeleteItemDialogOpen] = React.useState(false)
  const [itemPendingDelete, setItemPendingDelete] = React.useState<WarehouseItem | null>(null)

  const operationForm = useForm<OperationFormValues>({
    resolver: zodResolver(operationFormSchema),
    defaultValues: {
      type: "check_out",
      itemId: "",
      quantity: 1,
      referenceId: "",
      notes: "",
    },
  })

  const newItemForm = useForm<ItemFormValues>({
    resolver: zodResolver(itemFormSchema),
    defaultValues: {
      sku: "",
      name: "",
      description: "",
      category: "spare_part",
      criticality: "essential",
      aisle: "",
      shelf: "",
      bin: "",
      currentStock: 0,
      minimumStock: 0,
      maximumStock: 10,
      unit: "pcs",
      specificationsText: "",
    },
  })

  const editItemForm = useForm<ItemFormValues>({
    resolver: zodResolver(itemFormSchema),
    defaultValues: {
      sku: "",
      name: "",
      description: "",
      category: "spare_part",
      criticality: "essential",
      aisle: "",
      shelf: "",
      bin: "",
      currentStock: 0,
      minimumStock: 0,
      maximumStock: 10,
      unit: "pcs",
      specificationsText: "",
    },
  })

  React.useEffect(() => {
    const unsubscribe = subscribeToInventory(
      (items) => {
        setInventory(items)
        setInventoryError(null)
        setInventoryLoading(false)
      },
      () => {
        setInventoryLoading(false)
        setInventoryError("Failed to load inventory data. Please try again.")
      }
    )

    return () => {
      unsubscribe()
    }
  }, [])

  React.useEffect(() => {
    const unsubscribe = subscribeToWarehouseTransactions(
      (items) => {
        setTransactions(items)
        setTransactionsError(null)
        setTransactionsLoading(false)
      },
      {
        limitCount: 100,
        onError: () => {
          setTransactionsLoading(false)
          setTransactionsError("Failed to load transaction history.")
        },
      }
    )

    return () => {
      unsubscribe()
    }
  }, [])

  const inventoryMap = React.useMemo(() => {
    return inventory.reduce<Record<string, WarehouseItem>>((acc, item) => {
      acc[item.id] = item
      return acc
    }, {})
  }, [inventory])

  const recentTransactions = React.useMemo(() => transactions.slice(0, 12), [transactions])

  const operationType = operationForm.watch("type")
  const operationItemId = operationForm.watch("itemId")
  const selectedOperationItem = React.useMemo(
    () => inventory.find((item) => item.id === operationItemId) ?? null,
    [inventory, operationItemId]
  )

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

  const movementTrendData = React.useMemo(() => {
    const dayBuckets: Array<{
      date: string
      checkOut: number
      checkIn: number
      restock: number
      adjustment: number
    }> = []

    const now = new Date()
    for (let index = 13; index >= 0; index -= 1) {
      const date = new Date(now)
      date.setDate(now.getDate() - index)
      dayBuckets.push({
        date: formatDateLabel(date),
        checkOut: 0,
        checkIn: 0,
        restock: 0,
        adjustment: 0,
      })
    }

    const dataMap = new Map(dayBuckets.map((entry) => [entry.date, entry]))

    for (const tx of transactions) {
      const key = formatDateLabel(tx.timestamp)
      const target = dataMap.get(key)

      if (!target) {
        continue
      }

      const movementKey = toMovementKey(tx.type)
      target[movementKey] += tx.quantity
    }

    return dayBuckets
  }, [transactions])

  const categoryDistributionData = React.useMemo(() => {
    const totals: Record<ItemCategory, number> = {
      spare_part: 0,
      tool: 0,
      consumable: 0,
      safety_gear: 0,
    }

    for (const item of inventory) {
      totals[item.category] += 1
    }

    return Object.entries(totals)
      .map(([category, value]) => ({
        category,
        label: formatCategory(category as ItemCategory),
        value,
        fill: `var(--color-${category})`,
      }))
      .filter((entry) => entry.value > 0)
  }, [inventory])

  const movementSummaryData = React.useMemo(() => {
    const totals: Record<"checkOut" | "checkIn" | "restock" | "adjustment", number> = {
      checkOut: 0,
      checkIn: 0,
      restock: 0,
      adjustment: 0,
    }

    for (const tx of transactions) {
      totals[toMovementKey(tx.type)] += tx.quantity
    }

    return [
      { key: "Check Out", value: totals.checkOut, fill: "var(--color-checkOut)" },
      { key: "Check In", value: totals.checkIn, fill: "var(--color-checkIn)" },
      { key: "Restock", value: totals.restock, fill: "var(--color-restock)" },
      { key: "Adjustment", value: totals.adjustment, fill: "var(--color-adjustment)" },
    ]
  }, [transactions])

  const lowStockItems = React.useMemo(() => {
    return inventory
      .filter((item) => item.stockLevel.current <= item.stockLevel.minimum)
      .sort(
        (left, right) =>
          left.stockLevel.current / Math.max(left.stockLevel.minimum, 1) -
          right.stockLevel.current / Math.max(right.stockLevel.minimum, 1)
      )
      .slice(0, 12)
  }, [inventory])

  const topConsumedItems = React.useMemo(() => {
    const totals = transactions.reduce<Record<string, number>>((acc, tx) => {
      if (tx.type !== "check_out") {
        return acc
      }

      acc[tx.itemId] = (acc[tx.itemId] ?? 0) + tx.quantity
      return acc
    }, {})

    return Object.entries(totals)
      .map(([itemId, quantity]) => ({
        itemId,
        quantity,
        itemName: inventoryMap[itemId]?.name ?? "Unknown Item",
      }))
      .sort((left, right) => right.quantity - left.quantity)
      .slice(0, 10)
  }, [inventoryMap, transactions])

  const primeOperationForm = React.useCallback(
    (item: WarehouseItem, type: StockTransactionType) => {
      operationForm.setValue("type", type)
      operationForm.setValue("itemId", item.id)
      operationForm.setValue("referenceId", "")
      operationForm.setValue("notes", "")
      operationForm.setValue("quantity", type === "adjustment" ? item.stockLevel.current : 1)
      operationForm.clearErrors()
      setActiveTab("operations")
    },
    [operationForm]
  )

  const handleOpenDetails = React.useCallback((item: WarehouseItem) => {
    setSelectedItem(item)
    setItemDetailOpen(true)
  }, [])

  const handlePrintLabel = React.useCallback((item: WarehouseItem) => {
    if (typeof window === "undefined") {
      return
    }

    const printWindow = window.open("", "_blank", "width=500,height=720")

    if (!printWindow) {
      toast.error("Popup blocked. Please allow popups to print labels.")
      return
    }

    const html = `<!doctype html>
<html>
  <head>
    <title>Bin Label - ${safeHtml(item.sku)}</title>
    <style>
      body { font-family: Arial, sans-serif; margin: 24px; }
      .label { border: 2px solid #111; border-radius: 12px; padding: 18px; width: 320px; }
      .sku { font-size: 24px; font-weight: 700; margin-bottom: 8px; }
      .name { font-size: 16px; margin-bottom: 12px; }
      .meta { font-size: 13px; line-height: 1.4; }
      .stock { margin-top: 12px; font-size: 14px; font-weight: 600; }
      .footer { margin-top: 10px; font-size: 11px; color: #444; }
    </style>
  </head>
  <body>
    <div class="label">
      <div class="sku">${safeHtml(item.sku)}</div>
      <div class="name">${safeHtml(item.name)}</div>
      <div class="meta">Location: ${safeHtml(item.location.aisle)}-${safeHtml(item.location.shelf)} / ${safeHtml(item.location.bin)}</div>
      <div class="meta">Category: ${safeHtml(formatCategory(item.category))}</div>
      <div class="stock">Stock: ${item.stockLevel.current} ${safeHtml(item.stockLevel.unit)}</div>
      <div class="footer">Generated from UPA Technical Warehouse</div>
    </div>
  </body>
</html>`

    printWindow.document.open()
    printWindow.document.write(html)
    printWindow.document.close()
    printWindow.focus()
    printWindow.print()
  }, [])

  const handleDownloadReport = React.useCallback(() => {
    if (!inventory.length) {
      toast.warning("No inventory data available for report export.")
      setActiveTab("reports")
      return
    }

    const header = [
      "SKU",
      "Item Name",
      "Category",
      "Criticality",
      "Aisle",
      "Shelf",
      "Bin",
      "Current Stock",
      "Minimum Stock",
      "Maximum Stock",
      "Unit",
    ]

    const rows = inventory.map((item) => [
      item.sku,
      item.name,
      formatCategory(item.category),
      item.criticality,
      item.location.aisle,
      item.location.shelf,
      item.location.bin,
      String(item.stockLevel.current),
      String(item.stockLevel.minimum),
      String(item.stockLevel.maximum),
      item.stockLevel.unit,
    ])

    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","))
      .join("\n")

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement("a")
    const timestamp = new Date().toISOString().slice(0, 10)

    anchor.href = url
    anchor.download = `technical-warehouse-report-${timestamp}.csv`
    document.body.appendChild(anchor)
    anchor.click()
    document.body.removeChild(anchor)
    URL.revokeObjectURL(url)

    toast.success("Inventory report exported")
    setActiveTab("reports")
  }, [inventory])

  const submitStockOperation = React.useCallback(
    async (values: OperationFormValues) => {
      const actorId = userProfile?.uid ?? user?.uid
      const actorName = userProfile?.fullName ?? user?.displayName ?? user?.email

      if (!actorId || !actorName) {
        toast.error("Your session is not ready. Please refresh and try again.")
        return
      }

      if (values.type !== "adjustment" && values.quantity <= 0) {
        operationForm.setError("quantity", {
          type: "manual",
          message: "Quantity must be greater than zero",
        })
        return
      }

      const response = await processStockTransaction({
        itemId: values.itemId,
        type: values.type,
        quantity: values.quantity,
        userId: actorId,
        userName: actorName,
        referenceId: values.referenceId?.trim() || undefined,
        notes: values.notes?.trim() || undefined,
      })

      if (response.error) {
        toast.error(response.error)
        return
      }

      const itemName = inventoryMap[values.itemId]?.name ?? "Item"
      toast.success(`${formatTransactionType(values.type)} recorded for ${itemName}`)

      operationForm.reset({
        type: values.type,
        itemId: values.itemId,
        quantity: values.type === "adjustment" ? values.quantity : 1,
        referenceId: "",
        notes: "",
      })
    },
    [inventoryMap, operationForm, user, userProfile]
  )

  const submitNewItem = React.useCallback(
    async (values: ItemFormValues) => {
      const response = await addWarehouseItem({
        sku: values.sku.trim(),
        name: values.name.trim(),
        description: values.description.trim(),
        category: values.category,
        location: {
          aisle: values.aisle.trim(),
          shelf: values.shelf.trim(),
          bin: values.bin.trim(),
        },
        stockLevel: {
          current: values.currentStock,
          minimum: values.minimumStock,
          maximum: values.maximumStock,
          unit: values.unit.trim(),
        },
        criticality: values.criticality,
        specifications: parseSpecifications(values.specificationsText),
      })

      if (response.error) {
        toast.error(response.error)
        return
      }

      toast.success("Inventory item created")
      setNewItemDialogOpen(false)
      newItemForm.reset()
    },
    [newItemForm]
  )

  const handleOpenEditItem = React.useCallback(
    (item: WarehouseItem) => {
      setSelectedItem(item)
      editItemForm.reset(warehouseItemToFormValues(item))
      setEditItemDialogOpen(true)
    },
    [editItemForm]
  )

  const handleRequestDeleteItem = React.useCallback((item: WarehouseItem) => {
    setItemPendingDelete(item)
    setDeleteItemDialogOpen(true)
  }, [])

  const submitEditItem = React.useCallback(
    async (values: ItemFormValues) => {
      if (!selectedItem) {
        toast.error("No item selected for update.")
        return
      }

      const response = await updateWarehouseItem(selectedItem.id, {
        sku: values.sku.trim(),
        name: values.name.trim(),
        description: values.description.trim(),
        category: values.category,
        location: {
          aisle: values.aisle.trim(),
          shelf: values.shelf.trim(),
          bin: values.bin.trim(),
        },
        stockLevel: {
          current: values.currentStock,
          minimum: values.minimumStock,
          maximum: values.maximumStock,
          unit: values.unit.trim(),
        },
        criticality: values.criticality,
        specifications: parseSpecifications(values.specificationsText),
      })

      if (response.error) {
        toast.error(response.error)
        return
      }

      toast.success("Inventory item updated")
      setEditItemDialogOpen(false)
    },
    [selectedItem]
  )

  const confirmDeleteItem = React.useCallback(async () => {
    if (!itemPendingDelete) {
      return
    }

    const response = await deleteWarehouseItem(itemPendingDelete.id)

    if (response.error) {
      toast.error(response.error)
      return
    }

    toast.success(`Deleted ${itemPendingDelete.name}`)
    setDeleteItemDialogOpen(false)
    setItemPendingDelete(null)

    if (selectedItem?.id === itemPendingDelete.id) {
      setItemDetailOpen(false)
      setSelectedItem(null)
    }
  }, [itemPendingDelete, selectedItem])

  const isOverviewLoading = inventoryLoading || transactionsLoading

  return (
    <div className="mx-auto flex max-w-[1920px] flex-col gap-6 p-4 md:p-8">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Technical Warehouse
          </h1>
          <p className="text-muted-foreground">
            Manage engineering spare parts, tools, and consumables in realtime.
          </p>
        </div>
        <div className="grid w-full grid-cols-1 gap-2 sm:w-auto sm:grid-cols-2">
          <Button variant="outline" size="sm" className="h-9" onClick={handleDownloadReport}>
            <Download className="mr-2 h-4 w-4" />
            Report
          </Button>
          <Button size="sm" className="h-9" onClick={() => setNewItemDialogOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            New Item
          </Button>
        </div>
      </div>

      <Separator />

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <div className="overflow-x-auto pb-2">
          <TabsList className="min-w-max">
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
            isLoading={isOverviewLoading}
          />

          <div className="grid gap-4 xl:grid-cols-7">
            <Card className="xl:col-span-4">
              <CardHeader className="space-y-1">
                <CardTitle className="text-base">Movement Trend (Last 14 Days)</CardTitle>
                <CardDescription>Realtime check-out, check-in, restock, and adjustment volume.</CardDescription>
              </CardHeader>
              <CardContent>
                <ChartContainer config={movementChartConfig} className="h-[260px] w-full">
                  <RechartsPrimitive.LineChart data={movementTrendData}>
                    <RechartsPrimitive.CartesianGrid vertical={false} />
                    <RechartsPrimitive.XAxis dataKey="date" tickLine={false} axisLine={false} minTickGap={16} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <RechartsPrimitive.Line
                      dataKey="checkOut"
                      type="monotone"
                      stroke="var(--color-checkOut)"
                      strokeWidth={2}
                      dot={false}
                    />
                    <RechartsPrimitive.Line
                      dataKey="checkIn"
                      type="monotone"
                      stroke="var(--color-checkIn)"
                      strokeWidth={2}
                      dot={false}
                    />
                    <RechartsPrimitive.Line
                      dataKey="restock"
                      type="monotone"
                      stroke="var(--color-restock)"
                      strokeWidth={2}
                      dot={false}
                    />
                    <RechartsPrimitive.Line
                      dataKey="adjustment"
                      type="monotone"
                      stroke="var(--color-adjustment)"
                      strokeWidth={2}
                      dot={false}
                    />
                    <ChartLegend content={<ChartLegendContent />} />
                  </RechartsPrimitive.LineChart>
                </ChartContainer>
              </CardContent>
            </Card>

            <Card className="xl:col-span-3">
              <CardHeader>
                <CardTitle className="text-base">Recent Transactions</CardTitle>
                <CardDescription>Latest stock operations in realtime.</CardDescription>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[260px] pr-2">
                  <div className="space-y-3">
                    {recentTransactions.length > 0 ? (
                      recentTransactions.map((tx) => (
                        <div key={tx.id} className="rounded-lg border p-3">
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            <div className="space-y-1">
                              <p className="text-sm font-medium">{tx.itemName ?? inventoryMap[tx.itemId]?.name ?? tx.itemId}</p>
                              <p className="text-xs text-muted-foreground">{formatTimestampLabel(tx.timestamp)}</p>
                            </div>
                            <Badge variant="outline">{formatTransactionType(tx.type)}</Badge>
                          </div>
                          <p className="mt-2 text-xs text-muted-foreground">
                            Qty: {tx.quantity.toLocaleString("id-ID")} | By: {tx.userName}
                            {tx.referenceId ? ` | Ref: ${tx.referenceId}` : ""}
                          </p>
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        {transactionsLoading ? "Loading transactions..." : "No transactions recorded yet."}
                      </p>
                    )}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>
          </div>

          {transactionsError ? <p className="text-sm text-destructive">{transactionsError}</p> : null}
        </TabsContent>

        <TabsContent value="inventory" className="space-y-4">
          <InventoryTable
            data={inventory}
            isLoading={inventoryLoading}
            errorMessage={inventoryError}
            onViewDetails={handleOpenDetails}
            onCheckOut={(item) => primeOperationForm(item, "check_out")}
            onCheckIn={(item) => primeOperationForm(item, "check_in")}
            onRestock={(item) => primeOperationForm(item, "restock")}
            onAdjustStock={(item) => primeOperationForm(item, "adjustment")}
            onEditItem={handleOpenEditItem}
            onDeleteItem={handleRequestDeleteItem}
            onPrintLabel={handlePrintLabel}
          />
        </TabsContent>

        <TabsContent value="operations" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Stock Operations</CardTitle>
              <CardDescription>
                Record check-out, check-in, restock, and stock adjustment with real-time sync.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <Form {...operationForm}>
                <form
                  className="grid gap-4 lg:grid-cols-2"
                  onSubmit={operationForm.handleSubmit(submitStockOperation)}
                >
                  <FormField
                    control={operationForm.control}
                    name="type"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Operation Type</FormLabel>
                        <Select value={field.value} onValueChange={field.onChange}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select operation" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {STOCK_TRANSACTION_TYPES.map((type) => (
                              <SelectItem key={type} value={type}>
                                {formatTransactionType(type)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={operationForm.control}
                    name="itemId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Inventory Item</FormLabel>
                        <Select value={field.value} onValueChange={field.onChange}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select an item" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {inventory.map((item) => (
                              <SelectItem key={item.id} value={item.id}>
                                {item.sku} - {item.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={operationForm.control}
                    name="quantity"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>
                          {operationType === "adjustment" ? "Final Stock Value" : "Quantity"}
                        </FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            min={operationType === "adjustment" ? 0 : 1}
                            step="1"
                            value={field.value}
                            onChange={(event) => field.onChange(Number(event.target.value))}
                          />
                        </FormControl>
                        <FormDescription>
                          {operationType === "adjustment"
                            ? "Set stock to exact final value (stock opname)."
                            : "Input movement quantity."}
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={operationForm.control}
                    name="referenceId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Reference ID (Optional)</FormLabel>
                        <FormControl>
                          <Input placeholder="WO-2026-001 / PO-1234" {...field} value={field.value ?? ""} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <div className="lg:col-span-2">
                    <FormField
                      control={operationForm.control}
                      name="notes"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Notes (Optional)</FormLabel>
                          <FormControl>
                            <Textarea
                              rows={3}
                              placeholder="Describe context for this transaction"
                              {...field}
                              value={field.value ?? ""}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 lg:col-span-2">
                    <Button
                      type="submit"
                      disabled={operationForm.formState.isSubmitting || authLoading || inventoryLoading}
                    >
                      {operationForm.formState.isSubmitting ? (
                        <>
                          <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                          Saving...
                        </>
                      ) : (
                        <>
                          <ScanLine className="mr-2 h-4 w-4" />
                          Record Operation
                        </>
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        operationForm.reset({
                          type: "check_out",
                          itemId: "",
                          quantity: 1,
                          referenceId: "",
                          notes: "",
                        })
                      }
                    >
                      Reset
                    </Button>
                  </div>
                </form>
              </Form>

              <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                {selectedOperationItem ? (
                  <>
                    <p className="font-medium text-foreground">Selected Item Snapshot</p>
                    <p className="mt-1">
                      {selectedOperationItem.sku} - {selectedOperationItem.name}
                    </p>
                    <p>
                      Current stock: {selectedOperationItem.stockLevel.current} {selectedOperationItem.stockLevel.unit}
                    </p>
                    <p>
                      Min/Max: {selectedOperationItem.stockLevel.minimum} / {selectedOperationItem.stockLevel.maximum}
                    </p>
                  </>
                ) : (
                  "Select an item to view stock context before posting transaction."
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="reports" className="space-y-4">
          <div className="grid gap-4 xl:grid-cols-7">
            <Card className="xl:col-span-4">
              <CardHeader>
                <CardTitle>Movement by Type</CardTitle>
                <CardDescription>Aggregate quantity by transaction type.</CardDescription>
              </CardHeader>
              <CardContent>
                <ChartContainer config={movementChartConfig} className="h-[250px] w-full">
                  <RechartsPrimitive.BarChart data={movementSummaryData}>
                    <RechartsPrimitive.CartesianGrid vertical={false} />
                    <RechartsPrimitive.XAxis dataKey="key" tickLine={false} axisLine={false} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <RechartsPrimitive.Bar dataKey="value" radius={[8, 8, 0, 0]}>
                      {movementSummaryData.map((entry) => (
                        <RechartsPrimitive.Cell key={entry.key} fill={entry.fill} />
                      ))}
                    </RechartsPrimitive.Bar>
                  </RechartsPrimitive.BarChart>
                </ChartContainer>
              </CardContent>
            </Card>

            <Card className="xl:col-span-3">
              <CardHeader>
                <CardTitle>Inventory Distribution</CardTitle>
                <CardDescription>SKU count per category.</CardDescription>
              </CardHeader>
              <CardContent>
                {categoryDistributionData.length > 0 ? (
                  <ChartContainer config={categoryChartConfig} className="h-[250px] w-full">
                    <RechartsPrimitive.PieChart>
                      <ChartTooltip content={<ChartTooltipContent />} />
                      <RechartsPrimitive.Pie
                        data={categoryDistributionData}
                        dataKey="value"
                        nameKey="category"
                        innerRadius={50}
                        outerRadius={82}
                      >
                        {categoryDistributionData.map((entry) => (
                          <RechartsPrimitive.Cell key={entry.category} fill={entry.fill} />
                        ))}
                      </RechartsPrimitive.Pie>
                      <ChartLegend content={<ChartLegendContent nameKey="category" />} />
                    </RechartsPrimitive.PieChart>
                  </ChartContainer>
                ) : (
                  <p className="py-10 text-center text-sm text-muted-foreground">
                    No inventory data to visualize.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Low Stock Watchlist</CardTitle>
                <CardDescription>Items at or below minimum stock level.</CardDescription>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[260px] pr-2">
                  <div className="space-y-2">
                    {lowStockItems.length > 0 ? (
                      lowStockItems.map((item) => (
                        <div key={item.id} className="rounded-lg border p-3">
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <p className="text-sm font-medium">{item.name}</p>
                              <p className="text-xs text-muted-foreground">{item.sku}</p>
                            </div>
                            <Badge variant="outline" className="text-xs">
                              {item.stockLevel.current}/{item.stockLevel.minimum}
                            </Badge>
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            Location: {item.location.aisle}-{item.location.shelf} / {item.location.bin}
                          </p>
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-muted-foreground">No low-stock items detected.</p>
                    )}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Top Consumed Items</CardTitle>
                <CardDescription>Highest check-out quantity in recent transactions.</CardDescription>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[260px] pr-2">
                  <div className="space-y-2">
                    {topConsumedItems.length > 0 ? (
                      topConsumedItems.map((item, index) => (
                        <div key={item.itemId} className="flex items-center justify-between rounded-lg border p-3">
                          <div>
                            <p className="text-sm font-medium">
                              #{index + 1} {item.itemName}
                            </p>
                            <p className="text-xs text-muted-foreground">{item.itemId}</p>
                          </div>
                          <Badge>{item.quantity.toLocaleString("id-ID")}</Badge>
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-muted-foreground">No consumption data available yet.</p>
                    )}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={itemDetailOpen} onOpenChange={setItemDetailOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Item Details</DialogTitle>
            <DialogDescription>Detailed information for selected inventory item.</DialogDescription>
          </DialogHeader>
          {selectedItem ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">SKU</p>
                <p className="font-mono text-sm">{selectedItem.sku}</p>
              </div>
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">Category</p>
                <p className="text-sm">{formatCategory(selectedItem.category)}</p>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <p className="text-xs text-muted-foreground">Name</p>
                <p className="text-sm font-medium">{selectedItem.name}</p>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <p className="text-xs text-muted-foreground">Description</p>
                <p className="text-sm">{selectedItem.description}</p>
              </div>
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">Location</p>
                <p className="text-sm">
                  {selectedItem.location.aisle}-{selectedItem.location.shelf} / {selectedItem.location.bin}
                </p>
              </div>
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">Stock</p>
                <p className="text-sm">
                  {selectedItem.stockLevel.current} {selectedItem.stockLevel.unit}
                </p>
              </div>
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">Min / Max</p>
                <p className="text-sm">
                  {selectedItem.stockLevel.minimum} / {selectedItem.stockLevel.maximum}
                </p>
              </div>
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">Criticality</p>
                <p className="text-sm capitalize">{selectedItem.criticality}</p>
              </div>
            </div>
          ) : null}
          <DialogFooter className="flex flex-wrap gap-2 sm:justify-end">
            <Button
              variant="outline"
              onClick={() => {
                if (selectedItem) {
                  handleOpenEditItem(selectedItem)
                  setItemDetailOpen(false)
                }
              }}
            >
              <Pencil className="mr-2 h-4 w-4" />
              Edit
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                if (selectedItem) {
                  handlePrintLabel(selectedItem)
                }
              }}
            >
              <Printer className="mr-2 h-4 w-4" />
              Print Label
            </Button>
            <Button
              onClick={() => {
                if (selectedItem) {
                  primeOperationForm(selectedItem, "check_out")
                  setItemDetailOpen(false)
                }
              }}
            >
              <Wrench className="mr-2 h-4 w-4" />
              Quick Check Out
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (selectedItem) {
                  handleRequestDeleteItem(selectedItem)
                  setItemDetailOpen(false)
                }
              }}
            >
              <Trash2 className="mr-2 h-4 w-4" />
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={newItemDialogOpen} onOpenChange={setNewItemDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create Inventory Item</DialogTitle>
            <DialogDescription>Add a new item into Technical Warehouse inventory.</DialogDescription>
          </DialogHeader>

          <Form {...newItemForm}>
            <form className="grid gap-4" onSubmit={newItemForm.handleSubmit(submitNewItem)}>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={newItemForm.control}
                  name="sku"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>SKU</FormLabel>
                      <FormControl>
                        <Input placeholder="BRG-6204-ZZ" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={newItemForm.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Item Name</FormLabel>
                      <FormControl>
                        <Input placeholder="Bearing 6204 ZZ" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={newItemForm.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Textarea rows={2} placeholder="Main spindle bearing for line A mixer." {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={newItemForm.control}
                  name="category"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Category</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select category" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {ITEM_CATEGORIES.map((category) => (
                            <SelectItem key={category} value={category}>
                              {formatCategory(category)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={newItemForm.control}
                  name="criticality"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Criticality</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select criticality" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {CRITICALITY_OPTIONS.map((criticality) => (
                            <SelectItem key={criticality} value={criticality}>
                              {criticality.charAt(0).toUpperCase() + criticality.slice(1)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <FormField
                  control={newItemForm.control}
                  name="aisle"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Aisle</FormLabel>
                      <FormControl>
                        <Input placeholder="A1" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={newItemForm.control}
                  name="shelf"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Shelf</FormLabel>
                      <FormControl>
                        <Input placeholder="B" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={newItemForm.control}
                  name="bin"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Bin</FormLabel>
                      <FormControl>
                        <Input placeholder="12" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-4">
                <FormField
                  control={newItemForm.control}
                  name="currentStock"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Current</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          min="0"
                          value={field.value}
                          onChange={(event) => field.onChange(Number(event.target.value))}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={newItemForm.control}
                  name="minimumStock"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Minimum</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          min="0"
                          value={field.value}
                          onChange={(event) => field.onChange(Number(event.target.value))}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={newItemForm.control}
                  name="maximumStock"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Maximum</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          min="1"
                          value={field.value}
                          onChange={(event) => field.onChange(Number(event.target.value))}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={newItemForm.control}
                  name="unit"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Unit</FormLabel>
                      <FormControl>
                        <Input placeholder="pcs" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={newItemForm.control}
                name="specificationsText"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Specifications (Optional)</FormLabel>
                    <FormControl>
                      <Textarea
                        rows={4}
                        placeholder={"brand: SKF\nsize: 6204\nmaterial: steel"}
                        {...field}
                        value={field.value ?? ""}
                      />
                    </FormControl>
                    <FormDescription>Use one key:value pair per line.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setNewItemDialogOpen(false)
                    newItemForm.reset()
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={newItemForm.formState.isSubmitting}>
                  {newItemForm.formState.isSubmitting ? (
                    <>
                      <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <PackagePlus className="mr-2 h-4 w-4" />
                      Save Item
                    </>
                  )}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={editItemDialogOpen} onOpenChange={setEditItemDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit Inventory Item</DialogTitle>
            <DialogDescription>Update item profile, location, and stock settings.</DialogDescription>
          </DialogHeader>

          <Form {...editItemForm}>
            <form className="grid gap-4" onSubmit={editItemForm.handleSubmit(submitEditItem)}>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={editItemForm.control}
                  name="sku"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>SKU</FormLabel>
                      <FormControl>
                        <Input placeholder="BRG-6204-ZZ" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={editItemForm.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Item Name</FormLabel>
                      <FormControl>
                        <Input placeholder="Bearing 6204 ZZ" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={editItemForm.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Textarea rows={2} placeholder="Main spindle bearing for line A mixer." {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  control={editItemForm.control}
                  name="category"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Category</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select category" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {ITEM_CATEGORIES.map((category) => (
                            <SelectItem key={category} value={category}>
                              {formatCategory(category)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={editItemForm.control}
                  name="criticality"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Criticality</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select criticality" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {CRITICALITY_OPTIONS.map((criticality) => (
                            <SelectItem key={criticality} value={criticality}>
                              {criticality.charAt(0).toUpperCase() + criticality.slice(1)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <FormField
                  control={editItemForm.control}
                  name="aisle"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Aisle</FormLabel>
                      <FormControl>
                        <Input placeholder="A1" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={editItemForm.control}
                  name="shelf"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Shelf</FormLabel>
                      <FormControl>
                        <Input placeholder="B" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={editItemForm.control}
                  name="bin"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Bin</FormLabel>
                      <FormControl>
                        <Input placeholder="12" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-4">
                <FormField
                  control={editItemForm.control}
                  name="currentStock"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Current</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          min="0"
                          value={field.value}
                          onChange={(event) => field.onChange(Number(event.target.value))}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={editItemForm.control}
                  name="minimumStock"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Minimum</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          min="0"
                          value={field.value}
                          onChange={(event) => field.onChange(Number(event.target.value))}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={editItemForm.control}
                  name="maximumStock"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Maximum</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          min="1"
                          value={field.value}
                          onChange={(event) => field.onChange(Number(event.target.value))}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={editItemForm.control}
                  name="unit"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Unit</FormLabel>
                      <FormControl>
                        <Input placeholder="pcs" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={editItemForm.control}
                name="specificationsText"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Specifications (Optional)</FormLabel>
                    <FormControl>
                      <Textarea
                        rows={4}
                        placeholder={"brand: SKF\nsize: 6204\nmaterial: steel"}
                        {...field}
                        value={field.value ?? ""}
                      />
                    </FormControl>
                    <FormDescription>Use one key:value pair per line.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <DialogFooter className="gap-2">
                <Button type="button" variant="outline" onClick={() => setEditItemDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={editItemForm.formState.isSubmitting}>
                  {editItemForm.formState.isSubmitting ? (
                    <>
                      <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                      Updating...
                    </>
                  ) : (
                    <>
                      <Pencil className="mr-2 h-4 w-4" />
                      Update Item
                    </>
                  )}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteItemDialogOpen} onOpenChange={setDeleteItemDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Inventory Item?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. The item
              {itemPendingDelete ? ` "${itemPendingDelete.name}"` : ""} will be permanently removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                setDeleteItemDialogOpen(false)
                setItemPendingDelete(null)
              }}
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(event) => {
                event.preventDefault()
                void confirmDeleteItem()
              }}
            >
              Delete Item
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
