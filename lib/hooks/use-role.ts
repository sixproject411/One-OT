import { useAuth } from "@/lib/firebase/auth-context"
import type { Role } from "@/lib/types/user"

export function useRole() {
  const { userProfile } = useAuth()

  return {
    role: userProfile?.role || "user",
    isAdmin: userProfile?.role === "admin",
    isUser: userProfile?.role === "user",
    hasRole: (role: Role) => userProfile?.role === role,
    hasAnyRole: (roles: Role[]) => roles.includes(userProfile?.role || "user"),
  }
}
