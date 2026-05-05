"use client"

import { Database, GitBranch, LayoutGrid, Route, ShieldCheck, Users } from "lucide-react"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { AllocationSection } from "@/features/quick-attendance/ui/master-data/allocation-section"
import { AssignmentSection } from "@/features/quick-attendance/ui/master-data/assignment-section"
import { EmployeeSection } from "@/features/quick-attendance/ui/master-data/employee-section"
import { LineSection } from "@/features/quick-attendance/ui/master-data/line-section"
import { ShiftSection } from "@/features/quick-attendance/ui/master-data/shift-section"
import { StatusSection } from "@/features/quick-attendance/ui/master-data/status-section"
import { TeamSection } from "@/features/quick-attendance/ui/master-data/team-section"

interface MasterDataTabProps {
  projectId: string
}

export function MasterDataTab({ projectId }: MasterDataTabProps) {
  return (
    <Tabs defaultValue="employee" className="space-y-4">
      <TabsList className="h-auto w-full justify-start gap-1 overflow-x-auto bg-muted/50 p-1 sm:w-fit">
        <TabsTrigger value="employee" className="min-h-11 shrink-0 gap-2 whitespace-nowrap px-3 py-2 text-xs sm:text-sm">
          <Users className="hidden h-4 w-4 sm:block" />
          Karyawan
        </TabsTrigger>
        <TabsTrigger value="line" className="min-h-11 shrink-0 gap-2 whitespace-nowrap px-3 py-2 text-xs sm:text-sm">
          <LayoutGrid className="hidden h-4 w-4 sm:block" />
          Line
        </TabsTrigger>
        <TabsTrigger value="team" className="min-h-11 shrink-0 gap-2 whitespace-nowrap px-3 py-2 text-xs sm:text-sm">
          <GitBranch className="hidden h-4 w-4 sm:block" />
          Regu
        </TabsTrigger>
        <TabsTrigger value="shift" className="min-h-11 shrink-0 gap-2 whitespace-nowrap px-3 py-2 text-xs sm:text-sm">
          <Route className="hidden h-4 w-4 sm:block" />
          Shift
        </TabsTrigger>
        <TabsTrigger value="status" className="min-h-11 shrink-0 gap-2 whitespace-nowrap px-3 py-2 text-xs sm:text-sm">
          <ShieldCheck className="hidden h-4 w-4 sm:block" />
          Status
        </TabsTrigger>
        <TabsTrigger value="allocation" className="min-h-11 shrink-0 gap-2 whitespace-nowrap px-3 py-2 text-xs sm:text-sm">
          <Database className="hidden h-4 w-4 sm:block" />
          Alokasi
        </TabsTrigger>
        <TabsTrigger value="assignment" className="min-h-11 shrink-0 gap-2 whitespace-nowrap px-3 py-2 text-xs sm:text-sm">
          <Route className="hidden h-4 w-4 sm:block" />
          Assignment
        </TabsTrigger>
      </TabsList>

      <TabsContent value="employee">
        <EmployeeSection projectId={projectId} />
      </TabsContent>

      <TabsContent value="line">
        <LineSection projectId={projectId} />
      </TabsContent>

      <TabsContent value="team">
        <TeamSection projectId={projectId} />
      </TabsContent>

      <TabsContent value="shift">
        <ShiftSection projectId={projectId} />
      </TabsContent>

      <TabsContent value="status">
        <StatusSection projectId={projectId} />
      </TabsContent>

      <TabsContent value="allocation">
        <AllocationSection projectId={projectId} />
      </TabsContent>

      <TabsContent value="assignment">
        <AssignmentSection projectId={projectId} />
      </TabsContent>
    </Tabs>
  )
}
