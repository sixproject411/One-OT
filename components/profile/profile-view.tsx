"use client"

import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useAuth } from "@/lib/firebase/auth-context"

export function ProfileView() {
  const { userProfile, user } = useAuth()

  if (!userProfile) {
    return null
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Current Information</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            Full Name
          </p>
          <p className="text-base font-medium text-foreground">
            {userProfile.fullName}
          </p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            Email
          </p>
          <p className="text-base text-foreground">{user?.email}</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            ID Number
          </p>
          <p className="text-base text-foreground">{userProfile.idNumber}</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            Phone Number
          </p>
          <p className="text-base text-foreground">{userProfile.phoneNumber}</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            Position
          </p>
          <p className="text-base text-foreground">{userProfile.position}</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            Role
          </p>
          <Badge variant={userProfile.role === "admin" ? "destructive" : "secondary"}>
            {userProfile.role}
          </Badge>
        </div>
      </CardContent>
    </Card>
  )
}
