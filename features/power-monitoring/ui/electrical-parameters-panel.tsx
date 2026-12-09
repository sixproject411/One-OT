"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import type { PowerCapability, PowerReading } from "@/features/power-monitoring/model/types"
import { cn } from "@/lib/utils"

type ElectricalParametersPanelProps = {
  reading: PowerReading | null | undefined
  capabilities: PowerCapability[]
}

type PhaseTone = "r" | "s" | "t" | "summary"

const toneDotClass: Record<Exclude<PhaseTone, "summary">, string> = {
  r: "bg-rose-500",
  s: "bg-amber-400",
  t: "bg-sky-500",
}

function MetricCell({
  label,
  value,
  unit,
  tone,
}: {
  label: string
  value: number | undefined
  unit: string
  tone?: PhaseTone
}) {
  const isSummary = tone === "summary"
  return (
    <div
      className={cn(
        "rounded-md p-3",
        isSummary
          ? "border border-border/80 bg-background/60"
          : "bg-muted/50"
      )}
    >
      <div className="flex items-center gap-1.5">
        {tone && tone !== "summary" ? (
          <span
            className={cn("h-2 w-2 shrink-0 rounded-full", toneDotClass[tone])}
            aria-hidden="true"
          />
        ) : null}
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>
      <p className={cn("mt-1 font-semibold tabular-nums", isSummary ? "text-xl" : "text-lg")}>
        {typeof value === "number" ? `${value.toFixed(2)} ${unit}` : "-"}
      </p>
    </div>
  )
}

export function ElectricalParametersPanel({
  reading,
  capabilities,
}: ElectricalParametersPanelProps) {
  const hasCapability = (cap: PowerCapability) =>
    capabilities.length === 0 || capabilities.includes(cap)

  const showVoltage = hasCapability("voltage")
  const showCurrent = hasCapability("current")
  const showPower = hasCapability("power")

  if (!showVoltage && !showCurrent && !showPower) {
    return (
      <Card className="border-border/60">
        <CardHeader>
          <CardTitle className="text-balance">Parameter kelistrikan</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Tidak ada kapabilitas untuk tampilan ini.
          </p>
        </CardContent>
      </Card>
    )
  }

  const powerAvg =
    typeof reading?.powerAvg === "number"
      ? reading.powerAvg
      : typeof reading?.power === "number"
        ? reading.power / 3
        : undefined

  return (
    <div className="space-y-4">
      {showVoltage ? (
        <Card className="border-border/60">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Tegangan</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Fasa – Netral (L-N)
              </p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <MetricCell label="R – N" value={reading?.voltageRN} unit="V" tone="r" />
                <MetricCell label="S – N" value={reading?.voltageSN} unit="V" tone="s" />
                <MetricCell label="T – N" value={reading?.voltageTN} unit="V" tone="t" />
                <MetricCell label="Rata-rata L-N" value={reading?.voltage} unit="V" tone="summary" />
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Antar Fasa (L-L)
              </p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <MetricCell label="R – S" value={reading?.voltageRS} unit="V" tone="r" />
                <MetricCell label="S – T" value={reading?.voltageST} unit="V" tone="s" />
                <MetricCell label="T – R" value={reading?.voltageTR} unit="V" tone="t" />
                <MetricCell label="Rata-rata L-L" value={reading?.voltageLLAvg} unit="V" tone="summary" />
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {showCurrent ? (
        <Card className="border-border/60">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Arus</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <MetricCell label="Fasa R" value={reading?.currentR} unit="A" tone="r" />
              <MetricCell label="Fasa S" value={reading?.currentS} unit="A" tone="s" />
              <MetricCell label="Fasa T" value={reading?.currentT} unit="A" tone="t" />
              <MetricCell label="Rata-rata" value={reading?.current} unit="A" tone="summary" />
            </div>
          </CardContent>
        </Card>
      ) : null}

      {showPower ? (
        <Card className="border-border/60">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Daya Aktif</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <MetricCell label="Fasa R" value={reading?.powerR} unit="kW" tone="r" />
              <MetricCell label="Fasa S" value={reading?.powerS} unit="kW" tone="s" />
              <MetricCell label="Fasa T" value={reading?.powerT} unit="kW" tone="t" />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <MetricCell label="Total Daya" value={reading?.power} unit="kW" tone="summary" />
              <MetricCell label="Rata-rata Daya / Fasa" value={powerAvg} unit="kW" tone="summary" />
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  )
}
