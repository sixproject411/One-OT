"use client"

import * as React from "react"
import {
  type ColumnDef,
  type ColumnFiltersState,
  type SortingState,
  type VisibilityState,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table"
import { ArrowUpDown, ChevronDown, MoreHorizontal } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import type { ItemStatus, WarehouseItem } from "@/features/technical-warehouse/model/types"
import { cn } from "@/lib/utils"

interface InventoryTableProps {
  data: WarehouseItem[]
  isLoading: boolean
  errorMessage: string | null
  onViewDetails: (item: WarehouseItem) => void
  onCheckOut: (item: WarehouseItem) => void
  onCheckIn: (item: WarehouseItem) => void
  onRestock: (item: WarehouseItem) => void
  onAdjustStock: (item: WarehouseItem) => void
  onEditItem: (item: WarehouseItem) => void
  onDeleteItem: (item: WarehouseItem) => void
  onPrintLabel: (item: WarehouseItem) => void
}

function resolveItemStatus(item: WarehouseItem): ItemStatus {
  const { current, minimum } = item.stockLevel

  if (current === 0) {
    return "out_of_stock"
  }

  if (current <= minimum) {
    return "critical"
  }

  if (current <= minimum * 1.5) {
    return "low"
  }

  return "good"
}

const statusStyles: Record<ItemStatus, string> = {
  good: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800",
  low: "bg-yellow-500/15 text-yellow-700 dark:text-yellow-400 border-yellow-200 dark:border-yellow-800",
  critical:
    "bg-orange-500/15 text-orange-700 dark:text-orange-400 border-orange-200 dark:border-orange-800",
  out_of_stock: "bg-red-500/15 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800",
}

const statusLabels: Record<ItemStatus, string> = {
  good: "Tersedia",
  low: "Stok Rendah",
  critical: "Kritis",
  out_of_stock: "Kosong",
}

const criticalityLabels: Record<WarehouseItem["criticality"], string> = {
  vital: "Vital",
  essential: "Esensial",
  consumable: "Konsumabel",
}

interface RowActionMenuProps {
  item: WarehouseItem
  actions: {
    onViewDetails: (item: WarehouseItem) => void
    onCheckOut: (item: WarehouseItem) => void
    onCheckIn: (item: WarehouseItem) => void
    onRestock: (item: WarehouseItem) => void
    onAdjustStock: (item: WarehouseItem) => void
    onEditItem: (item: WarehouseItem) => void
    onDeleteItem: (item: WarehouseItem) => void
    onPrintLabel: (item: WarehouseItem) => void
  }
  compact?: boolean
}

function RowActionMenu({ item, actions, compact = false }: RowActionMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {compact ? (
          <Button variant="outline" size="sm">
            Aksi <ChevronDown className="ml-1 h-4 w-4" />
          </Button>
        ) : (
          <Button variant="ghost" className="h-8 w-8 p-0">
            <span className="sr-only">Buka menu</span>
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>Aksi</DropdownMenuLabel>
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault()
            actions.onViewDetails(item)
          }}
        >
          Lihat detail
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault()
            actions.onCheckOut(item)
          }}
        >
          Barang Keluar
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault()
            actions.onCheckIn(item)
          }}
        >
          Barang Masuk
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault()
            actions.onRestock(item)
          }}
        >
          Restok Barang
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault()
            actions.onAdjustStock(item)
          }}
        >
          Sesuaikan Stok
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault()
            actions.onEditItem(item)
          }}
        >
          Ubah Barang
        </DropdownMenuItem>
        <DropdownMenuItem
          className="text-destructive"
          onSelect={(event) => {
            event.preventDefault()
            actions.onDeleteItem(item)
          }}
        >
          Hapus Barang
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault()
            actions.onPrintLabel(item)
          }}
        >
          Cetak Label Bin
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function createColumns(actions: {
  onViewDetails: (item: WarehouseItem) => void
  onCheckOut: (item: WarehouseItem) => void
  onCheckIn: (item: WarehouseItem) => void
  onRestock: (item: WarehouseItem) => void
  onAdjustStock: (item: WarehouseItem) => void
  onEditItem: (item: WarehouseItem) => void
  onDeleteItem: (item: WarehouseItem) => void
  onPrintLabel: (item: WarehouseItem) => void
}): ColumnDef<WarehouseItem>[] {
  return [
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => {
        const status = resolveItemStatus(row.original)

        return (
          <Badge variant="outline" className={cn("whitespace-nowrap", statusStyles[status])}>
            {statusLabels[status]}
          </Badge>
        )
      },
    },
    {
      accessorKey: "sku",
      header: "SKU",
      cell: ({ row }) => (
        <div className="font-mono text-xs text-muted-foreground">{row.getValue("sku")}</div>
      ),
    },
    {
      accessorKey: "name",
      header: ({ column }) => {
        return (
          <Button
            variant="ghost"
            onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
            className="-ml-4"
          >
            Nama Barang
            <ArrowUpDown className="ml-2 h-4 w-4" />
          </Button>
        )
      },
      cell: ({ row }) => (
        <div className="flex flex-col gap-0.5">
          <span className="font-medium">{row.getValue("name")}</span>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Badge variant="secondary" className="h-5 px-1.5 text-[10px] uppercase tracking-wider">
              {criticalityLabels[row.original.criticality]}
            </Badge>
            <span className="max-w-[160px] truncate sm:max-w-[210px]">{row.original.description}</span>
          </div>
          <span className="text-[11px] text-muted-foreground md:hidden">
            {row.original.location.aisle}-{row.original.location.shelf} / {row.original.location.bin}
          </span>
        </div>
      ),
    },
    {
      accessorKey: "location",
      header: "Lokasi",
      cell: ({ row }) => {
        const loc = row.original.location

        return (
          <div className="flex items-center gap-1 text-xs">
            <span className="font-medium text-foreground">
              {loc.aisle}-{loc.shelf}
            </span>
            <span className="text-muted-foreground">/ {loc.bin}</span>
          </div>
        )
      },
      enableHiding: true,
    },
    {
      id: "stock",
      accessorFn: (row) => row.stockLevel.current,
      header: "Level Stok",
      cell: ({ row }) => {
        const stock = row.original.stockLevel
        const percentage =
          stock.maximum > 0 ? Math.min((stock.current / stock.maximum) * 100, 100) : 0

        return (
          <div className="w-[120px] space-y-1 sm:w-[140px]">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">
                {stock.current} {stock.unit}
              </span>
              <span className="text-[10px] text-muted-foreground">Maks: {stock.maximum}</span>
            </div>
            <Progress value={percentage} className="h-1.5" />
          </div>
        )
      },
      enableHiding: true,
    },
    {
      id: "actions",
      enableHiding: false,
      cell: ({ row }) => {
        const item = row.original

        return <RowActionMenu item={item} actions={actions} />
      },
    },
  ]
}

