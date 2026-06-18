import {
  type DocumentData,
  type Unsubscribe,
  Timestamp,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";

import { db } from "@/lib/firebase/config";

const COLLECTION_NAME = "productionFlowEepeManualEstimations";

interface EepeManualEstimationSavedBy {
  uid: string;
  fullName?: string;
}

interface EepeManualEstimationDocument {
  monthKey: string;
  mode: "total" | "per-metric";
  modeByLine: Record<string, "total" | "per-metric">;
  totalsByLine: Record<string, number>;
  metricsByLine: Record<string, Record<string, number>>;
  totalModeConfigByLine: Record<
    string,
    {
      autoAdjust?: {
        mode: "off" | "period" | "ytd" | "grand";
        periodKey?: string;
        ytdKey?: string;
      };
      autoAdjustFromGrand?: boolean;
      maxByMetric?: Partial<Record<string, number>>;
      fixedByMetric?: Partial<Record<string, number>>;
    }
  >;
  updatedAt: Date | null;
  updatedBy: EepeManualEstimationSavedBy | null;
}

interface SaveEepeManualEstimationPayload {
  monthKey: string;
  mode: "total" | "per-metric";
  modeByLine: Record<string, "total" | "per-metric">;
  totalsByLine: Record<string, number>;
  metricsByLine?: Record<string, Record<string, number>>;
  totalModeConfigByLine?: Record<
    string,
    {
      autoAdjust?: {
        mode: "off" | "period" | "ytd" | "grand";
        periodKey?: string;
        ytdKey?: string;
      };
      autoAdjustFromGrand?: boolean;
      maxByMetric?: Partial<Record<string, number>>;
      fixedByMetric?: Partial<Record<string, number>>;
    }
  >;
  updatedBy: EepeManualEstimationSavedBy;
}

type EepeManualAutoAdjustConfig = NonNullable<
  EepeManualEstimationDocument["totalModeConfigByLine"][string]["autoAdjust"]
>;

function estimationDocRef(projectId: string, monthKey: string) {
  return doc(db, "projects", projectId, COLLECTION_NAME, monthKey);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseSavedBy(raw: unknown): EepeManualEstimationSavedBy | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.uid !== "string" || raw.uid.length === 0) return null;
  return {
    uid: raw.uid,
    fullName: typeof raw.fullName === "string" ? raw.fullName : undefined,
  };
}

function parseMode(raw: unknown): "total" | "per-metric" {
  return raw === "per-metric" ? "per-metric" : "total";
}

function sanitizeAutoAdjustConfig(
  autoAdjust:
    | {
        mode?: unknown;
        periodKey?: unknown;
        ytdKey?: unknown;
      }
    | null
    | undefined,
): EepeManualAutoAdjustConfig {
  const mode = autoAdjust?.mode;

  if (mode === "period") {
    const periodKey =
      typeof autoAdjust?.periodKey === "string"
        ? autoAdjust.periodKey.trim()
        : "";
    return periodKey ? { mode: "period", periodKey } : { mode: "off" };
  }

  if (mode === "ytd") {
    const ytdKey =
      typeof autoAdjust?.ytdKey === "string" ? autoAdjust.ytdKey.trim() : "";
    return ytdKey ? { mode: "ytd", ytdKey } : { mode: "off" };
  }

  if (mode === "grand") {
    return { mode: "grand" };
  }

  return { mode: "off" };
}

function parseModeByLine(
  raw: unknown,
  fallbackMode: "total" | "per-metric",
): Record<string, "total" | "per-metric"> {
  if (!isRecord(raw)) return {};

  const modeByLine: Record<string, "total" | "per-metric"> = {};
  Object.entries(raw).forEach(([line, value]) => {
    if (typeof line !== "string" || line.length === 0) return;
    modeByLine[line] = parseMode(value ?? fallbackMode);
  });

  return modeByLine;
}

function parseTotalModeConfigByLine(
  raw: unknown,
): EepeManualEstimationDocument["totalModeConfigByLine"] {
  if (!isRecord(raw)) return {};

  const configByLine: EepeManualEstimationDocument["totalModeConfigByLine"] =
    {};

  Object.entries(raw).forEach(([line, value]) => {
    if (!isRecord(value)) return;

    const rawAutoAdjust = isRecord(value.autoAdjust) ? value.autoAdjust : null;
    const autoAdjustMode =
      rawAutoAdjust?.mode === "period" ||
      rawAutoAdjust?.mode === "ytd" ||
      rawAutoAdjust?.mode === "grand"
        ? rawAutoAdjust.mode
        : value.autoAdjustFromGrand === true
          ? "grand"
          : "off";

    const maxByMetric: Record<string, number> = {};
    const fixedByMetric: Record<string, number> = {};
    if (isRecord(value.maxByMetric)) {
      Object.entries(value.maxByMetric).forEach(([metric, rawMetricValue]) => {
        if (
          typeof rawMetricValue === "number" &&
          Number.isFinite(rawMetricValue) &&
          rawMetricValue >= 0
        ) {
          maxByMetric[metric] = rawMetricValue;
        }
      });
    }
    if (isRecord(value.fixedByMetric)) {
      Object.entries(value.fixedByMetric).forEach(
        ([metric, rawMetricValue]) => {
          if (
            typeof rawMetricValue === "number" &&
            Number.isFinite(rawMetricValue) &&
            rawMetricValue >= 0
          ) {
            fixedByMetric[metric] = rawMetricValue;
          }
        },
      );
    }

    configByLine[line] = {
      autoAdjust: sanitizeAutoAdjustConfig({
        mode: autoAdjustMode,
        periodKey: rawAutoAdjust?.periodKey,
        ytdKey: rawAutoAdjust?.ytdKey,
      }),
      autoAdjustFromGrand: autoAdjustMode === "grand",
      maxByMetric,
      fixedByMetric,
    };
  });

  return configByLine;
}

