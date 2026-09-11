"use client"

import * as React from "react"
import { Eye, EyeOff } from "lucide-react"

import { cn } from "@/lib/utils"
import { Input } from "./input"

export type PasswordInputProps = React.ComponentPropsWithoutRef<"input">

const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ className, ...props }, ref) => {
    const [showPassword, setShowPassword] = React.useState(false)

    return (
      <div className="relative">
        <Input
          type={showPassword ? "text" : "password"}
          className={cn("pr-10", className)}
          ref={ref}
          {...props}
        />
        <button
          type="button"
          onClick={() => setShowPassword((current) => !current)}
          className="absolute right-0 top-0 flex h-full w-10 items-center justify-center text-muted-foreground transition-colors duration-150 hover:bg-transparent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={showPassword ? "Hide password" : "Show password"}
          aria-pressed={showPassword}
        >
          <Eye
            aria-hidden="true"
            className={cn(
              "absolute size-4 transition-[opacity,transform] duration-150 ease-out",
              showPassword ? "scale-90 opacity-0" : "scale-100 opacity-100"
            )}
          />
          <EyeOff
            aria-hidden="true"
            className={cn(
              "absolute size-4 transition-[opacity,transform] duration-150 ease-out",
              showPassword ? "scale-100 opacity-100" : "scale-90 opacity-0"
            )}
          />
        </button>
      </div>
    )
  }
)

PasswordInput.displayName = "PasswordInput"

export { PasswordInput }
