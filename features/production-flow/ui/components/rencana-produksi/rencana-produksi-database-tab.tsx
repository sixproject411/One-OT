"use client"

import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react"
import * as XLSX from "xlsx-js-style"
import { Database, FileSpreadsheet, Loader2, Trash2 } from "lucide-react"
import { toast } from "sonner"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  deleteLhpInputFgByMonth,
  subscribeLhpInputFgByMonth,
  type LhpInputFgSavedDocument,
} from "@/features/production-flow/data/lhp/lhp-input-fg-firestore"
import {
  deleteLhpCodingGrByMonth,
  subscribeLhpCodingGrByMonth,
  type LhpCodingGrSavedDocument,
} from "@/features/production-flow/data/lhp/lhp-coding-gr-firestore"
import {
  deleteLhpInputFgPershiftByMonth,
  subscribeLhpInputFgPershiftByMonth,
  type LhpInputFgPershiftSavedDocument,
} from "@/features/production-flow/data/lhp/lhp-input-fg-pershift-firestore"
import {
  deleteEepePerGramasiMonthlyByMonth,
  subscribeEepePerGramasiMonthlyByMonth,
  type EepePerGramasiSavedDocument,
} from "@/features/production-flow/data/eepe/eepe-per-gramasi-monthly-firestore"
import {
  deleteEepePershiftMonthlyByMonth,
  subscribeEepePershiftMonthlyByMonth,
  type EepePershiftSavedDocument,
} from "@/features/production-flow/data/eepe/eepe-pershift-monthly-firestore"
import {
  deleteEepeManualMonthlyByMonth,
  subscribeEepeManualMonthlyByMonth,
  type EepeManualSavedDocument,
} from "@/features/production-flow/data/eepe/eepe-manual-monthly-firestore"
import {
  deleteEepeManualPershiftMonthlyByMonth,
  subscribeEepeManualPershiftMonthlyByMonth,
  type EepeManualPershiftSavedDocument,
} from "@/features/production-flow/data/eepe/eepe-manual-pershift-monthly-firestore"
import {
  deleteEepeManualPpicPershiftMonthlyByMonth,
  subscribeEepeManualPpicPershiftMonthlyByMonth,
  type EepeManualPpicPershiftSavedDocument,
} from "@/features/production-flow/data/eepe/eepe-manual-ppic-pershift-monthly-firestore"
import {
  deleteBpRekapBsByMonth,
  subscribeBpRekapBsByMonth,
  type BpRekapBsSavedDocument,
} from "@/features/production-flow/data/bp-bs/bp-rekap-bs-firestore"
import {
  deleteEstimasiBsByMonth,
  subscribeEstimasiBsByMonth,
  type EstimasiBsSavedDocument,
} from "@/features/production-flow/data/estimasi-bs/estimasi-bs-firestore"
import {
  deleteRpWaferByMonth,
  subscribeRpWaferByMonth,
  type RpWaferSavedDocument,
} from "@/features/production-flow/data/rp-wafer/rp-wafer-firestore"
import {
  deleteRpWaferAwalByMonth,
  subscribeRpWaferAwalByMonth,
  type RpWaferAwalSavedDocument,
} from "@/features/production-flow/data/rp-wafer/rp-wafer-awal-firestore"
import {
  deleteOeeEntryByMonth,
  subscribeOeeEntryByMonth,
  type OeeEntrySavedDocument,
} from "@/features/production-flow/data/oee/oee-entry-firestore"
import {
  deleteOeeCapacityByMonth,
  subscribeOeeCapacityByMonth,
  type OeeCapacitySavedDocument,
} from "@/features/production-flow/data/oee/oee-capacity-firestore"
import {
  deleteOeeMasterCapacityByMonth,
  subscribeOeeMasterCapacityByMonth,
  type OeeMasterCapacitySavedDocument,
} from "@/features/production-flow/data/oee/oee-master-capacity-firestore"
import {
  deleteOeeReportByMonth,
  subscribeOeeReportByMonth,
  type OeeReportSavedDocument,
} from "@/features/production-flow/data/oee/oee-report-firestore"
import {
  deleteDowntimeByMonth,
  subscribeDowntimeByMonth,
  type DowntimeSavedDocument,
} from "@/features/production-flow/data/downtime/downtime-firestore"
import {
  deleteDtOvenByMonth,
  subscribeDtOvenByMonth,
  type DtOvenSavedDocument,
} from "@/features/production-flow/data/downtime-oven/dt-oven-firestore"
import {
  deleteAttendanceByMonth,
  subscribeAttendanceByMonth,
  type AttendanceSavedDocument,
} from "@/features/production-flow/data/attendance/attendance-firestore"
import {
  deleteAttendanceManualByMonth,
  subscribeAttendanceManualByMonth,
  type AttendanceManualSavedDocument,
} from "@/features/production-flow/data/attendance/attendance-manual-firestore"
import {
  deleteEmployeeDatabaseByMonth,
  subscribeEmployeeDatabaseByMonth,
  type EmployeeDatabaseSavedDocument,
} from "@/features/production-flow/data/master/employee-database-firestore"
import {
  deleteMppRencanaByMonth,
  subscribeMppRencanaByMonth,
  type MppRencanaSavedDocument,
} from "@/features/production-flow/data/mpp/mpp-rencana-firestore"
import {
  deleteMppRealByMonth,
  subscribeMppRealByMonth,
  type MppRealSavedDocument,
} from "@/features/production-flow/data/mpp/mpp-real-firestore"
import {
  deleteMppTkByMonth,
  subscribeMppTkByMonth,
  type MppTkSavedDocument,
} from "@/features/production-flow/data/mpp/mpp-tk-firestore"
import { type SanitizedSheetPreview } from "@/features/production-flow/model/xlsx-preview-sanitizer"
import { VirtualizedGrid } from "@/features/production-flow/ui/components/shared/virtualized-grid"
import {
  buildDateFormattedAoA,
  buildExportBaseFilename,
  buildSanitizedCsv,
  computeAutoFitColumnWidths,
  downloadTextFile,
  sanitizeSheetNameForExcel,
  type CellValue,
  type Density,
  type HeaderMode,
  type PreviewTableModel,
} from "@/features/production-flow/ui/lib/shared/dashboard-utils"
import {
  DATE_DISPLAY_MODE_OPTIONS,
  formatDateTimeIndonesia,
  type DateDisplayMode,
} from "@/features/production-flow/ui/lib/shared/date-display"
import { cn } from "@/lib/utils"

type SectionGroupKey = "kehadiran" | "rencana-lhp" | "eepe-bp" | "oee-downtime"

const SECTION_GROUPS: Array<{ key: SectionGroupKey; label: string; sectionKeys: string[] }> = [
  {
    key: "kehadiran",
    label: "Kehadiran & SDM",
    sectionKeys: ["attendance", "attendance-manual", "employee-database", "mpp-rencana", "mpp-real", "mpp-tk"],
  },
  {
    key: "rencana-lhp",
    label: "Rencana & LHP",
    sectionKeys: ["rp-awal", "rp-update", "lhp-input-fg", "lhp-coding-gr", "lhp-input-fg-pershift"],
  },
  {
    key: "eepe-bp",
    label: "EEPE & BP",
    sectionKeys: ["eepe", "eepe-per-gramasi", "eepe-manual", "eepe-manual-pershift", "eepe-manual-ppic-pershift", "bp-rekap-bs", "estimasi-bs"],
  },
  {
    key: "oee-downtime",
    label: "OEE & Downtime",
    sectionKeys: ["oee-entry", "oee-capacity", "oee-master-capacity", "oee-report", "downtime", "downtime-oven"],
  },
]

