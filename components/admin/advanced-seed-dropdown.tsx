"use client"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Button } from "@/components/ui/button"
import { Settings, RefreshCw, Info } from "lucide-react"

interface AdvancedSeedDropdownProps {
  entityName: string
  onReseed: () => void
  onViewInfo: () => void
  disabled?: boolean
}

export function AdvancedSeedDropdown({
  entityName,
  onReseed,
  onViewInfo,
  disabled,
}: AdvancedSeedDropdownProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" disabled={disabled}>
          <Settings className="h-4 w-4" />
          <span className="ml-1 hidden sm:inline">Advanced</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={onReseed}>
          <RefreshCw className="h-4 w-4" />
          <span className="ml-2">Re-seed {entityName}</span>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onViewInfo}>
          <Info className="h-4 w-4" />
          <span className="ml-2">View Seed Info</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
