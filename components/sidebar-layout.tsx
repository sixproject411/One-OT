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
import { OfflineBanner } from "@/components/offline-banner"
import { PwaInstallButton } from "@/components/pwa/pwa-install-button"

interface SidebarLayoutProps {
  children: ReactNode
}

export function SidebarLayout({ children }: SidebarLayoutProps) {
  const pathname = usePathname()
  const showSidebar = !pathname.startsWith("/auth")
  const footerLabel = "Copyright © 2026 OT-UPA Insight"
<<<<<<< HEAD
  const footerEmail = "sixproject411@gmail.com"
=======
  const footerEmail = "iwan.dwp@gmail.com"
>>>>>>> 3a2e991a (clone dari OT-UPA-Insight)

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
                  <PwaInstallButton />
                  <div className="hidden items-center gap-2 text-xs text-muted-foreground sm:flex">
                    <span>Version 0.1</span>
                    <span className="h-1 w-1 rounded-full bg-muted-foreground/60" />
                    <span>Factory Ops</span>
                  </div>
                </div>
              </div>
            </header>
            <div className="flex min-h-0 flex-1 flex-col">
              <OfflineBanner />
              <div className="flex min-w-0 flex-1 flex-col">{children}</div>
              <footer className="border-t bg-background/80 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/60 sm:px-6">
                <div className="flex flex-col items-center justify-center gap-1 text-center text-xs text-muted-foreground sm:flex-row sm:flex-wrap sm:gap-2 md:justify-between md:text-left">
                  <span>{footerLabel}</span>
                  <div className="hidden h-1 w-1 rounded-full bg-muted-foreground/50 md:block" />
                  <a
                    href={`mailto:${footerEmail}`}
                    className="font-medium transition-colors hover:text-foreground"
                  >
                    Contact: {footerEmail}
                  </a>
                </div>
              </footer>
            </div>
          </SidebarInset>
        </>
      ) : (
        <div className="flex min-h-svh flex-col">
          <OfflineBanner />
          {children}
        </div>
      )}
    </SidebarProvider>
  )
}
