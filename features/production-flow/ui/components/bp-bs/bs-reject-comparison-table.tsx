"use client";

import { type CSSProperties, useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Badge } from "@/components/ui/badge";
import type { BsRejectComparisonRow } from "@/features/production-flow/ui/lib/bp-bs/bs-reject-comparison";
import { formatComparisonDate, formatComparisonNumber, getComparisonStatusBadgeVariant, getComparisonStatusLabel } from "./bs-processing-utils";

export function BsRejectComparisonVirtualTable({
  rows,
}: {
  rows: BsRejectComparisonRow[];
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 42,
    overscan: 8,
  });

  const virtualRows = rowVirtualizer.getVirtualItems();
  const totalHeight = rowVirtualizer.getTotalSize();
  const gridTemplateColumns =
    "minmax(92px,110px) minmax(72px,88px) minmax(92px,110px) minmax(100px,120px) minmax(88px,100px) minmax(88px,108px) minmax(220px,1fr)";

  if (rows.length === 0) {
    return (
      <div className="rounded-md border">
        <div className="px-4 py-8 text-center text-xs text-muted-foreground">
          Tidak ada data perbandingan untuk filter saat ini.
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-md border">
      <div className="overflow-x-auto">
        <div className="min-w-[860px]">
          <div
            className="grid border-b bg-muted/40 text-xs font-medium text-muted-foreground"
            style={{ gridTemplateColumns }}
          >
            <div className="px-3 py-2">Tanggal</div>
            <div className="px-3 py-2">Line</div>
            <div className="px-3 py-2 text-right">Reject OEE</div>
            <div className="px-3 py-2 text-right">TOTAL BS EEPE</div>
            <div className="px-3 py-2 text-right">Selisih</div>
            <div className="px-3 py-2">Status</div>
            <div className="px-3 py-2">Catatan</div>
          </div>

          <div ref={scrollRef} className="relative h-[420px] overflow-auto">
            <div style={{ height: totalHeight, position: "relative" }}>
              {virtualRows.map((virtualRow) => {
                const row = rows[virtualRow.index];
                if (!row) return null;

                const rowStyle: CSSProperties = {
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: "100%",
                  height: virtualRow.size,
                  transform: `translateY(${virtualRow.start}px)`,
                };

                return (
                  <div
                    key={`${row.dateKey}-${row.lineNumber}`}
                    className="grid border-b text-xs"
                    style={{ ...rowStyle, gridTemplateColumns }}
                  >
                    <div className="truncate px-3 py-2">
                      {formatComparisonDate(row.dateKey)}
                    </div>
                    <div className="truncate px-3 py-2">{row.lineLabel}</div>
                    <div className="px-3 py-2 text-right">
                      {formatComparisonNumber(row.oeeRejects)}
                    </div>
                    <div className="px-3 py-2 text-right">
                      {formatComparisonNumber(row.eepeTotalBs)}
                    </div>
                    <div className="px-3 py-2 text-right">
                      {row.gap === null ? "-" : formatComparisonNumber(row.gap)}
                    </div>
                    <div className="px-3 py-2">
                      <Badge
                        variant={getComparisonStatusBadgeVariant(row.status)}
                        className="text-[10px] sm:text-xs"
                      >
                        {getComparisonStatusLabel(row.status)}
                      </Badge>
                    </div>
                    <div className="px-3 py-2 text-muted-foreground">
                      {row.notes.length > 0 ? row.notes.join(", ") : "-"}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
