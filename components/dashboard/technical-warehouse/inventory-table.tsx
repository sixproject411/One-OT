"use client"

import {
  ColumnDef,
  ColumnFiltersState,
  SortingState,
  VisibilityState,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table"
import { ArrowUpDown, ChevronDown, MoreHorizontal, AlertTriangle, CheckCircle2, XCircle } from "lucide-react"
import * as React from "react"

import { Button } from "@/components/ui/button"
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { WarehouseItem, Criticality, ItemStatus } from "@/lib/types/technical-warehouse"
import { cn } from "@/lib/utils"

const data: WarehouseItem[] = [
  {
    id: "1",
    sku: "BRG-6204-ZZ",
    name: "Deep Groove Ball Bearing 6204-ZZ",
    description: "Shielded ball bearing for conveyor motors",
    category: "spare_part",
    location: { aisle: "A", shelf: "2", bin: "14" },
    stockLevel: { current: 45, minimum: 10, maximum: 100, unit: "pcs" },
    criticality: "vital",
    specifications: { ID: "20mm", OD: "47mm", Width: "14mm" },
    lastUpdated: new Date(),
  },
  {
    id: "2",
    sku: "VLV-SOL-24V",
    name: "Solenoid Valve 24V DC",
    description: "Pneumatic control valve 5/2 way",
    category: "spare_part",
    location: { aisle: "B", shelf: "1", bin: "05" },
    stockLevel: { current: 2, minimum: 5, maximum: 20, unit: "pcs" },
    criticality: "vital",
    specifications: { Voltage: "24VDC", Port: "1/4 NPT" },
    lastUpdated: new Date(),
  },
  {
    id: "3",
    sku: "GLV-NIT-L",
    name: "Nitrile Gloves (Large)",
    description: "Industrial grade disposable gloves",
    category: "consumable",
    location: { aisle: "D", shelf: "4", bin: "01" },
    stockLevel: { current: 150, minimum: 50, maximum: 500, unit: "box" },
    criticality: "consumable",
    specifications: {},
    lastUpdated: new Date(),
  },
  {
    id: "4",
    sku: "TL-FLUKE-87",
    name: "Fluke 87V Multimeter",
    description: "True-RMS Digital Multimeter",
    category: "tool",
    location: { aisle: "T", shelf: "1", bin: "Locker 3" },
    stockLevel: { current: 3, minimum: 3, maximum: 3, unit: "unit" },
    criticality: "essential",
    specifications: {},
    lastUpdated: new Date(),
  },
  {
    id: "5",
    sku: "MTR-3PH-1KW",
    name: "1kW 3-Phase Motor",
    description: "Induction motor 1400 RPM",
    category: "spare_part",
    location: { aisle: "A", shelf: "5", bin: "Pallet 2" },
    stockLevel: { current: 0, minimum: 1, maximum: 5, unit: "unit" },
    criticality: "vital",
    specifications: { Power: "1kW", Voltage: "380V" },
    lastUpdated: new Date(),
  },
]

export const columns: ColumnDef<WarehouseItem>[] = [
  {
    accessorKey: "status",
    header: "Status",
    cell: ({ row }) => {
      const stock = row.original.stockLevel
      let status: ItemStatus = "good"
      if (stock.current === 0) status = "out_of_stock"
      else if (stock.current <= stock.minimum) status = "critical"
      else if (stock.current <= stock.minimum * 1.5) status = "low"

      const colors = {
        good: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800",
        low: "bg-yellow-500/15 text-yellow-700 dark:text-yellow-400 border-yellow-200 dark:border-yellow-800",
        critical: "bg-orange-500/15 text-orange-700 dark:text-orange-400 border-orange-200 dark:border-orange-800",
        out_of_stock: "bg-red-500/15 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800",
      }

      const labels = {
        good: "In Stock",
        low: "Low Stock",
        critical: "Critical",
        out_of_stock: "Empty",
      }

      return (
        <Badge variant="outline" className={cn("whitespace-nowrap", colors[status])}>
          {labels[status]}
        </Badge>
      )
    },
  },
  {
    accessorKey: "sku",
    header: "SKU",
    cell: ({ row }) => <div className="font-mono text-xs text-muted-foreground">{row.getValue("sku")}</div>,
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
          Item Name
          <ArrowUpDown className="ml-2 h-4 w-4" />
        </Button>
      )
    },
    cell: ({ row }) => (
      <div className="flex flex-col gap-0.5">
        <span className="font-medium">{row.getValue("name")}</span>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
           <Badge variant="secondary" className="h-5 px-1.5 text-[10px] uppercase tracking-wider">
             {row.original.criticality}
           </Badge>
           <span className="truncate max-w-[150px]">{row.original.description}</span>
        </div>
      </div>
    ),
  },
  {
    accessorKey: "location",
    header: () => <div className="hidden md:block">Location</div>,
    cell: ({ row }) => {
      const loc = row.original.location
      return (
        <div className="hidden md:flex items-center gap-1 text-xs">
          <span className="font-medium text-foreground">{loc.aisle}-{loc.shelf}</span>
          <span className="text-muted-foreground">/ {loc.bin}</span>
        </div>
      )
    },
    enableHiding: true,
  },
  {
    accessorKey: "stock",
    header: () => <div className="hidden sm:block">Stock Level</div>,
    cell: ({ row }) => {
      const stock = row.original.stockLevel
      const percentage = Math.min((stock.current / stock.maximum) * 100, 100)
      
      return (
        <div className="hidden sm:block w-[120px] space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium">{stock.current} {stock.unit}</span>
            <span className="text-muted-foreground text-[10px]">Max: {stock.maximum}</span>
          </div>
          <Progress value={percentage} className="h-1.5" />
        </div>
      )
    },
  },
  {
    id: "actions",
    enableHiding: false,
    cell: ({ row }) => {
      return (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="h-8 w-8 p-0">
              <span className="sr-only">Open menu</span>
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Actions</DropdownMenuLabel>
            <DropdownMenuItem>View details</DropdownMenuItem>
            <DropdownMenuItem>Check Out Item</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem>Adjust Stock</DropdownMenuItem>
            <DropdownMenuItem>Print Bin Label</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )
    },
  },
]

