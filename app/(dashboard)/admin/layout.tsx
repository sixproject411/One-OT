import { Shield } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { AdminRoute } from "@/components/auth/admin-route"

interface AdminLayoutProps {
  children: React.ReactNode
}

export default function AdminLayout({ children }: AdminLayoutProps) {
  return (
    <AdminRoute>
      <div className="px-4 pb-10 pt-6 sm:px-6 lg:px-10">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.4em] text-muted-foreground">
              Admin Area
            </p>
            <div className="flex items-center gap-2">
              <h1 className="text-3xl font-semibold text-foreground sm:text-4xl">
                Admin Panel
              </h1>
              <Badge variant="destructive">Admin</Badge>
            </div>
          </div>
        </div>
        {children}
      </div>
    </AdminRoute>
  )
}
