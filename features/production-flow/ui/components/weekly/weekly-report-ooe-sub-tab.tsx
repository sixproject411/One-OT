"use client"

import { Plus, Trash2 } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import type { WeeklyOeeKendalaEntry, WeeklyOeeSummaryLine } from "@/features/production-flow/ui/lib/weekly/weekly-report-types"
import type { DowntimeProcessingRow } from "@/features/production-flow/ui/lib/downtime/downtime-processing"
import { cn } from "@/lib/utils"

interface WeeklyReportOeeSubTabProps {
  selectedLineNumber: number | null
  lineLabel: string
  summaryLines: WeeklyOeeSummaryLine[]
  activeSummary: WeeklyOeeSummaryLine | null
  downtimeRows: DowntimeProcessingRow[]
  asIs: string
  kendala: WeeklyOeeKendalaEntry[]
  polaMasalah: string
  correctiveAction: string
  preventiveAction: string
  onFieldChange: (field: "asIs" | "polaMasalah" | "correctiveAction" | "preventiveAction", value: string) => void
  onAddKendala: () => void
  onUpdateKendala: (kendalaId: string, field: keyof Omit<WeeklyOeeKendalaEntry, "id">, value: string) => void
  onRemoveKendala: (kendalaId: string) => void
}

function formatPercent(value: number | null | undefined): string {
  return typeof value === "number" && Number.isFinite(value) ? `${value.toFixed(2)}%` : "-"
}

function formatNumber(value: number | null | undefined): string {
  return typeof value === "number" && Number.isFinite(value) ? value.toLocaleString("id-ID") : "-"
}

function renderMetricCard(label: string, value: string, tone?: "default" | "primary") {
  return (
    <div className={cn("rounded-lg border p-3", tone === "primary" && "border-primary/30 bg-primary/5")}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg font-semibold sm:text-xl">{value}</p>
    </div>
  )
}

