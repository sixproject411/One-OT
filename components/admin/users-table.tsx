"use client"

import { useEffect, useMemo, useState } from "react"
import { formatDistanceToNow } from "date-fns"
import { toast } from "sonner"
import { Download, Edit, Filter, Search, Trash2, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { UserEditDialog } from "@/components/admin/user-edit-dialog"
import { DeleteConfirmDialog } from "@/components/admin/delete-confirm-dialog"
import { subscribeToUsers, deleteUser } from "@/lib/firebase/users"
import { getActivePositions } from "@/lib/firebase/positions"
import { generatePageNumbers } from "@/lib/hooks/use-projects-filter"
import { cn } from "@/lib/utils"
import { exportToExcel } from "@/lib/utils/excel"
import type { UserProfile } from "@/lib/types/user"
import type { PositionFirestore } from "@/lib/types/position"

const ITEMS_PER_PAGE = 8

export function UsersTable() {
  const [users, setUsers] = useState<UserProfile[]>([])
  const [positions, setPositions] = useState<PositionFirestore[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [positionFilter, setPositionFilter] = useState<string>("all")
  const [roleFilter, setRoleFilter] = useState<string>("all")
  const [currentPage, setCurrentPage] = useState(1)

  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null)

  useEffect(() => {
    let unsubscribe: (() => void) | undefined
    let isMounted = true

    async function setup() {
      const positionsData = await getActivePositions()
      if (isMounted) {
        setPositions(positionsData)
      }

      unsubscribe = subscribeToUsers((data) => {
        if (isMounted) {
          setUsers(data)
          setLoading(false)
        }
      })
    }

    setup().catch((error) => {
      console.error("Users setup error:", error)
      toast.error("Failed to load users")
      setLoading(false)
    })

    return () => {
      isMounted = false
      if (unsubscribe) unsubscribe()
    }
  }, [])

  const filteredUsers = useMemo(() => {
    return users.filter((user) => {
      const matchesSearch =
        searchQuery === "" ||
        user.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        user.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        user.idNumber.toLowerCase().includes(searchQuery.toLowerCase())

      const matchesPosition =
        positionFilter === "all" || user.position === positionFilter

      const matchesRole = roleFilter === "all" || user.role === roleFilter

      return matchesSearch && matchesPosition && matchesRole
    })
  }, [users, searchQuery, positionFilter, roleFilter])

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / ITEMS_PER_PAGE))
  const safePage = Math.min(currentPage, totalPages)

  const paginatedUsers = useMemo(() => {
    const startIndex = (safePage - 1) * ITEMS_PER_PAGE
    return filteredUsers.slice(startIndex, startIndex + ITEMS_PER_PAGE)
  }, [filteredUsers, safePage])

  const stats = useMemo(() => ({
    total: users.length,
    admins: users.filter((u) => u.role === "admin").length,
    filtered: filteredUsers.length,
  }), [users, filteredUsers])

  const hasActiveFilters =
    searchQuery.trim().length > 0 || positionFilter !== "all" || roleFilter !== "all"

  function formatLastSeen(lastSeenAt: UserProfile["lastSeenAt"]) {
    if (!lastSeenAt) return "—"

    return formatDistanceToNow(lastSeenAt.toDate(), {
      addSuffix: true,
    })
  }

  function handleEdit(user: UserProfile) {
    setSelectedUser(user)
    setEditDialogOpen(true)
  }

  function handleDeleteClick(user: UserProfile) {
    setSelectedUser(user)
    setDeleteDialogOpen(true)
  }

  async function handleDelete() {
    if (!selectedUser) return

    const { error } = await deleteUser(selectedUser.uid)

    if (error) {
      toast.error(error)
    } else {
      toast.success(`User "${selectedUser.fullName}" deleted`)
      setDeleteDialogOpen(false)
      setSelectedUser(null)
    }
  }

  function handleExport() {
    if (users.length === 0) {
      toast.error("No users to export")
      return
    }

    try {
      const rows = users.map((user) => ({
        Name: user.fullName ?? "",
        Email: user.email ?? "",
        "ID Number": user.idNumber ?? "",
        Position: user.position ?? "",
        Role: user.role ?? "",
        Phone: user.phoneNumber ?? "",
        Joined: user.createdAt?.toDate().toLocaleDateString() ?? "",
      }))

      const fileDate = new Date().toISOString().slice(0, 10)
      exportToExcel(rows, `users-${fileDate}`, "Users")
      toast.success("Users exported")
    } catch (error) {
      console.error("Failed to export users:", error)
      toast.error("Failed to export users")
    }
  }

  if (loading) {
    return <div className="p-8 text-center text-muted-foreground">Loading users...</div>
  }

  return (
    <>
      <div className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-lg font-semibold">Users</h3>
            <p className="text-sm text-muted-foreground">
              {hasActiveFilters
                ? `Showing ${stats.filtered} of ${stats.total} users`
                : `${stats.total} users`}
              {stats.admins > 0 && ` • ${stats.admins} admin(s)`}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExport}
            disabled={users.length === 0}
            className="w-full sm:w-auto"
          >
            <Download className="mr-2 h-4 w-4" />
            Export Excel
          </Button>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search by name, email, or ID..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setCurrentPage(1)
              }}
              className="pl-9 pr-9"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("")
                  setCurrentPage(1)
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-sm text-muted-foreground transition-colors hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
              >
                <X className="h-4 w-4" />
                <span className="sr-only">Clear search</span>
              </button>
            )}
          </div>

          <Select
            value={positionFilter}
            onValueChange={(value) => {
              setPositionFilter(value)
              setCurrentPage(1)
            }}
          >
            <SelectTrigger className="w-full sm:w-[200px]">
              <Filter className="mr-2 h-4 w-4" />
              <SelectValue placeholder="All Positions" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Positions</SelectItem>
              {positions.map((pos) => (
                <SelectItem key={pos.id} value={pos.name}>
                  {pos.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={roleFilter}
            onValueChange={(value) => {
              setRoleFilter(value)
              setCurrentPage(1)
            }}
          >
            <SelectTrigger className="w-full sm:w-[150px]">
              <SelectValue placeholder="All Roles" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Roles</SelectItem>
              <SelectItem value="user">User</SelectItem>
              <SelectItem value="admin">Admin</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {filteredUsers.length === 0 && (
          <div className="rounded-lg border border-dashed p-8 text-center">
            <p className="text-sm text-muted-foreground">
              {hasActiveFilters ? "No users match your filters" : "No users found"}
            </p>
            {hasActiveFilters && (
              <Button
                variant="outline"
                onClick={() => {
                  setSearchQuery("")
                  setPositionFilter("all")
                  setRoleFilter("all")
                  setCurrentPage(1)
                }}
                className="mt-4"
              >
                Clear filters
              </Button>
            )}
          </div>
        )}

        {filteredUsers.length > 0 && (
          <div className="w-full max-w-full overflow-x-auto rounded-lg border">
            <Table className="min-w-max">
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>ID Number</TableHead>
                  <TableHead>Position</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead className="hidden md:table-cell">Last Seen</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedUsers.map((user) => (
                  <TableRow key={user.uid}>
                    <TableCell className="font-medium">{user.fullName}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{user.email}</TableCell>
                    <TableCell className="font-mono text-xs">{user.idNumber}</TableCell>
                    <TableCell><Badge variant="outline">{user.position}</Badge></TableCell>
                    <TableCell>
                      <Badge variant={user.role === "admin" ? "destructive" : "secondary"}>
                        {user.role}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{user.phoneNumber}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {user.createdAt?.toDate().toLocaleDateString()}
                    </TableCell>
                    <TableCell className="hidden md:table-cell text-xs text-muted-foreground">
                      {user.lastSeenAt ? (
                        <TooltipProvider>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className="cursor-help text-muted-foreground">
                                {formatLastSeen(user.lastSeenAt)}
                              </span>
                            </TooltipTrigger>
                            <TooltipContent side="top" className="text-xs">
                              {user.lastSeenAt.toDate().toLocaleString("en-US")}
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="ghost" onClick={() => handleEdit(user)}>
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => handleDeleteClick(user)}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {filteredUsers.length > 0 && totalPages > 1 && (
          <div className="flex justify-center">
            <Pagination>
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious
                    href="#"
                    onClick={(event) => {
                      event.preventDefault()
                      if (safePage > 1) setCurrentPage(safePage - 1)
                    }}
                    className={cn(safePage <= 1 && "pointer-events-none opacity-50")}
                    aria-disabled={safePage <= 1}
                  />
                </PaginationItem>

                <div className="hidden sm:contents">
                  {generatePageNumbers(safePage, totalPages).map((pageNum, idx) =>
                    pageNum === "..." ? (
                      <PaginationItem key={`ellipsis-${idx}`}>
                        <PaginationEllipsis />
                      </PaginationItem>
                    ) : (
                      <PaginationItem key={pageNum}>
                        <PaginationLink
                          href="#"
                          onClick={(event) => {
                            event.preventDefault()
                            setCurrentPage(pageNum as number)
                          }}
                          isActive={safePage === pageNum}
                        >
                          {pageNum}
                        </PaginationLink>
                      </PaginationItem>
                    )
                  )}
                </div>

                <div className="flex items-center px-2 text-sm text-muted-foreground sm:hidden">
                  Page {safePage} of {totalPages}
                </div>

                <PaginationItem>
                  <PaginationNext
                    href="#"
                    onClick={(event) => {
                      event.preventDefault()
                      if (safePage < totalPages) setCurrentPage(safePage + 1)
                    }}
                    className={cn(safePage >= totalPages && "pointer-events-none opacity-50")}
                    aria-disabled={safePage >= totalPages}
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          </div>
        )}
      </div>

      <UserEditDialog
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
        user={selectedUser}
        positions={positions}
      />

      <DeleteConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title="Delete User"
        description={`Are you sure you want to delete "${selectedUser?.fullName}"? This will remove their Firestore profile but NOT their Firebase Auth account.`}
        onConfirm={handleDelete}
      />
    </>
  )
}
