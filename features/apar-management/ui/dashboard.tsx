"use client"

import * as React from "react"

import { MasterAparTab } from "@/features/apar-management/ui/master-apar-tab"
import { FindingsTab } from "@/features/apar-management/ui/findings-tab"
import { ProjectDashboardHeader } from "@/components/dashboard/shared/project-dashboard-header"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useAuth } from "@/lib/firebase/auth-context"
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

function EmptyTab({ title, description }: { title: string; description: string }) {
  return <Card><CardHeader><CardTitle>{title}</CardTitle><CardDescription>{description}</CardDescription></CardHeader><CardContent><p className="text-sm text-muted-foreground">Fitur ini sedang disiapkan.</p></CardContent></Card>
}

export function AparManagementDashboard({ projectId, projectName, projectDescription, iconName, accentColor }: AparManagementDashboardProps) {
  const { user, userProfile } = useAuth()
  const accent = getAccentClasses(accentColor)
  const iconElement = React.useMemo(
    () => React.createElement(getIconComponent(iconName), { className: cn("h-6 w-6", accent.text) }),
    [accent.text, iconName]
  )
  const actor = user ? { uid: user.uid, name: userProfile?.fullName ?? user.displayName ?? user.email ?? "Pengguna", email: user.email ?? "" } : null

  return (
    <div className="px-4 pb-10 pt-6 sm:px-6 lg:px-10">
      <div className="flex flex-col gap-6">
        <ProjectDashboardHeader projectName={projectName} projectDescription={projectDescription} iconElement={iconElement} iconContainerClassName={accent.bg} eyebrow="APAR Management" />
        <Tabs defaultValue="master" className="space-y-4">
          <TabsList className="h-auto w-full flex-wrap justify-start gap-1 sm:w-auto"><TabsTrigger value="overview">Overview</TabsTrigger><TabsTrigger value="master">Master APAR</TabsTrigger><TabsTrigger value="history">Riwayat</TabsTrigger><TabsTrigger value="findings">Temuan</TabsTrigger></TabsList>
          <TabsContent value="overview"><EmptyTab title="Overview APAR" description="Ringkasan kepatuhan dan status aset akan tersedia pada tahap berikutnya." /></TabsContent>
          <TabsContent value="master"><MasterAparTab projectId={projectId} actor={actor} /></TabsContent>
          <TabsContent value="history"><EmptyTab title="Riwayat Aktivitas" description="Riwayat inspeksi, relokasi, dan perubahan aset akan tersedia pada tahap berikutnya." /></TabsContent>
          <TabsContent value="findings"><FindingsTab projectId={projectId} actor={actor} /></TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
