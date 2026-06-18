import type { Dispatch, SetStateAction } from "react";
import { FileSpreadsheet, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { BuildBsRejectComparisonResult, BsRejectComparisonRow } from "@/features/production-flow/ui/lib/bp-bs/bs-reject-comparison";
import type { BsComparisonStatusFilter, BsDataSource } from "./bs-processing-types";
import { BsRejectComparisonVirtualTable } from "./bs-reject-comparison-table";

interface BsProcessingRejectComparisonPanelProps {
  source: BsDataSource;
  isComparisonLoading: boolean;
  comparisonResult: BuildBsRejectComparisonResult | null;
  comparisonStatusFilter: BsComparisonStatusFilter;
  setComparisonStatusFilter: Dispatch<SetStateAction<BsComparisonStatusFilter>>;
  hideMatchedRows: boolean;
  setHideMatchedRows: Dispatch<SetStateAction<boolean>>;
  hideZeroRows: boolean;
  setHideZeroRows: Dispatch<SetStateAction<boolean>>;
  filteredComparisonRows: BsRejectComparisonRow[];
  comparisonRows: BsRejectComparisonRow[];
  handleExportComparisonCsv: () => void | Promise<void>;
  isExportingComparisonCsv: boolean;
  handleExportComparisonExcel: () => void | Promise<void>;
  isExportingComparisonExcel: boolean;
}

export function BsProcessingRejectComparisonPanel({
  source, isComparisonLoading, comparisonResult, comparisonStatusFilter, setComparisonStatusFilter, hideMatchedRows, setHideMatchedRows, hideZeroRows, setHideZeroRows, filteredComparisonRows, comparisonRows, handleExportComparisonCsv, isExportingComparisonCsv, handleExportComparisonExcel, isExportingComparisonExcel,
}: BsProcessingRejectComparisonPanelProps) {
  return (
          <div className="space-y-4 rounded-lg border p-3">
            <div className="space-y-1">
              <p className="text-sm font-medium">
                Banding Reject OEE vs TOTAL BS EEPE
              </p>
              <p className="text-xs text-muted-foreground">
                Perbandingan dilakukan per hari dan per line. OEE Reject
                diakumulasi dari level shift.
              </p>
            </div>

            {isComparisonLoading ? (
              <div className="flex items-center gap-2 rounded-md border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Memuat data OEE Entry untuk perbandingan...
              </div>
            ) : null}

            {comparisonResult ? (
              <>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                  <div className="rounded-md border p-2">
                    <p className="text-[11px] text-muted-foreground">
                      Overlap Hari
                    </p>
                    <p className="text-sm font-semibold">
                      {comparisonResult.summary.overlapDateCount}
                    </p>
                  </div>
                  <div className="rounded-md border p-2">
                    <p className="text-[11px] text-muted-foreground">Match</p>
                    <p className="text-sm font-semibold">
                      {comparisonResult.summary.matchCount}
                    </p>
                  </div>
                  <div className="rounded-md border p-2">
                    <p className="text-[11px] text-muted-foreground">Selisih</p>
                    <p className="text-sm font-semibold text-destructive">
                      {comparisonResult.summary.gapCount}
                    </p>
                  </div>
                  <div className="rounded-md border p-2">
                    <p className="text-[11px] text-muted-foreground">
                      Missing OEE
                    </p>
                    <p className="text-sm font-semibold text-destructive">
                      {comparisonResult.summary.missingOeeCount}
                    </p>
                  </div>
                  <div className="rounded-md border p-2">
                    <p className="text-[11px] text-muted-foreground">
                      Missing EEPE
                    </p>
                    <p className="text-sm font-semibold text-destructive">
                      {comparisonResult.summary.missingEepeCount}
                    </p>
                  </div>
                  <div className="rounded-md border p-2">
                    <p className="text-[11px] text-muted-foreground">
                      Duplikat
                    </p>
                    <p className="text-sm font-semibold">
                      {comparisonResult.summary.duplicateCount}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="space-y-1">
                    <Label className="text-xs">Status</Label>
                    <Select
                      value={comparisonStatusFilter}
                      onValueChange={(value) =>
                        setComparisonStatusFilter(
                          value as BsComparisonStatusFilter,
                        )
                      }
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Semua</SelectItem>
                        <SelectItem value="gap">Selisih saja</SelectItem>
                        <SelectItem value="missing">Missing saja</SelectItem>
                        <SelectItem value="duplicate-note">
                          Ada catatan duplikat
                        </SelectItem>
                        <SelectItem value="match">Match saja</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex items-center gap-2 self-end pb-1">
                    <Switch
                      id={`hide-matched-comparison-${source}`}
                      checked={hideMatchedRows}
                      onCheckedChange={setHideMatchedRows}
                    />
                    <Label
                      htmlFor={`hide-matched-comparison-${source}`}
                      className="cursor-pointer text-xs leading-tight"
                    >
                      Sembunyikan match
                    </Label>
                  </div>

                  <div className="flex items-center gap-2 self-end pb-1">
                    <Switch
                      id={`hide-zero-comparison-${source}`}
                      checked={hideZeroRows}
                      onCheckedChange={setHideZeroRows}
                    />
                    <Label
                      htmlFor={`hide-zero-comparison-${source}`}
                      className="cursor-pointer text-xs leading-tight"
                    >
                      Sembunyikan nol-nol
                    </Label>
                  </div>

                  <div className="flex items-end">
                    <Badge variant="outline" className="text-[10px] sm:text-xs">
                      Ditampilkan: {filteredComparisonRows.length} /{" "}
                      {comparisonRows.length}
                    </Badge>
                  </div>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleExportComparisonCsv}
                    disabled={
                      isComparisonLoading ||
                      filteredComparisonRows.length === 0 ||
                      isExportingComparisonCsv
                    }
                    className="h-8 w-full justify-center gap-1.5 sm:w-auto"
                  >
                    {isExportingComparisonCsv ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                    )}
                    <span className="text-xs">Export CSV</span>
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleExportComparisonExcel}
                    disabled={
                      isComparisonLoading ||
                      filteredComparisonRows.length === 0 ||
                      isExportingComparisonExcel
                    }
                    className="h-8 w-full justify-center gap-1.5 sm:w-auto"
                  >
                    {isExportingComparisonExcel ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                    )}
                    <span className="text-xs">Export Excel</span>
                  </Button>
                </div>

                <BsRejectComparisonVirtualTable rows={filteredComparisonRows} />
              </>
            ) : (
              <div className="rounded-md border border-dashed px-4 py-8 text-center text-xs text-muted-foreground">
                Data OEE Entry atau EEPE Manual belum lengkap untuk
                dibandingkan.
              </div>
            )}
          </div>

  );
}
