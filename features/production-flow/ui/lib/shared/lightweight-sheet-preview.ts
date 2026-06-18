import type { SanitizedSheetPreview } from "@/features/production-flow/model/xlsx-preview-sanitizer";
import type {
  CellValue,
  PreviewTableModel,
} from "@/features/production-flow/ui/lib/shared/dashboard-utils";

export interface LightweightSheetPreviewModel {
  preview: SanitizedSheetPreview | null;
  tableModel: PreviewTableModel | null;
}

export function buildLightweightSheetPreviewModel(
  aoa: CellValue[][],
  sheetName: string,
): LightweightSheetPreviewModel {
  if (aoa.length === 0) {
    return {
      preview: null,
      tableModel: null,
    };
  }

  const maxRow = aoa.length;
  const maxCol = aoa[0]?.length ?? 0;
  const visibleRows = Array.from({ length: maxRow }, (_, index) => index);
  const visibleCols = Array.from({ length: maxCol }, (_, index) => index);
  const rowPosByActual = new Map<number, number>();
  const colPosByActual = new Map<number, number>();
  let cellsWrittenNonEmpty = 0;

  visibleRows.forEach((rowIndex) => {
    rowPosByActual.set(rowIndex, rowIndex);
    const row = aoa[rowIndex] ?? [];
    for (let colIndex = 0; colIndex < maxCol; colIndex += 1) {
      if (row[colIndex] !== null && row[colIndex] !== "") {
        cellsWrittenNonEmpty += 1;
      }
    }
  });

  visibleCols.forEach((colIndex) => {
    colPosByActual.set(colIndex, colIndex);
  });

  return {
    preview: {
      sheetName,
      worksheet: {},
      visibleRows,
      visibleCols,
      report: {
        sheetName,
        sourceMaxRow: maxRow,
        sourceMaxCol: maxCol,
        effectiveMaxRow: maxRow,
        hiddenRowsSkipped: 0,
        hiddenColsSkipped: 0,
        rowsWritten: maxRow,
        colsWritten: maxCol,
        emptyRowsDropped: 0,
        errorCellsBlanked: 0,
        cellsWrittenNonEmpty,
        formulaCellsWithoutCachedValue: 0,
      },
    },
    tableModel: {
      aoa,
      rowPosByActual,
      colPosByActual,
    },
  };
}