export function WeeklyReportOeeSubTab({
  selectedLineNumber,
  lineLabel,
  summaryLines,
  activeSummary,
  downtimeRows,
  asIs,
  kendala,
  polaMasalah,
  correctiveAction,
  preventiveAction,
  onFieldChange,
  onAddKendala,
  onUpdateKendala,
  onRemoveKendala,
}: WeeklyReportOeeSubTabProps) {
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <CardTitle className="text-base sm:text-lg">Ringkasan OEE Mingguan</CardTitle>
              <CardDescription>Data otomatis dari Rekap Data OEE Entry pada periode terpilih.</CardDescription>
            </div>
            {selectedLineNumber !== null ? (
              <Badge variant="secondary" className="w-fit">{lineLabel}</Badge>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="overflow-x-auto rounded-lg border">
            <table className="min-w-full text-sm">
              <thead className="bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Line</th>
                  <th className="px-3 py-2 text-right font-medium">AR</th>
                  <th className="px-3 py-2 text-right font-medium">PR</th>
                  <th className="px-3 py-2 text-right font-medium">QR</th>
                  <th className="px-3 py-2 text-right font-medium">OEE</th>
                  <th className="px-3 py-2 text-right font-medium">Downtime</th>
                </tr>
              </thead>
              <tbody>
                {summaryLines.map((line) => {
                  const isActive = selectedLineNumber === line.lineNumber
                  return (
                    <tr key={line.lineNumber} className={cn("border-t", isActive && "bg-primary/5") }>
                      <td className="px-3 py-2 font-medium">LINE {String(line.lineNumber).padStart(2, "0")}</td>
                      <td className="px-3 py-2 text-right">{formatPercent(line.availabilityRate)}</td>
                      <td className="px-3 py-2 text-right">{formatPercent(line.performanceRate)}</td>
                      <td className="px-3 py-2 text-right">{formatPercent(line.qualityRate)}</td>
                      <td className="px-3 py-2 text-right font-semibold">{formatPercent(line.oeePercent)}</td>
                      <td className="px-3 py-2 text-right">{formatNumber(line.totalDowntimeMinutes)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {activeSummary ? (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {renderMetricCard("AR", formatPercent(activeSummary.availabilityRate))}
              {renderMetricCard("PR", formatPercent(activeSummary.performanceRate))}
              {renderMetricCard("QR", formatPercent(activeSummary.qualityRate))}
              {renderMetricCard("OEE", formatPercent(activeSummary.oeePercent), "primary")}
              {renderMetricCard("Calendar Time", formatNumber(activeSummary.calendarTime))}
              {renderMetricCard("Actual Output (Kg)", formatNumber(activeSummary.actualOutputKg))}
              {renderMetricCard("Good Output (Kg)", formatNumber(activeSummary.goodOutputKg))}
              {renderMetricCard("Downtime (Menit)", formatNumber(activeSummary.totalDowntimeMinutes))}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
              Belum ada data OEE untuk line yang dipilih pada periode ini.
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.95fr)]">
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Analisa Line</CardTitle>
              <CardDescription>Field manual untuk melengkapi data otomatis dan temuan lapangan.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="weekly-oee-as-is">AS IS</Label>
                <Textarea
                  id="weekly-oee-as-is"
                  value={asIs}
                  onChange={(event) => onFieldChange("asIs", event.target.value)}
                  placeholder="Contoh: OEE line 23 turun karena sering stop oven dan change over panjang."
                  className="min-h-24"
                />
              </div>

              <div className="space-y-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <Label className="text-sm font-medium">Tabel Kendala</Label>
                    <p className="text-xs text-muted-foreground">Baris dinamis mengikuti format WEEKLY.md: Tanggal, Stop Oven, Area/Mesin, Kendala, Loss Output.</p>
                  </div>
                  <Button type="button" size="sm" className="w-full sm:w-auto" onClick={onAddKendala}>
                    <Plus className="mr-1.5 h-4 w-4" />Tambah Kendala
                  </Button>
                </div>

                {kendala.length === 0 ? (
                  <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                    Belum ada baris kendala. Tambahkan temuan dari analisa downtime mingguan.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {kendala.map((item, index) => (
                      <div key={item.id} className="rounded-lg border p-3">
                        <div className="mb-3 flex items-center justify-between gap-2">
                          <p className="text-sm font-medium">Kendala #{index + 1}</p>
                          <Button type="button" size="icon" variant="ghost" onClick={() => onRemoveKendala(item.id)} aria-label={`Hapus kendala ${index + 1}`}>
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                        <div className="grid gap-3 md:grid-cols-2">
                          <div className="space-y-1.5">
                            <Label>Tanggal</Label>
                            <Input value={item.tanggal} onChange={(event) => onUpdateKendala(item.id, "tanggal", event.target.value)} placeholder="2026-05-14" />
                          </div>
                          <div className="space-y-1.5">
                            <Label>Stop Oven</Label>
                            <Input value={item.stopOven} onChange={(event) => onUpdateKendala(item.id, "stopOven", event.target.value)} placeholder="45 menit" />
                          </div>
                          <div className="space-y-1.5">
                            <Label>Area / Mesin</Label>
                            <Input value={item.areaMesin} onChange={(event) => onUpdateKendala(item.id, "areaMesin", event.target.value)} placeholder="Center Seal / Oven 2" />
                          </div>
                          <div className="space-y-1.5">
                            <Label>Loss Output</Label>
                            <Input value={item.lossOutput} onChange={(event) => onUpdateKendala(item.id, "lossOutput", event.target.value)} placeholder="1.250 kg" />
                          </div>
                          <div className="space-y-1.5 md:col-span-2">
                            <Label>Kendala</Label>
                            <Textarea value={item.kendala} onChange={(event) => onUpdateKendala(item.id, "kendala", event.target.value)} placeholder="Jelaskan akar masalah atau kronologi gangguan." className="min-h-20" />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="weekly-oee-pattern">Pola Masalah</Label>
                <Textarea id="weekly-oee-pattern" value={polaMasalah} onChange={(event) => onFieldChange("polaMasalah", event.target.value)} placeholder="Contoh: Kendala dominan terjadi saat pergantian item dan sealing area." className="min-h-24" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="weekly-oee-corrective">Corrective Action</Label>
                <Textarea id="weekly-oee-corrective" value={correctiveAction} onChange={(event) => onFieldChange("correctiveAction", event.target.value)} placeholder="Aksi korektif jangka pendek untuk minggu berjalan." className="min-h-24" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="weekly-oee-preventive">Preventive Action</Label>
                <Textarea id="weekly-oee-preventive" value={preventiveAction} onChange={(event) => onFieldChange("preventiveAction", event.target.value)} placeholder="Aksi pencegahan agar kendala tidak berulang di minggu berikutnya." className="min-h-24" />
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Referensi Downtime</CardTitle>
              <CardDescription>Data acuan dari Pengolahan Downtime untuk line dan periode yang sama.</CardDescription>
            </CardHeader>
            <CardContent>
              {downtimeRows.length === 0 ? (
                <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                  Tidak ada data downtime pada line ini untuk periode terpilih.
                </div>
              ) : (
                <div className="space-y-3">
                  {downtimeRows.slice(0, 8).map((row) => (
                    <div key={row.id} className="rounded-lg border p-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <Badge variant="outline">{row.dateKey}</Badge>
                        <Badge variant="secondary">Shift {row.shift}</Badge>
                        <span>{row.sheetName}</span>
                      </div>
                      <p className="mt-2 text-sm font-medium">{row.stopKarena || row.kodeDowntime || "Tanpa kode"}</p>
                      <p className="mt-1 text-sm text-muted-foreground">{row.keterangan || "Tidak ada keterangan"}</p>
                      <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                        <span>Mesin: {row.noMesin || "-"}</span>
                        <span>Line Stop: {row.lineStop || "-"}</span>
                        <span>Response: {row.responseTime ?? 0} menit</span>
                        <span>Repair: {row.repairTime ?? 0} menit</span>
                      </div>
                    </div>
                  ))}
                  {downtimeRows.length > 8 ? (
                    <p className="text-xs text-muted-foreground">Menampilkan 8 data pertama dari {downtimeRows.length} referensi downtime.</p>
                  ) : null}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
