"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"

import { Activity, LayoutGrid, LogOut, User } from "lucide-react"
import { toast } from "sonner"

import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
} from "@/components/ui/sidebar"
import { ModeToggle } from "@/components/mode-toggle"
import { logout } from "@/lib/firebase/auth"
import { useAuth } from "@/lib/firebase/auth-context"

const navItems = [
  {
    label: "Projects",
    href: "/projects",
    icon: LayoutGrid,
  },
  {
    label: "Profile",
    href: "/profile",
    icon: User,
  },
  {
    label: "Activity",
    href: "/activity",
    icon: Activity,
  },
]

export function AppSidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const { userProfile } = useAuth()

  const initials = userProfile?.fullName
    ? userProfile.fullName
        .split(" ")
        .map((word) => word[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "UP"

  async function handleLogout() {
    const { error } = await logout()

    if (error) {
      toast.error(error)
      return
    }

    toast.success("Logged out successfully")
    router.push("/auth/login")
  }

  return (
    <Sidebar collapsible="icon" variant="sidebar">
      <SidebarHeader>
        <Link href="/projects" className="flex items-center gap-2 px-2 py-1">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <LayoutGrid className="h-5 w-5" />
          </div>
          <div className="group-data-[collapsible=icon]:hidden">
            <p className="text-sm font-semibold">OT-UPA Insight</p>
            <p className="text-xs text-muted-foreground">Project console</p>
          </div>
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Navigation</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems.map((item) => (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton
                    asChild
                    isActive={pathname.startsWith(item.href)}
                    tooltip={item.label}
                  >
                    <Link href={item.href}>
                      <item.icon className="h-4 w-4" />
                      <span>{item.label}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <SidebarSeparator />
        <SidebarMenu>
          <SidebarMenuItem>
            <div className="flex items-center gap-3 px-2 py-1.5">
              <Avatar className="h-8 w-8">
                <AvatarFallback>{initials}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
                <p className="truncate text-sm font-medium">
                  {userProfile?.fullName || "User"}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {userProfile?.position || "Role"}
                </p>
              </div>
            </div>
          </SidebarMenuItem>
          <SidebarMenuItem className="flex items-center justify-between gap-2 px-2">
            <ModeToggle />
            <Button variant="ghost" size="icon" onClick={handleLogout}>
              <LogOut className="h-4 w-4" />
              <span className="sr-only">Logout</span>
            </Button>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}