export function InventoryTable({
  data,
  isLoading,
  errorMessage,
  onViewDetails,
  onCheckOut,
  onCheckIn,
  onRestock,
  onAdjustStock,
  onEditItem,
  onDeleteItem,
  onPrintLabel,
}: InventoryTableProps) {
  const [sorting, setSorting] = React.useState<SortingState>([])
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>([])
  const [columnVisibility, setColumnVisibility] = React.useState<VisibilityState>({
    location: true,
    stock: true,
  })

  const rowActions = React.useMemo(
    () => ({
      onViewDetails,
      onCheckOut,
      onCheckIn,
      onRestock,
      onAdjustStock,
      onEditItem,
      onDeleteItem,
      onPrintLabel,
    }),
    [
      onAdjustStock,
      onCheckIn,
      onCheckOut,
      onDeleteItem,
      onEditItem,
      onPrintLabel,
      onRestock,
      onViewDetails,
    ]
  )

  const columns = React.useMemo(() => createColumns(rowActions), [rowActions])

  React.useEffect(() => {
    const syncColumnsByViewport = () => {
      const viewportWidth = window.innerWidth

      setColumnVisibility((prev) => ({
        ...prev,
        location: viewportWidth >= 1280,
        stock: viewportWidth >= 1150,
      }))
    }

    syncColumnsByViewport()
    window.addEventListener("resize", syncColumnsByViewport)

    return () => {
      window.removeEventListener("resize", syncColumnsByViewport)
    }
  }, [])

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns,
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    onColumnVisibilityChange: setColumnVisibility,
    initialState: {
      pagination: {
        pageSize: 10,
      },
    },
    state: {
      sorting,
      columnFilters,
      columnVisibility,
    },
  })

  const totalFilteredRows = table.getFilteredRowModel().rows.length
  const pageIndex = table.getState().pagination.pageIndex
  const pageSize = table.getState().pagination.pageSize
  const pageStart = totalFilteredRows === 0 ? 0 : pageIndex * pageSize + 1
  const pageEnd = Math.min((pageIndex + 1) * pageSize, totalFilteredRows)
  const pageCount = table.getPageCount()
  const visibleColumnCount = table.getVisibleFlatColumns().length

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <Input
          placeholder="Cari barang..."
          value={(table.getColumn("name")?.getFilterValue() as string) ?? ""}
          onChange={(event) => table.getColumn("name")?.setFilterValue(event.target.value)}
          className="w-full sm:max-w-sm"
        />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className="w-full sm:ml-auto sm:w-auto">
              Kolom <ChevronDown className="ml-2 h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {table
              .getAllColumns()
              .filter((column) => column.getCanHide())
              .map((column) => {
                return (
                  <DropdownMenuCheckboxItem
                    key={column.id}
                    className="capitalize"
                    checked={column.getIsVisible()}
                    onCheckedChange={(value) => column.toggleVisibility(!!value)}
                  >
                    {column.id}
                  </DropdownMenuCheckboxItem>
                )
              })}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {errorMessage ? <p className="text-sm text-destructive">{errorMessage}</p> : null}

      <div className="space-y-3 lg:hidden">
        {isLoading ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              Memuat data inventaris...
            </CardContent>
          </Card>
        ) : table.getRowModel().rows.length ? (
          table.getRowModel().rows.map((row) => {
            const item = row.original
            const status = resolveItemStatus(item)
            const stockPercentage =
              item.stockLevel.maximum > 0
                ? Math.min((item.stockLevel.current / item.stockLevel.maximum) * 100, 100)
                : 0

            return (
              <Card key={item.id}>
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold leading-tight">{item.name}</p>
                      <p className="mt-1 font-mono text-xs text-muted-foreground">{item.sku}</p>
                    </div>
                    <Badge variant="outline" className={cn("whitespace-nowrap", statusStyles[status])}>
                      {statusLabels[status]}
                    </Badge>
                  </div>

                  <p className="line-clamp-2 text-xs text-muted-foreground">{item.description}</p>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Lokasi</p>
                      <p className="text-sm">
                        {item.location.aisle}-{item.location.shelf} / {item.location.bin}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Stok</p>
                      <p className="text-sm">
                        {item.stockLevel.current} {item.stockLevel.unit} / {item.stockLevel.maximum}
                      </p>
                      <Progress value={stockPercentage} className="mt-1.5 h-1.5" />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" size="sm" onClick={() => onViewDetails(item)}>
                      Detail
                    </Button>
                    <Button size="sm" onClick={() => onCheckOut(item)}>
                      Keluar
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => onCheckIn(item)}>
                      Masuk
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => onRestock(item)}>
                      Restok
                    </Button>
                    <RowActionMenu item={item} actions={rowActions} compact />
                  </div>
                </CardContent>
              </Card>
            )
          })
        ) : (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              Tidak ada barang inventaris.
            </CardContent>
          </Card>
        )}
      </div>

      <div className="hidden rounded-md border lg:block">
        <div className="w-full overflow-x-auto">
          <Table className="min-w-[880px] xl:min-w-[980px]">
            <TableHeader>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id}>
                  {headerGroup.headers.map((header) => {
                    return (
                      <TableHead key={header.id}>
                        {header.isPlaceholder
                          ? null
                          : flexRender(header.column.columnDef.header, header.getContext())}
                      </TableHead>
                    )
                  })}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={visibleColumnCount} className="h-24 text-center">
                    Memuat data inventaris...
                  </TableCell>
                </TableRow>
              ) : table.getRowModel().rows.length ? (
                table.getRowModel().rows.map((row) => (
                  <TableRow key={row.id}>
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={visibleColumnCount} className="h-24 text-center">
                    Tidak ada barang inventaris.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <div className="flex flex-col gap-3 py-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-sm text-muted-foreground">
          Menampilkan {pageStart}-{pageEnd} dari {totalFilteredRows} barang.
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground sm:hidden">
            Halaman {Math.min(pageIndex + 1, Math.max(pageCount, 1))}/{Math.max(pageCount, 1)}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
          >
            Sebelumnya
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}
          >
            Berikutnya
          </Button>
        </div>
      </div>
    </div>
  )
}
