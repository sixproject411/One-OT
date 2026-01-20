"use client"

import { createContext, useContext, useEffect, useState } from "react"
import { User, onAuthStateChanged } from "firebase/auth"
import { auth } from "./config"
import { getUserProfile } from "./firestore"
import type { UserProfile } from "@/lib/types/user"

interface AuthContextType {
  user: User | null
  userProfile: UserProfile | null
  loading: boolean
  error: string | null
  retry: () => void
  refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [retryCount, setRetryCount] = useState(0)

  useEffect(() => {
    let isSubscribed = true

    const unsubscribe = onAuthStateChanged(
      auth,
      async (user) => {
        if (!isSubscribed) {
          return
        }

        setUser(user)

        if (user) {
          const { data, error } = await getUserProfile(user.uid)

          if (!isSubscribed) {
            return
          }

          if (error) {
            console.error("Profile fetch error:", error)
            setUserProfile(null)
            setError(error)
          } else {
            setUserProfile(data)
            setError(null)
          }
        } else {
          setUserProfile(null)
          setError(null)
        }

        setLoading(false)
      },
      (error) => {
        if (!isSubscribed) {
          return
        }

        console.error("Auth state error:", error)
        setLoading(false)

        const errorCode = (error as { code?: string }).code
        if (errorCode === "auth/network-request-failed") {
          setError("Network error. Retrying...")

          if (retryCount < 3) {
            setTimeout(() => {
              setRetryCount((prev) => prev + 1)
            }, 2000)
          } else {
            setError("Network error. Please check your connection.")
          }
        } else {
          setError("Authentication error. Please try again.")
        }
      }
    )

    return () => {
      isSubscribed = false
      unsubscribe()
    }
  }, [retryCount])

  const retry = () => {
    setLoading(true)
    setError(null)
    setRetryCount((prev) => prev + 1)
  }

  const refreshProfile = async () => {
    if (!user) return

    const { data, error } = await getUserProfile(user.uid)
    if (data) {
      setUserProfile(data)
      setError(null)
    }
    if (error) {
      setError(error)
    }
  }

  return (
    <AuthContext.Provider value={{ user, userProfile, loading, error, retry, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error("useAuth must be used within AuthProvider")
  }
  return context
}
