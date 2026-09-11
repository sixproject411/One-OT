import type { ReactNode } from "react"
import { Factory } from "lucide-react"

import { ModeToggle } from "@/components/mode-toggle"
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card"

interface AuthShellProps {
  children: ReactNode
  description: string
  title: string
}

export function AuthShell({ children, description, title }: AuthShellProps) {
  return (
    <main className="relative flex min-h-svh items-center justify-center overflow-x-hidden px-4 py-8 sm:px-6">
      <div className="absolute right-4 top-4 sm:right-6 sm:top-6">
        <ModeToggle />
      </div>
      <div className="w-full max-w-md">
        <div className="mb-8 flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Factory aria-hidden="true" className="size-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold tracking-tight">OT-UPA Insight</p>
            <p className="text-xs text-muted-foreground">PT Ultra Prima Abadi</p>
          </div>
        </div>
        <Card className="auth-surface border-border/80 shadow-lg shadow-primary/5">
          <CardHeader className="gap-3">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
              Shift Access
            </p>
            <h1 className="text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              {title}
            </h1>
            <CardDescription className="text-pretty text-sm leading-6 sm:text-base">
              {description}
            </CardDescription>
          </CardHeader>
          <CardContent>{children}</CardContent>
        </Card>
      </div>
    </main>
  )
}
