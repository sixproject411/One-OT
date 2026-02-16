"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { ArrowLeft } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { getIconComponent } from "@/lib/utils/icon-mapper"
import { getAccentClasses } from "@/lib/constants/project-config"
import type { AccentColor } from "@/lib/constants/project-config"

interface DashboardPlaceholderProps {
  title: string
  subtitle?: string
  iconName?: string
  accentColor?: AccentColor
  features?: string[]
}

export function DashboardPlaceholder({
  title,
  subtitle,
  iconName,
  accentColor,
  features = [],
}: DashboardPlaceholderProps) {
  const searchParams = useSearchParams()
  const from = searchParams.get("from")
  const backHref = from && /^\/projects(?:\?|$)/.test(from) ? from : "/projects"

  const icon = iconName && accentColor ? (
    (() => {
      const IconComponent = getIconComponent(iconName)
      const accentClasses = getAccentClasses(accentColor)
      return (
        <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${accentClasses.bg}`}>
          <IconComponent className={`h-6 w-6 ${accentClasses.text}`} />
        </div>
      )
    })()
  ) : null

  return (
    <div className="px-4 pb-10 pt-6 sm:px-6 lg:px-10">
      <Button variant="ghost" asChild className="mb-6 w-full justify-start sm:w-fit">
        <Link href={backHref} scroll={false}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Projects
        </Link>
      </Button>

      <div className="flex flex-wrap items-center gap-3">
        {icon}
        <div>
          <h1 className="text-2xl font-semibold text-foreground sm:text-3xl">
            {title}
          </h1>
          {subtitle && (
            <p className="text-sm text-muted-foreground sm:text-base">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      <Card className="mt-8">
        <CardContent className="space-y-6 px-6 py-10 text-center sm:px-10">
          <div className="space-y-2">
            <h2 className="text-xl font-semibold">Dashboard coming soon</h2>
            <p className="text-sm text-muted-foreground sm:text-base">
              This project dashboard is in preparation. We will surface live
              monitoring, automation controls, and alerts here.
            </p>
          </div>
          {features.length > 0 && (
            <div className="rounded-2xl border border-dashed border-border/70 bg-muted/40 px-6 py-4 text-left">
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                Planned focus
              </p>
              <ul className="mt-3 space-y-2 text-sm text-foreground">
                {features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2">
                    <span className="mt-1 h-1.5 w-1.5 rounded-full bg-primary" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
