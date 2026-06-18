import type {
  BsProcessingTableCellStyleConfig,
  BsProcessingTableRowStyleConfig,
} from "@/features/production-flow/data/config/bs-processing-style-firestore";
import type { BsColumnVisibility } from "@/features/production-flow/ui/lib/shared/monthly-cutoff";

export interface BsProcessingTabProps {
  projectId: string;
  reportMonthKey: string;
  monthOptions: string[];
}

export type BsDataSource = "bp" | "eepe-manual" | "eepe-manual-pershift";

export type BsRowTint =
  | "none"
  | "header-light"
  | "header-medium"
  | "total"
  | "subtotal";
export type BsCellTint =
  | "none"
  | "period"
  | "ytd"
  | "grand"
  | "pct-bad"
  | "pct-equal"
  | "pct-good";
export type BsEepeSubTab = "processing" | "estimation" | "reject-comparison";
export type BsBpSubTab = "processing" | "settings";
export type BsComparisonStatusFilter =
  | "all"
  | "gap"
  | "missing"
  | "duplicate-note"
  | "match";

export type BsRowStyleKey = keyof BsProcessingTableRowStyleConfig;
export type BsCellStyleKey = keyof BsProcessingTableCellStyleConfig;

export interface BsStyleItem<T extends string> {
  key: T;
  label: string;
}

export const ROW_STYLE_ITEMS: BsStyleItem<BsRowStyleKey>[] = [
  { key: "headerLight", label: "Header Row 1-2" },
  { key: "headerMedium", label: "Header Row 3" },
  { key: "subtotal", label: "Subtotal" },
  { key: "total", label: "Grand Total" },
];

export const CELL_STYLE_ITEMS: BsStyleItem<BsCellStyleKey>[] = [
  { key: "period", label: "Period (P1/P2/...)" },
  { key: "ytd", label: "YTD" },
  { key: "grand", label: "GRAND" },
  { key: "pctGood", label: "% < Estimasi" },
  { key: "pctEqual", label: "% == Estimasi" },
  { key: "pctBad", label: "% > Estimasi" },
];

export const HEX6_REGEX = /^#[0-9a-fA-F]{6}$/;
export const ESTIMASI_COMPARISON_EPSILON = 1e-9;
export const DEFAULT_BS_COLUMN_VISIBILITY: BsColumnVisibility = {
  daily: true,
  period: true,
  ytd: true,
  grand: true,
};
