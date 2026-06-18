"use client";

import { useEffect, useState } from "react";
import { DEFAULT_BS_PROCESSING_STYLE_CONFIG, subscribeBsProcessingStyleConfig, type BsProcessingStyleConfig } from "@/features/production-flow/data/config/bs-processing-style-firestore";
import { subscribeBpRekapBsByMonth, type BpRekapBsSavedDocument } from "@/features/production-flow/data/bp-bs/bp-rekap-bs-firestore";
import { subscribeEepeManualMonthlyByMonth, type EepeManualSavedDocument } from "@/features/production-flow/data/eepe/eepe-manual-monthly-firestore";
import { subscribeEepeManualPershiftMonthlyByMonth, type EepeManualPershiftSavedDocument } from "@/features/production-flow/data/eepe/eepe-manual-pershift-monthly-firestore";
import { subscribeEepeManualPpicPershiftMonthlyByMonth, type EepeManualPpicPershiftSavedDocument } from "@/features/production-flow/data/eepe/eepe-manual-ppic-pershift-monthly-firestore";
import { subscribeEepePerGramasiMonthlyByMonth, type EepePerGramasiSavedDocument } from "@/features/production-flow/data/eepe/eepe-per-gramasi-monthly-firestore";
import { subscribeEstimasiBsByMonth, type EstimasiBsSavedDocument } from "@/features/production-flow/data/estimasi-bs/estimasi-bs-firestore";
import { subscribeOeeEntryByMonth, type OeeEntrySavedDocument } from "@/features/production-flow/data/oee/oee-entry-firestore";
import { useMasterLines } from "@/features/production-flow/ui/hooks/use-master-lines";
import type { BsProcessingTabProps } from "./bs-processing-types";
import { BsProcessingPanel } from "./bs-processing-panel";
import { BsProcessingPerGramasiPanel } from "./bs-processing-per-gramasi-panel";

