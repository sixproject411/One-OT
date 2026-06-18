"use client";

import { useEffect, useMemo, useState } from "react";
import { Copy, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BS_COPY_DOCUMENT_OPTIONS, copyBsMonthData, type BsCopyDocumentId, type BsCopyScope } from "@/features/production-flow/data/config/bs-copy-month-firestore";
import { sanitizeMonthKey } from "@/features/production-flow/data/shared/month-key-utils";
import { getBsCopyScopeLabel } from "./bs-processing-utils";

interface BsMonthCopyDialogProps {
  projectId: string;
  sourceMonthKey: string;
  monthOptions: string[];
  scope: BsCopyScope;
  disabled?: boolean;
  updatedBy: {
    uid: string;
    fullName?: string;
  } | null;
}

export function BsMonthCopyDialog({
  projectId,
  sourceMonthKey,
  monthOptions,
  scope,
  disabled = false,
  updatedBy,
}: BsMonthCopyDialogProps) {
  const [open, setOpen] = useState(false);
  const [copyMode, setCopyMode] = useState<"single" | "all">("single");
  const [targetMonthKey, setTargetMonthKey] = useState("");
  const [selectedDocumentIds, setSelectedDocumentIds] = useState<
    BsCopyDocumentId[]
  >([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const normalizedSourceMonthKey = sanitizeMonthKey(sourceMonthKey) ?? "";
  const availableMonthOptions = useMemo(
    () =>
      monthOptions.filter(
        (monthKey) => sanitizeMonthKey(monthKey) !== normalizedSourceMonthKey,
      ),
    [monthOptions, normalizedSourceMonthKey],
  );

  const scopeLabel = getBsCopyScopeLabel(scope);
  const documentOptions = BS_COPY_DOCUMENT_OPTIONS[scope];
  const allDocumentIds = useMemo(
    () => documentOptions.map((option) => option.id),
    [documentOptions],
  );
  const selectedDocumentIdSet = useMemo(
    () => new Set(selectedDocumentIds),
    [selectedDocumentIds],
  );
  const normalizedTargetMonthKey = sanitizeMonthKey(targetMonthKey) ?? "";
  const canSubmitSingle =
    Boolean(normalizedSourceMonthKey) &&
    Boolean(normalizedTargetMonthKey) &&
    normalizedTargetMonthKey !== normalizedSourceMonthKey;
  const canSubmitAll =
    Boolean(normalizedSourceMonthKey) && availableMonthOptions.length > 0;

  useEffect(() => {
    if (!open) {
      setCopyMode("single");
      setTargetMonthKey("");
      setSelectedDocumentIds(allDocumentIds);
      return;
    }

    setSelectedDocumentIds((current) =>
      current.length > 0 ? current : allDocumentIds,
    );
  }, [allDocumentIds, open]);

  const toggleDocumentSelection = (
    documentId: BsCopyDocumentId,
    checked: boolean,
  ) => {
    setSelectedDocumentIds((current) => {
      if (checked) {
        return current.includes(documentId) ? current : [...current, documentId];
      }

      return current.filter((currentDocumentId) => currentDocumentId !== documentId);
    });
  };

  const handleSelectAllDocuments = () => {
    setSelectedDocumentIds(allDocumentIds);
  };

  const handleClearDocuments = () => {
    setSelectedDocumentIds([]);
  };

  const hasSelectedDocuments = selectedDocumentIds.length > 0;

  const handleSubmit = async () => {
    if (!updatedBy?.uid) {
      toast.error("User belum tersedia untuk menyimpan riwayat copy");
      return;
    }

    const targetMonthKeys =
      copyMode === "all" ? availableMonthOptions : [normalizedTargetMonthKey];

    if (targetMonthKeys.length === 0 || (copyMode === "single" && !canSubmitSingle)) {
      toast.error("Pilih bulan tujuan yang valid");
      return;
    }

    if (!hasSelectedDocuments) {
      toast.error("Pilih minimal satu dokumen untuk disalin");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await copyBsMonthData({
        projectId,
        scope,
        sourceMonthKey: normalizedSourceMonthKey,
        targetMonthKeys,
        updatedBy,
        selectedDocumentIds,
      });

      if (result.copiedMonthKeys.length === 0) {
        toast.error("Tidak ada bulan tujuan yang disalin");
        return;
      }

      const monthSummary =
        result.copiedMonthKeys.length === 1
          ? result.copiedMonthKeys[0]
          : `${result.copiedMonthKeys.length} bulan`;

      toast.success(
        `${scopeLabel} berhasil disalin ke ${monthSummary} (${result.copiedDocumentCount} dokumen)`,
      );
      setOpen(false);
    } catch (error) {
      console.error(error);
      toast.error(
        error instanceof Error ? error.message : "Gagal menyalin data bulan BS",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-8 gap-1.5 text-xs"
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        <Copy className="h-3.5 w-3.5" />
        Salin
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-4 sm:max-w-lg sm:p-6">
          <DialogHeader>
            <DialogTitle>Salin {scopeLabel} ke bulan lain</DialogTitle>
            <DialogDescription>
              Data sumber dari bulan <strong>{normalizedSourceMonthKey || "-"}</strong> akan
              disalin tanpa mengubah perhitungan atau format tabel.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid gap-2">
              <Label htmlFor={`bs-copy-mode-${scope}`}>Mode salin</Label>
              <Select
                value={copyMode}
                onValueChange={(value) => setCopyMode(value as "single" | "all")}
              >
                <SelectTrigger id={`bs-copy-mode-${scope}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="single">Ke satu bulan</SelectItem>
                  <SelectItem value="all">Ke semua bulan lain</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {copyMode === "single" ? (
              <div className="grid gap-2">
                <Label htmlFor={`bs-copy-target-${scope}`}>Bulan tujuan</Label>
                <Input
                  id={`bs-copy-target-${scope}`}
                  placeholder="YYYY-MM"
                  value={targetMonthKey}
                  onChange={(event) => setTargetMonthKey(event.target.value)}
                />
                {availableMonthOptions.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {availableMonthOptions.slice(0, 12).map((monthKey) => (
                      <Button
                        key={monthKey}
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="h-7 text-[11px]"
                        onClick={() => setTargetMonthKey(monthKey)}
                      >
                        {monthKey}
                      </Button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Belum ada opsi bulan lain. Anda tetap bisa mengetik bulan baru.
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-lg border bg-muted/30 p-3 text-sm">
                <p className="font-medium">Target copy</p>
                <p className="mt-1 text-muted-foreground">
                  {availableMonthOptions.length > 0
                    ? `${availableMonthOptions.length} bulan lain akan ditimpa sesuai data sumber.`
                    : "Belum ada bulan lain untuk disalin."}
                </p>
              </div>
            )}

            <div className="rounded-lg border bg-muted/20 p-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-medium">Dokumen yang akan disalin</p>
                  <p className="text-xs text-muted-foreground">
                    Pilih bagian yang ingin disalin ke bulan tujuan.
                  </p>
                </div>
                <div className="flex gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-[11px]"
                    onClick={handleSelectAllDocuments}
                  >
                    Semua
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-[11px]"
                    onClick={handleClearDocuments}
                  >
                    Kosongkan
                  </Button>
                </div>
              </div>

              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {documentOptions.map((option) => {
                  const checkboxId = `bs-copy-document-${scope}-${option.id}`;

                  return (
                    <label
                      key={option.id}
                      htmlFor={checkboxId}
                      className="flex min-h-10 cursor-pointer items-start gap-2 rounded-md border bg-background/70 p-2 text-xs leading-snug transition-colors hover:bg-background"
                    >
                      <Checkbox
                        id={checkboxId}
                        checked={selectedDocumentIdSet.has(option.id)}
                        onCheckedChange={(checked) =>
                          toggleDocumentSelection(option.id, checked === true)
                        }
                        className="mt-0.5 shrink-0"
                      />
                      <span>{option.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button
              type="button"
              onClick={handleSubmit}
              disabled={
                isSubmitting ||
                !hasSelectedDocuments ||
                (copyMode === "single" ? !canSubmitSingle : !canSubmitAll)
              }
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Menyalin...
                </>
              ) : copyMode === "single" ? (
                "Konfirmasi Salin"
              ) : (
                "Konfirmasi Salin Semua"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
