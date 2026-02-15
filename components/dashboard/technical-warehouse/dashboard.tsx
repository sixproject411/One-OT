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
import { useForm, useWatch } from "react-hook-form"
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
import { getAccentClasses, type AccentColor } from "@/lib/constants/project-config"
import { ProjectDashboardHeader } from "@/components/dashboard/shared/project-dashboard-header"
import { getIconComponent } from "@/lib/utils/icon-mapper"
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
  check_out: "Barang Keluar",
  check_in: "Barang Masuk",
  restock: "Restok",
  adjustment: "Penyesuaian Stok",
}

interface TechnicalWarehouseDashboardProps {
  projectName: string
  projectDescription: string
  iconName: string
  accentColor: AccentColor
}

const operationFormSchema = z.object({
  type: z.enum(STOCK_TRANSACTION_TYPES),
  itemId: z.string().min(1, "Pilih barang"),
  quantity: z.number().min(0, "Jumlah tidak boleh negatif"),
  referenceId: z.string().max(60, "ID referensi maksimal 60 karakter").optional(),
  notes: z.string().max(250, "Catatan maksimal 250 karakter").optional(),
})

const itemFormSchema = z
  .object({
    sku: z.string().min(2, "SKU wajib diisi"),
    name: z.string().min(2, "Nama barang wajib diisi"),
    description: z.string().min(5, "Deskripsi wajib diisi"),
    category: z.enum(ITEM_CATEGORIES),
    criticality: z.enum(CRITICALITY_OPTIONS),
    aisle: z.string().min(1, "Lorong wajib diisi"),
    shelf: z.string().min(1, "Rak wajib diisi"),
    bin: z.string().min(1, "Bin wajib diisi"),
    currentStock: z.number().min(0, "Stok saat ini tidak boleh negatif"),
    minimumStock: z.number().min(0, "Stok minimum tidak boleh negatif"),
    maximumStock: z.number().min(1, "Stok maksimum minimal 1"),
    unit: z.string().min(1, "Satuan wajib diisi"),
    specificationsText: z.string().optional(),
  })
  .refine((value) => value.maximumStock >= value.minimumStock, {
    message: "Stok maksimum harus lebih besar atau sama dengan stok minimum",
    path: ["maximumStock"],
  })
  .refine((value) => value.currentStock <= value.maximumStock, {
    message: "Stok saat ini tidak boleh melebihi stok maksimum",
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
  if (category === "spare_part") {
    return "Suku Cadang"
  }

  if (category === "tool") {
    return "Alat"
  }

  if (category === "consumable") {
    return "Konsumabel"
  }

  return "Perlengkapan Keselamatan"
}

function formatCriticality(criticality: WarehouseItem["criticality"]): string {
  if (criticality === "vital") {
    return "Vital"
  }

  if (criticality === "essential") {
    return "Esensial"
  }

  return "Konsumabel"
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
  checkOut: { label: "Barang Keluar", color: "hsl(var(--chart-1))" },
  checkIn: { label: "Barang Masuk", color: "hsl(var(--chart-2))" },
  restock: { label: "Restok", color: "hsl(var(--chart-3))" },
  adjustment: { label: "Penyesuaian", color: "hsl(var(--chart-4))" },
} satisfies ChartConfig

const categoryChartConfig = {
  spare_part: { label: "Suku Cadang", color: "hsl(var(--chart-1))" },
  tool: { label: "Alat", color: "hsl(var(--chart-2))" },
  consumable: { label: "Konsumabel", color: "hsl(var(--chart-3))" },
  safety_gear: { label: "Perlengkapan Keselamatan", color: "hsl(var(--chart-4))" },
} satisfies ChartConfig

export function TechnicalWarehouseDashboard({
  projectName,
  projectDescription,
  iconName,
  accentColor,
}: TechnicalWarehouseDashboardProps) {
  const { user, userProfile, loading: authLoading } = useAuth()
  const accent = getAccentClasses(accentColor)
  const iconElement = React.useMemo(
    () => React.createElement(getIconComponent(iconName), { className: `h-6 w-6 ${accent.text}` }),
    [accent.text, iconName]
  )

  const [activeTab, setActiveTab] = React.useState("inventory")
  const [inventory, setInventory] = React.useState<WarehouseItem[]>([])
  const [transactions, setTransactions] = React.useState<Transaction[]>([])
  const [inventoryLoading, setInventoryLoading] = React.useState(true)
  const [transactionsLoading, setTransactionsLoading] = React.useState(true)
  const [inventoryError, setInventoryError] = React.useState<string | null>(null)
  const [transactionsError, setTransactionsError] = React.useState<string | null>(null)
  const [selectedItem, setSelectedItem] = React.useState<WarehouseItem | null>(null)
  const [compactInventoryItemId, setCompactInventoryItemId] = React.useState<string | null>(null)
  const [isCompactViewport, setIsCompactViewport] = React.useState(false)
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
    const syncViewport = () => {
      setIsCompactViewport(window.innerWidth < 1024)
    }

    syncViewport()
    window.addEventListener("resize", syncViewport)

    return () => {
      window.removeEventListener("resize", syncViewport)
    }
  }, [])

  React.useEffect(() => {
    const unsubscribe = subscribeToInventory(
      (items) => {
        setInventory(items)
        setInventoryError(null)
        setInventoryLoading(false)
      },
      () => {
        setInventoryLoading(false)
        setInventoryError("Gagal memuat data inventaris. Silakan coba lagi.")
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
          setTransactionsError("Gagal memuat riwayat transaksi.")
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

  const operationType = useWatch({ control: operationForm.control, name: "type" })
  const operationItemId = useWatch({ control: operationForm.control, name: "itemId" })
  const selectedOperationItem = React.useMemo(
    () => inventory.find((item) => item.id === operationItemId) ?? null,
    [inventory, operationItemId]
  )
  const selectedCompactInventoryItem = React.useMemo(
    () => inventory.find((item) => item.id === compactInventoryItemId) ?? null,
    [compactInventoryItemId, inventory]
  )
  const compactInventoryStatus = React.useMemo(() => {
    if (!selectedCompactInventoryItem) {
      return null
    }

    const { current, minimum } = selectedCompactInventoryItem.stockLevel

    if (current === 0) {
      return { label: "Kosong", className: "border-red-200 bg-red-500/10 text-red-700" }
    }

    if (current <= minimum) {
      return { label: "Kritis", className: "border-orange-200 bg-orange-500/10 text-orange-700" }
    }

    if (current <= minimum * 1.5) {
      return { label: "Stok Rendah", className: "border-yellow-200 bg-yellow-500/10 text-yellow-700" }
    }

    return { label: "Tersedia", className: "border-emerald-200 bg-emerald-500/10 text-emerald-700" }
  }, [selectedCompactInventoryItem])

  React.useEffect(() => {
    if (compactInventoryItemId && !selectedCompactInventoryItem) {
      setCompactInventoryItemId(null)
    }
  }, [compactInventoryItemId, selectedCompactInventoryItem])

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
      { key: "Barang Keluar", value: totals.checkOut, fill: "var(--color-checkOut)" },
      { key: "Barang Masuk", value: totals.checkIn, fill: "var(--color-checkIn)" },
      { key: "Restok", value: totals.restock, fill: "var(--color-restock)" },
      { key: "Penyesuaian", value: totals.adjustment, fill: "var(--color-adjustment)" },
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
        itemName: inventoryMap[itemId]?.name ?? "Barang Tidak Dikenal",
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
      setCompactInventoryItemId(null)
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
      toast.error("Popup diblokir. Izinkan popup untuk mencetak label.")
      return
    }

    const html = `<!doctype html>
<html>
  <head>
    <title>Label Bin - ${safeHtml(item.sku)}</title>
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
      <div class="meta">Lokasi: ${safeHtml(item.location.aisle)}-${safeHtml(item.location.shelf)} / ${safeHtml(item.location.bin)}</div>
      <div class="meta">Kategori: ${safeHtml(formatCategory(item.category))}</div>
      <div class="stock">Stok: ${item.stockLevel.current} ${safeHtml(item.stockLevel.unit)}</div>
      <div class="footer">Dibuat dari UPA Gudang Teknik</div>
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
      toast.warning("Tidak ada data inventaris untuk diekspor.")
      setActiveTab("reports")
      return
    }

    const header = [
      "SKU",
      "Nama Barang",
      "Kategori",
      "Kritikalitas",
      "Lorong",
      "Rak",
      "Bin",
      "Stok Saat Ini",
      "Stok Minimum",
      "Stok Maksimum",
      "Satuan",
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
    anchor.download = `laporan-gudang-teknik-${timestamp}.csv`
    document.body.appendChild(anchor)
    anchor.click()
    document.body.removeChild(anchor)
    URL.revokeObjectURL(url)

    toast.success("Laporan inventaris berhasil diekspor")
    setActiveTab("reports")
  }, [inventory])

  const submitStockOperation = React.useCallback(
    async (values: OperationFormValues) => {
      const actorId = userProfile?.uid ?? user?.uid
      const actorName = userProfile?.fullName ?? user?.displayName ?? user?.email

      if (!actorId || !actorName) {
        toast.error("Sesi Anda belum siap. Silakan muat ulang lalu coba lagi.")
        return
      }

      if (values.type !== "adjustment" && values.quantity <= 0) {
        operationForm.setError("quantity", {
          type: "manual",
          message: "Jumlah harus lebih dari nol",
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

      const itemName = inventoryMap[values.itemId]?.name ?? "Barang"
      toast.success(`${formatTransactionType(values.type)} berhasil dicatat untuk ${itemName}`)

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

      toast.success("Barang inventaris berhasil ditambahkan")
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
        toast.error("Tidak ada barang yang dipilih untuk diperbarui.")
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

      toast.success("Barang inventaris berhasil diperbarui")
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

    toast.success(`${itemPendingDelete.name} berhasil dihapus`)
    setDeleteItemDialogOpen(false)
    setItemPendingDelete(null)

    if (selectedItem?.id === itemPendingDelete.id) {
      setItemDetailOpen(false)
      setSelectedItem(null)
    }

    if (compactInventoryItemId === itemPendingDelete.id) {
      setCompactInventoryItemId(null)
    }
  }, [compactInventoryItemId, itemPendingDelete, selectedItem])

  const isOverviewLoading = inventoryLoading || transactionsLoading

  return (
    <div className="px-4 pb-10 pt-6 sm:px-6 lg:px-10">
      <div className="flex flex-col gap-6">
        <ProjectDashboardHeader
          projectName={projectName}
          projectDescription={projectDescription}
          iconElement={iconElement}
          iconContainerClassName={accent.bg}
          eyebrow="Technical Warehouse Control"
          rightContent={
            <div className="flex w-full flex-col gap-3 md:w-auto md:items-end">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="h-7">
                  Items: {inventory.length}
                </Badge>
                <Badge variant="outline" className="h-7 gap-1">
                  <ScanLine className="h-3 w-3 text-emerald-500" /> Realtime
                </Badge>
              </div>
              <div className="flex flex-wrap gap-2 md:w-auto md:items-end">
                <Button variant="outline" size="sm" className="h-9 break-words min-w-[140px] md:min-w-[150px]" onClick={handleDownloadReport}>
                  <Download className="mr-2 h-4 w-4 shrink-0" />
                  Unduh Laporan
                </Button>
                <Button size="sm" className="h-9 break-words min-w-[140px] md:min-w-[150px]" onClick={() => setNewItemDialogOpen(true)}>
                  <Plus className="mr-2 h-4 w-4 shrink-0" />
                  Tambah Barang
                </Button>
              </div>
            </div>
          }
        />

        <Separator />

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <ScrollArea className="w-full whitespace-nowrap pb-2">
            <TabsList className="inline-flex w-max min-w-full justify-start sm:min-w-0">
              <TabsTrigger value="overview">Ringkasan</TabsTrigger>
              <TabsTrigger value="inventory">Inventaris</TabsTrigger>
              <TabsTrigger value="operations">Operasional</TabsTrigger>
              <TabsTrigger value="reports">Laporan</TabsTrigger>
            </TabsList>
          </ScrollArea>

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
                <CardTitle className="text-base">Tren Pergerakan (14 Hari Terakhir)</CardTitle>
                <CardDescription>Volume realtime barang keluar, barang masuk, restok, dan penyesuaian.</CardDescription>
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
                <CardTitle className="text-base">Transaksi Terbaru</CardTitle>
                <CardDescription>Aktivitas stok terbaru secara realtime.</CardDescription>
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
                            Jumlah: {tx.quantity.toLocaleString("id-ID")} | Oleh: {tx.userName}
                            {tx.referenceId ? ` | Referensi: ${tx.referenceId}` : ""}
                          </p>
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        {transactionsLoading ? "Memuat transaksi..." : "Belum ada transaksi tercatat."}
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
          {isCompactViewport && selectedCompactInventoryItem ? (
            <Card>
              <CardHeader className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setCompactInventoryItemId(null)}>
                    Kembali ke daftar
                  </Button>
                  {compactInventoryStatus ? (
                    <Badge variant="outline" className={compactInventoryStatus.className}>
                      {compactInventoryStatus.label}
                    </Badge>
                  ) : null}
                </div>
                <div>
                  <CardTitle className="text-lg">{selectedCompactInventoryItem.name}</CardTitle>
                  <CardDescription>
                    {selectedCompactInventoryItem.sku} - {formatCategory(selectedCompactInventoryItem.category)}
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-md border p-3">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">Stok Saat Ini</p>
                    <p className="mt-1 text-sm font-medium">
                      {selectedCompactInventoryItem.stockLevel.current} {selectedCompactInventoryItem.stockLevel.unit}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Min/Maks: {selectedCompactInventoryItem.stockLevel.minimum} / {selectedCompactInventoryItem.stockLevel.maximum}
                    </p>
                  </div>
                  <div className="rounded-md border p-3">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">Lokasi Bin</p>
                    <p className="mt-1 text-sm font-medium">
                      {selectedCompactInventoryItem.location.aisle}-{selectedCompactInventoryItem.location.shelf} / {selectedCompactInventoryItem.location.bin}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Kritikalitas: {formatCriticality(selectedCompactInventoryItem.criticality)}
                    </p>
                  </div>
                </div>

                <p className="text-sm text-muted-foreground">{selectedCompactInventoryItem.description}</p>

                <div className="grid grid-cols-2 gap-2">
                  <Button onClick={() => primeOperationForm(selectedCompactInventoryItem, "check_out")}>Keluar</Button>
                  <Button variant="outline" onClick={() => primeOperationForm(selectedCompactInventoryItem, "check_in")}>
                    Masuk
                  </Button>
                  <Button variant="outline" onClick={() => primeOperationForm(selectedCompactInventoryItem, "restock")}>
                    Restok
                  </Button>
                  <Button variant="outline" onClick={() => primeOperationForm(selectedCompactInventoryItem, "adjustment")}>
                    Sesuaikan
                  </Button>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => handleOpenEditItem(selectedCompactInventoryItem)}>
                    <Pencil className="mr-2 h-4 w-4" />
                    Ubah
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => handlePrintLabel(selectedCompactInventoryItem)}>
                    <Printer className="mr-2 h-4 w-4" />
                    Cetak Label
                  </Button>
                  <Button variant="destructive" size="sm" onClick={() => handleRequestDeleteItem(selectedCompactInventoryItem)}>
                    <Trash2 className="mr-2 h-4 w-4" />
                    Hapus
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : null}

          <div className={isCompactViewport && selectedCompactInventoryItem ? "hidden" : "block"}>
          <InventoryTable
            data={inventory}
            isLoading={inventoryLoading}
            errorMessage={inventoryError}
            onViewDetails={(item) => {
              if (isCompactViewport) {
                setCompactInventoryItemId(item.id)
                return
              }

              handleOpenDetails(item)
            }}
            onCheckOut={(item) => primeOperationForm(item, "check_out")}
            onCheckIn={(item) => primeOperationForm(item, "check_in")}
            onRestock={(item) => primeOperationForm(item, "restock")}
            onAdjustStock={(item) => primeOperationForm(item, "adjustment")}
            onEditItem={handleOpenEditItem}
            onDeleteItem={handleRequestDeleteItem}
            onPrintLabel={handlePrintLabel}
          />
          </div>
        </TabsContent>

        <TabsContent value="operations" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Operasional Stok</CardTitle>
              <CardDescription>
                Catat barang keluar, barang masuk, restok, dan penyesuaian stok dengan sinkronisasi realtime.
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
                        <FormLabel>Jenis Operasi</FormLabel>
                        <Select value={field.value} onValueChange={field.onChange}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Pilih operasi" />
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
                        <FormLabel>Barang Inventaris</FormLabel>
                        <Select value={field.value} onValueChange={field.onChange}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Pilih barang" />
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
                          {operationType === "adjustment" ? "Nilai Akhir Stok" : "Jumlah"}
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
                            ? "Setel stok ke nilai akhir yang tepat (stok opname)."
                            : "Masukkan jumlah pergerakan."}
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
                        <FormLabel>ID Referensi (Opsional)</FormLabel>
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
                          <FormLabel>Catatan (Opsional)</FormLabel>
                          <FormControl>
                            <Textarea
                              rows={3}
                              placeholder="Jelaskan konteks transaksi ini"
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
                          Menyimpan...
                        </>
                      ) : (
                        <>
                          <ScanLine className="mr-2 h-4 w-4" />
                          Catat Operasi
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
                      Atur Ulang
                    </Button>
                  </div>
                </form>
              </Form>

              <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                {selectedOperationItem ? (
                  <>
                    <p className="font-medium text-foreground">Ringkasan Barang Terpilih</p>
                    <p className="mt-1">
                      {selectedOperationItem.sku} - {selectedOperationItem.name}
                    </p>
                    <p>
                      Stok saat ini: {selectedOperationItem.stockLevel.current} {selectedOperationItem.stockLevel.unit}
                    </p>
                    <p>
                      Min/Maks: {selectedOperationItem.stockLevel.minimum} / {selectedOperationItem.stockLevel.maximum}
                    </p>
                  </>
                ) : (
                  "Pilih barang untuk melihat konteks stok sebelum mencatat transaksi."
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="reports" className="space-y-4">
          <div className="grid gap-4 xl:grid-cols-7">
            <Card className="xl:col-span-4">
              <CardHeader>
                <CardTitle>Pergerakan per Jenis</CardTitle>
                <CardDescription>Total jumlah berdasarkan jenis transaksi.</CardDescription>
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
                <CardTitle>Distribusi Inventaris</CardTitle>
                <CardDescription>Jumlah SKU per kategori.</CardDescription>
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
                    Tidak ada data inventaris untuk divisualisasikan.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Pantauan Stok Rendah</CardTitle>
                <CardDescription>Barang dengan stok sama atau di bawah batas minimum.</CardDescription>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[260px] pr-2">
                  <div className="space-y-2">
                    {lowStockItems.length > 0 ? (
                      lowStockItems.map((item) => (
                          <div key={item.id} className="rounded-lg border p-3">
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                              <div>
                                <p className="text-sm font-medium">{item.name}</p>
                                <p className="text-xs text-muted-foreground">{item.sku}</p>
                              </div>
                            <Badge variant="outline" className="text-xs">
                              {item.stockLevel.current}/{item.stockLevel.minimum}
                            </Badge>
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            Lokasi: {item.location.aisle}-{item.location.shelf} / {item.location.bin}
                          </p>
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-muted-foreground">Tidak ada barang dengan stok rendah.</p>
                    )}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Barang Paling Banyak Digunakan</CardTitle>
                <CardDescription>Jumlah barang keluar tertinggi pada transaksi terbaru.</CardDescription>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[260px] pr-2">
                  <div className="space-y-2">
                    {topConsumedItems.length > 0 ? (
                      topConsumedItems.map((item, index) => (
                        <div
                          key={item.itemId}
                          className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
                        >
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
                      <p className="text-sm text-muted-foreground">Belum ada data pemakaian.</p>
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
            <DialogTitle>Detail Barang</DialogTitle>
            <DialogDescription>Informasi lengkap untuk barang inventaris terpilih.</DialogDescription>
          </DialogHeader>
          {selectedItem ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">SKU</p>
                <p className="font-mono text-sm">{selectedItem.sku}</p>
              </div>
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">Kategori</p>
                <p className="text-sm">{formatCategory(selectedItem.category)}</p>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <p className="text-xs text-muted-foreground">Nama</p>
                <p className="text-sm font-medium">{selectedItem.name}</p>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <p className="text-xs text-muted-foreground">Deskripsi</p>
                <p className="text-sm">{selectedItem.description}</p>
              </div>
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">Lokasi</p>
                <p className="text-sm">
                  {selectedItem.location.aisle}-{selectedItem.location.shelf} / {selectedItem.location.bin}
                </p>
              </div>
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">Stok</p>
                <p className="text-sm">
                  {selectedItem.stockLevel.current} {selectedItem.stockLevel.unit}
                </p>
              </div>
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">Min / Maks</p>
                <p className="text-sm">
                  {selectedItem.stockLevel.minimum} / {selectedItem.stockLevel.maximum}
                </p>
              </div>
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">Kritikalitas</p>
                <p className="text-sm">{formatCriticality(selectedItem.criticality)}</p>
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
              Ubah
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
              Cetak Label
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
              Keluar Cepat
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
              Hapus
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={newItemDialogOpen} onOpenChange={setNewItemDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Tambah Barang Inventaris</DialogTitle>
            <DialogDescription>Tambahkan barang baru ke inventaris Gudang Teknik.</DialogDescription>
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
                      <FormLabel>Nama Barang</FormLabel>
                      <FormControl>
                        <Input placeholder="Bantalan 6204 ZZ" {...field} />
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
                    <FormLabel>Deskripsi</FormLabel>
                    <FormControl>
                      <Textarea rows={2} placeholder="Bearing utama untuk mesin mixer lini A." {...field} />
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
                      <FormLabel>Kategori</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Pilih kategori" />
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
                      <FormLabel>Kritikalitas</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Pilih kritikalitas" />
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
                      <FormLabel>Lorong</FormLabel>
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
                      <FormLabel>Rak</FormLabel>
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
                      <FormLabel>Stok Saat Ini</FormLabel>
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
                      <FormLabel>Stok Minimum</FormLabel>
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
                      <FormLabel>Stok Maksimum</FormLabel>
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
                      <FormLabel>Satuan</FormLabel>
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
                    <FormLabel>Spesifikasi (Opsional)</FormLabel>
                    <FormControl>
                      <Textarea
                        rows={4}
                        placeholder={"merek: SKF\nukuran: 6204\nbahan: baja"}
                        {...field}
                        value={field.value ?? ""}
                      />
                    </FormControl>
                    <FormDescription>Gunakan satu pasangan kunci:nilai per baris.</FormDescription>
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
                  Batal
                </Button>
                <Button type="submit" disabled={newItemForm.formState.isSubmitting}>
                  {newItemForm.formState.isSubmitting ? (
                    <>
                      <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                      Menyimpan...
                    </>
                  ) : (
                    <>
                      <PackagePlus className="mr-2 h-4 w-4" />
                      Simpan Barang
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
            <DialogTitle>Ubah Barang Inventaris</DialogTitle>
            <DialogDescription>Perbarui profil barang, lokasi, dan pengaturan stok.</DialogDescription>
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
                      <FormLabel>Nama Barang</FormLabel>
                      <FormControl>
                        <Input placeholder="Bantalan 6204 ZZ" {...field} />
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
                    <FormLabel>Deskripsi</FormLabel>
                    <FormControl>
                      <Textarea rows={2} placeholder="Bearing utama untuk mesin mixer lini A." {...field} />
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
                      <FormLabel>Kategori</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Pilih kategori" />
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
                      <FormLabel>Kritikalitas</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Pilih kritikalitas" />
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
                      <FormLabel>Lorong</FormLabel>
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
                      <FormLabel>Rak</FormLabel>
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
                      <FormLabel>Stok Saat Ini</FormLabel>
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
                      <FormLabel>Stok Minimum</FormLabel>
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
                      <FormLabel>Stok Maksimum</FormLabel>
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
                      <FormLabel>Satuan</FormLabel>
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
                    <FormLabel>Spesifikasi (Opsional)</FormLabel>
                    <FormControl>
                      <Textarea
                        rows={4}
                        placeholder={"merek: SKF\nukuran: 6204\nbahan: baja"}
                        {...field}
                        value={field.value ?? ""}
                      />
                    </FormControl>
                    <FormDescription>Gunakan satu pasangan kunci:nilai per baris.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <DialogFooter className="gap-2">
                <Button type="button" variant="outline" onClick={() => setEditItemDialogOpen(false)}>
                  Batal
                </Button>
                <Button type="submit" disabled={editItemForm.formState.isSubmitting}>
                  {editItemForm.formState.isSubmitting ? (
                    <>
                      <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                      Memperbarui...
                    </>
                  ) : (
                    <>
                      <Pencil className="mr-2 h-4 w-4" />
                      Perbarui Barang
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
            <AlertDialogTitle>Hapus Barang Inventaris?</AlertDialogTitle>
            <AlertDialogDescription>
              Tindakan ini tidak dapat dibatalkan. Barang
              {itemPendingDelete ? ` "${itemPendingDelete.name}"` : ""} akan dihapus permanen.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                setDeleteItemDialogOpen(false)
                setItemPendingDelete(null)
              }}
            >
              Batal
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(event) => {
                event.preventDefault()
                void confirmDeleteItem()
              }}
            >
              Hapus Barang
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
    </div>
  )
}
