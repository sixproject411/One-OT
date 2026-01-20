"use client"

import { useState } from "react"
import { ChevronsUpDown } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
} from "@/components/ui/command"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import { ICON_MAP, ICON_CATEGORIES } from "@/lib/utils/icon-mapper"

interface IconPickerProps {
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}

export function IconPicker({ value, onChange, disabled }: IconPickerProps) {
  const [open, setOpen] = useState(false)

  const SelectedIcon = ICON_MAP[value]

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn(
            "w-full justify-between gap-2 px-3",
            !value && "text-muted-foreground"
          )}
          disabled={disabled}
        >
          {SelectedIcon && <SelectedIcon className="h-4 w-4" />}
          <span className="truncate">{value || "Select icon..."}</span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[320px] p-0" align="start">
        <Command>
          <CommandInput placeholder="Search icons..." className="h-9" />
          <CommandEmpty className="py-3 text-center text-sm">
            No icon found.
          </CommandEmpty>
          
          {Object.entries(ICON_CATEGORIES).map(([category, icons]) => (
            <CommandGroup key={category} heading={category}>
              <div className="grid grid-cols-6 gap-1 p-2">
                {icons.map((iconName) => {
                  const IconComponent = ICON_MAP[iconName]
                  return (
                    <CommandItem
                      key={iconName}
                      value={iconName}
                      onSelect={() => {
                        onChange(iconName)
                        setOpen(false)
                      }}
                      className={cn(
                        "flex flex-col items-center justify-center gap-1 rounded-md p-2 transition-colors cursor-pointer hover:bg-accent aria-selected:bg-accent",
                        value === iconName && "bg-accent"
                      )}
                    >
                      <IconComponent className="h-4 w-4" />
                    </CommandItem>
                  )
                })}
              </div>
            </CommandGroup>
          ))}
        </Command>
      </PopoverContent>
    </Popover>
  )
}