export function InventoryTable() {
  const [sorting, setSorting] = React.useState<SortingState>([])
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>([])
  const [columnVisibility, setColumnVisibility] = React.useState<VisibilityState>({})
  const [rowSelection, setRowSelection] = React.useState({})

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
    onRowSelectionChange: setRowSelection,
    state: {
      sorting,
      columnFilters,
      columnVisibility,
      rowSelection,
    },
  })

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <Input
          placeholder="Filter items..."
          value={(table.getColumn("name")?.getFilterValue() as string) ?? ""}
          onChange={(event) =>
            table.getColumn("name")?.setFilterValue(event.target.value)
          }
          className="w-full sm:max-w-sm"
        />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className="w-full sm:w-auto sm:ml-auto">
              Columns <ChevronDown className="ml-2 h-4 w-4" />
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
                    onCheckedChange={(value) =>
                      column.toggleVisibility(!!value)
                    }
                  >
                    {column.id}
                  </DropdownMenuCheckboxItem>
                )
              })}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  return (
                    <TableHead key={header.id}>
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )}
                    </TableHead>
                  )
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows?.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow
                  key={row.id}
                  data-state={row.getIsSelected() && "selected"}
                >
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext()
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="h-24 text-center"
                >
                  No results.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <div className="flex items-center justify-end space-x-2 py-4">
        <div className="flex-1 text-sm text-muted-foreground">
          {table.getFilteredSelectedRowModel().rows.length} of{" "}
          {table.getFilteredRowModel().rows.length} row(s) selected.
        </div>
        <div className="space-x-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
          >
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  )
}
