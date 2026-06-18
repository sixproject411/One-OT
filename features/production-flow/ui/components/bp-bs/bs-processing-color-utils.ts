import type { BsProcessingTableStyleConfig } from "@/features/production-flow/data/config/bs-processing-style-firestore";
import { CELL_STYLE_ITEMS, HEX6_REGEX, ROW_STYLE_ITEMS } from "./bs-processing-types";

export function normalizeColorInputToHex(input: string): string | null {
  const value = input.trim();
  if (!value) return null;

  if (/^#[0-9a-fA-F]{3}$/.test(value)) {
    const short = value.slice(1);
    return `#${short[0]}${short[0]}${short[1]}${short[1]}${short[2]}${short[2]}`.toUpperCase();
  }

  if (HEX6_REGEX.test(value)) {
    return value.toUpperCase();
  }

  const rgbMatch = value.match(
    /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i,
  );
  const commaMatch = value.match(/^(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})$/);
  const channels = rgbMatch ?? commaMatch;
  if (!channels) return null;

  const r = Number(channels[1]);
  const g = Number(channels[2]);
  const b = Number(channels[3]);
  if (
    ![r, g, b].every(
      (channel) => Number.isFinite(channel) && channel >= 0 && channel <= 255,
    )
  )
    return null;

  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`.toUpperCase();
}

export function hexToExcelRgb(hex: string): string {
  return hex.replace("#", "").toUpperCase();
}

export function hexToExcelArgb(hex: string): string {
  return `FF${hexToExcelRgb(hex)}`;
}

export function hexToRgba(hex: string, alpha: number): string {
  const normalized = normalizeColorInputToHex(hex);
  if (!normalized) return `rgba(239, 246, 255, ${alpha})`;
  const r = Number.parseInt(normalized.slice(1, 3), 16);
  const g = Number.parseInt(normalized.slice(3, 5), 16);
  const b = Number.parseInt(normalized.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function toColorInputHex(value: string, fallback: string): string {
  const normalized = normalizeColorInputToHex(value);
  if (normalized) return normalized;
  return normalizeColorInputToHex(fallback) ?? "#000000";
}

export function cloneTableStyle(
  config: BsProcessingTableStyleConfig,
): BsProcessingTableStyleConfig {
  return {
    row: {
      headerLight: { ...config.row.headerLight },
      headerMedium: { ...config.row.headerMedium },
      subtotal: { ...config.row.subtotal },
      total: { ...config.row.total },
    },
    cell: {
      period: { ...config.cell.period },
      ytd: { ...config.cell.ytd },
      grand: { ...config.cell.grand },
      pctGood: { ...config.cell.pctGood },
      pctEqual: { ...config.cell.pctEqual },
      pctBad: { ...config.cell.pctBad },
    },
  };
}

export function normalizeTableStyleDraft(
  draft: BsProcessingTableStyleConfig,
): BsProcessingTableStyleConfig | null {
  const next = cloneTableStyle(draft);

  for (const item of ROW_STYLE_ITEMS) {
    const bg = normalizeColorInputToHex(next.row[item.key].bg);
    const text = normalizeColorInputToHex(next.row[item.key].text);
    if (!bg || !text) return null;
    next.row[item.key] = { bg, text };
  }

  for (const item of CELL_STYLE_ITEMS) {
    const bg = normalizeColorInputToHex(next.cell[item.key].bg);
    const text = normalizeColorInputToHex(next.cell[item.key].text);
    if (!bg || !text) return null;
    next.cell[item.key] = { bg, text };
  }

  return next;
}
