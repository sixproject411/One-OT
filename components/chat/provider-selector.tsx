"use client"

import { Check, ChevronDown } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { AI_PROVIDER_CONFIGS } from "@/lib/ai/providers"
import type { AIProvider } from "@/lib/ai/types"

interface ProviderSelectorProps {
  value: AIProvider
  onChange: (provider: AIProvider) => void
  disabled?: boolean
}

const providerIcons: Record<AIProvider, string> = {
  openai: "O",
  gemini: "G",
  claude: "C",
}

export function ProviderSelector({
  value,
  onChange,
  disabled,
}: ProviderSelectorProps) {
  const currentProvider = AI_PROVIDER_CONFIGS[value]

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={disabled}
          className="h-8 gap-2 text-xs sm:text-sm"
        >
          <span className="flex h-5 w-5 items-center justify-center rounded bg-primary/10 text-xs font-semibold text-primary">
            {providerIcons[value]}
          </span>
          <span className="hidden sm:inline">{currentProvider.name}</span>
          <span className="sm:hidden">{value.toUpperCase()}</span>
          <ChevronDown className="h-3 w-3 opacity-50" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        {(Object.keys(AI_PROVIDER_CONFIGS) as AIProvider[]).map((provider) => {
          const config = AI_PROVIDER_CONFIGS[provider]
          const isSelected = provider === value

          return (
            <DropdownMenuItem
              key={provider}
              onClick={() => onChange(provider)}
              className="flex items-start gap-3 py-2"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-primary/10 text-xs font-semibold text-primary">
                {providerIcons[provider]}
              </span>
              <div className="flex-1 space-y-0.5">
                <p className="text-sm font-medium">{config.name}</p>
                <p className="text-xs text-muted-foreground line-clamp-1">
                  {config.description}
                </p>
              </div>
              {isSelected && (
                <Check className={cn("h-4 w-4 shrink-0 text-primary")} />
              )}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
