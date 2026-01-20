"use client"

import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { cn } from "@/lib/utils"
import { 
  ACCENT_COLORS, 
  ACCENT_COLOR_MAP, 
  type AccentColor 
} from "@/lib/constants/project-config"

interface AccentColorPickerProps {
  value: AccentColor
  onChange: (value: AccentColor) => void
  disabled?: boolean
}

export function AccentColorPicker({ 
  value, 
  onChange, 
  disabled 
}: AccentColorPickerProps) {
  return (
    <RadioGroup
      value={value}
      onValueChange={(val) => onChange(val as AccentColor)}
      disabled={disabled}
      className="grid grid-cols-4 gap-2"
    >
      {ACCENT_COLORS.map((color) => {
        const classes = ACCENT_COLOR_MAP[color]
        return (
          <div key={color} className="flex items-center">
            <RadioGroupItem
              value={color}
              id={`color-${color}`}
              className="peer sr-only"
            />
            <Label
              htmlFor={`color-${color}`}
              className={cn(
                "flex flex-1 cursor-pointer items-center gap-2 rounded-lg border-2 border-muted p-2.5 transition-all hover:border-primary/50 peer-aria-checked:border-primary peer-aria-checked:bg-primary/5",
                disabled && "opacity-50 cursor-not-allowed"
              )}
            >
              <div
                className={cn(
                  "h-4 w-4 rounded-full border-2",
                  classes.bg,
                  classes.border
                )}
              />
              <span className="text-xs capitalize">{color}</span>
            </Label>
          </div>
        )
      })}
    </RadioGroup>
  )
}
