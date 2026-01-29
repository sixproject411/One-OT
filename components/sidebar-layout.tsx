"use client"

import { usePathname } from "next/navigation"
import type { ReactNode } from "react"

import { Separator } from "@/components/ui/separator"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { AppSidebar } from "@/components/app-sidebar"
import { ConnectionIndicator } from "@/components/connection-indicator"

interface SidebarLayoutProps {
  children: ReactNode
}

export function SidebarLayout({ children }: SidebarLayoutProps) {
  const pathname = usePathname()
  const showSidebar = !pathname.startsWith("/auth")

  return (
    <SidebarProvider defaultOpen={true}>
      {showSidebar ? (
        <>
          <AppSidebar />
          <SidebarInset>
            <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/70 md:h-16">
              <SidebarTrigger className="-ml-1" />
              <Separator orientation="vertical" className="h-4" />
              <div className="flex flex-1 items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                    OT-UPA Insight
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <ConnectionIndicator />
                  <div className="hidden items-center gap-2 text-xs text-muted-foreground sm:flex">
                    <span>Version 0.1</span>
                    <span className="h-1 w-1 rounded-full bg-muted-foreground/60" />
                    <span>Factory Ops</span>
                  </div>
                </div>
              </div>
            </header>
            <div className="flex flex-1 flex-col min-w-0">{children}</div>
          </SidebarInset>
        </>
      ) : (
        <div className="flex min-h-svh flex-col">{children}</div>
      )}
    </SidebarProvider>
  )
}
