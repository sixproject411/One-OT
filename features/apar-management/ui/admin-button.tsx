"use client"

import * as React from "react"
import { Lock } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

type AdminButtonProps = React.ComponentProps<typeof Button> & {
  isAdmin: boolean
  adminReason?: string
}

/** Tombol fitur admin: tetap tampil tapi disabled + tooltip gembok untuk non-admin. */
export function AdminButton({ isAdmin, adminReason = "Khusus admin", children, ...props }: AdminButtonProps) {
  if (isAdmin) return <Button {...props}>{children}</Button>
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex cursor-not-allowed">
          <Button {...props} disabled>
            <Lock className="mr-2 h-4 w-4" aria-hidden />
            {children}
          </Button>
        </span>
      </TooltipTrigger>
      <TooltipContent>{adminReason}</TooltipContent>
    </Tooltip>
  )
}
