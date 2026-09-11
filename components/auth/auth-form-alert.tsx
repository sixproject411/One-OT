"use client"

import { useEffect, useRef } from "react"
import { AlertCircle, CircleCheck } from "lucide-react"

import { cn } from "@/lib/utils"

interface AuthFormAlertProps {
  message: string
  variant: "error" | "success"
}

export function AuthFormAlert({ message, variant }: AuthFormAlertProps) {
  const alertRef = useRef<HTMLDivElement>(null)
  const isError = variant === "error"

  useEffect(() => {
    if (isError) {
      alertRef.current?.focus()
    }
  }, [isError, message])

  return (
    <div
      ref={alertRef}
      className={cn(
        "flex items-start gap-3 rounded-lg border px-3 py-3 text-sm leading-5 outline-none transition-[opacity,transform] duration-150 ease-out",
        isError
          ? "border-destructive/40 bg-destructive/10 text-destructive"
          : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
      )}
      role={isError ? "alert" : "status"}
      tabIndex={isError ? -1 : undefined}
    >
      {isError ? (
        <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      ) : (
        <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      )}
      <p>{message}</p>
    </div>
  )
}
