import type { Dispatch, SetStateAction } from "react";
import { FileSpreadsheet, Loader2, Palette } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { BsProcessingTableStyleConfig } from "@/features/production-flow/data/config/bs-processing-style-firestore";
import { toColorInputHex } from "./bs-processing-color-utils";
import { getBsSourceLabel } from "./bs-processing-utils";
import { CELL_STYLE_ITEMS, ROW_STYLE_ITEMS, type BsCellStyleKey, type BsDataSource, type BsRowStyleKey } from "./bs-processing-types";

interface BsProcessingToolbarProps {
  source: BsDataSource;
  handleAutoFit: () => void | Promise<void>;
  isAutoFitting: boolean;
  resetColumnWidths: () => void;
  isStyleOpen: boolean;
  setIsStyleOpen: Dispatch<SetStateAction<boolean>>;
  styleDraft: BsProcessingTableStyleConfig;
  activeTableStyle: BsProcessingTableStyleConfig;
  defaultTableStyle: BsProcessingTableStyleConfig;
  updateRowStyleDraft: (key: BsRowStyleKey, field: "bg" | "text", value: string) => void;
  updateCellStyleDraft: (key: BsCellStyleKey, field: "bg" | "text", value: string) => void;
  handleResetStyleDraft: () => void;
  handleSaveStyle: () => void | Promise<void>;
  isSavingStyle: boolean;
  handleExportCsv: () => void | Promise<void>;
  isExportingCsv: boolean;
  handleExportAllExcel: () => void | Promise<void>;
  isExportingAllExcel: boolean;
  handleExportExcel: () => void | Promise<void>;
  isExportingExcel: boolean;
}

