"use client"

import * as React from "react"
import { Lock } from "lucide-react"

import { MasterAparTab } from "@/features/apar-management/ui/master-apar-tab"
import { FindingsTab } from "@/features/apar-management/ui/findings-tab"
import { InspectionHistoryTab } from "@/features/apar-management/ui/inspection-history-tab"
import { OverviewTab } from "@/features/apar-management/ui/overview-tab"
import { AreaConfigTab } from "@/features/apar-management/ui/area-config-tab"
import { ProjectDashboardHeader } from "@/components/dashboard/shared/project-dashboard-header"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useAuth } from "@/lib/firebase/auth-context"
import { useRole } from "@/lib/hooks/use-role"
import { getAccentClasses, type AccentColor } from "@/lib/constants/project-config"
import { cn } from "@/lib/utils"
import { getIconComponent } from "@/lib/utils/icon-mapper"

export type AparManagementDashboardProps = {
  projectId: string
  projectName: string
  projectDescription: string
  iconName: string
  accentColor: AccentColor
}

export function AparManagementDashboard({ projectId, projectName, projectDescription, iconName, accentColor }: AparManagementDashboardProps) {
  const { user, userProfile } = useAuth()
  const { isAdmin } = useRole()
  const accent = getAccentClasses(accentColor)
  const iconElement = React.useMemo(
    () => React.createElement(getIconComponent(iconName), { className: cn("h-6 w-6", accent.text) }),
    [accent.text, iconName]
  )
  const actor = React.useMemo(() => user ? { uid: user.uid, name: userProfile?.fullName ?? user.displayName ?? user.email ?? "Pengguna", email: user.email ?? "" } : null, [user, userProfile?.fullName])

  return (
    <div className="px-4 pb-10 pt-6 sm:px-6 lg:px-10">
      <div className="flex flex-col gap-6">
        <ProjectDashboardHeader projectName={projectName} projectDescription={projectDescription} iconElement={iconElement} iconContainerClassName={accent.bg} eyebrow="APAR Management" />
        <Tabs defaultValue="master" className="space-y-4">
          <TabsList className="h-auto w-full flex-wrap justify-start gap-1 sm:w-auto"><TabsTrigger className="min-h-11" value="overview">Overview</TabsTrigger><TabsTrigger className="min-h-11" value="master">Master APAR</TabsTrigger><TabsTrigger className="min-h-11" value="history">Riwayat</TabsTrigger><TabsTrigger className="min-h-11" value="findings">Temuan</TabsTrigger><TabsTrigger value="config" className="min-h-11" disabled={!isAdmin} title={isAdmin ? undefined : "Khusus admin"}>Konfigurasi{isAdmin ? null : <Lock className="ml-1 h-3.5 w-3.5" aria-hidden />}</TabsTrigger></TabsList>
          <TabsContent value="overview"><OverviewTab projectId={projectId} /></TabsContent>
          <TabsContent value="master"><MasterAparTab projectId={projectId} actor={actor} /></TabsContent>
          <TabsContent value="history"><InspectionHistoryTab projectId={projectId} actor={actor} /></TabsContent>
          <TabsContent value="findings"><FindingsTab projectId={projectId} actor={actor} /></TabsContent>
          <TabsContent value="config"><AreaConfigTab projectId={projectId} actor={actor} /></TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
