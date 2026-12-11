import type { ReactNode } from "react"
import { notFound } from "next/navigation"

import {
  AparManagementDashboard,
  CoolerMonitorDashboard,
  DaftarKerusakanMesinDashboard,
  DashboardPlaceholder,
  EnergyMonitoringDashboard,
  InputLaporanTeknikDashboard,
  MixerDashboard,
  ProductionDailyReportDashboard,
  ProductionFlowDashboard,
  PowerMonitoringDashboard,
  QuickAttendanceDashboard,
  ShiftReportBuilderDashboard,
  TrayWatcherDashboard,
  YieldManagementSystemDashboard,
  TechnicalWarehouseDashboard,
} from "@/components/dashboard"
import { ProjectAccessRoute } from "@/components/auth/project-access-route"
import { getProjectById } from "@/lib/firebase/projects"

interface ProjectDetailPageProps {
  params: Promise<{ id: string }>
}

export default async function ProjectDetailPage({
  params,
}: ProjectDetailPageProps) {
  const { id } = await params
  const { data: project, error } = await getProjectById(id)

  if (error) {
    throw error
  }

  if (!project) {
    notFound()
  }

  let dashboard: ReactNode

  if (project.id === "tray-watcher") {
    dashboard = (
      <TrayWatcherDashboard
        projectName={project.name}
        projectDescription={project.description}
        iconName={project.iconName}
        accentColor={project.accentColor}
        projectId={id}
      />
    )
  } else if (project.id === "mixer-automation") {
    dashboard = (
      <MixerDashboard
        projectName={project.name}
        projectDescription={project.description}
        iconName={project.iconName}
        accentColor={project.accentColor}
      />
    )
  } else if (project.id === "production-daily-report-form") {
    dashboard = (
      <ProductionDailyReportDashboard
        projectId={id}
        projectName={project.name}
        projectDescription={project.description}
        iconName={project.iconName}
        accentColor={project.accentColor}
      />
    )
  } else if (project.id === "production-flow") {
    dashboard = (
      <ProductionFlowDashboard
        projectId={id}
        projectName={project.name}
        projectDescription={project.description}
        iconName={project.iconName}
        accentColor={project.accentColor}
      />
    )
  } else if (project.id === "cooler-monitor") {
    dashboard = (
      <CoolerMonitorDashboard
        projectName={project.name}
        projectDescription={project.description}
        iconName={project.iconName}
        accentColor={project.accentColor}
      />
    )
  } else if (project.id === "energy-monitoring") {
    dashboard = (
      <EnergyMonitoringDashboard
        projectName={project.name}
        projectDescription={project.description}
        iconName={project.iconName}
        accentColor={project.accentColor}
      />
    )
  } else if (project.id === "input-laporan-teknik") {
    dashboard = (
      <InputLaporanTeknikDashboard
        projectId={project.id}
        projectName={project.name}
        projectDescription={project.description}
        iconName={project.iconName}
        accentColor={project.accentColor}
      />
    )
  } else if (project.id === "daftar-kerusakan-mesin") {
    dashboard = (
      <DaftarKerusakanMesinDashboard
        projectId={project.id}
        projectName={project.name}
        projectDescription={project.description}
        iconName={project.iconName}
        accentColor={project.accentColor}
      />
    )
  } else if (project.id === "yield-management-system") {
    dashboard = (
      <YieldManagementSystemDashboard
        projectId={project.id}
        projectName={project.name}
        projectDescription={project.description}
        iconName={project.iconName}
        accentColor={project.accentColor}
      />
    )
  } else if (project.id === "technical-warehouse") {
    dashboard = (
      <TechnicalWarehouseDashboard
        projectName={project.name}
        projectDescription={project.description}
        iconName={project.iconName}
        accentColor={project.accentColor}
      />
    )
  } else if (project.id === "shift-report-builder") {
    dashboard = (
      <ShiftReportBuilderDashboard
        projectId={project.id}
        projectName={project.name}
        projectDescription={project.description}
        iconName={project.iconName}
        accentColor={project.accentColor}
      />
    )
  } else if (project.id === "quick-attendance") {
    dashboard = (
      <QuickAttendanceDashboard
        projectId={project.id}
        projectName={project.name}
        projectDescription={project.description}
        iconName={project.iconName}
        accentColor={project.accentColor}
      />
    )
  } else if (project.id === "apar-management") {
    dashboard = (
      <AparManagementDashboard
        projectId={project.id}
        projectName={project.name}
        projectDescription={project.description}
        iconName={project.iconName}
        accentColor={project.accentColor}
      />
    )
  } else if (project.id === "power-monitoring") {
    dashboard = (
      <PowerMonitoringDashboard
        projectId={project.id}
        projectName={project.name}
        projectDescription={project.description}
        iconName={project.iconName}
        accentColor={project.accentColor}
      />
    )
  } else {
    dashboard = (
      <DashboardPlaceholder
        title={project.name}
        subtitle={project.description}
        iconName={project.iconName}
        accentColor={project.accentColor}
        features={[
          "Real-time monitoring dashboard",
          "Historical data analysis",
          "Alert and notification system",
          "Performance metrics tracking",
        ]}
      />
    )
  }

  return (
    <ProjectAccessRoute
      adminOnly={project.status === "archived"}
      allowedUserIds={project.allowedUserIds}
      projectName={project.name}
    >
      {dashboard}
    </ProjectAccessRoute>
  )
}
