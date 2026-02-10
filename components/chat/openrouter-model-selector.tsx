"use client"

import { useState } from "react"
import { Check, ChevronsUpDown, Sparkles } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { AI_PROVIDER_CONFIGS } from "@/lib/ai/providers"

interface OpenRouterModelSelectorProps {
  value: string
  onChange: (model: string) => void
  disabled?: boolean
}

export function OpenRouterModelSelector({
  value,
  onChange,
  disabled,
}: OpenRouterModelSelectorProps) {
  const [open, setOpen] = useState(false)
  const [inputValue, setInputValue] = useState("")

  const presetModels = AI_PROVIDER_CONFIGS.openrouter.models
  const currentModel = presetModels.find((m) => m.id === value)

  const displayValue = currentModel?.name || value || "Select model..."

  const showCustomOption =
    inputValue.trim() !== "" &&
    !presetModels.some(
      (m) =>
        m.id.toLowerCase() === inputValue.toLowerCase() ||
        m.name.toLowerCase() === inputValue.toLowerCase()
    )

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className="h-7 w-full max-w-[160px] justify-between gap-1 px-2 text-xs sm:h-8 sm:max-w-[200px] sm:gap-1.5 sm:px-3 sm:text-sm"
        >
          <span className="truncate">{displayValue}</span>
          <ChevronsUpDown className="h-3 w-3 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-[280px] p-0 sm:w-[320px]"
        align="start"
        sideOffset={4}
      >
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Search or enter model ID..."
            value={inputValue}
            onValueChange={setInputValue}
            className="text-sm"
          />
          <CommandList className="max-h-[240px] sm:max-h-[280px]">
            <CommandEmpty>
              {inputValue.trim() ? (
                <button
                  type="button"
                  className="flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-accent rounded-sm"
                  onClick={() => {
                    onChange(inputValue.trim())
                    setOpen(false)
                    setInputValue("")
                  }}
                >
                  <Sparkles className="h-4 w-4 text-primary" />
                  <span>
                    Use &quot;
                    <span className="font-medium">{inputValue}</span>
                    &quot;
                  </span>
                </button>
              ) : (
                <span className="text-muted-foreground">No model found</span>
              )}
            </CommandEmpty>
            <CommandGroup heading="Popular Models">
              {presetModels
                .filter(
                  (model) =>
                    inputValue === "" ||
                    model.name.toLowerCase().includes(inputValue.toLowerCase()) ||
                    model.id.toLowerCase().includes(inputValue.toLowerCase())
                )
                .map((model) => (
                  <CommandItem
                    key={model.id}
                    value={model.id}
                    onSelect={() => {
                      onChange(model.id)
                      setOpen(false)
                      setInputValue("")
                    }}
                    className="flex items-start gap-2 py-2"
                  >
                    <Check
                      className={cn(
                        "mt-0.5 h-4 w-4 shrink-0",
                        value === model.id ? "opacity-100" : "opacity-0"
                      )}
                    />
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="text-sm font-medium truncate">
                        {model.name}
                      </span>
                      <span className="text-xs text-muted-foreground truncate">
                        {model.description}
                      </span>
                    </div>
                  </CommandItem>
                ))}
            </CommandGroup>
            {showCustomOption && (
              <>
                <CommandSeparator />
                <CommandGroup heading="Custom Model">
                  <CommandItem
                    value={`custom-${inputValue}`}
                    onSelect={() => {
                      onChange(inputValue.trim())
                      setOpen(false)
                      setInputValue("")
                    }}
                    className="flex items-center gap-2 py-2"
                  >
                    <Sparkles className="h-4 w-4 text-primary" />
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="text-sm font-medium truncate">
                        Use &quot;{inputValue}&quot;
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Enter any OpenRouter model ID
                      </span>
                    </div>
                  </CommandItem>
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
