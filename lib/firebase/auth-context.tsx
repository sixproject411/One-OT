"use client"

import { createContext, useContext, useEffect, useRef, useState } from "react"
import { User, onAuthStateChanged } from "firebase/auth"
import { auth } from "./config"
import { getUserProfile } from "./firestore"
import { retryUserProfileFetch } from "./profile-fetch-retry"
import { shouldUpdateLastSeen, updateUserLastSeen } from "./users"
import { captureException } from "@/lib/monitoring"
import type { UserProfile } from "@/lib/types/user"

const LAST_SEEN_THROTTLE_MS = 15 * 60 * 1000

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
  const lastSeenUpdateRef = useRef<{ uid: string; at: number } | null>(null)
  const authStateVersionRef = useRef(0)

  useEffect(() => {
    let isSubscribed = true

    const unsubscribe = onAuthStateChanged(
      auth,
      async (user) => {
        if (!isSubscribed) {
          return
        }

        const authStateVersion = authStateVersionRef.current + 1
        authStateVersionRef.current = authStateVersion
        setUser(user)

        if (user) {
          const { data, error } = await retryUserProfileFetch(() => getUserProfile(user.uid))

          if (!isSubscribed || authStateVersion !== authStateVersionRef.current) {
            return
          }

          if (error) {
            console.error("Profile fetch error:", error)
            captureException(new Error(error), {
              tags: {
                area: "auth",
                operation: "getUserProfile",
              },
            })
            setUserProfile(null)
            setError(error)
          } else {
            setUserProfile(data)
            setError(null)

            if (data) {
              const now = Date.now()
              const lastUpdate = lastSeenUpdateRef.current
              const recentlyUpdated =
                lastUpdate?.uid === user.uid &&
                now - lastUpdate.at < LAST_SEEN_THROTTLE_MS

              if (!recentlyUpdated && shouldUpdateLastSeen(data.lastSeenAt, LAST_SEEN_THROTTLE_MS)) {
                lastSeenUpdateRef.current = { uid: user.uid, at: now }
                updateUserLastSeen(user.uid).catch((updateError) => {
                  console.error("Last seen update error:", updateError)
                  captureException(updateError, {
                    tags: {
                      area: "auth",
                      operation: "updateUserLastSeen",
                    },
                  })
                })
              }
            }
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
            captureException(error, {
              tags: {
                area: "auth",
                operation: "onAuthStateChanged",
                code: errorCode,
              },
            })
            setError("Network error. Please check your connection.")
          }
        } else {
          captureException(error, {
            tags: {
              area: "auth",
              operation: "onAuthStateChanged",
              code: errorCode ?? "unknown",
            },
          })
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