export function RencanaProduksiDatabaseTab({ projectId, reportMonthKey }: { projectId: string; reportMonthKey: string }) {
  // RP Wafer subscription
  const [rpData, setRpData] = useState<RpWaferSavedDocument | null>(null)
  const [rpSnapshotKey, setRpSnapshotKey] = useState("")
  const [rpAwalData, setRpAwalData] = useState<RpWaferAwalSavedDocument | null>(null)
  const [rpAwalSnapshotKey, setRpAwalSnapshotKey] = useState("")

  // LHP Input FG subscription
  const [lhpData, setLhpData] = useState<LhpInputFgSavedDocument | null>(null)
  const [lhpSnapshotKey, setLhpSnapshotKey] = useState("")
  const [lhpCodingGrData, setLhpCodingGrData] = useState<LhpCodingGrSavedDocument | null>(null)
  const [lhpCodingGrSnapshotKey, setLhpCodingGrSnapshotKey] = useState("")
  const [lhpPershiftData, setLhpPershiftData] = useState<LhpInputFgPershiftSavedDocument | null>(null)
  const [lhpPershiftSnapshotKey, setLhpPershiftSnapshotKey] = useState("")

  // EEPE Pershift Monthly subscription
  const [eepeData, setEepeData] = useState<EepePershiftSavedDocument | null>(null)
  const [eepeSnapshotKey, setEepeSnapshotKey] = useState("")
  const [eepePerGramasiData, setEepePerGramasiData] = useState<EepePerGramasiSavedDocument | null>(null)
  const [eepePerGramasiSnapshotKey, setEepePerGramasiSnapshotKey] = useState("")
  const [eepeManualData, setEepeManualData] = useState<EepeManualSavedDocument | null>(null)
  const [eepeManualSnapshotKey, setEepeManualSnapshotKey] = useState("")
  const [eepeManualPershiftData, setEepeManualPershiftData] = useState<EepeManualPershiftSavedDocument | null>(null)
  const [eepeManualPershiftSnapshotKey, setEepeManualPershiftSnapshotKey] = useState("")
  const [eepeManualPpicPershiftData, setEepeManualPpicPershiftData] = useState<EepeManualPpicPershiftSavedDocument | null>(null)
  const [eepeManualPpicPershiftSnapshotKey, setEepeManualPpicPershiftSnapshotKey] = useState("")

  // BP Rekap BS subscription
  const [bpData, setBpData] = useState<BpRekapBsSavedDocument | null>(null)
  const [bpSnapshotKey, setBpSnapshotKey] = useState("")

  // Estimasi BS subscription
  const [estimasiBsData, setEstimasiBsData] = useState<EstimasiBsSavedDocument | null>(null)
  const [estimasiBsSnapshotKey, setEstimasiBsSnapshotKey] = useState("")

  // OEE Entry subscription
  const [oeeData, setOeeData] = useState<OeeEntrySavedDocument | null>(null)
  const [oeeSnapshotKey, setOeeSnapshotKey] = useState("")

  // OEE Capacity subscription
  const [oeeCapacityData, setOeeCapacityData] = useState<OeeCapacitySavedDocument | null>(null)
  const [oeeCapacitySnapshotKey, setOeeCapacitySnapshotKey] = useState("")

  // OEE Master Capacity subscription
  const [oeeMasterCapacityData, setOeeMasterCapacityData] = useState<OeeMasterCapacitySavedDocument | null>(null)
  const [oeeMasterCapacitySnapshotKey, setOeeMasterCapacitySnapshotKey] = useState("")

  // OEE Report subscription
  const [oeeReportData, setOeeReportData] = useState<OeeReportSavedDocument | null>(null)
  const [oeeReportSnapshotKey, setOeeReportSnapshotKey] = useState("")

  // Attendance subscription
  const [attendanceData, setAttendanceData] = useState<AttendanceSavedDocument | null>(null)
  const [attendanceSnapshotKey, setAttendanceSnapshotKey] = useState("")

  // Attendance Manual subscription
  const [attendanceManualData, setAttendanceManualData] = useState<AttendanceManualSavedDocument | null>(null)
  const [attendanceManualSnapshotKey, setAttendanceManualSnapshotKey] = useState("")

  // Employee Database subscription
  const [employeeDatabaseData, setEmployeeDatabaseData] = useState<EmployeeDatabaseSavedDocument | null>(null)
  const [employeeDatabaseSnapshotKey, setEmployeeDatabaseSnapshotKey] = useState("")

  // MPP Rencana subscription
  const [mppRencanaData, setMppRencanaData] = useState<MppRencanaSavedDocument | null>(null)
  const [mppRencanaSnapshotKey, setMppRencanaSnapshotKey] = useState("")

  // MPP Real subscription
  const [mppRealData, setMppRealData] = useState<MppRealSavedDocument | null>(null)
  const [mppRealSnapshotKey, setMppRealSnapshotKey] = useState("")

  // MPP TK subscription
  const [mppTkData, setMppTkData] = useState<MppTkSavedDocument | null>(null)
  const [mppTkSnapshotKey, setMppTkSnapshotKey] = useState("")

  // Downtime subscription
  const [downtimeData, setDowntimeData] = useState<DowntimeSavedDocument[]>([])
  const [downtimeSnapshotKey, setDowntimeSnapshotKey] = useState("")
  const [selectedDowntimeSheet, setSelectedDowntimeSheet] = useState("")
  const [dtOvenData, setDtOvenData] = useState<DtOvenSavedDocument | null>(null)
  const [dtOvenSnapshotKey, setDtOvenSnapshotKey] = useState("")

  const activeMonthSnapshotKey = reportMonthKey ? `${projectId}:${reportMonthKey}` : ""

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeRpWaferByMonth(
      projectId,
      reportMonthKey,
      (data) => { setRpData(data); setRpSnapshotKey(snapshotKey) },
      () => { setRpData(null); setRpSnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeDtOvenByMonth(
      projectId,
      reportMonthKey,
      (data) => { setDtOvenData(data); setDtOvenSnapshotKey(snapshotKey) },
      () => { setDtOvenData(null); setDtOvenSnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeLhpCodingGrByMonth(
      projectId,
      reportMonthKey,
      (data) => { setLhpCodingGrData(data); setLhpCodingGrSnapshotKey(snapshotKey) },
      () => { setLhpCodingGrData(null); setLhpCodingGrSnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeAttendanceManualByMonth(
      projectId,
      reportMonthKey,
      (data) => { setAttendanceManualData(data); setAttendanceManualSnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeEmployeeDatabaseByMonth(
      projectId,
      reportMonthKey,
      (data) => { setEmployeeDatabaseData(data); setEmployeeDatabaseSnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeMppRencanaByMonth(
      projectId,
      reportMonthKey,
      (data) => { setMppRencanaData(data); setMppRencanaSnapshotKey(snapshotKey) },
      () => { setMppRencanaData(null); setMppRencanaSnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeMppRealByMonth(
      projectId,
      reportMonthKey,
      (data) => { setMppRealData(data); setMppRealSnapshotKey(snapshotKey) },
      () => { setMppRealData(null); setMppRealSnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeMppTkByMonth(
      projectId,
      reportMonthKey,
      (data) => { setMppTkData(data); setMppTkSnapshotKey(snapshotKey) },
      () => { setMppTkData(null); setMppTkSnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeEepePerGramasiMonthlyByMonth(
      projectId,
      reportMonthKey,
      (data) => { setEepePerGramasiData(data); setEepePerGramasiSnapshotKey(snapshotKey) },
      () => { setEepePerGramasiData(null); setEepePerGramasiSnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeEepeManualPpicPershiftMonthlyByMonth(
      projectId,
      reportMonthKey,
      (data) => { setEepeManualPpicPershiftData(data); setEepeManualPpicPershiftSnapshotKey(snapshotKey) },
      () => { setEepeManualPpicPershiftData(null); setEepeManualPpicPershiftSnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeLhpInputFgPershiftByMonth(
      projectId,
      reportMonthKey,
      (data) => { setLhpPershiftData(data); setLhpPershiftSnapshotKey(snapshotKey) },
      () => { setLhpPershiftData(null); setLhpPershiftSnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeEepeManualPershiftMonthlyByMonth(
      projectId,
      reportMonthKey,
      (data) => { setEepeManualPershiftData(data); setEepeManualPershiftSnapshotKey(snapshotKey) },
      () => { setEepeManualPershiftData(null); setEepeManualPershiftSnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeOeeReportByMonth(
      projectId,
      reportMonthKey,
      (data) => { setOeeReportData(data); setOeeReportSnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeOeeEntryByMonth(
      projectId,
      reportMonthKey,
      (data) => { setOeeData(data); setOeeSnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeOeeCapacityByMonth(
      projectId,
      reportMonthKey,
      (data) => { setOeeCapacityData(data); setOeeCapacitySnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeOeeMasterCapacityByMonth(
      projectId,
      reportMonthKey,
      (data) => { setOeeMasterCapacityData(data); setOeeMasterCapacitySnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeRpWaferAwalByMonth(
      projectId,
      reportMonthKey,
      (data) => { setRpAwalData(data); setRpAwalSnapshotKey(snapshotKey) },
      () => { setRpAwalData(null); setRpAwalSnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeLhpInputFgByMonth(
      projectId,
      reportMonthKey,
      (data) => { setLhpData(data); setLhpSnapshotKey(snapshotKey) },
      () => { setLhpData(null); setLhpSnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeEepePershiftMonthlyByMonth(
      projectId,
      reportMonthKey,
      (data) => { setEepeData(data); setEepeSnapshotKey(snapshotKey) },
      () => { setEepeData(null); setEepeSnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeBpRekapBsByMonth(
      projectId,
      reportMonthKey,
      (data) => { setBpData(data); setBpSnapshotKey(snapshotKey) },
      () => { setBpData(null); setBpSnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeEstimasiBsByMonth(
      projectId,
      reportMonthKey,
      (data) => { setEstimasiBsData(data); setEstimasiBsSnapshotKey(snapshotKey) },
      () => { setEstimasiBsData(null); setEstimasiBsSnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeEepeManualMonthlyByMonth(
      projectId,
      reportMonthKey,
      (data) => { setEepeManualData(data); setEepeManualSnapshotKey(snapshotKey) },
      () => { setEepeManualData(null); setEepeManualSnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeAttendanceByMonth(
      projectId,
      reportMonthKey,
      (data) => { setAttendanceData(data); setAttendanceSnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  useEffect(() => {
    if (!reportMonthKey) return () => {}
    const snapshotKey = `${projectId}:${reportMonthKey}`

    const unsub = subscribeDowntimeByMonth(
      projectId,
      reportMonthKey,
      (data) => { setDowntimeData(data); setDowntimeSnapshotKey(snapshotKey) },
      () => { setDowntimeData([]); setDowntimeSnapshotKey(snapshotKey) },
    )
    return unsub
  }, [projectId, reportMonthKey])

  const scopedAttendanceData = attendanceSnapshotKey === activeMonthSnapshotKey ? attendanceData : null
  const scopedAttendanceManualData = attendanceManualSnapshotKey === activeMonthSnapshotKey ? attendanceManualData : null
  const scopedEmployeeDatabaseData = employeeDatabaseSnapshotKey === activeMonthSnapshotKey ? employeeDatabaseData : null
  const scopedMppRencanaData = mppRencanaSnapshotKey === activeMonthSnapshotKey ? mppRencanaData : null
  const scopedMppRealData = mppRealSnapshotKey === activeMonthSnapshotKey ? mppRealData : null
  const scopedMppTkData = mppTkSnapshotKey === activeMonthSnapshotKey ? mppTkData : null
  const scopedRpData = rpSnapshotKey === activeMonthSnapshotKey ? rpData : null
  const scopedRpAwalData = rpAwalSnapshotKey === activeMonthSnapshotKey ? rpAwalData : null
  const scopedLhpData = lhpSnapshotKey === activeMonthSnapshotKey ? lhpData : null
  const scopedLhpCodingGrData = lhpCodingGrSnapshotKey === activeMonthSnapshotKey ? lhpCodingGrData : null
  const scopedEepeData = eepeSnapshotKey === activeMonthSnapshotKey ? eepeData : null
  const scopedEepePerGramasiData = eepePerGramasiSnapshotKey === activeMonthSnapshotKey ? eepePerGramasiData : null
  const scopedEepeManualData = eepeManualSnapshotKey === activeMonthSnapshotKey ? eepeManualData : null
  const scopedEepeManualPershiftData = eepeManualPershiftSnapshotKey === activeMonthSnapshotKey ? eepeManualPershiftData : null
  const scopedEepeManualPpicPershiftData = eepeManualPpicPershiftSnapshotKey === activeMonthSnapshotKey ? eepeManualPpicPershiftData : null
  const scopedBpData = bpSnapshotKey === activeMonthSnapshotKey ? bpData : null
  const scopedEstimasiBsData = estimasiBsSnapshotKey === activeMonthSnapshotKey ? estimasiBsData : null
  const scopedOeeData = oeeSnapshotKey === activeMonthSnapshotKey ? oeeData : null
  const scopedOeeCapacityData = oeeCapacitySnapshotKey === activeMonthSnapshotKey ? oeeCapacityData : null
  const scopedOeeMasterCapacityData = oeeMasterCapacitySnapshotKey === activeMonthSnapshotKey ? oeeMasterCapacityData : null
  const scopedOeeReportData = oeeReportSnapshotKey === activeMonthSnapshotKey ? oeeReportData : null
  const scopedDowntimeData = useMemo(
    () => (downtimeSnapshotKey === activeMonthSnapshotKey ? downtimeData : []),
    [activeMonthSnapshotKey, downtimeData, downtimeSnapshotKey],
  )
  const scopedDtOvenData = dtOvenSnapshotKey === activeMonthSnapshotKey ? dtOvenData : null
  const selectedDowntimeDocument = useMemo(
    () => scopedDowntimeData.find((document) => document.metadata.sheetName === selectedDowntimeSheet) ?? scopedDowntimeData[0] ?? null,
    [scopedDowntimeData, selectedDowntimeSheet],
  )
  const [isExportingAllDowntimeCsv, setIsExportingAllDowntimeCsv] = useState(false)
  const [isExportingAllDowntimeExcel, setIsExportingAllDowntimeExcel] = useState(false)
  const [selectedSectionKey, setSelectedSectionKey] = useState("")
  const [activeSectionGroupKey, setActiveSectionGroupKey] = useState<SectionGroupKey>("kehadiran")

  const handleExportAllDowntimeCsv = useCallback(async () => {
    if (scopedDowntimeData.length === 0 || isExportingAllDowntimeCsv) {
      return
    }

    setIsExportingAllDowntimeCsv(true)
    try {
      for (const document of scopedDowntimeData) {
        const csv = buildSanitizedCsv(document.aoa, "full")
        downloadTextFile(
          `${buildExportBaseFilename(document.metadata.fileName, document.metadata.sheetName)}.csv`,
          `\uFEFF${csv}`,
          "text/csv;charset=utf-8",
        )
        await new Promise<void>((resolve) => {
          window.setTimeout(resolve, 150)
        })
      }

      toast.success("Semua CSV downtime berhasil diexport", {
        description: `${scopedDowntimeData.length} file diproses satu per satu`,
      })
    } finally {
      setIsExportingAllDowntimeCsv(false)
    }
  }, [isExportingAllDowntimeCsv, scopedDowntimeData])

  const handleExportAllDowntimeExcel = useCallback(async () => {
    if (scopedDowntimeData.length === 0 || isExportingAllDowntimeExcel) {
      return
    }

    setIsExportingAllDowntimeExcel(true)
    try {
      for (const document of scopedDowntimeData) {
        const workbook = XLSX.utils.book_new()
        const worksheet = XLSX.utils.aoa_to_sheet(buildDateFormattedAoA(document.aoa, "full"))
        XLSX.utils.book_append_sheet(workbook, worksheet, sanitizeSheetNameForExcel(document.metadata.sheetName))
        XLSX.writeFile(workbook, `${buildExportBaseFilename(document.metadata.fileName, document.metadata.sheetName)}.xlsx`)
        await new Promise<void>((resolve) => {
          window.setTimeout(resolve, 150)
        })
      }

      toast.success("Semua Excel downtime berhasil diexport", {
        description: `${scopedDowntimeData.length} file diproses satu per satu`,
      })
    } finally {
      setIsExportingAllDowntimeExcel(false)
    }
  }, [isExportingAllDowntimeExcel, scopedDowntimeData])

  const rpLoading = Boolean(activeMonthSnapshotKey) && rpSnapshotKey !== activeMonthSnapshotKey
  const rpAwalLoading = Boolean(activeMonthSnapshotKey) && rpAwalSnapshotKey !== activeMonthSnapshotKey
  const lhpLoading = Boolean(activeMonthSnapshotKey) && lhpSnapshotKey !== activeMonthSnapshotKey
  const lhpCodingGrLoading = Boolean(activeMonthSnapshotKey) && lhpCodingGrSnapshotKey !== activeMonthSnapshotKey
  const lhpPershiftLoading = Boolean(activeMonthSnapshotKey) && lhpPershiftSnapshotKey !== activeMonthSnapshotKey
  const eepeLoading = Boolean(activeMonthSnapshotKey) && eepeSnapshotKey !== activeMonthSnapshotKey
  const eepePerGramasiLoading = Boolean(activeMonthSnapshotKey) && eepePerGramasiSnapshotKey !== activeMonthSnapshotKey
  const eepeManualLoading = Boolean(activeMonthSnapshotKey) && eepeManualSnapshotKey !== activeMonthSnapshotKey
  const eepeManualPershiftLoading = Boolean(activeMonthSnapshotKey) && eepeManualPershiftSnapshotKey !== activeMonthSnapshotKey
  const eepeManualPpicPershiftLoading = Boolean(activeMonthSnapshotKey) && eepeManualPpicPershiftSnapshotKey !== activeMonthSnapshotKey
  const bpLoading = Boolean(activeMonthSnapshotKey) && bpSnapshotKey !== activeMonthSnapshotKey
  const estimasiBsLoading = Boolean(activeMonthSnapshotKey) && estimasiBsSnapshotKey !== activeMonthSnapshotKey
  const oeeLoading = Boolean(activeMonthSnapshotKey) && oeeSnapshotKey !== activeMonthSnapshotKey
  const oeeCapacityLoading = Boolean(activeMonthSnapshotKey) && oeeCapacitySnapshotKey !== activeMonthSnapshotKey
  const oeeMasterCapacityLoading = Boolean(activeMonthSnapshotKey) && oeeMasterCapacitySnapshotKey !== activeMonthSnapshotKey
  const oeeReportLoading = Boolean(activeMonthSnapshotKey) && oeeReportSnapshotKey !== activeMonthSnapshotKey
  const attendanceLoading = Boolean(activeMonthSnapshotKey) && attendanceSnapshotKey !== activeMonthSnapshotKey
  const attendanceManualLoading = Boolean(activeMonthSnapshotKey) && attendanceManualSnapshotKey !== activeMonthSnapshotKey
  const downtimeLoading = Boolean(activeMonthSnapshotKey) && downtimeSnapshotKey !== activeMonthSnapshotKey
  const dtOvenLoading = Boolean(activeMonthSnapshotKey) && dtOvenSnapshotKey !== activeMonthSnapshotKey
  const mppRencanaLoading = Boolean(activeMonthSnapshotKey) && mppRencanaSnapshotKey !== activeMonthSnapshotKey
  const mppRealLoading = Boolean(activeMonthSnapshotKey) && mppRealSnapshotKey !== activeMonthSnapshotKey
  const mppTkLoading = Boolean(activeMonthSnapshotKey) && mppTkSnapshotKey !== activeMonthSnapshotKey

  const isLoading = attendanceLoading || attendanceManualLoading || rpLoading || rpAwalLoading || lhpLoading || lhpCodingGrLoading || lhpPershiftLoading || eepeLoading || eepePerGramasiLoading || eepeManualLoading || eepeManualPershiftLoading || eepeManualPpicPershiftLoading || bpLoading || estimasiBsLoading || oeeLoading || oeeCapacityLoading || oeeMasterCapacityLoading || oeeReportLoading || downtimeLoading || dtOvenLoading || mppRencanaLoading || mppRealLoading || mppTkLoading

  const scopedLhpPershiftData = lhpPershiftSnapshotKey === activeMonthSnapshotKey ? lhpPershiftData : null

  const visibleSections = [
    scopedAttendanceData
      ? {
          key: "attendance",
          label: "Attendance",
          savedData: scopedAttendanceData,
          onDelete: () => deleteAttendanceByMonth(projectId, reportMonthKey),
          deleteTitle: "Hapus Data Attendance?",
        }
      : null,
    scopedAttendanceManualData
      ? {
          key: "attendance-manual",
          label: "Attendance Manual",
          savedData: scopedAttendanceManualData,
          onDelete: () => deleteAttendanceManualByMonth(projectId, reportMonthKey),
          deleteTitle: "Hapus Data Attendance Manual?",
          renderCard: () => (
            <AttendanceManualDatabaseCard
              label="Attendance Manual"
              savedData={scopedAttendanceManualData}
              onDelete={() => deleteAttendanceManualByMonth(projectId, reportMonthKey)}
              deleteTitle="Hapus Data Attendance Manual?"
            />
          ),
        }
      : null,
    scopedEmployeeDatabaseData
      ? {
          key: "employee-database",
          label: "Employee Database",
          savedData: scopedEmployeeDatabaseData,
          onDelete: () => deleteEmployeeDatabaseByMonth(projectId, reportMonthKey),
          deleteTitle: "Hapus Data Employee Database?",
        }
      : null,
    scopedMppRencanaData
      ? {
          key: "mpp-rencana",
          label: "MPP Rencana",
          savedData: scopedMppRencanaData,
          onDelete: () => deleteMppRencanaByMonth(projectId, reportMonthKey),
          deleteTitle: "Hapus Data MPP Rencana?",
        }
      : null,
    scopedMppRealData
      ? {
          key: "mpp-real",
          label: "MPP Real",
          savedData: scopedMppRealData,
          onDelete: () => deleteMppRealByMonth(projectId, reportMonthKey),
          deleteTitle: "Hapus Data MPP Real?",
        }
      : null,
    scopedMppTkData
      ? {
          key: "mpp-tk",
          label: "MPP TK",
          savedData: scopedMppTkData,
          onDelete: () => deleteMppTkByMonth(projectId, reportMonthKey),
          deleteTitle: "Hapus Data MPP TK?",
        }
      : null,
    scopedRpAwalData
      ? {
          key: "rp-awal",
          label: "Rencana Produksi (RP Awal)",
          savedData: scopedRpAwalData,
          onDelete: () => deleteRpWaferAwalByMonth(projectId, reportMonthKey),
          deleteTitle: "Hapus Data Rencana Produksi RP Awal?",
          colorized: true,
        }
      : null,
    scopedRpData
      ? {
          key: "rp-update",
          label: "Rencana Produksi (RP Update)",
          savedData: scopedRpData,
          onDelete: () => deleteRpWaferByMonth(projectId, reportMonthKey),
          deleteTitle: "Hapus Data Rencana Produksi RP Update?",
          colorized: true,
        }
      : null,
    scopedLhpData
      ? {
          key: "lhp-input-fg",
          label: "LHP Input FG",
          savedData: scopedLhpData,
          onDelete: () => deleteLhpInputFgByMonth(projectId, reportMonthKey),
          deleteTitle: "Hapus Data LHP Input FG?",
          colorized: true,
        }
      : null,
    scopedLhpCodingGrData
      ? {
          key: "lhp-coding-gr",
          label: "LHP Coding GR",
          savedData: scopedLhpCodingGrData,
          onDelete: () => deleteLhpCodingGrByMonth(projectId, reportMonthKey),
          deleteTitle: "Hapus Data LHP Coding GR?",
        }
      : null,
    scopedLhpPershiftData
      ? {
          key: "lhp-input-fg-pershift",
          label: "LHP Input FG Pershift",
          savedData: scopedLhpPershiftData,
          onDelete: () => deleteLhpInputFgPershiftByMonth(projectId, reportMonthKey),
          deleteTitle: "Hapus Data LHP Input FG Pershift?",
          colorized: true,
        }
      : null,
    scopedEepeData
      ? {
          key: "eepe",
          label: "EEPE",
          savedData: scopedEepeData,
          onDelete: () => deleteEepePershiftMonthlyByMonth(projectId, reportMonthKey),
          deleteTitle: "Hapus Data EEPE?",
          colorized: true,
        }
      : null,
    scopedEepePerGramasiData
      ? {
          key: "eepe-per-gramasi",
          label: "EEPE Per Gramasi",
          savedData: scopedEepePerGramasiData,
          onDelete: () => deleteEepePerGramasiMonthlyByMonth(projectId, reportMonthKey),
          deleteTitle: "Hapus Data EEPE Per Gramasi?",
          colorized: true,
        }
      : null,
    scopedEepeManualData
      ? {
          key: "eepe-manual",
          label: "EEPE Manual",
          savedData: scopedEepeManualData,
          onDelete: () => deleteEepeManualMonthlyByMonth(projectId, reportMonthKey),
          deleteTitle: "Hapus Data EEPE Manual?",
          colorized: true,
        }
      : null,
    scopedEepeManualPershiftData
      ? {
          key: "eepe-manual-pershift",
          label: "EEPE Manual (Pershift)",
          savedData: scopedEepeManualPershiftData,
          onDelete: () => deleteEepeManualPershiftMonthlyByMonth(projectId, reportMonthKey),
          deleteTitle: "Hapus Data EEPE Manual (Pershift)?",
          colorized: true,
        }
      : null,
    scopedEepeManualPpicPershiftData
      ? {
          key: "eepe-manual-ppic-pershift",
          label: "EEPE Pershift PPIC",
          savedData: scopedEepeManualPpicPershiftData,
          onDelete: () => deleteEepeManualPpicPershiftMonthlyByMonth(projectId, reportMonthKey),
          deleteTitle: "Hapus Data EEPE Pershift PPIC?",
          colorized: true,
        }
      : null,
    scopedBpData
      ? {
          key: "bp-rekap-bs",
          label: "BP Rekap BS",
          savedData: scopedBpData,
          onDelete: () => deleteBpRekapBsByMonth(projectId, reportMonthKey),
          deleteTitle: "Hapus Data BP Rekap BS?",
          colorized: true,
          canHideEmptyRows: true,
        }
      : null,
    scopedEstimasiBsData
      ? {
          key: "estimasi-bs",
          label: "Estimasi BS",
          savedData: scopedEstimasiBsData,
          onDelete: () => deleteEstimasiBsByMonth(projectId, reportMonthKey),
          deleteTitle: "Hapus Data Estimasi BS?",
        }
      : null,
    scopedOeeData
      ? {
          key: "oee-entry",
          label: "OEE Entry",
          savedData: scopedOeeData,
          onDelete: () => deleteOeeEntryByMonth(projectId, reportMonthKey),
          deleteTitle: "Hapus Data OEE Entry?",
        }
      : null,
    scopedOeeCapacityData
      ? {
          key: "oee-capacity",
          label: "OEE Capacity",
          savedData: scopedOeeCapacityData,
          onDelete: () => deleteOeeCapacityByMonth(projectId, reportMonthKey),
          deleteTitle: "Hapus Data OEE Capacity?",
        }
      : null,
    scopedOeeMasterCapacityData
      ? {
          key: "oee-master-capacity",
          label: "OEE Master Capacity",
          savedData: scopedOeeMasterCapacityData,
          onDelete: () => deleteOeeMasterCapacityByMonth(projectId, reportMonthKey),
          deleteTitle: "Hapus Data OEE Master Capacity?",
        }
      : null,
    scopedOeeReportData
      ? {
          key: "oee-report",
          label: "OEE Report",
          savedData: scopedOeeReportData,
          onDelete: () => deleteOeeReportByMonth(projectId, reportMonthKey),
          deleteTitle: "Hapus Data OEE Report?",
        }
      : null,
    selectedDowntimeDocument
      ? {
          key: "downtime",
          label: "Downtime",
          savedData: selectedDowntimeDocument,
          onDelete: () => deleteDowntimeByMonth(projectId, reportMonthKey, selectedDowntimeDocument.metadata.sheetName),
          deleteTitle: `Hapus Data Downtime ${selectedDowntimeDocument.metadata.sheetName}?`,
          extraControls:
            scopedDowntimeData.length > 1 ? (
              <div className="space-y-1 sm:col-span-2 lg:col-span-1">
                <Label className="text-xs">Sheet Downtime</Label>
                <Select value={selectedDowntimeDocument.metadata.sheetName} onValueChange={setSelectedDowntimeSheet}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="Pilih sheet" />
                  </SelectTrigger>
                  <SelectContent>
                    {scopedDowntimeData.map((document) => (
                      <SelectItem key={document.metadata.sheetName} value={document.metadata.sheetName}>
                        {document.metadata.sheetName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null,
          extraActionButtons: (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExportAllDowntimeCsv}
                disabled={isExportingAllDowntimeCsv || scopedDowntimeData.length === 0}
                className="h-8 gap-1.5 px-2 sm:px-3"
              >
                {isExportingAllDowntimeCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                <span className="text-xs">All CSV</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExportAllDowntimeExcel}
                disabled={isExportingAllDowntimeExcel || scopedDowntimeData.length === 0}
                className="h-8 gap-1.5 px-2 sm:px-3"
              >
                {isExportingAllDowntimeExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
                <span className="text-xs">All Excel</span>
              </Button>
            </>
          ),
        }
      : null,
    scopedDtOvenData
      ? {
          key: "downtime-oven",
          label: "Downtime Oven",
          savedData: scopedDtOvenData,
          onDelete: () => deleteDtOvenByMonth(projectId, reportMonthKey),
          deleteTitle: "Hapus Data Downtime Oven?",
        }
      : null,
  ] as Array<DatabaseSectionConfig | null>

  const availableSections = visibleSections.filter((section): section is DatabaseSectionConfig => section !== null)
  const availableSectionGroups = SECTION_GROUPS.map((group) => ({
    ...group,
    sections: availableSections.filter((section) => group.sectionKeys.includes(section.key)),
  })).filter((group) => group.sections.length > 0)
  const activeSectionGroup = availableSectionGroups.find((group) => group.key === activeSectionGroupKey) ?? availableSectionGroups[0] ?? null
  const groupSections = activeSectionGroup?.sections ?? []

  const activeSectionIndex = groupSections.findIndex((section) => section.key === selectedSectionKey)
  const activeSection = activeSectionIndex >= 0 ? groupSections[activeSectionIndex] : groupSections[0] ?? null

  useEffect(() => {
    if (availableSections.length === 0) {
      if (selectedSectionKey) {
        setSelectedSectionKey("")
      }
      return
    }

    if (!availableSections.some((section) => section.key === selectedSectionKey)) {
      setSelectedSectionKey(availableSections[0]?.key ?? "")
    }
  }, [availableSections, selectedSectionKey])

  useEffect(() => {
    const selectedGroup = SECTION_GROUPS.find((group) => group.sectionKeys.includes(selectedSectionKey))
    if (selectedGroup && selectedGroup.key !== activeSectionGroupKey) {
      setActiveSectionGroupKey(selectedGroup.key)
    }
  }, [activeSectionGroupKey, selectedSectionKey])

  function handleSectionGroupChange(value: string) {
    const nextGroup = availableSectionGroups.find((group) => group.key === value)
    if (!nextGroup) return

    setActiveSectionGroupKey(nextGroup.key)
    setSelectedSectionKey(nextGroup.sections[0]?.key ?? "")
  }

  function handleSelectPreviousSection() {
    if (groupSections.length <= 1 || activeSectionIndex <= 0) {
      return
    }

    setSelectedSectionKey(groupSections[activeSectionIndex - 1]?.key ?? groupSections[0]?.key ?? "")
  }

  function handleSelectNextSection() {
    if (groupSections.length <= 1 || activeSectionIndex < 0 || activeSectionIndex >= groupSections.length - 1) {
      return
    }

    setSelectedSectionKey(groupSections[activeSectionIndex + 1]?.key ?? groupSections[groupSections.length - 1]?.key ?? "")
  }

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16 sm:py-20">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            <p className="text-sm text-muted-foreground">Memuat data dari database...</p>
          </div>
        </CardContent>
      </Card>
    )
  }

  if (availableSections.length === 0) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16 sm:py-20">
          <div className="flex flex-col items-center gap-4 text-center">
            <Database className="h-12 w-12 text-muted-foreground/50" />
            <div className="space-y-1.5">
              <p className="text-base font-medium text-muted-foreground">Belum ada data tersimpan</p>
              <p className="max-w-xs text-sm text-muted-foreground/70">
                Upload file di tab &ldquo;Input&rdquo;, lalu simpan ke database dari preview.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      <Card>
        <CardContent className="space-y-3 p-3 sm:p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1">
              <p className="text-sm font-medium">Rekap Data</p>
              <p className="text-xs text-muted-foreground">Pilih kategori, lalu pilih section data yang ingin ditampilkan.</p>
            </div>
            <Badge variant="secondary" className="w-fit text-[10px] sm:text-xs">
              {availableSections.length} section
            </Badge>
          </div>

          <div className="sm:hidden">
            <Select value={activeSectionGroup?.key ?? ""} onValueChange={handleSectionGroupChange}>
              <SelectTrigger className="w-full text-xs">
                <SelectValue placeholder="Pilih kategori rekap" />
              </SelectTrigger>
              <SelectContent>
                {availableSectionGroups.map((group) => (
                  <SelectItem key={group.key} value={group.key}>
                    {group.label} ({group.sections.length})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="hidden sm:block">
            <Tabs value={activeSectionGroup?.key ?? ""} onValueChange={handleSectionGroupChange}>
              <TabsList className="flex h-auto w-full justify-start gap-2 overflow-x-auto rounded-lg bg-muted/60 p-1">
                {availableSectionGroups.map((group) => (
                  <TabsTrigger key={group.key} value={group.key} className="h-9 whitespace-nowrap rounded-md px-3 text-xs md:text-sm">
                    {group.label}
                    <Badge variant="outline" className="ml-1.5 text-[10px]">
                      {group.sections.length}
                    </Badge>
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>
        </CardContent>
      </Card>

      {activeSectionGroup && groupSections.length > 0 ? (
        <Card>
          <CardContent className="space-y-3 p-3 sm:p-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-1">
                <p className="text-sm font-medium">{activeSectionGroup.label}</p>
                <p className="text-xs text-muted-foreground">{groupSections.length} section tersedia di kategori ini.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleSelectPreviousSection}
                  disabled={activeSectionIndex <= 0}
                  className="h-8 px-3 text-xs"
                >
                  Prev
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleSelectNextSection}
                  disabled={activeSectionIndex < 0 || activeSectionIndex >= groupSections.length - 1}
                  className="h-8 px-3 text-xs"
                >
                  Next
                </Button>
              </div>
            </div>

            <div className="sm:hidden">
              <Select value={activeSection?.key ?? ""} onValueChange={setSelectedSectionKey}>
                <SelectTrigger className="w-full text-xs">
                  <SelectValue placeholder="Pilih section rekap" />
                </SelectTrigger>
                <SelectContent>
                  {groupSections.map((section) => (
                    <SelectItem key={section.key} value={section.key}>
                      {section.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="hidden sm:block">
              <Tabs value={activeSection?.key ?? ""} onValueChange={setSelectedSectionKey}>
                <TabsList className="flex h-auto w-full justify-start gap-2 overflow-x-auto rounded-lg bg-muted/60 p-1">
                  {groupSections.map((section) => (
                    <TabsTrigger key={section.key} value={section.key} className="h-9 whitespace-nowrap rounded-md px-3 text-xs md:text-sm">
                      {section.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {groupSections.map((section) => (
        <div key={section.key} className={cn(activeSection?.key === section.key ? "" : "hidden")} aria-hidden={activeSection?.key !== section.key}>
          {section.renderCard ? section.renderCard() : (
            <DatabasePresetCard
              label={section.label}
              savedData={section.savedData}
              onDelete={section.onDelete}
              deleteTitle={section.deleteTitle}
              colorized={section.colorized}
              canHideEmptyRows={section.canHideEmptyRows}
              extraControls={section.extraControls}
              extraActionButtons={section.extraActionButtons}
            />
          )}
        </div>
      ))}
    </div>
  )
}

interface DatabaseSectionConfig {
  key: string
  label: string
  savedData: DatabasePresetCardData
  onDelete: () => Promise<{ error: string | null }>
  deleteTitle: string
  colorized?: boolean
  canHideEmptyRows?: boolean
  extraControls?: ReactNode
  extraActionButtons?: ReactNode
  renderCard?: () => ReactNode
}

// ---------------------------------------------------------------------------
// Shared Card for displaying saved preset data from Firestore
// ---------------------------------------------------------------------------

/** Filter out data rows based on empty-row and/or display-mode criteria. */
function filterDataRows(
  aoa: (string | number | null)[][],
  headerRowCount: number,
  metaColCount: number,
  hideEmpty: boolean,
  displayMode: "all" | "values" | "percent",
  sectionModeLine: "all" | "total" | "gramasi",
  sectionModeTotal: "all" | "total" | "gramasi",
): (string | number | null)[][] {
  return aoa.filter((row, rowIdx) => {
    if (rowIdx < headerRowCount) return true
    if (!row) return false
    const isTotalBlock = String(row[0] ?? "").trim() === "TOTAL"
    const isPersentase = String(row[1] ?? "").trim() === "%"
    const infoVal = String(row[2] ?? "").trim()
    const sectionMode = isTotalBlock ? sectionModeTotal : sectionModeLine
    // Display mode filtering (applies to all rows including TOTAL block)
    if (displayMode === "values" && isPersentase) return false
    if (displayMode === "percent" && !isPersentase) return false
    // Section filtering (Total vs Per Gramasi)
    if (sectionMode === "total" && infoVal === "Per Gramasi") return false
    if (sectionMode === "gramasi" && infoVal === "Total") return false
    if (hideEmpty) {
      for (let c = metaColCount; c < row.length; c += 1) {
        const v = row[c]
        if (v !== null && v !== undefined && v !== "" && v !== 0) return true
      }
      return false
    }
    return true
  })
}

interface DatabasePresetCardData {
  aoa: (string | number | null)[][]
  metadata: {
    fileName: string
    monthKey: string | null
    weekMode?: string
    rowCount: number
    colCount: number
    sheetName: string
  }
  savedAt: Date | null
  savedBy: { uid: string; fullName?: string } | null
}

interface DatabasePresetCardProps {
  label: string
  savedData: DatabasePresetCardData
  onDelete: () => Promise<{ error: string | null }>
  deleteTitle: string
  /** Apply period/YTD/GRAND column tinting and header row highlighting (RP & LHP only). */
  colorized?: boolean
  /** Show a toggle to hide rows where all data columns are empty (BP Rekap BS). */
  canHideEmptyRows?: boolean
  extraControls?: ReactNode
  extraActionButtons?: ReactNode
}

function DatabasePresetCard({ label, savedData, onDelete, deleteTitle, colorized, canHideEmptyRows, extraControls, extraActionButtons }: DatabasePresetCardProps) {
  const [isDeleting, setIsDeleting] = useState(false)
  const [density, setDensity] = useState<Density>("compact")
  const [headerMode, setHeaderMode] = useState<HeaderMode>("excel")
  const [dateDisplayMode, setDateDisplayMode] = useState<DateDisplayMode>("full")
  const [jumpRowInput, setJumpRowInput] = useState("")
  const [jumpColInput, setJumpColInput] = useState("")
  const [columnWidths, setColumnWidths] = useState<number[]>([])
  const [isAutoFitting, setIsAutoFitting] = useState(false)
  const [isExportingCsv, setIsExportingCsv] = useState(false)
  const [isExportingExcel, setIsExportingExcel] = useState(false)
  const [hideEmptyRows, setHideEmptyRows] = useState(false)
  const [displayMode, setDisplayMode] = useState<"all" | "values" | "percent">("all")
  const [sectionModeLine, setSectionModeLine] = useState<"all" | "total" | "gramasi">("all")
  const [sectionModeTotal, setSectionModeTotal] = useState<"all" | "total" | "gramasi">("all")

  const meta = savedData.metadata

  const dbPreview = useMemo((): SanitizedSheetPreview | null => {
    if (savedData.aoa.length === 0) return null
    const maxRow = savedData.aoa.length
    const maxCol = savedData.aoa[0].length
    const ws = XLSX.utils.aoa_to_sheet(savedData.aoa)
    return {
      sheetName: meta.sheetName || "Database",
      worksheet: ws,
      visibleRows: Array.from({ length: maxRow }, (_, i) => i),
      visibleCols: Array.from({ length: maxCol }, (_, i) => i),
      report: {
        sheetName: meta.sheetName || "Database",
        sourceMaxRow: maxRow,
        sourceMaxCol: maxCol,
        effectiveMaxRow: maxRow,
        hiddenRowsSkipped: 0,
        hiddenColsSkipped: 0,
        rowsWritten: maxRow,
        colsWritten: maxCol,
        emptyRowsDropped: 0,
        errorCellsBlanked: 0,
        cellsWrittenNonEmpty: savedData.aoa.reduce((sum, row) => sum + row.filter((c) => c !== null && c !== "").length, 0),
        formulaCellsWithoutCachedValue: 0,
      },
    }
  }, [savedData, meta.sheetName])

  const dbTableModel = useMemo((): PreviewTableModel | null => {
    if (savedData.aoa.length === 0) return null
    return {
      aoa: savedData.aoa as CellValue[][],
      rowPosByActual: new Map(savedData.aoa.map((_, i) => [i, i])),
      colPosByActual: new Map(savedData.aoa[0].map((_, i) => [i, i])),
    }
  }, [savedData])

  // ---------------------------------------------------------------------------
  // Hide empty rows & show/hide Persentase (BP Rekap BS only)
  // ---------------------------------------------------------------------------
  const { filteredDbPreview, hiddenRowCount } = useMemo(() => {
    const needsFilter = canHideEmptyRows && (hideEmptyRows || displayMode !== "all" || sectionModeLine !== "all" || sectionModeTotal !== "all")
    if (!needsFilter || !dbPreview) {
      return { filteredDbPreview: dbPreview, hiddenRowCount: 0 }
    }
    const aoa = savedData.aoa
    const headerRowCount = 3
    const metaColCount = 4
    const excludedRows = new Set<number>()
    for (let r = headerRowCount; r < aoa.length; r += 1) {
      const row = aoa[r]
      if (!row) { excludedRows.add(r); continue }
      const isTotalBlock = String(row[0] ?? "").trim() === "TOTAL"
      const isPersentase = String(row[1] ?? "").trim() === "%"
      const infoVal = String(row[2] ?? "").trim()
      const sectionMode = isTotalBlock ? sectionModeTotal : sectionModeLine
      if (displayMode === "values" && isPersentase) {
        excludedRows.add(r)
        continue
      }
      if (displayMode === "percent" && !isPersentase) {
        excludedRows.add(r)
        continue
      }
      if (sectionMode === "total" && infoVal === "Per Gramasi") {
        excludedRows.add(r)
        continue
      }
      if (sectionMode === "gramasi" && infoVal === "Total") {
        excludedRows.add(r)
        continue
      }
      if (hideEmptyRows) {
        let hasValue = false
        for (let c = metaColCount; c < row.length; c += 1) {
          const v = row[c]
          if (v !== null && v !== undefined && v !== "" && v !== 0) {
            hasValue = true
            break
          }
        }
        if (!hasValue) excludedRows.add(r)
      }
    }
    if (excludedRows.size === 0) {
      return { filteredDbPreview: dbPreview, hiddenRowCount: 0 }
    }
    const filteredVisibleRows = dbPreview.visibleRows.filter((r) => !excludedRows.has(r))
    return {
      filteredDbPreview: { ...dbPreview, visibleRows: filteredVisibleRows },
      hiddenRowCount: excludedRows.size,
    }
  }, [hideEmptyRows, displayMode, sectionModeLine, sectionModeTotal, canHideEmptyRows, dbPreview, savedData.aoa])

  // Auto-fit column widths when data loads or changes
  useEffect(() => {
    if (!dbPreview || !dbTableModel) return
    let cancelled = false
    computeAutoFitColumnWidths(dbPreview, dbTableModel, density, () => {}, headerMode, dateDisplayMode).then((widths) => {
      if (!cancelled) setColumnWidths(widths)
    })
    return () => { cancelled = true }
  }, [dateDisplayMode, dbPreview, dbTableModel, density, headerMode])

  // ---------------------------------------------------------------------------
  // Colorized grid callbacks (RP Wafer & LHP only)
  // ---------------------------------------------------------------------------
  const aoa = savedData.aoa

  const colorizedGetRowClassName = useCallback(
    (rowIndex: number): string => {
      if (!colorized) return ""
      if (rowIndex <= 1) return "bg-primary/5"
      if (rowIndex === 2) return "bg-primary/10 font-medium"
      const firstCell = aoa[rowIndex]?.[0]
      if (typeof firstCell === "string") {
        if (firstCell === "TOTAL") return "bg-blue-200 dark:bg-blue-900/60 font-semibold"
        if (firstCell.startsWith("TOTAL LINE")) return "bg-blue-100 dark:bg-blue-900/40 font-medium"
      }
      return ""
    },
    [colorized, aoa],
  )

  const colorizedGetCellClassName = useCallback(
    (_rowIndex: number, colIndex: number): string => {
      if (!colorized) return ""
      const headerVal = aoa[0]?.[colIndex]
      if (typeof headerVal !== "string") return ""
      if (/^P[1-5]$/.test(headerVal)) return "bg-blue-50/70 dark:bg-blue-950/20"
      if (headerVal.startsWith("YTD")) return "bg-green-50/70 dark:bg-green-950/20"
      if (headerVal === "GRAND") return "bg-amber-50/70 dark:bg-amber-950/20"
      return ""
    },
    [colorized, aoa],
  )

  if (!dbPreview || !dbTableModel) return null

  const savedAtLabel = savedData.savedAt ? formatDateTimeIndonesia(savedData.savedAt) : "-"
  const savedByLabel = savedData.savedBy?.fullName ?? savedData.savedBy?.uid ?? "-"

  async function handleAutoFit() {
    setIsAutoFitting(true)
    await new Promise((r) => setTimeout(r, 50))
    const widths = await computeAutoFitColumnWidths(dbPreview!, dbTableModel, density, () => {}, headerMode, dateDisplayMode)
    setColumnWidths(widths)
    setIsAutoFitting(false)
  }

  async function handleExportCsv() {
    if (!dbTableModel) return
    setIsExportingCsv(true)
    await new Promise((r) => setTimeout(r, 50))
    const sourceAoa = hideEmptyRows || displayMode !== "all" || sectionModeLine !== "all" || sectionModeTotal !== "all"
      ? filterDataRows(dbTableModel.aoa as (string | number | null)[][], 3, 4, hideEmptyRows && !!canHideEmptyRows, displayMode, sectionModeLine, sectionModeTotal)
      : dbTableModel.aoa
    const csv = buildSanitizedCsv(sourceAoa, dateDisplayMode)
    downloadTextFile(buildExportBaseFilename(meta.fileName, meta.sheetName) + ".csv", `\uFEFF${csv}`, "text/csv;charset=utf-8")
    setIsExportingCsv(false)
    toast.success("CSV berhasil di-export")
  }

  async function handleExportExcel() {
    if (!dbTableModel) return
    setIsExportingExcel(true)
    await new Promise((r) => setTimeout(r, 50))
    const sourceAoa = hideEmptyRows || displayMode !== "all" || sectionModeLine !== "all" || sectionModeTotal !== "all"
      ? filterDataRows(dbTableModel.aoa as (string | number | null)[][], 3, 4, hideEmptyRows && !!canHideEmptyRows, displayMode, sectionModeLine, sectionModeTotal)
      : dbTableModel.aoa
    const wb = XLSX.utils.book_new()
    const exportAoa = buildDateFormattedAoA(sourceAoa, dateDisplayMode)
    const ws = XLSX.utils.aoa_to_sheet(exportAoa)

    if (colorized) {
      const rows = exportAoa.length
      const cols = exportAoa[0]?.length ?? 0
      const border = {
        top: { style: "thin" as const, color: { rgb: "B0B0B0" } },
        bottom: { style: "thin" as const, color: { rgb: "B0B0B0" } },
        left: { style: "thin" as const, color: { rgb: "B0B0B0" } },
        right: { style: "thin" as const, color: { rgb: "B0B0B0" } },
      }
      const headerFont = { bold: true, sz: 10, color: { rgb: "1E3A5F" } }
      const centerAlign = { horizontal: "center" as const, vertical: "center" as const, wrapText: true }
      const fillHeaderL = { fgColor: { rgb: "EBF5FF" } }
      const fillHeaderM = { fgColor: { rgb: "DBEAFE" } }
      const fillSubtotal = { fgColor: { rgb: "DBEAFE" } }
      const fillTotal = { fgColor: { rgb: "BFDBFE" } }
      const fillPeriod = { fgColor: { rgb: "EFF6FF" } }
      const fillYtd = { fgColor: { rgb: "F0FDF4" } }
      const fillGrand = { fgColor: { rgb: "FFFBEB" } }

      for (let r = 0; r < rows; r += 1) {
        const firstCell = String(sourceAoa[r]?.[0] ?? "")
        const isTotalRow = firstCell === "TOTAL"
        const isSubtotalRow = firstCell.startsWith("TOTAL LINE")

        for (let c = 0; c < cols; c += 1) {
          const ref = XLSX.utils.encode_cell({ r, c })
          if (!ws[ref]) ws[ref] = { t: "s", v: "" }

          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const s: Record<string, any> = { border }

          if (r <= 1) {
            s.fill = fillHeaderL
            s.font = headerFont
            s.alignment = centerAlign
          } else if (r === 2) {
            s.fill = fillHeaderM
            s.font = headerFont
            s.alignment = centerAlign
          } else if (isTotalRow) {
            s.fill = fillTotal
            s.font = { bold: true, sz: 10 }
          } else if (isSubtotalRow) {
            s.fill = fillSubtotal
            s.font = { bold: true, sz: 10 }
          }

          const headerVal = sourceAoa[0]?.[c]
          if (typeof headerVal === "string") {
            if (/^P[1-5]$/.test(headerVal)) s.fill = fillPeriod
            else if (headerVal.startsWith("YTD")) s.fill = fillYtd
            else if (headerVal === "GRAND") s.fill = fillGrand

            if (r <= 2) {
              s.font = headerFont
              s.alignment = centerAlign
            }
          }

          ws[ref].s = s
        }
      }

      const colInfos: XLSX.ColInfo[] = []
      for (let c = 0; c < cols; c += 1) {
        let max = 8
        for (let r = 0; r < rows; r += 1) {
          const len = String(exportAoa[r]?.[c] ?? "").length
          if (len + 2 > max) max = len + 2
        }
        colInfos.push({ wch: Math.min(max, 40) })
      }
      ws["!cols"] = colInfos
      ws["!freeze"] = { xSplit: 0, ySplit: 3 }
    }

    XLSX.utils.book_append_sheet(wb, ws, sanitizeSheetNameForExcel(meta.sheetName))
    XLSX.writeFile(wb, buildExportBaseFilename(meta.fileName, meta.sheetName) + ".xlsx")
    setIsExportingExcel(false)
    toast.success("Excel berhasil di-export")
  }

  async function handleDelete() {
    setIsDeleting(true)
    const { error } = await onDelete()
    setIsDeleting(false)
    if (error) {
      toast.error("Gagal menghapus data", { description: error })
    } else {
      toast.success("Data berhasil dihapus dari database")
    }
  }

  return (
    <Card>
      <CardHeader className="space-y-3 pb-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <CardTitle className="break-words text-sm leading-snug sm:text-base lg:text-lg">{label}</CardTitle>
            <CardDescription className="break-words text-[11px] leading-relaxed sm:text-xs">
              {meta.fileName ? <>{meta.fileName} &mdash; </> : null}Disimpan {savedAtLabel} oleh {savedByLabel}
            </CardDescription>
          </div>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" size="sm" disabled={isDeleting} className="h-8 w-full shrink-0 gap-1.5 text-xs sm:w-auto">
                {isDeleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                Hapus
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="mx-4 max-w-[calc(100vw-2rem)] sm:mx-auto sm:max-w-lg">
              <AlertDialogHeader>
                <AlertDialogTitle>{deleteTitle}</AlertDialogTitle>
                <AlertDialogDescription>
                  Data yang tersimpan di database akan dihapus secara permanen. Tindakan ini tidak dapat dibatalkan.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Batal</AlertDialogCancel>
                <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                  Ya, Hapus
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>

        <div className="flex flex-wrap gap-1 sm:gap-1.5">
          {meta.monthKey ? <Badge variant="secondary" className="text-[10px] sm:text-xs">{meta.monthKey}</Badge> : null}
          {meta.weekMode ? <Badge variant="secondary" className="text-[10px] sm:text-xs">{meta.weekMode === "auto" ? "Auto" : "Custom"}</Badge> : null}
          <Badge variant="outline" className="text-[10px] sm:text-xs">{meta.rowCount}&times;{meta.colCount}</Badge>
          {meta.sheetName ? <Badge variant="outline" className="max-w-[10rem] truncate text-[10px] sm:max-w-none sm:text-xs">{meta.sheetName}</Badge> : null}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {extraControls}
          <div className="space-y-1">
            <Label className="text-xs">Density</Label>
            <Select value={density} onValueChange={(v) => setDensity(v as Density)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="compact">Compact</SelectItem>
                <SelectItem value="comfortable">Comfortable</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Header</Label>
            <Select value={headerMode} onValueChange={(v) => setHeaderMode(v as HeaderMode)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="excel">Excel</SelectItem>
                <SelectItem value="sequential">Sequential</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Format Tanggal</Label>
            <Select value={dateDisplayMode} onValueChange={(value) => setDateDisplayMode(value as DateDisplayMode)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {DATE_DISPLAY_MODE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Jump Row</Label>
            <Input className="h-8 min-w-0 text-xs" type="text" value={jumpRowInput} onChange={(e) => setJumpRowInput(e.target.value)} placeholder="e.g. 10" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Jump Col</Label>
            <Input className="h-8 min-w-0 text-xs" type="text" value={jumpColInput} onChange={(e) => setJumpColInput(e.target.value)} placeholder="e.g. 5" />
          </div>
          {canHideEmptyRows ? (
            <>
              <div className="space-y-1">
                <Label className="text-xs">Tampilan</Label>
                <Select value={displayMode} onValueChange={(v) => setDisplayMode(v as "all" | "values" | "percent")}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Semua</SelectItem>
                    <SelectItem value="values">Nilai saja</SelectItem>
                    <SelectItem value="percent">Persentase saja</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Section Line</Label>
                <Select value={sectionModeLine} onValueChange={(v) => setSectionModeLine(v as "all" | "total" | "gramasi")}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Semua</SelectItem>
                    <SelectItem value="total">Total saja</SelectItem>
                    <SelectItem value="gramasi">Per Gramasi saja</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Section Total</Label>
                <Select value={sectionModeTotal} onValueChange={(v) => setSectionModeTotal(v as "all" | "total" | "gramasi")}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Semua</SelectItem>
                    <SelectItem value="total">Total saja</SelectItem>
                    <SelectItem value="gramasi">Per Gramasi saja</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-2 self-end pb-1">
                <Switch id={`hide-empty-rows-${label}`} checked={hideEmptyRows} onCheckedChange={setHideEmptyRows} />
                <Label htmlFor={`hide-empty-rows-${label}`} className="cursor-pointer text-xs leading-tight">
                  Sembunyikan baris kosong{hiddenRowCount > 0 ? ` (${hiddenRowCount})` : ""}
                </Label>
              </div>
            </>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-1.5 sm:gap-2">
          {extraActionButtons}
          <Button type="button" variant="outline" size="sm" onClick={handleAutoFit} disabled={isAutoFitting} className="h-8 gap-1.5 px-2 sm:px-3">
            {isAutoFitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            <span className="text-xs">Auto-fit</span>
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setColumnWidths([])} className="h-8 gap-1.5 px-2 sm:px-3">
            <span className="text-xs">Reset</span>
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={handleExportCsv} disabled={isExportingCsv} className="h-8 gap-1.5 px-2 sm:px-3">
            {isExportingCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
            <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">CSV</span>
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={handleExportExcel} disabled={isExportingExcel} className="h-8 gap-1.5 px-2 sm:px-3">
            {isExportingExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
            <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">Excel</span>
          </Button>
        </div>

        <VirtualizedGrid
          preview={filteredDbPreview!}
          density={density}
          jumpRowInput={jumpRowInput}
          jumpColInput={jumpColInput}
          headerMode={headerMode}
          dateDisplayMode={dateDisplayMode}
          columnWidths={columnWidths}
          tableModel={dbTableModel}
          getRowClassName={colorizedGetRowClassName}
          getCellClassName={colorizedGetCellClassName}
        />
      </CardContent>
    </Card>
  )
}

function AttendanceManualDatabaseCard({ label, savedData, onDelete, deleteTitle }: DatabasePresetCardProps) {
  const [isDeleting, setIsDeleting] = useState(false)
  const [density, setDensity] = useState<Density>("compact")
  const [headerMode, setHeaderMode] = useState<HeaderMode>("excel")
  const [dateDisplayMode, setDateDisplayMode] = useState<DateDisplayMode>("full")
  const [jumpRowInput, setJumpRowInput] = useState("")
  const [jumpColInput, setJumpColInput] = useState("")
  const [columnWidths, setColumnWidths] = useState<number[]>([])
  const [isAutoFitting, setIsAutoFitting] = useState(false)
  const [isExportingCsv, setIsExportingCsv] = useState(false)
  const [isExportingExcel, setIsExportingExcel] = useState(false)
  const [sectionFilter, setSectionFilter] = useState("all")
  const [reguFilter, setReguFilter] = useState("all")
  const [lineFilter, setLineFilter] = useState("all")
  const [statusFilter, setStatusFilter] = useState("all")
  const [missingIdFilter, setMissingIdFilter] = useState("all")
  const [needsReviewFilter, setNeedsReviewFilter] = useState("all")

  const meta = savedData.metadata
  const header = useMemo(() => savedData.aoa[0] ?? [], [savedData.aoa])
  const dataRows = savedData.aoa.slice(1)

  const columnIndexMap = useMemo(() => {
    const map = new Map<string, number>()
    header.forEach((cell, index) => {
      if (typeof cell === "string") map.set(cell, index)
    })
    return map
  }, [header])

  const getCell = useCallback((row: (string | number | null)[], columnName: string): string => {
    const columnIndex = columnIndexMap.get(columnName)
    if (columnIndex === undefined) return ""
    const value = row[columnIndex]
    return value === null || value === undefined ? "" : String(value).trim()
  }, [columnIndexMap])

  const sectionOptions = useMemo(() => Array.from(new Set(dataRows.map((row) => getCell(row, "Section")).filter(Boolean))).sort(), [dataRows, getCell])
  const reguOptions = useMemo(() => Array.from(new Set(dataRows.map((row) => getCell(row, "Regu")).filter(Boolean))).sort(), [dataRows, getCell])
  const lineOptions = useMemo(() => Array.from(new Set(dataRows.map((row) => getCell(row, "Line")).filter(Boolean))).sort(), [dataRows, getCell])
  const statusOptions = useMemo(() => Array.from(new Set(dataRows.map((row) => getCell(row, "Status Label")).filter(Boolean))).sort(), [dataRows, getCell])

  const filteredAoa = useMemo<(string | number | null)[][]>(() => {
    const filteredRows = dataRows.filter((row) => {
      const section = getCell(row, "Section")
      const regu = getCell(row, "Regu")
      const line = getCell(row, "Line")
      const status = getCell(row, "Status Label")
      const missingId = getCell(row, "Missing Employee ID")
      const needsReview = getCell(row, "Needs Review")

      if (sectionFilter !== "all" && section !== sectionFilter) return false
      if (reguFilter !== "all" && regu !== reguFilter) return false
      if (lineFilter !== "all" && line !== lineFilter) return false
      if (statusFilter !== "all" && status !== statusFilter) return false
      if (missingIdFilter !== "all" && missingId !== missingIdFilter) return false
      if (needsReviewFilter !== "all" && needsReview !== needsReviewFilter) return false
      return true
    })

    return [header, ...filteredRows]
  }, [dataRows, getCell, header, lineFilter, missingIdFilter, needsReviewFilter, reguFilter, sectionFilter, statusFilter])

  const uniqueEmployees = useMemo(() => {
    const keys = new Set(
      filteredAoa.slice(1).map((row) => `${getCell(row, "Employee ID") || "NO-ID"}::${getCell(row, "Employee Name")}`).filter(Boolean),
    )
    return keys.size
  }, [filteredAoa, getCell])

  const totalWorkHours = useMemo(() => {
    return filteredAoa.slice(1).reduce((sum, row) => {
      const columnIndex = columnIndexMap.get("Work Hours")
      if (columnIndex === undefined) return sum
      const value = row[columnIndex]
      return typeof value === "number" && Number.isFinite(value) ? sum + value : sum
    }, 0)
  }, [columnIndexMap, filteredAoa])

  const totalMissingIds = useMemo(
    () => filteredAoa.slice(1).filter((row) => getCell(row, "Missing Employee ID") === "Yes").length,
    [filteredAoa, getCell],
  )

  const totalNeedsReview = useMemo(
    () => filteredAoa.slice(1).filter((row) => getCell(row, "Needs Review") === "Yes").length,
    [filteredAoa, getCell],
  )

  const dbPreview = useMemo((): SanitizedSheetPreview | null => {
    if (filteredAoa.length === 0) return null
    const maxRow = filteredAoa.length
    const maxCol = filteredAoa[0]?.length ?? 0
    const ws = XLSX.utils.aoa_to_sheet(filteredAoa)
    return {
      sheetName: meta.sheetName || "Attendance Manual",
      worksheet: ws,
      visibleRows: Array.from({ length: maxRow }, (_, i) => i),
      visibleCols: Array.from({ length: maxCol }, (_, i) => i),
      report: {
        sheetName: meta.sheetName || "Attendance Manual",
        sourceMaxRow: maxRow,
        sourceMaxCol: maxCol,
        effectiveMaxRow: maxRow,
        hiddenRowsSkipped: 0,
        hiddenColsSkipped: 0,
        rowsWritten: maxRow,
        colsWritten: maxCol,
        emptyRowsDropped: 0,
        errorCellsBlanked: 0,
        cellsWrittenNonEmpty: filteredAoa.reduce((sum, row) => sum + row.filter((cell) => cell !== null && cell !== "").length, 0),
        formulaCellsWithoutCachedValue: 0,
      },
    }
  }, [filteredAoa, meta.sheetName])

  const dbTableModel = useMemo((): PreviewTableModel | null => {
    if (filteredAoa.length === 0) return null
    return {
      aoa: filteredAoa as CellValue[][],
      rowPosByActual: new Map(filteredAoa.map((_, i) => [i, i])),
      colPosByActual: new Map((filteredAoa[0] ?? []).map((_, i) => [i, i])),
    }
  }, [filteredAoa])

  useEffect(() => {
    if (!dbPreview || !dbTableModel) return
    let cancelled = false
    computeAutoFitColumnWidths(dbPreview, dbTableModel, density, () => {}, headerMode, dateDisplayMode).then((widths) => {
      if (!cancelled) setColumnWidths(widths)
    })
    return () => { cancelled = true }
  }, [dateDisplayMode, dbPreview, dbTableModel, density, headerMode])

  if (!dbPreview || !dbTableModel) return null

  const savedAtLabel = savedData.savedAt ? formatDateTimeIndonesia(savedData.savedAt) : "-"
  const savedByLabel = savedData.savedBy?.fullName ?? savedData.savedBy?.uid ?? "-"

  async function handleAutoFit() {
    setIsAutoFitting(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    const widths = await computeAutoFitColumnWidths(dbPreview!, dbTableModel, density, () => {}, headerMode, dateDisplayMode)
    setColumnWidths(widths)
    setIsAutoFitting(false)
  }

  async function handleExportCsv() {
    setIsExportingCsv(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    const csv = buildSanitizedCsv(filteredAoa, dateDisplayMode)
    downloadTextFile(buildExportBaseFilename(meta.fileName, meta.sheetName) + ".csv", `\uFEFF${csv}`, "text/csv;charset=utf-8")
    setIsExportingCsv(false)
    toast.success("CSV berhasil di-export")
  }

  async function handleExportExcel() {
    setIsExportingExcel(true)
    await new Promise((resolve) => setTimeout(resolve, 50))
    const wb = XLSX.utils.book_new()
    const ws = XLSX.utils.aoa_to_sheet(buildDateFormattedAoA(filteredAoa, dateDisplayMode))
    XLSX.utils.book_append_sheet(wb, ws, sanitizeSheetNameForExcel(meta.sheetName))
    XLSX.writeFile(wb, buildExportBaseFilename(meta.fileName, meta.sheetName) + ".xlsx")
    setIsExportingExcel(false)
    toast.success("Excel berhasil di-export")
  }

  async function handleDelete() {
    setIsDeleting(true)
    const { error } = await onDelete()
    setIsDeleting(false)
    if (error) {
      toast.error("Gagal menghapus data", { description: error })
    } else {
      toast.success("Data berhasil dihapus dari database")
    }
  }

  return (
    <Card>
      <CardHeader className="space-y-3 pb-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <CardTitle className="break-words text-sm leading-snug sm:text-base lg:text-lg">{label}</CardTitle>
            <CardDescription className="break-words text-[11px] leading-relaxed sm:text-xs">
              {meta.fileName ? <>{meta.fileName} &mdash; </> : null}Disimpan {savedAtLabel} oleh {savedByLabel}
            </CardDescription>
          </div>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" size="sm" disabled={isDeleting} className="h-8 w-full shrink-0 gap-1.5 text-xs sm:w-auto">
                {isDeleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                Hapus
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="mx-4 max-w-[calc(100vw-2rem)] sm:mx-auto sm:max-w-lg">
              <AlertDialogHeader>
                <AlertDialogTitle>{deleteTitle}</AlertDialogTitle>
                <AlertDialogDescription>Data yang tersimpan di database akan dihapus secara permanen.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Batal</AlertDialogCancel>
                <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Ya, Hapus</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>

        <div className="flex flex-wrap gap-1 sm:gap-1.5">
          {meta.monthKey ? <Badge variant="secondary" className="text-[10px] sm:text-xs">{meta.monthKey}</Badge> : null}
          <Badge variant="outline" className="text-[10px] sm:text-xs">{filteredAoa.length - 1} rows</Badge>
          <Badge variant="outline" className="text-[10px] sm:text-xs">{uniqueEmployees} employee</Badge>
          <Badge variant="outline" className="text-[10px] sm:text-xs">{totalWorkHours.toLocaleString("en-US", { maximumFractionDigits: 2 })} jam</Badge>
          <Badge variant="outline" className="text-[10px] sm:text-xs">{totalMissingIds} missing ID</Badge>
          <Badge variant="outline" className="text-[10px] sm:text-xs">{totalNeedsReview} needs review</Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
          <div className="space-y-1">
            <Label className="text-xs">Section</Label>
            <Select value={sectionFilter} onValueChange={setSectionFilter}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua</SelectItem>
                {sectionOptions.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Regu</Label>
            <Select value={reguFilter} onValueChange={setReguFilter}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua</SelectItem>
                {reguOptions.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Line</Label>
            <Select value={lineFilter} onValueChange={setLineFilter}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua</SelectItem>
                {lineOptions.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Status</Label>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua</SelectItem>
                {statusOptions.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Missing ID</Label>
            <Select value={missingIdFilter} onValueChange={setMissingIdFilter}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua</SelectItem>
                <SelectItem value="Yes">Yes</SelectItem>
                <SelectItem value="No">No</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Needs Review</Label>
            <Select value={needsReviewFilter} onValueChange={setNeedsReviewFilter}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua</SelectItem>
                <SelectItem value="Yes">Yes</SelectItem>
                <SelectItem value="No">No</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Density</Label>
            <Select value={density} onValueChange={(value) => setDensity(value as Density)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="compact">Compact</SelectItem>
                <SelectItem value="comfortable">Comfortable</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Header</Label>
            <Select value={headerMode} onValueChange={(value) => setHeaderMode(value as HeaderMode)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="excel">Excel</SelectItem>
                <SelectItem value="sequential">Sequential</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Format Tanggal</Label>
            <Select value={dateDisplayMode} onValueChange={(value) => setDateDisplayMode(value as DateDisplayMode)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {DATE_DISPLAY_MODE_OPTIONS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Jump Row</Label>
            <Input className="h-8 min-w-0 text-xs" value={jumpRowInput} onChange={(event) => setJumpRowInput(event.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Jump Col</Label>
            <Input className="h-8 min-w-0 text-xs" value={jumpColInput} onChange={(event) => setJumpColInput(event.target.value)} />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 sm:gap-2">
          <Button type="button" variant="outline" size="sm" onClick={handleAutoFit} disabled={isAutoFitting} className="h-8 gap-1.5 px-2 sm:px-3">
            {isAutoFitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            <span className="text-xs">Auto-fit</span>
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setColumnWidths([])} className="h-8 gap-1.5 px-2 sm:px-3">
            <span className="text-xs">Reset</span>
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={handleExportCsv} disabled={isExportingCsv} className="h-8 gap-1.5 px-2 sm:px-3">
            {isExportingCsv ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
            <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">CSV</span>
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={handleExportExcel} disabled={isExportingExcel} className="h-8 gap-1.5 px-2 sm:px-3">
            {isExportingExcel ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />}
            <span className="hidden text-xs sm:inline">Export</span> <span className="text-xs">Excel</span>
          </Button>
        </div>

        <VirtualizedGrid
          preview={dbPreview}
          density={density}
          jumpRowInput={jumpRowInput}
          jumpColInput={jumpColInput}
          headerMode={headerMode}
          dateDisplayMode={dateDisplayMode}
          columnWidths={columnWidths}
          tableModel={dbTableModel}
        />
      </CardContent>
    </Card>
  )
}