export function BsProcessingTab({
  projectId,
  reportMonthKey,
  monthOptions,
}: BsProcessingTabProps) {
  const [bpData, setBpData] = useState<BpRekapBsSavedDocument | null>(null);
  const [bpSnapshotKey, setBpSnapshotKey] = useState("");
  const [eepeManualData, setEepeManualData] =
    useState<EepeManualSavedDocument | null>(null);
  const [eepeManualSnapshotKey, setEepeManualSnapshotKey] = useState("");
  const [eepeManualPershiftData, setEepeManualPershiftData] =
    useState<EepeManualPershiftSavedDocument | null>(null);
  const [eepeManualPershiftSnapshotKey, setEepeManualPershiftSnapshotKey] =
    useState("");
  const [eepeManualPpicData, setEepeManualPpicData] =
    useState<EepeManualPpicPershiftSavedDocument | null>(null);
  const [eepeManualPpicSnapshotKey, setEepeManualPpicSnapshotKey] = useState("");
  const [eepePerGramasiData, setEepePerGramasiData] =
    useState<EepePerGramasiSavedDocument | null>(null);
  const [eepePerGramasiSnapshotKey, setEepePerGramasiSnapshotKey] = useState("");
  const [estimasiBsData, setEstimasiBsData] =
    useState<EstimasiBsSavedDocument | null>(null);
  const [estimasiBsSnapshotKey, setEstimasiBsSnapshotKey] = useState("");
  const [oeeData, setOeeData] = useState<OeeEntrySavedDocument | null>(null);
  const [oeeSnapshotKey, setOeeSnapshotKey] = useState("");
  const [styleConfig, setStyleConfig] = useState<BsProcessingStyleConfig>(
    DEFAULT_BS_PROCESSING_STYLE_CONFIG,
  );
  const [styleSnapshotKey, setStyleSnapshotKey] = useState("");
  const { activeLineNumbers } = useMasterLines(projectId);

  const activeMonthSnapshotKey = reportMonthKey
    ? `${projectId}:${reportMonthKey}`
    : "";
  const activeStyleSnapshotKey = projectId;

  useEffect(() => {
    if (!reportMonthKey) return () => {};
    const snapshotKey = `${projectId}:${reportMonthKey}`;

    const unsub = subscribeBpRekapBsByMonth(
      projectId,
      reportMonthKey,
      (data) => {
        setBpData(data);
        setBpSnapshotKey(snapshotKey);
      },
      () => {
        setBpData(null);
        setBpSnapshotKey(snapshotKey);
      },
    );

    return unsub;
  }, [projectId, reportMonthKey]);

  useEffect(() => {
    if (!reportMonthKey) return () => {};
    const snapshotKey = `${projectId}:${reportMonthKey}`;

    const unsub = subscribeEepeManualPpicPershiftMonthlyByMonth(
      projectId,
      reportMonthKey,
      (data) => {
        setEepeManualPpicData(data);
        setEepeManualPpicSnapshotKey(snapshotKey);
      },
      () => {
        setEepeManualPpicData(null);
        setEepeManualPpicSnapshotKey(snapshotKey);
      },
    );

    return unsub;
  }, [projectId, reportMonthKey]);

  useEffect(() => {
    if (!reportMonthKey) return () => {};
    const snapshotKey = `${projectId}:${reportMonthKey}`;

    const unsub = subscribeEepePerGramasiMonthlyByMonth(
      projectId,
      reportMonthKey,
      (data) => {
        setEepePerGramasiData(data);
        setEepePerGramasiSnapshotKey(snapshotKey);
      },
      () => {
        setEepePerGramasiData(null);
        setEepePerGramasiSnapshotKey(snapshotKey);
      },
    );

    return unsub;
  }, [projectId, reportMonthKey]);

  useEffect(() => {
    if (!reportMonthKey) return () => {};
    const snapshotKey = `${projectId}:${reportMonthKey}`;

    const unsub = subscribeEepeManualPershiftMonthlyByMonth(
      projectId,
      reportMonthKey,
      (data) => {
        setEepeManualPershiftData(data);
        setEepeManualPershiftSnapshotKey(snapshotKey);
      },
      () => {
        setEepeManualPershiftData(null);
        setEepeManualPershiftSnapshotKey(snapshotKey);
      },
    );

    return unsub;
  }, [projectId, reportMonthKey]);

  useEffect(() => {
    const unsub = subscribeBsProcessingStyleConfig(projectId, (config) => {
      setStyleConfig(config);
      setStyleSnapshotKey(projectId);
    });
    return unsub;
  }, [projectId]);

  useEffect(() => {
    if (!reportMonthKey) return () => {};
    const snapshotKey = `${projectId}:${reportMonthKey}`;

    const unsub = subscribeEepeManualMonthlyByMonth(
      projectId,
      reportMonthKey,
      (data) => {
        setEepeManualData(data);
        setEepeManualSnapshotKey(snapshotKey);
      },
      () => {
        setEepeManualData(null);
        setEepeManualSnapshotKey(snapshotKey);
      },
    );

    return unsub;
  }, [projectId, reportMonthKey]);

  useEffect(() => {
    if (!reportMonthKey) return () => {};
    const snapshotKey = `${projectId}:${reportMonthKey}`;

    const unsub = subscribeOeeEntryByMonth(
      projectId,
      reportMonthKey,
      (monthlyData) => {
        setOeeData(monthlyData);
        setOeeSnapshotKey(snapshotKey);
      },
    );

    return unsub;
  }, [projectId, reportMonthKey]);

  useEffect(() => {
    if (!reportMonthKey) return () => {};
    const snapshotKey = `${projectId}:${reportMonthKey}`;

    const unsub = subscribeEstimasiBsByMonth(
      projectId,
      reportMonthKey,
      (data) => {
        setEstimasiBsData(data);
        setEstimasiBsSnapshotKey(snapshotKey);
      },
      () => {
        setEstimasiBsData(null);
        setEstimasiBsSnapshotKey(snapshotKey);
      },
    );

    return unsub;
  }, [projectId, reportMonthKey]);

  const scopedBpData = bpSnapshotKey === activeMonthSnapshotKey ? bpData : null;
  const scopedEepeManualData =
    eepeManualSnapshotKey === activeMonthSnapshotKey ? eepeManualData : null;
  const scopedEepeManualPershiftData =
    eepeManualPershiftSnapshotKey === activeMonthSnapshotKey
      ? eepeManualPershiftData
      : null;
  const scopedEepeManualPpicData =
    eepeManualPpicSnapshotKey === activeMonthSnapshotKey
      ? eepeManualPpicData
      : null;
  const scopedEepePerGramasiData =
    eepePerGramasiSnapshotKey === activeMonthSnapshotKey
      ? eepePerGramasiData
      : null;
  const scopedEstimasiBsData =
    estimasiBsSnapshotKey === activeMonthSnapshotKey ? estimasiBsData : null;
  const scopedOeeData =
    oeeSnapshotKey === activeMonthSnapshotKey ? oeeData : null;
  const scopedStyleConfig =
    styleSnapshotKey === activeStyleSnapshotKey
      ? styleConfig
      : DEFAULT_BS_PROCESSING_STYLE_CONFIG;

  const bpLoading =
    Boolean(activeMonthSnapshotKey) && bpSnapshotKey !== activeMonthSnapshotKey;
  const eepeManualLoading =
    Boolean(activeMonthSnapshotKey) &&
    eepeManualSnapshotKey !== activeMonthSnapshotKey;
  const eepeManualPershiftLoading =
    Boolean(activeMonthSnapshotKey) &&
    eepeManualPershiftSnapshotKey !== activeMonthSnapshotKey;
  const eepeManualPpicLoading =
    Boolean(activeMonthSnapshotKey) &&
    eepeManualPpicSnapshotKey !== activeMonthSnapshotKey;
  const eepePerGramasiLoading =
    Boolean(activeMonthSnapshotKey) &&
    eepePerGramasiSnapshotKey !== activeMonthSnapshotKey;
  const estimasiBsLoading =
    Boolean(activeMonthSnapshotKey) &&
    estimasiBsSnapshotKey !== activeMonthSnapshotKey;
  const oeeLoading =
    Boolean(activeMonthSnapshotKey) &&
    oeeSnapshotKey !== activeMonthSnapshotKey;

  return (
    <div className="space-y-6">
      <BsProcessingPanel
        source="bp"
        data={scopedBpData}
        loading={bpLoading}
        projectId={projectId}
        reportMonthKey={reportMonthKey}
        monthOptions={monthOptions}
        styleConfig={scopedStyleConfig}
      />
      <BsProcessingPanel
        source="eepe-manual"
        data={scopedEepeManualData}
        loading={eepeManualLoading}
        projectId={projectId}
        reportMonthKey={reportMonthKey}
        monthOptions={monthOptions}
        styleConfig={scopedStyleConfig}
        oeeData={scopedOeeData}
        oeeLoading={oeeLoading}
        activeLineNumbers={activeLineNumbers}
        estimasiBsData={scopedEstimasiBsData}
        estimasiBsLoading={estimasiBsLoading}
      />
      <BsProcessingPanel
        source="eepe-manual-pershift"
        data={scopedEepeManualPershiftData}
        loading={eepeManualPershiftLoading}
        projectId={projectId}
        reportMonthKey={reportMonthKey}
        monthOptions={monthOptions}
        styleConfig={scopedStyleConfig}
      />
      <BsProcessingPerGramasiPanel
        manualData={scopedEepeManualPershiftData}
        ppicData={scopedEepeManualPpicData}
        gramasiData={scopedEepePerGramasiData}
        loading={
          eepeManualPershiftLoading || eepeManualPpicLoading || eepePerGramasiLoading
        }
        projectId={projectId}
        reportMonthKey={reportMonthKey}
        monthOptions={monthOptions}
        styleConfig={scopedStyleConfig}
      />
    </div>
  );
}
