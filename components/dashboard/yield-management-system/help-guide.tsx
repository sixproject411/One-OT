"use client"

import { CircleHelp } from "lucide-react"

import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"

export function HelpGuide() {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="h-9 w-9 text-muted-foreground hover:text-foreground">
          <CircleHelp className="h-5 w-5" />
          <span className="sr-only">Help Guide</span>
        </Button>
      </SheetTrigger>
      <SheetContent className="w-full sm:max-w-md md:max-w-lg">
        <SheetHeader>
          <SheetTitle>Yield Management Guide</SheetTitle>
          <SheetDescription>
            Understanding the data sources, calculations, and metrics used in this dashboard.
          </SheetDescription>
        </SheetHeader>
        <ScrollArea className="mt-4 h-[calc(100vh-8rem)] pl-4 pr-4">
          <div className="space-y-6 pb-6 text-sm">
            <section className="space-y-3">
              <h3 className="font-semibold text-foreground">Overview</h3>
              <p className="text-muted-foreground">
                The Yield Management System (YMS) consolidates daily production reports into a unified view.
                It tracks Efficiency and Bad Stock (BS) across all production lines to help identify waste and
                optimize material usage.
              </p>
            </section>

            <section className="space-y-3">
              <h3 className="font-semibold text-foreground">Data Sources</h3>
              <div className="rounded-md border p-3">
                <h4 className="font-medium">Daily Reports</h4>
                <p className="mt-1 text-xs text-muted-foreground">
                  Sourced from the <span className="font-mono text-foreground">PERSHIFT</span> sheet in your daily Excel files.
                  These files provide the granular day-by-day data for each line.
                </p>
              </div>
              <div className="rounded-md border p-3">
                <h4 className="font-medium">Weekly Reports</h4>
                <p className="mt-1 text-xs text-muted-foreground">
                  Sourced from the <span className="font-mono text-foreground">PERIODICALLY</span> sheet in your weekly Excel files.
                  These provide the aggregated &quot;P&quot; (Period) summaries.
                </p>
              </div>
            </section>

            <section className="space-y-3">
              <h3 className="font-semibold text-foreground">Understanding Columns</h3>
              <ul className="list-disc space-y-2 pl-4 text-muted-foreground">
                <li>
                  <strong className="text-foreground">Day Columns (e.g., Sen 05 Jan):</strong> Raw data directly from the daily report for that specific date.
                </li>
                <li>
                  <strong className="text-foreground">P Columns (e.g., P2):</strong> Weekly summary data covering the specific period range (e.g., Jan 5-11).
                </li>
                <li>
                  <strong className="text-foreground">YTD Columns:</strong> Year-To-Date cumulative data up to that period.
                </li>
              </ul>
            </section>

            <section className="space-y-3">
              <h3 className="font-semibold text-foreground">Metric Glossary</h3>
              <div className="grid gap-2">
                <div className="grid grid-cols-[1fr_2fr] gap-2 border-b pb-2 text-xs font-medium uppercase text-muted-foreground">
                  <span>Metric</span>
                  <span>Description</span>
                </div>
                
                <MetricDefinition term="EFFISIENSI" definition="Overall equipment effectiveness (OEE) percentage." />
                <MetricDefinition term="BS Adonan" definition="Waste/reject material from the dough mixing process." />
                <MetricDefinition term="BS Cream" definition="Waste/reject material from the cream filling station." />
                <MetricDefinition term="Co Product 1" definition="By-products generated during primary processing." />
                <MetricDefinition term="BS Oven Basah" definition="Product rejected due to underbaking or moisture issues." />
                <MetricDefinition term="Co Product Book" definition="Secondary grade product classified as &quot;Book&quot; quality." />
                <MetricDefinition term="Co Product Cutting" definition="Trimmings and waste from the cutting/slicing stage." />
                <MetricDefinition term="BS Bubuk" definition="Powder/crumb waste accumulated during processing." />
                <MetricDefinition term="BS Lantai" definition="Material dropped on floor/waste not caught by trays." />
                <MetricDefinition term="BS Uji Bocor" definition="Products failed during leak testing." />
                <MetricDefinition term="BS Overweight" definition="Products rejected for exceeding weight specifications." />
                <MetricDefinition term="BS Proses" definition="General process defects not categorized elsewhere." />
                <MetricDefinition term="TOTAL BS" definition="Total Bad Stock (Waste) percentage sum of all categories." />
              </div>
            </section>
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  )
}

function MetricDefinition({ term, definition }: { term: string; definition: string }) {
  return (
    <div className="grid grid-cols-[1fr_2fr] gap-2 py-1">
      <span className="font-medium text-foreground">{term}</span>
      <span className="text-muted-foreground">{definition}</span>
    </div>
  )
}
