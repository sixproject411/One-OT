import type { BsCopyScope } from "@/features/production-flow/data/config/bs-copy-month-firestore";
import type { BsBpTableConfig } from "@/features/production-flow/data/config/bs-bp-table-config-firestore";
import type { BsEepeTableConfig } from "@/features/production-flow/data/config/bs-eepe-table-config-firestore";
import type { BsEepePerGramasiTableConfig } from "@/features/production-flow/data/config/bs-eepe-per-gramasi-table-config-firestore";
import type {
  EepeManualAutoAdjustConfig,
  EepeManualEstimationNotice,
} from "@/features/production-flow/ui/lib/eepe/eepe-manual-bs-processing";
import type { CellValue } from "@/features/production-flow/ui/lib/shared/dashboard-utils";
import type { BsRejectComparisonStatus } from "@/features/production-flow/ui/lib/bp-bs/bs-reject-comparison";
import type { BsCellTint, BsDataSource } from "./bs-processing-types";
import { ESTIMASI_COMPARISON_EPSILON } from "./bs-processing-types";

export function isEepeSource(source: BsDataSource): boolean {
  return source === "eepe-manual" || source === "eepe-manual-pershift";
}

export function getBsSourceLabel(source: BsDataSource): string {
  switch (source) {
    case "bp":
      return "BP Rekap BS";
    case "eepe-manual-pershift":
      return "EEPE Manual Pershift";
    default:
      return "EEPE Manual";
  }
}

export function getBsPanelTitle(source: BsDataSource): string {
  switch (source) {
    case "bp":
      return "Pengolahan BS - BP Rekap BS";
    case "eepe-manual-pershift":
      return "Pengolahan BS - EEPE Manual Pershift";
    default:
      return "Pengolahan BS - EEPE Manual";
  }
}

export function getBsCopyScopeLabel(scope: BsCopyScope): string {
  switch (scope) {
    case "bp":
      return "BP Rekap BS";
    case "eepe-manual":
      return "EEPE Manual";
    case "eepe-manual-pershift":
      return "EEPE Manual Pershift";
    case "dt-oven":
      return "Downtime Oven";
    default:
      return "EEPE Manual Per Gramasi";
  }
}

export function isPeriodLabel(label: string): boolean {
  return /^P\d+$/i.test(label.trim());
}

export function formatEepeAutoAdjustSourceLabel(
  autoAdjust: EepeManualAutoAdjustConfig | undefined,
): string {
  if (!autoAdjust || autoAdjust.mode === "off") {
    return "Off";
  }

  if (autoAdjust.mode === "period") {
    return autoAdjust.periodKey?.trim() || "P";
  }

  if (autoAdjust.mode === "ytd") {
    return autoAdjust.ytdKey?.trim() || "YTD";
  }

  return "GRAND";
}

export function getEepeNoticeTone(level: EepeManualEstimationNotice["level"]): string {
  switch (level) {
    case "critical":
      return "border-red-300 bg-red-50/80 text-red-900";
    case "warning":
      return "border-amber-300 bg-amber-50/80 text-amber-900";
    default:
      return "border-sky-300 bg-sky-50/80 text-sky-900";
  }
}

export function getEepeNoticeLabel(
  level: EepeManualEstimationNotice["level"],
): string {
  switch (level) {
    case "critical":
      return "Critical";
    case "warning":
      return "Warning";
    default:
      return "Info";
  }
}

export function buildBsTableConfigSignature(
  config:
    | BsBpTableConfig
    | BsEepeTableConfig
    | BsEepePerGramasiTableConfig,
): string {
  return JSON.stringify(config);
}

export function sanitizeEepeAutoAdjustConfig(
  autoAdjust: EepeManualAutoAdjustConfig | undefined,
): EepeManualAutoAdjustConfig {
  if (!autoAdjust) {
    return { mode: "off" };
  }

  if (autoAdjust.mode === "period") {
    const periodKey = autoAdjust.periodKey?.trim();
    return periodKey ? { mode: "period", periodKey } : { mode: "off" };
  }

  if (autoAdjust.mode === "ytd") {
    const ytdKey = autoAdjust.ytdKey?.trim();
    return ytdKey ? { mode: "ytd", ytdKey } : { mode: "off" };
  }

  if (autoAdjust.mode === "grand") {
    return { mode: "grand" };
  }

  return { mode: "off" };
}

export function stripBsPercentMetricSuffix(metric: string): string {
  return metric.trim().endsWith("(%)") ? metric.slice(0, -4).trim() : metric.trim();
}

export function isBsPercentMetric(metric: string): boolean {
  return metric.trim().endsWith("(%)");
}

export function isPerGramasiTotalMetric(metric: string): boolean {
  const baseMetric = stripBsPercentMetricSuffix(metric).trim().toUpperCase();
  return baseMetric === "TOTAL BS" || baseMetric === "TOTAL BS (MANUAL)";
}

export function normalizeHeaderCell(value: CellValue): string {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase();
}

export function formatComparisonNumber(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "-";
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatComparisonDate(dateKey: string): string {
  const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return dateKey;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function getEstimasiComparisonTint(
  actual: number | null,
  estimasi: number | null,
): BsCellTint {
  if (actual === null || estimasi === null) return "none";

  const delta = actual - estimasi;
  if (delta < -ESTIMASI_COMPARISON_EPSILON) return "pct-good";
  if (Math.abs(delta) <= ESTIMASI_COMPARISON_EPSILON) return "pct-equal";
  return "pct-bad";
}

export function getComparisonStatusLabel(status: BsRejectComparisonStatus): string {
  switch (status) {
    case "match":
      return "Match";
    case "gap":
      return "Selisih";
    case "missing-oee":
      return "Missing OEE";
    case "missing-eepe":
      return "Missing EEPE";
    default:
      return status;
  }
}

export function getComparisonStatusBadgeVariant(
  status: BsRejectComparisonStatus,
): "outline" | "secondary" | "destructive" {
  switch (status) {
    case "match":
      return "secondary";
    case "gap":
    case "missing-oee":
    case "missing-eepe":
      return "destructive";
    default:
      return "outline";
  }
}

export function parseMetricInput(raw: string) {
  const normalized = raw.trim();
  if (!normalized) {
    return null;
  }

  const parsed = Number.parseFloat(normalized.replace(/,/g, "."));
  if (!Number.isFinite(parsed) || parsed < 0) {
    return null;
  }

  return parsed;
}