function parseDocument(data: DocumentData): EepeManualEstimationDocument {
  const monthKey = typeof data.monthKey === "string" ? data.monthKey : "";
  const mode = parseMode(data.mode);
  const modeByLine = parseModeByLine(data.modeByLine, mode);
  const rawTotals = isRecord(data.totalsByLine) ? data.totalsByLine : {};
  const totalsByLine: Record<string, number> = {};
  const rawMetricsByLine = isRecord(data.metricsByLine)
    ? data.metricsByLine
    : {};
  const metricsByLine: Record<string, Record<string, number>> = {};
  const totalModeConfigByLine = parseTotalModeConfigByLine(
    data.totalModeConfigByLine,
  );

  Object.entries(rawTotals).forEach(([line, value]) => {
    if (typeof value === "number" && Number.isFinite(value)) {
      totalsByLine[line] = value;
    }
  });

  Object.entries(rawMetricsByLine).forEach(([line, rawMetrics]) => {
    if (!isRecord(rawMetrics)) return;
    const parsedMetrics: Record<string, number> = {};
    Object.entries(rawMetrics).forEach(([metric, value]) => {
      if (typeof value === "number" && Number.isFinite(value)) {
        parsedMetrics[metric] = value;
      }
    });
    metricsByLine[line] = parsedMetrics;
  });

  const updatedAt =
    data.updatedAt instanceof Timestamp ? data.updatedAt.toDate() : null;

  return {
    monthKey,
    mode,
    modeByLine,
    totalsByLine,
    metricsByLine,
    totalModeConfigByLine,
    updatedAt,
    updatedBy: parseSavedBy(data.updatedBy),
  };
}

async function saveEepeManualEstimations(
  projectId: string,
  payload: SaveEepeManualEstimationPayload,
): Promise<{ error: string | null }> {
  try {
    await setDoc(
      estimationDocRef(projectId, payload.monthKey),
      {
        monthKey: payload.monthKey,
        mode: payload.mode,
        modeByLine: payload.modeByLine,
        totalsByLine: payload.totalsByLine,
        metricsByLine: payload.metricsByLine ?? {},
        totalModeConfigByLine: Object.fromEntries(
          Object.entries(payload.totalModeConfigByLine ?? {}).map(
            ([line, config]) => {
              const sanitizedAutoAdjust = sanitizeAutoAdjustConfig(
                config.autoAdjust,
              );

              return [
                line,
                {
                  autoAdjust: sanitizedAutoAdjust,
                  autoAdjustFromGrand: sanitizedAutoAdjust.mode === "grand",
                  maxByMetric: config.maxByMetric ?? {},
                  fixedByMetric: config.fixedByMetric ?? {},
                },
              ];
            },
          ),
        ),
        updatedAt: serverTimestamp(),
        updatedBy: payload.updatedBy,
      },
      { merge: true },
    );

    return { error: null };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unknown error" };
  }
}

function subscribeEepeManualEstimations(
  projectId: string,
  monthKey: string,
  onData: (data: EepeManualEstimationDocument | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    estimationDocRef(projectId, monthKey),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }

      onData(parseDocument(snap.data()));
    },
    (error) => {
      onData(null);
      onError?.(error);
    },
  );
}

async function getEepeManualEstimations(projectId: string, monthKey: string) {
  const snap = await getDoc(estimationDocRef(projectId, monthKey));
  if (!snap.exists()) return null;
  return parseDocument(snap.data());
}

async function deleteEepeManualEstimations(
  projectId: string,
  monthKey: string,
): Promise<{ error: string | null }> {
  try {
    await deleteDoc(estimationDocRef(projectId, monthKey));
    return { error: null };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unknown error" };
  }
}

export {
  saveEepeManualEstimations,
  subscribeEepeManualEstimations,
  getEepeManualEstimations,
  deleteEepeManualEstimations,
};
export type {
  EepeManualEstimationDocument,
  EepeManualEstimationSavedBy,
  SaveEepeManualEstimationPayload,
};
