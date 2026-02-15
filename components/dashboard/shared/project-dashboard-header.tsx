import type { ReactNode } from "react"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"

import { Button } from "@/components/ui/button"

interface ProjectDashboardHeaderProps {
  projectName: string
  projectDescription: string
  iconElement: ReactNode
  iconContainerClassName?: string
  eyebrow: string
  rightContent?: ReactNode
}

export function ProjectDashboardHeader({
  projectName,
  projectDescription,
  iconElement,
  iconContainerClassName,
  eyebrow,
  rightContent,
}: ProjectDashboardHeaderProps) {
  return (
    <>
      <Button variant="ghost" asChild className="mb-6 self-start w-fit">
        <Link href="/projects">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Projects
        </Link>
      </Button>

      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${iconContainerClassName ?? ""}`}>
            {iconElement}
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-muted-foreground">
              {eyebrow}
            </p>
            <h1 className="text-2xl font-semibold text-foreground sm:text-3xl">{projectName}</h1>
            <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">{projectDescription}</p>
          </div>
        </div>
        {rightContent}
      </div>
    </>
  )
}
