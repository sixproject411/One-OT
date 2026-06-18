"use client";

import { type CSSProperties, memo } from "react";
import type { SanitizedSheetPreview } from "@/features/production-flow/model/xlsx-preview-sanitizer";
import { VirtualizedGrid } from "@/features/production-flow/ui/components/shared/virtualized-grid";
import type { Density, HeaderMode, PreviewTableModel } from "@/features/production-flow/ui/lib/shared/dashboard-utils";
import type { DateDisplayMode } from "@/features/production-flow/ui/lib/shared/date-display";

export const BsProcessingGridPreview = memo(function BsProcessingGridPreview({
  preview,
  tableModel,
  bsStyleCssVars,
  density,
  jumpRowInput,
  jumpColInput,
  headerMode,
  dateDisplayMode,
  columnWidths,
  getRowClassName,
  getCellClassName,
  wrapCellContent = false,
  rowHeightMultiplier = 1,
}: {
  preview: SanitizedSheetPreview | null;
  tableModel: PreviewTableModel | null;
  bsStyleCssVars: CSSProperties;
  density: Density;
  jumpRowInput: string;
  jumpColInput: string;
  headerMode: HeaderMode;
  dateDisplayMode: DateDisplayMode;
  columnWidths: number[];
  getRowClassName: (rowIndex: number) => string;
  getCellClassName: (rowIndex: number, colIndex: number) => string;
  wrapCellContent?: boolean;
  rowHeightMultiplier?: number;
}) {
  if (!preview || !tableModel) {
    return (
      <div className="rounded-lg border border-dashed px-4 py-12 text-center text-sm text-muted-foreground">
        Tidak ada data yang bisa ditampilkan untuk filter saat ini.
      </div>
    );
  }

  return (
    <div style={bsStyleCssVars}>
      <VirtualizedGrid
        preview={preview}
        density={density}
        jumpRowInput={jumpRowInput}
        jumpColInput={jumpColInput}
        headerMode={headerMode}
        dateDisplayMode={dateDisplayMode}
        columnWidths={columnWidths}
        tableModel={tableModel}
        getRowClassName={getRowClassName}
        getCellClassName={getCellClassName}
        wrapCellContent={wrapCellContent}
        rowHeightMultiplier={rowHeightMultiplier}
      />
    </div>
  );
});