export function BsProcessingToolbar({
  source, handleAutoFit, isAutoFitting, resetColumnWidths, isStyleOpen, setIsStyleOpen, styleDraft, activeTableStyle, defaultTableStyle, updateRowStyleDraft, updateCellStyleDraft, handleResetStyleDraft, handleSaveStyle, isSavingStyle, handleExportCsv, isExportingCsv, handleExportAllExcel, isExportingAllExcel, handleExportExcel, isExportingExcel,
}: BsProcessingToolbarProps) {
  return (
          <div className="flex flex-wrap gap-1.5 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleAutoFit}
              disabled={isAutoFitting}
              className="h-8 gap-1.5 px-2 sm:px-3"
            >
              {isAutoFitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : null}
              <span className="text-xs">Auto-fit</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => resetColumnWidths()}
              className="h-8 gap-1.5 px-2 sm:px-3"
            >
              <span className="text-xs">Reset</span>
            </Button>

            <Popover open={isStyleOpen} onOpenChange={setIsStyleOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 px-2 sm:px-3"
                >
                  <Palette className="h-3.5 w-3.5" />
                  <span className="hidden text-xs sm:inline">Style</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent
                align="start"
                className="w-[min(96vw,760px)] max-h-[82vh] space-y-3 overflow-y-auto p-3"
              >
                <div className="space-y-1">
                  <p className="text-sm font-semibold">
                    Style {getBsSourceLabel(source)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Gunakan HEX (#RRGGBB) atau RGB (rgb(r,g,b)).
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold tracking-wide text-muted-foreground">
                    Header & Total
                  </p>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {ROW_STYLE_ITEMS.map((item) => (
                      <div
                        key={`row-style-${item.key}`}
                        className="space-y-2 rounded-md border p-2.5"
                      >
                        <p className="text-xs font-medium">{item.label}</p>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-muted-foreground">
                            Background
                          </Label>
                          <div className="flex items-center gap-2">
                            <Input
                              type="color"
                              value={toColorInputHex(
                                styleDraft.row[item.key].bg,
                                activeTableStyle.row[item.key].bg,
                              )}
                              onChange={(event) =>
                                updateRowStyleDraft(
                                  item.key,
                                  "bg",
                                  event.target.value,
                                )
                              }
                              className="h-8 w-10 shrink-0 p-1"
                            />
                            <Input
                              value={styleDraft.row[item.key].bg}
                              onChange={(event) =>
                                updateRowStyleDraft(
                                  item.key,
                                  "bg",
                                  event.target.value,
                                )
                              }
                              placeholder={defaultTableStyle.row[item.key].bg}
                              className="h-8 text-xs"
                            />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-muted-foreground">
                            Font
                          </Label>
                          <div className="flex items-center gap-2">
                            <Input
                              type="color"
                              value={toColorInputHex(
                                styleDraft.row[item.key].text,
                                activeTableStyle.row[item.key].text,
                              )}
                              onChange={(event) =>
                                updateRowStyleDraft(
                                  item.key,
                                  "text",
                                  event.target.value,
                                )
                              }
                              className="h-8 w-10 shrink-0 p-1"
                            />
                            <Input
                              value={styleDraft.row[item.key].text}
                              onChange={(event) =>
                                updateRowStyleDraft(
                                  item.key,
                                  "text",
                                  event.target.value,
                                )
                              }
                              placeholder={defaultTableStyle.row[item.key].text}
                              className="h-8 text-xs"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold tracking-wide text-muted-foreground">
                    Period, YTD, GRAND, Persentase
                  </p>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {CELL_STYLE_ITEMS.map((item) => (
                      <div
                        key={`cell-style-${item.key}`}
                        className="space-y-2 rounded-md border p-2.5"
                      >
                        <p className="text-xs font-medium">{item.label}</p>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-muted-foreground">
                            Background
                          </Label>
                          <div className="flex items-center gap-2">
                            <Input
                              type="color"
                              value={toColorInputHex(
                                styleDraft.cell[item.key].bg,
                                activeTableStyle.cell[item.key].bg,
                              )}
                              onChange={(event) =>
                                updateCellStyleDraft(
                                  item.key,
                                  "bg",
                                  event.target.value,
                                )
                              }
                              className="h-8 w-10 shrink-0 p-1"
                            />
                            <Input
                              value={styleDraft.cell[item.key].bg}
                              onChange={(event) =>
                                updateCellStyleDraft(
                                  item.key,
                                  "bg",
                                  event.target.value,
                                )
                              }
                              placeholder={defaultTableStyle.cell[item.key].bg}
                              className="h-8 text-xs"
                            />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-muted-foreground">
                            Font
                          </Label>
                          <div className="flex items-center gap-2">
                            <Input
                              type="color"
                              value={toColorInputHex(
                                styleDraft.cell[item.key].text,
                                activeTableStyle.cell[item.key].text,
                              )}
                              onChange={(event) =>
                                updateCellStyleDraft(
                                  item.key,
                                  "text",
                                  event.target.value,
                                )
                              }
                              className="h-8 w-10 shrink-0 p-1"
                            />
                            <Input
                              value={styleDraft.cell[item.key].text}
                              onChange={(event) =>
                                updateCellStyleDraft(
                                  item.key,
                                  "text",
                                  event.target.value,
                                )
                              }
                              placeholder={
                                defaultTableStyle.cell[item.key].text
                              }
                              className="h-8 text-xs"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleResetStyleDraft}
                    className="h-8 text-xs"
                  >
                    Default
                  </Button>
                  <Button
                    size="sm"
                    onClick={handleSaveStyle}
                    disabled={isSavingStyle}
                    className="h-8 text-xs"
                  >
                    {isSavingStyle ? (
                      <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                    ) : null}
                    Simpan
                  </Button>
                </div>
              </PopoverContent>
            </Popover>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
              disabled={isExportingCsv}
              className="h-8 gap-1.5 px-2 sm:px-3"
            >
              {isExportingCsv ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-3.5 w-3.5" />
              )}
              <span className="hidden text-xs sm:inline">Export</span>{" "}
              <span className="text-xs">CSV</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportAllExcel}
              disabled={isExportingAllExcel}
              className="h-8 gap-1.5 px-2 sm:px-3"
            >
              {isExportingAllExcel ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-3.5 w-3.5" />
              )}
              <span className="hidden text-xs sm:inline">Download</span>{" "}
              <span className="text-xs">All</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportExcel}
              disabled={isExportingExcel}
              className="h-8 gap-1.5 px-2 sm:px-3"
            >
              {isExportingExcel ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileSpreadsheet className="h-3.5 w-3.5" />
              )}
              <span className="hidden text-xs sm:inline">Export</span>{" "}
              <span className="text-xs">Excel</span>
            </Button>
          </div>

  );
}
