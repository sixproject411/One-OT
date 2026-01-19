"use client"

import { useAuth } from "@/lib/firebase/auth-context"
import { useRole } from "@/lib/hooks/use-role"
import { logout } from "@/lib/firebase/auth"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { useState } from "react"
import { ModeToggle } from "@/components/mode-toggle"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { LogOut, Shield, User } from "lucide-react"

export function DashboardHeader() {
  const { user, userProfile } = useAuth()
  const { isAdmin } = useRole()
  const router = useRouter()
  const [loggingOut, setLoggingOut] = useState(false)

  async function handleLogout() {
    setLoggingOut(true)
    const { error } = await logout()

    if (error) {
      toast.error(error)
      setLoggingOut(false)
      return
    }

    toast.success("Logged out successfully")
    router.push("/auth/login")
  }

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-14 items-center justify-between px-4 sm:px-6 md:px-8">
        <div className="flex items-center gap-2">
          <h1 className="text-lg font-bold sm:text-xl">OT-UPA Insight</h1>
        </div>

        <div className="flex items-center gap-2">
          {userProfile && (
            <Badge
              variant={isAdmin ? "destructive" : "default"}
              className="hidden sm:flex"
            >
              {isAdmin ? "Admin" : "User"}
            </Badge>
          )}

          <ModeToggle />

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                className="flex items-center gap-2"
                disabled={loggingOut}
              >
                <User className="h-4 w-4" />
                <span className="hidden sm:inline">
                  {userProfile?.fullName || user?.email || "User"}
                </span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>My Account</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <div className="px-2 py-1.5 text-sm">
                <div className="flex items-center justify-between">
                  <p className="font-medium">{userProfile?.fullName || "User"}</p>
                  <Badge variant={isAdmin ? "destructive" : "default"} className="ml-2">
                    {isAdmin ? "Admin" : "User"}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">{user?.email}</p>
                {userProfile?.position && (
                  <p className="mt-1 text-xs font-medium text-primary">
                    {userProfile.position}
                  </p>
                )}
              </div>
              <DropdownMenuSeparator />
              {isAdmin && (
                <>
                  <DropdownMenuItem disabled className="opacity-50">
                    <Shield className="mr-2 h-4 w-4" />
                    Admin Settings (Coming soon)
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              )}
              <DropdownMenuItem
                onClick={handleLogout}
                disabled={loggingOut}
                className="cursor-pointer text-red-600 focus:text-red-600"
              >
                <LogOut className="mr-2 h-4 w-4" />
                {loggingOut ? "Logging out..." : "Logout"}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  )
}
