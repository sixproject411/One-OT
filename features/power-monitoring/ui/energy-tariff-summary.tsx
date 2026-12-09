"use client"

import type { PowerReading } from "@/features/power-monitoring/model/types"
import { cn } from "@/lib/utils"

type EnergyTariffSummaryProps = {
  reading: PowerReading | null | undefined
}

const numberFormat = new Intl.NumberFormat("id-ID", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

function formatKwh(value: number | undefined): string {
  return typeof value === "number" && Number.isFinite(value)
    ? `${numberFormat.format(value)} kWh`
    : "-"
}

export function EnergyTariffSummary({ reading }: EnergyTariffSummaryProps) {
  const activeRate = reading?.activeTariffRate

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-md border border-border/80 bg-background/60 p-3">
          <p className="text-xs text-muted-foreground">Total Energi</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">
            {formatKwh(reading?.energy)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Akumulasi meter (kWh)</p>
        </div>

        <div
          className={cn(
            "rounded-md p-3",
            activeRate === 2
              ? "border border-emerald-500/40 bg-emerald-500/10"
              : "bg-muted/50"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">LWBP (Rate 2)</p>
            {activeRate === 2 ? (
              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                Aktif
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-xl font-semibold tabular-nums">
            {formatKwh(reading?.energyLwbp)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">22.00 – 17.00 WIB</p>
        </div>

        <div
          className={cn(
            "rounded-md p-3",
            activeRate === 1
              ? "border border-amber-500/40 bg-amber-500/10"
              : "bg-muted/50"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">WBP (Rate 1)</p>
            {activeRate === 1 ? (
              <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-400">
                Aktif
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-xl font-semibold tabular-nums">
            {formatKwh(reading?.energyWbp)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">17.00 – 22.00 WIB</p>
        </div>
      </div>

      {activeRate === 0 ? (
        <p className="text-xs text-muted-foreground">
          Status TOU / Multi-Tariff di meter saat ini non-aktif (Rate 0). Aktifkan jadwal Multi-Tariff di power meter agar akumulasi LWBP &amp; WBP berjalan otomatis.
        </p>
      ) : null}
    </div>
  )
}
