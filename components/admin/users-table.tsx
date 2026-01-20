"use client"

import { useEffect, useState, useMemo } from "react"
import { toast } from "sonner"
import { Edit, Trash2, Search, Filter } from "lucide-react"

import { Button } from "@/components/ui/button"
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
import { Card, CardContent } from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { UserEditDialog } from "@/components/admin/user-edit-dialog"
import { DeleteConfirmDialog } from "@/components/admin/delete-confirm-dialog"
import { subscribeToUsers, deleteUser } from "@/lib/firebase/users"
import { getActivePositions } from "@/lib/firebase/positions"
import type { UserProfile } from "@/lib/types/user"
import type { PositionFirestore } from "@/lib/types/position"

export function UsersTable() {
  const [users, setUsers] = useState<UserProfile[]>([])
  const [positions, setPositions] = useState<PositionFirestore[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [positionFilter, setPositionFilter] = useState<string>("all")
  const [roleFilter, setRoleFilter] = useState<string>("all")
  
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

  const stats = useMemo(() => ({
    total: users.length,
    admins: users.filter((u) => u.role === "admin").length,
    filtered: filteredUsers.length,
  }), [users, filteredUsers])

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

  if (loading) {
    return <div className="p-8 text-center text-muted-foreground">Loading users...</div>
  }

  return (
    <>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold">Users</h3>
            <p className="text-sm text-muted-foreground">
              {stats.filtered} of {stats.total} users
              {stats.admins > 0 && ` • ${stats.admins} admin(s)`}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search by name, email, or ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          <Select value={positionFilter} onValueChange={setPositionFilter}>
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

          <Select value={roleFilter} onValueChange={setRoleFilter}>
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
              {searchQuery || positionFilter !== "all" || roleFilter !== "all"
                ? "No users match your filters"
                : "No users found"}
            </p>
          </div>
        )}

        {filteredUsers.length > 0 && (
          <div className="hidden rounded-lg border md:block">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>ID Number</TableHead>
                  <TableHead>Position</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredUsers.map((user) => (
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

        {filteredUsers.length > 0 && (
          <div className="grid gap-4 md:hidden">
            {filteredUsers.map((user) => (
              <Card key={user.uid}>
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="font-semibold">{user.fullName}</h4>
                      <p className="text-sm text-muted-foreground">{user.email}</p>
                    </div>
                    <Badge variant={user.role === "admin" ? "destructive" : "secondary"}>
                      {user.role}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div><span className="text-muted-foreground">ID:</span> <span className="font-mono">{user.idNumber}</span></div>
                    <div><span className="text-muted-foreground">Phone:</span> {user.phoneNumber}</div>
                  </div>
                  <Badge variant="outline">{user.position}</Badge>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => handleEdit(user)} className="flex-1">
                      <Edit className="h-4 w-4 mr-1" /> Edit
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => handleDeleteClick(user)} className="flex-1">
                      <Trash2 className="h-4 w-4 mr-1 text-destructive" /> Delete
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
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
