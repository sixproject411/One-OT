"use client"

import { useState } from "react"
import { LoaderCircle } from "lucide-react"

import { Button } from "@/components/ui/button"
import { loginWithGoogle } from "@/lib/firebase/auth"

interface GoogleSignInButtonProps {
  label: string
  onError: (message: string) => void
}

export function GoogleSignInButton({ label, onError }: GoogleSignInButtonProps) {
  const [isLoading, setIsLoading] = useState(false)

  async function handleClick() {
    setIsLoading(true)
    onError("")

    const { error } = await loginWithGoogle()
    if (error) {
      onError(error)
    }

    setIsLoading(false)
  }

  return (
    <Button
      type="button"
      variant="outline"
      className="w-full border-[#747775] bg-white text-[#1f1f1f] hover:bg-[#f8fafd] hover:text-[#1f1f1f] dark:border-[#8e918f] dark:bg-[#131314] dark:text-[#e3e3e3] dark:hover:bg-[#202124] dark:hover:text-[#e3e3e3]"
      disabled={isLoading}
      onClick={handleClick}
    >
      {isLoading ? (
        <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
      ) : (
        <GoogleMark />
      )}
      {isLoading ? "Connecting to Google…" : label}
    </Button>
  )
}

function GoogleMark() {
  return (
    <svg aria-hidden="true" className="size-4" viewBox="0 0 24 24">
      <path
        fill="#4285F4"
        d="M21.35 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h5.23a4.47 4.47 0 0 1-1.94 2.93v2.79h3.14c1.84-1.69 2.92-4.18 2.92-7.15Z"
      />
      <path
        fill="#34A853"
        d="M12 21.77c2.62 0 4.82-.87 6.43-2.36l-3.14-2.79c-.87.59-1.99.94-3.29.94-2.53 0-4.67-1.71-5.44-4.01H3.32v2.88A9.71 9.71 0 0 0 12 21.77Z"
      />
      <path
        fill="#FBBC05"
        d="M6.56 13.55A5.84 5.84 0 0 1 6.26 12c0-.54.1-1.06.3-1.55V7.57H3.32A9.77 9.77 0 0 0 2.23 12c0 1.58.38 3.08 1.09 4.43l3.24-2.88Z"
      />
      <path
        fill="#EA4335"
        d="M12 6.44c1.43 0 2.71.49 3.72 1.46l2.79-2.79C16.82 3.53 14.62 2.23 12 2.23a9.71 9.71 0 0 0-8.68 5.34l3.24 2.88C7.33 8.15 9.47 6.44 12 6.44Z"
      />
    </svg>
  )
}
